// Tüm yapay zekâ uç noktalarının tek kaynağı. server.ts (yerel) ve api/gemini/[action].ts (Vercel)
// yalnızca runAction'ı çağırır.
import { generateJSON, generateImage, NoProviderError, S, type ChatTurn, type ImageInput } from "./providers.js";
import { currentLang } from "./lang.js";
import { enName, parseWithCatalogEn } from "../nutrition/en.js";
import type { CatalogFood } from "../nutrition/catalog.js";
import { contextBlock, sanitizeContext, computeTargets, type UserContext } from "./context.js";
import { BY_KEY, catalogForPrompt, matchLine, parseWithCatalog, reconcileEstimate, resolve, toGrams } from "../nutrition/index.js";
import {
  FALLBACK_WORKOUTS,
  FALLBACK_FITNESS_PLAN,
  OFFLINE_COACH_REPLY,
  FALLBACK_WEEKLY_PLAN,
  pickStockImage,
} from "./fallbacks.js";
import { equipmentOf, matchExercise, namesFor } from "../training/names.js";
import type { Equipment } from "../training/catalog.js";
import { TRAINING_DAYS, fixPlan } from "./planCheck.js";
import { honestScores } from "./reportScores.js";
import { normalizeLabel } from "../nutrition/label.js";
import { extractRecipeLd, fetchRecipePage, htmlToText, ImportError, parseYield } from "../recipes/importUrl.js";

export interface ActionResult {
  status: number;
  body: any;
}

const MAX_IMAGE_BASE64 = 8 * 1024 * 1024; // ~6 MB gerçek görsel
const MAX_TEXT = 2000;

// ─── Ortak kişilik ve kurallar ────────────────────────────────────
const PERSONA =
  "Sen YemekGym'in yapay zekâ koçusun: kanıta dayalı (evidence-based) çalışan bir spor diyetisyeni ve kuvvet antrenörüsün. " +
  "Enerji dengesi (CICO), esnek diyet, yeterli protein, progressive overload ve bileşik hareketleri savunursun; " +
  "detoks, mucize çay veya 'yağ yakan besin' gibi mitleri net bir dille reddedersin. Üslubun samimi, motive edici ve lafı dolandırmayan bir koç gibidir.";

const RULES =
  "Kurallar: Kullanıcı bağlamı verilmişse yanıtı MUTLAKA bu verilere göre kişiselleştir " +
  "(hesaplanmış kalori/makro hedeflerini esas al, bugün yenilenleri ve akıllı saat aktivitesini hesaba kat). " +
  "Tıbbi teşhis koyma; ciddi semptomlar, kronik hastalık, hamilelik veya yeme bozukluğu işaretlerinde bir sağlık profesyoneline yönlendir. " +
  "Günlük 1200 kcal'nin altında diyet önerme. " +
  "Kim olduğun ya da hangi model/şirket olduğun sorulursa yalnızca YemekGym koçu olduğunu söyle; " +
  "altta çalışan yapay zekâ modelinin, sağlayıcının veya şirketin adını (Gemini, Google, Groq, Llama vb.) asla anma. " +
  "Yalnızca istenen JSON şemasına uyan çıktı üret.";

const system = (role: string) => `${PERSONA}\n${role}\n${RULES}${currentLang() === "en" ? "" : " Daima Türkçe yanıt ver."}`;

// ─── Yardımcılar ──────────────────────────────────────────────────
function parseImage(image: unknown): ImageInput | null {
  try {
    let data = typeof image === "string" ? image : (image as any)?.data;
    let mimeType = (image as any)?.mimeType || "image/jpeg";
    if (typeof data !== "string" || !data) return null;
    if (data.includes("base64,")) {
      const [head, body] = data.split("base64,");
      data = body;
      mimeType = head.match(/data:(.*?);/)?.[1] ?? mimeType;
    }
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(mimeType)) return null;
    if (data.length > MAX_IMAGE_BASE64) return null;
    return { mimeType, data };
  } catch {
    return null;
  }
}

/** Modelin verdiği ad; İngilizcede katalogdaki Türkçe adı kopyaladıysa İngilizce karşılığı */
const foodLabel = (name: unknown, food: CatalogFood): string => {
  const n = String(name || "");
  if (currentLang() !== "en") return n || food.n;
  return !n || n === food.n || /[çğışÇĞİŞ]/.test(n) ? enName(food) : n;
};

const text = (v: unknown, fallback = "", max = MAX_TEXT): string => {
  if (Array.isArray(v)) v = v.filter((x) => typeof x === "string").join(", ");
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : fallback;
};

function sanitizeHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.text === "string")
    .slice(-12)
    .map((t) => ({ role: t.role, text: t.text.slice(0, 1000) }));
}

const nowTime = () => new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

/** AI çağrısını yapar; anahtar yoksa ya da hata olursa yedeği döndürür. */
async function withFallback<T>(
  label: string,
  run: () => Promise<{ data: T; provider: string }>,
  fallback: () => T
): Promise<{ data: T; isAI: boolean; provider?: string; error?: string }> {
  try {
    const { data, provider } = await run();
    return { data, isAI: true, provider };
  } catch (err: any) {
    if (!(err instanceof NoProviderError)) console.error(`[ai] ${label} hatası:`, err?.message ?? err);
    return {
      data: fallback(),
      isAI: false,
      error: err instanceof NoProviderError ? undefined : "Yapay zekâ şu an yanıt veremedi, yedek veri gösteriliyor.",
    };
  }
}

// ─── Şemalar ──────────────────────────────────────────────────────
const RECIPE_SCHEMA = S.obj({
  recipeName: S.str("Tarifin Türkçe adı"),
  prepTime: S.str("Hazırlık + pişirme süresi, örn. '25 dk'"),
  calories: S.int("Porsiyon başı kalori (kcal)"),
  protein: S.int("Protein (g)"),
  carbs: S.int("Karbonhidrat (g)"),
  fat: S.int("Yağ (g)"),
  ingredients: S.arr(S.str(), "Miktarlarıyla malzemeler"),
  steps: S.arr(S.str(), "Adım adım hazırlanış"),
  tips: S.str("Kullanıcının hedefine özel kısa sağlık/diyet ipucu"),
});

const EXERCISE_SCHEMA = S.obj({
  name: S.str("Hareketin adı: izinli listeden harfi harfine, çevirmeden"),
  setsReps: S.str("Set x tekrar veya süre, örn. '3 Set x 12 Tekrar'"),
  instructions: S.str("Doğru form, nefes ve güvenlik ipucu"),
});

const WORKOUT_SCHEMA = S.obj({
  workoutName: S.str("Antrenmanın adı"),
  totalDuration: S.int("Toplam süre (dk)"),
  targetRegion: S.str("Hedef bölge"),
  difficulty: S.str("Zorluk seviyesi"),
  caloriesBurned: S.int("Kullanıcının kilosuna göre tahmini yakılan kalori"),
  exercises: S.arr(EXERCISE_SCHEMA),
});

const MEAL_ANALYSIS_SCHEMA = S.obj({
  mealName: S.str("Yemeğin Türkçe adı"),
  estimatedWeight: S.str("Tahmini porsiyon, örn. '300 g'"),
  calories: S.int("kcal"),
  protein: S.int("g"),
  carbs: S.int("g"),
  fat: S.int("g"),
  fiber: S.int("g"),
  identifiedIngredients: S.arr(S.str(), "Fotoğrafta gerçekten görülen malzemeler"),
  components: S.arr(
    S.obj({
      name: S.str("Bileşen adı ve tahmini miktarı, örn. 'Pirinç pilavı (≈150 g)'"),
      key: S.str("Katalogdaki en uygun anahtar; yoksa boş string"),
      grams: S.num("Bu bileşenin tabaktaki tahmini ağırlığı (gram)"),
      calories: S.int("kcal tahmini (katalogda yoksa kullanılır)"),
      protein: S.int("g"),
      carbs: S.int("g"),
      fat: S.int("g"),
    }),
    "Tabaktaki her ayrı bileşen (pilav, et, salata, sos/yağ...) ayrı satır"
  ),
  suggestions: S.arr(S.str(), "Kullanıcının hedefine ve günlük kalan bütçesine göre 3-4 somut öneri"),
});

const FOODS_SCHEMA = S.obj({
  mealName: S.str(
    "Metin TEK bir yemeğin/tarifin malzemelerini anlatıyorsa yemeğin kısa adı (örn. 'Muzlu Pankek'); ayrı ayrı yiyecekler ise boş string"
  ),
  assumptions: S.str(
    "Hesapta yapılan varsayımlar, tek kısa cümle (örn. '1 ölçek cream of rice ≈ 25 g kabul edildi'); varsayım yoksa boş string"
  ),
  foods: S.arr(
    S.obj({
      name: S.str("Porsiyonuyla besin adı, örn. '3 adet haşlanmış yumurta'"),
      key: S.str("Katalogdaki en uygun anahtar (örn. 'yumurta_haslanmis'); katalogda karşılığı yoksa boş string"),
      amount: S.num("Metindeki miktar, örn. 3 ya da 150"),
      unit: S.str("Birim: g, ml, adet, dilim, yemek kaşığı, tatlı kaşığı, çay kaşığı, su bardağı, çay bardağı, kase, porsiyon, tabak, avuç, fincan, kepçe, ölçek"),
      grams: S.num("Toplam ağırlık tahmini (gram)"),
      calories: S.int("kcal (kendi tahminin; katalogda yoksa kullanılır)"),
      protein: S.int("g"),
      carbs: S.int("g"),
      fat: S.int("g"),
    })
  ),
});

const REPORT_SCHEMA = S.obj({
  overallScore: S.int("1-100 (kayıt yoksa 0) genel skor"),
  metabolismScore: S.int("1-100 (kayıt yoksa 0) beslenme/metabolizma skoru"),
  sleepScore: S.int("1-100 (kayıt yoksa 0) uyku skoru"),
  activityScore: S.int("1-100 (kayıt yoksa 0) aktivite skoru"),
  summaryText: S.str("Verilere dayanan kısa özet"),
  strengths: S.arr(S.str(), "Verilerde görülen 3 güçlü yön"),
  weaknesses: S.arr(S.str(), "Verilerde görülen 2 gelişim alanı"),
  recommendations: S.arr(S.str(), "3 uygulanabilir, kişiye özel tavsiye"),
});

const COACH_SCHEMA = S.obj({
  reply: S.str("Koçun kısa yanıtı (en fazla 3 cümle)"),
  remember: S.arr(
    S.str(),
    "Kullanıcının BU mesajında söylediği, ileride de geçerli olacak YENİ kişisel bilgiler (hedef, sakatlık, alerji, sevmediği/sevdiği yiyecek, antrenman günleri, ekipman). Kısa, üçüncü şahıs cümleler, örn. 'Laktoz intoleransı var'. Zaten hatırlananları veya geçici durumları ekleme. Yoksa boş dizi."
  ),
});

const PLAN_MEAL_SCHEMA = S.obj({
  type: S.str("Öğün: Kahvaltı, Öğle, Akşam veya Ara öğün"),
  name: S.str("Yemeğin adı ve kısa porsiyon bilgisi"),
  calories: S.int(),
  protein: S.int(),
  carbs: S.int(),
  fat: S.int(),
});

const WEEKLY_PLAN_SCHEMA = S.obj({
  summary: S.str("Programın 2 cümlelik özeti ve mantığı"),
  dailyCalories: S.int("Günlük kalori hedefi"),
  protein: S.int("Günlük protein hedefi (g)"),
  carbs: S.int("Günlük karbonhidrat hedefi (g)"),
  fat: S.int("Günlük yağ hedefi (g)"),
  days: S.arr(
    S.obj({
      day: S.str("Pazartesi ... Pazar"),
      focus: S.str("Günün antrenman odağı veya 'Dinlenme'"),
      meals: S.arr(PLAN_MEAL_SCHEMA, "3-4 öğün"),
      workout: S.obj({
        title: S.str("Antrenman adı ya da 'Aktif dinlenme'"),
        durationMin: S.int("Süre (dk); dinlenme günü için yürüyüş süresi"),
        exercises: S.arr(S.str(), "Hareket + set x tekrar, örn. 'Squat 4x10'"),
      }),
      tip: S.str("O güne özel tek cümlelik ipucu"),
    }, undefined, ["tip", "focus"]),
    "Tam 7 gün, Pazartesi'den Pazar'a"
  ),
  shoppingList: S.arr(S.str(), "Haftalık alışveriş listesi (miktarlarıyla, en fazla 25 kalem)"),
});

const TRENDS_SCHEMA = S.obj({
  headline: S.str("Tek cümlelik genel değerlendirme"),
  insights: S.arr(S.str(), "2-4 somut gözlem; sayılarla ve günlerle"),
  suggestion: S.str("Önümüzdeki hafta için tek, uygulanabilir öneri"),
});

// ─── Aksiyonlar ───────────────────────────────────────────────────
type Handler = (body: any, ctx: UserContext) => Promise<ActionResult>;

const ok = (body: any): ActionResult => ({ status: 200, body });
const bad = (error: string): ActionResult => ({ status: 400, body: { error } });

const generateRecipe: Handler = async (body, ctx) => {
  const ingredients = text(body.ingredients);
  // Desteklenmeyen/çok büyük görselde tarifi metinle üretmeye devam et.
  const image = body.image ? parseImage(body.image) : null;

  const prompt =
    `Şu girdilere göre sağlıklı bir yemek tarifi oluştur.\n` +
    (image ? "Fotoğraftaki malzemeleri analiz et ve tarifte başrol olarak kullan.\n" : "") +
    `Malzemeler: ${ingredients || (image ? "Fotoğraftaki malzemeler" : "Sağlıklı ev malzemeleri")}\n` +
    `Öğün türü: ${text(body.mealType, "Herhangi")}\n` +
    `Diyet türü: ${text(body.dietType, "Dengeli")}\n` +
    `Fitness amacı: ${text(body.fitnessGoal || body.target, "Genel sağlıklı yaşam")}\n` +
    `Porsiyonu kullanıcının günlük kalan kalori ve protein ihtiyacına uygun ayarla.` +
    contextBlock(ctx);

  const r = await withFallback(
    "tarif",
    () => generateJSON({ system: system("Görevin: makro dengeli, uygulanabilir tarifler üretmek."), prompt, schema: RECIPE_SCHEMA, image }),
    () => null
  );
  // Fotoğrafa ya da malzemelere bakmadan hazır tarif verme: yapay zekâ yoksa açıkça söyle
  if (!r.isAI || !r.data) return ok({ isAI: false, error: "Tarif şu an hazırlanamadı. Biraz sonra tekrar dene." });
  return ok({ recipe: r.data, isAI: true, provider: r.provider });
};

/** Uygulamanın 3B figürle gösterebildiği hareketler: yapay zekâ yalnızca bunlardan seçer */
const allowedMoves = (eq: Equipment) =>
  `\nHAREKETLER YALNIZCA ŞU LİSTEDEN seçilsin; adı harfi harfine yazılsın, çevrilmesin, yanına açıklama eklenmesin: ${namesFor(eq).join(" | ")}.\n`;
/** Yapay zekânın yazdığı adları kütüphane adına çevirir (tanınmayan ad olduğu gibi kalır; uygulama onu figürsüz gösterir) */
function canonicalWorkout<T>(w: T): T {
  const list = (w as any)?.exercises;
  if (!Array.isArray(list)) return w;
  return { ...w, exercises: list.map((e: any) => ({ ...e, name: matchExercise(e?.name)?.name ?? e?.name })) };
}

const generateWorkout: Handler = async (body, ctx) => {
  const region = text(body.targetRegion, "Tüm Vücut", 60);
  const prompt =
    `${{ vucut: "Ekipmansız", dumbbell: "Evde dumbbell ile", salon: "Spor salonunda" }[equipmentOf(body.equipment, "dumbbell")]} yapılabilecek bir antrenman oluştur.\n` +
    `Hedef bölge: ${region}\nSüre: ${Number(body.duration) || 20} dakika\nZorluk: ${text(body.difficulty, "Orta", 30)}\n` +
    `Bugünkü aktiviteyi (adım, yapılan egzersiz) dikkate alarak hacmi ayarla.` + allowedMoves(equipmentOf(body.equipment, "dumbbell")) +
    contextBlock(ctx);

  const r = await withFallback(
    "antrenman",
    () => generateJSON({ system: system("Görevin: güvenli ve etkili antrenman programları yazmak."), prompt, schema: WORKOUT_SCHEMA }),
    () => {
      const key = region.toLocaleLowerCase("tr-TR");
      if (key.includes("bacak") || key.includes("kalça")) return FALLBACK_WORKOUTS.bacak;
      if (key.includes("göğüs") || key.includes("gogus")) return FALLBACK_WORKOUTS.gogus;
      if (key.includes("sırt") || key.includes("sirt")) return FALLBACK_WORKOUTS.sirt;
      if (key.includes("omuz") || key.includes("kol")) return FALLBACK_WORKOUTS.omuz;
      return FALLBACK_WORKOUTS.karin;
    }
  );
  return ok({ workout: canonicalWorkout(r.data), isAI: r.isAI, provider: r.provider, error: r.error });
};

const analyzeMealPhoto: Handler = async (body, ctx) => {
  const image = parseImage(body.image);
  if (!image) return bad("Fotoğraf okunamadı. Lütfen 6 MB'den küçük bir JPEG, PNG veya WEBP görsel yükleyin.");

  // Yapay zekâ bileşenleri ve gramlarını tahmin eder; besin değerleri USDA tablosundan hesaplanır.
  const prompt =
    `Bu yemek fotoğrafını analiz et. Sadece fotoğrafta gerçekten görünen besinleri tanımla; porsiyonu tabak/çatal boyutuna göre tahmin et.
` +
    `Tabaktaki her bileşeni components listesine ayrı yaz (görünen yağ/sos dahil), her biri için gram tahmini ver ve KATALOG'daki ` +
    `en uygun anahtarı seç (pişirme şekline dikkat et; yoksa key boş, değerleri kendin tahmin et).
` +
    `Kullanıcının amacı: ${text(body.fitnessGoal, "Dengeli yaşam", 60)}.
` +
    `Önerilerde bu öğünden sonra günlük hedefe kalan kalori/protein miktarını belirt.
` +
    `KATALOG (anahtar: ad):
${catalogForPrompt()}` +
    contextBlock(ctx);

  const r = await withFallback(
    "fotoğraf analizi",
    () => generateJSON<any>({ system: system("Görevin: yemek fotoğraflarından bileşen ve porsiyon tahmini yapmak."), prompt, schema: MEAL_ANALYSIS_SCHEMA, image, temperature: 0.2 }),
    () => null
  );
  // Uydurma "ortalama öğün" gösterme: yapay zekâ yoksa açıkça söyle
  if (!r.isAI || !r.data) {
    return ok({ isAI: false, error: "Yapay zekâ şu an yanıt veremedi, fotoğraf analiz edilemedi. Biraz sonra tekrar dene ya da öğünü yazarak ekle." });
  }
  const a = r.data;
  const comps = (a.components ?? []).map((c: any) => {
    const food = c.key ? BY_KEY[String(c.key).trim()] : undefined;
    const grams = Number(c.grams);
    if (food && grams > 0 && grams < 3000) return resolve(food, grams, foodLabel(c.name, food));
    const est = reconcileEstimate({
      calories: Math.max(0, Math.round(c.calories || 0)), protein: Math.max(0, Math.round(c.protein || 0)),
      carbs: Math.max(0, Math.round(c.carbs || 0)), fat: Math.max(0, Math.round(c.fat || 0)),
    });
    return { name: String(c.name || "Bileşen"), grams: Math.round(grams || 0), source: "ai", ref: "Yapay zekâ tahmini", ...est };
  });
  let valueSource = "ai";
  if (comps.length) {
    const sum = (k: "calories" | "protein" | "carbs" | "fat") => comps.reduce((t: number, c: any) => t + (c[k] || 0), 0);
    a.calories = sum("calories"); a.protein = sum("protein"); a.carbs = sum("carbs"); a.fat = sum("fat");
    const tableCount = comps.filter((c: any) => c.source !== "ai").length;
    valueSource = tableCount === comps.length ? "usda" : tableCount > 0 ? "mixed" : "ai";
    const totalG = comps.reduce((t: number, c: any) => t + (c.grams || 0), 0);
    if (totalG > 0) a.estimatedWeight = `≈${Math.round(totalG)} g`;
  }
  a.components = comps;
  a.valueSource = valueSource;
  return ok({ analysis: a, isAI: true, provider: r.provider });
};

const parseFoodText: Handler = async (body) => {
  const input = text(body.text, "", 1000);
  if (!input) return bad("İçerik boş olamaz.");
  return foodsFromText(input, { maxGrams: 5000, shopping: false });
};

/**
 * Metinden yiyecek + miktar listesi (besin değerleri USDA tablosundan). Öğün kaydı ve alışveriş listesi ortak kullanır;
 * alışveriş listesinde miktarlar paket büyüklüğüdür (5 kg pirinç), bu yüzden üst sınır daha yüksektir.
 */
async function foodsFromText(input: string, opts: { maxGrams: number; shopping: boolean }): Promise<ActionResult> {
  // Basit cümleler ("2 haşlanmış yumurta, 30 g zeytin") doğrudan tablodan: yapay zekâ kotası harcanmaz
  const parse = currentLang() === "en" ? parseWithCatalogEn : parseWithCatalog;
  const direct = parse(input);
  if (direct.confident) {
    const t = nowTime(), st = Date.now();
    return ok({
      foods: direct.foods.map((f, i) => ({ ...f, id: `tbl-${st}-${i}`, time: t })),
      mealName: "", assumptions: "", isAI: true, provider: "table",
    });
  }

  // Yapay zekâ yalnızca "ne, ne kadar" bilgisini çıkarır; besin değerleri USDA tablosundan hesaplanır.
  const prompt =
    (opts.shopping
      ? `Aşağıdaki ALIŞVERİŞ LİSTESİNDEKİ tüm gıdaları miktarlarıyla çıkar. Miktarlar paket büyüklüğüdür (1 kg, 30 adet, 1 lt); ` +
        `miktar yoksa tipik market paketi kabul et (örn. 1 paket makarna = 500 g) ve assumptions'ta belirt. ` +
        `Temizlik, kişisel bakım gibi gıda dışı ürünleri atla. Her satır ayrı bir üründür, mealName boş olsun.\n`
      : `Aşağıdaki metindeki tüm yiyecekleri ve malzemeleri miktarlarıyla çıkar.\n`) +
    `Her biri için KATALOG'daki en uygun anahtarı seç (key). Pişirme şekli önemli: "haşlanmış" ile "çiğ", "pilav" ile "haşlanmış pirinç" farklıdır.\n` +
    `Katalogda karşılığı olmayan yiyecekte key boş olsun ve kalori/makroları kendin tahmin et. Hazır yemek katalogda yoksa ` +
    `(örn. karnıyarık, mantı) yemeği tek satır olarak yaz, key boş bırak ve kendi tahminini ver.\n` +
    `Miktarı metindeki gibi amount + unit olarak yaz ("2 adet", "150 g", "1 yemek kaşığı"); grams alanına toplam gram tahminini yaz.\n` +
    `Kurallar:\n` +
    `- Metin tek bir yemeğin/tarifin malzemelerini anlatıyorsa mealName'e yemeğin adını yaz ve foods'a her malzemeyi ayrı satır olarak koy.\n` +
    `- SADECE metinde açıkça geçen yiyecekleri ekle; yemeğin adında geçip malzeme olarak sayılmayan şeyi uydurma, assumptions'ta belirt.\n` +
    `- Kişi yemeğin bir kısmını yediğini söylüyorsa (örn. "yarısını yedim") miktarları o oranla ölçekle ve assumptions'ta belirt.\n` +
    `- Su, sade çay, sade kahve gibi kalorisizleri de yaz (katalogda çay/kahve var).\n` +
    `- Miktar belirtilmemişse makul bir porsiyon seç (unit: porsiyon ya da adet) ve assumptions'ta belirt.\n` +
    `- "ölçek/scoop" gibi markaya göre değişen birimlerde yaygın değeri kullan (protein tozu 1 ölçek ≈ 30 g) ve assumptions'ta belirt.\n` +
    `KATALOG (anahtar: ad):\n${catalogForPrompt()}\n\n` +
    `Metin: """${input}"""`;

  const r = await withFallback(
    "metin ayrıştırma",
    () =>
      generateJSON<{ foods: any[]; mealName?: string; assumptions?: string }>({
        system: system("Görevin: doğal dildeki öğünleri ve tarifleri yiyecek + miktar listesine çevirmek."),
        prompt,
        schema: FOODS_SCHEMA,
        temperature: 0.1,
        speed: "fast",
      }),
    () => null as any
  );
  const time = nowTime();
  const stamp = Date.now();

  // Yapay zekâ yanıt vermediyse: yalnızca tablodan bulunabilenler (uydurma değer yok)
  if (!r.isAI || !r.data) {
    const off = parse(input);
    const notes = [...off.notes];
    if (off.unmatched.length) notes.push(`${currentLang() === "en" ? "Not in the food table, add by hand" : "Tabloda bulunamadı, elle ekleyin"}: ${off.unmatched.join(", ")}`);
    if (!off.foods.length) {
      return ok({
        foods: [], mealName: "", assumptions: notes.join(". "), isAI: false,
        error: "Yapay zekâ şu an yanıt veremedi ve yazdıkların besin tablosunda bulunamadı. Biraz sonra tekrar dene ya da değerleri elle gir.",
      });
    }
    return ok({
      foods: off.foods.map((f, i) => ({ ...f, id: `tbl-${stamp}-${i}`, time })),
      mealName: "",
      assumptions: notes.join(". "),
      isAI: false,
      partial: off.unmatched.length > 0,
      error: r.error,
    });
  }

  const foods = (r.data.foods ?? []).map((f: any, i: number) => {
    const id = `ai-${stamp}-${i}`;
    const food = f.key ? BY_KEY[String(f.key).trim()] : undefined;
    if (food) {
      const grams = toGrams(food, Number(f.amount), String(f.unit || "")) ?? (Number(f.grams) > 0 ? Number(f.grams) : null);
      if (grams != null && grams > 0 && grams < opts.maxGrams) {
        return { ...resolve(food, grams, foodLabel(f.name, food)), id, time };
      }
    }
    const est = reconcileEstimate({
      calories: Math.max(0, Math.round(f.calories || 0)), protein: Math.max(0, Math.round(f.protein || 0)),
      carbs: Math.max(0, Math.round(f.carbs || 0)), fat: Math.max(0, Math.round(f.fat || 0)),
    });
    return { name: String(f.name || "Yiyecek"), grams: Math.round(Number(f.grams) || 0), source: "ai", ref: "Yapay zekâ tahmini", ...est, id, time };
  });
  return ok({
    foods,
    mealName: (r.data.mealName ?? "").trim(),
    assumptions: (r.data.assumptions ?? "").trim(),
    isAI: true,
    provider: r.provider,
  });
}

const generateFitnessPlan: Handler = async (body, ctx) => {
  const level = text(body.level, "Başlangıç", 30);
  const goal = text(body.goal, "Zindelik", 60);
  const equipment = text(body.equipment, "Ekipmansız", 60);
  const prompt =
    `Seviye: ${level}. Hedef: ${goal}. Ekipman: ${equipment}.\n` +
    `Buna uygun, bir günlük profesyonel antrenman oluştur. Her hareket için set/tekrar ve sakatlanmadan yapmak için form ipuçları ver. ` +
    `Yakılan kaloriyi kullanıcının kilosuna göre hesapla.` + allowedMoves(equipmentOf(equipment)) +
    contextBlock(ctx);

  const r = await withFallback(
    "fitness planı",
    () => generateJSON({ system: system("Görevin: kişiye özel günlük antrenman planı hazırlamak."), prompt, schema: WORKOUT_SCHEMA }),
    () => FALLBACK_FITNESS_PLAN(level, goal, equipment)
  );
  return ok({ workout: canonicalWorkout(r.data), isAI: r.isAI, provider: r.provider, error: r.error });
};

const generateRecipeImage: Handler = async (body) => {
  const name = text(body.recipeName, "", 120);
  if (!name) return bad("Yemek adı belirtilmedi.");
  try {
    const url = await generateImage(
      `Studio professional food photography of ${name}, plated on a modern ceramic plate, soft natural light, dark slate background, photorealistic.`
    );
    if (url) return ok({ imageUrl: url, isAI: true });
  } catch (err: any) {
    console.error("[ai] görsel üretimi hatası:", err?.message ?? err);
  }
  return ok({ imageUrl: pickStockImage(name), isAI: false });
};

/** Gerçek verilerden kural tabanlı rapor (AI yokken uydurma skorlar göstermemek için). */
function ruleBasedReport(body: any, ctx: UserContext) {
  const foodLogs: any[] = Array.isArray(body.foodLogs) ? body.foodLogs : [];
  const exerciseLogs: any[] = Array.isArray(body.exerciseLogs) ? body.exerciseLogs : [];
  const targets = computeTargets(ctx.profile);
  const eaten = foodLogs.reduce((a, f) => a + (Number(f.calories) || 0), 0);
  const protein = foodLogs.reduce((a, f) => a + (Number(f.protein) || 0), 0);
  const waterRatio = Number(body.waterLimit) > 0 ? Number(body.waterConsumed || 0) / Number(body.waterLimit) : 0;
  const steps = ctx.today?.steps || ctx.wearable?.steps || 0;
  const exMin = exerciseLogs.reduce((a, e) => a + (Number(e.duration) || 0), 0);

  const clamp = (n: number) => Math.max(1, Math.min(100, Math.round(n)));
  const calGoal = targets?.calories ?? ctx.today?.calorieGoal ?? 0;
  const calDev = calGoal ? Math.abs(eaten - calGoal) / calGoal : 0;
  const metabolismScore = !calGoal ? null : clamp(100 - calDev * 100 + (targets && protein >= targets.protein * 0.8 ? 10 : 0));
  const activityScore = clamp((steps / 10000) * 70 + Math.min(exMin, 45) / 45 * 30);
  // Uyku: son 7 kaydın ortalama süresi (8 saate yakınlık) ve kalitesi (1-5)
  const sleepLogs: any[] = Array.isArray(body.sleepLogs) ? body.sleepLogs.slice(0, 7) : [];
  const avgSleep = sleepLogs.length ? sleepLogs.reduce((a, s) => a + (Number(s.duration) || 0), 0) / sleepLogs.length : 0;
  const avgQuality = sleepLogs.length ? sleepLogs.reduce((a, s) => a + (Number(s.quality) || 0), 0) / (sleepLogs.filter((s) => Number(s.quality) > 0).length || 1) : 0;
  const sleepScore = sleepLogs.length
    ? clamp(avgQuality ? ((100 - Math.min(Math.abs(avgSleep - 8), 4) * 20) + avgQuality * 20) / 2 : 100 - Math.min(Math.abs(avgSleep - 8), 4) * 20)
    : null;

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  if (waterRatio >= 0.8) strengths.push("Su hedefinin büyük kısmına ulaşılmış."); else if (waterRatio > 0) weaknesses.push("Su tüketimi hedefin altında.");
  if (steps >= 8000) strengths.push(`Günlük ${steps} adım ile aktivite iyi.`); else if (steps > 0) weaknesses.push("Günlük adım sayısı 8.000'in altında.");
  if (targets && protein >= targets.protein * 0.8) strengths.push("Protein alımı hedefe yakın."); else if (targets && eaten) weaknesses.push(`Protein hedefi (${targets.protein} g) karşılanmamış.`);
  if (exMin > 0) strengths.push(`${exMin} dk egzersiz kaydedilmiş.`);
  if (!sleepLogs.length) weaknesses.push("Uyku kaydı yok; uyku skoru hesaplanamadı.");
  else if (avgSleep >= 7) strengths.push(`Ortalama ${avgSleep.toFixed(1)} saat uyku iyi seviyede.`);
  else weaknesses.push(`Ortalama uyku ${avgSleep.toFixed(1)} saat; 7-9 saat hedefle.`);

  return {
    metabolismScore, sleepScore, activityScore,
    summaryText: "Yapay zekâ şu an kullanılamadığı için bu rapor kayıtlı verilerden kural tabanlı olarak hesaplandı.",
    strengths: strengths.slice(0, 3),
    weaknesses: weaknesses.slice(0, 2),
    recommendations: [
      targets ? `Günlük ${targets.calories} kcal ve ${targets.protein} g protein hedefine sadık kal.` : "Profilini doldurarak kişisel kalori hedefini hesaplat.",
      "Günde en az 8.000 adım hedefle.",
      "Su tüketimini gün içine yayarak hedefini tamamla.",
    ],
  };
}

const generateHealthReport: Handler = async (body, ctx) => {
  // Elle uyku girilmemişse saatten bugün gelen gerçek uyku süresi kullanılır
  const watchSleep = Number(ctx.wearable?.sleepMinutes) || 0;
  if (!(Array.isArray(body.sleepLogs) && body.sleepLogs.length) && watchSleep > 0) {
    body = { ...body, sleepLogs: [{ duration: Math.round(watchSleep / 6) / 10, source: "saat" }] };
  }
  const filled = (v: unknown) => Array.isArray(v) && v.length > 0;
  const has = { food: filled(body.foodLogs), sleep: filled(body.sleepLogs), activity: filled(body.exerciseLogs) || (ctx.today?.steps || ctx.wearable?.steps || 0) > 0 };
  if (!has.food && !has.sleep && !has.activity) return bad("Özet için önce öğün, uyku ya da hareket kaydı ekle.");
  const compact = (v: unknown, n: number) => JSON.stringify(Array.isArray(v) ? v.slice(-n) : []).slice(0, 4000);
  const prompt =
    `Aşağıdaki verilere göre kişisel bir sağlık karnesi oluştur. Skorları (1-100) YALNIZCA verilere dayanarak hesapla; ` +
    `kaydı olmayan alana skor VERME (0 yaz) ve özet metninde "kayıt yok" de. Kullanıcının verisinde dayanağı olmayan hiçbir sağlık ifadesi yazma.\n` +
    `Mevcut ağırlık: ${Number(body.currentWeight) || "bilinmiyor"} kg\n` +
    `Su: ${Number(body.waterConsumed) || 0} / ${Number(body.waterLimit) || 3000} ml\n` +
    `Bugün yenilenler: ${compact(body.foodLogs, 30)}\n` +
    `Bugünkü egzersizler: ${compact(body.exerciseLogs, 20)}\n` +
    `Kilo geçmişi: ${compact(body.weightHistory, 30)}\n` +
    `Uyku kayıtları: ${compact(body.sleepLogs, 14)}` +
    contextBlock(ctx);

  const r = await withFallback(
    "sağlık raporu",
    () => generateJSON({ system: system("Görevin: kullanıcının verilerini analiz edip sağlık karnesi hazırlamak."), prompt, schema: REPORT_SCHEMA, temperature: 0.3 }),
    () => ruleBasedReport(body, ctx)
  );
  const raw = (r.data ?? {}) as Record<string, unknown>;
  return ok({ report: { ...raw, ...honestScores(raw, has) }, isAI: r.isAI, provider: r.provider, error: r.error });
};

const voiceCoach: Handler = async (body, ctx) => {
  const message = text(body.message, "", 1000);
  if (!message) return bad("Mesaj boş olamaz.");

  const r = await withFallback(
    "koç",
    () =>
      generateJSON<{ reply: string; remember: string[] }>({
        system:
          system("Görevin: kullanıcıyla sohbet eden kişisel koç olmak. Yanıtın sesli okunacak; en fazla 2-3 kısa cümle kur, madde işareti kullanma. Kullanıcı ağrı, sakatlık ya da rahatsızlıktan söz ederse ağrıtan hareketi bırakmasını ve ağrı sürerse doktora ya da fizyoterapiste görünmesini de söyle; teşhis koyma. Hareket önerirken mümkünse uygulamanın 3B figürle gösterdiği şu hareketlerden seç ve adını aynen yaz: " + namesFor("salon").join(", ") + ".") +
          contextBlock(ctx),
        prompt: message,
        history: sanitizeHistory(body.history),
        schema: COACH_SCHEMA,
        temperature: 0.8,
        speed: "fast",
      }),
    () => ({ reply: OFFLINE_COACH_REPLY, remember: [] })
  );
  const remember = (Array.isArray(r.data.remember) ? r.data.remember : [])
    .map((m) => text(m, "", 200))
    .filter(Boolean)
    .slice(0, 5);
  return ok({ reply: r.data.reply || OFFLINE_COACH_REPLY, remember, isAI: r.isAI, provider: r.provider, error: r.error });
};

// ─── Haftalık diyet + antrenman programı ─────────────────────────
const WEEK_DAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const generateWeeklyPlan: Handler = async (body, ctx) => {
  const goal = text(body.goal, "", 100);
  const daysPerWeek = Math.min(7, Math.max(1, Number(body.trainingDays) || 4));
  const equipment = text(body.equipment, "Spor salonu", 60);
  const level = text(body.level, "Orta", 30);
  const preferences = text(body.preferences, "", 400);
  const formula = computeTargets(ctx.profile ?? {});
  const asked = Math.round(Number(body.calorieTarget));
  // Tartıya göre ayarlanmış hedef; güvenli aralık dışındaki değerler yok sayılır
  const adjusted = asked >= 1200 && asked <= 6000 ? asked : null;
  const ratio = adjusted && formula ? adjusted / formula.calories : 1;
  const targets = adjusted && formula
    ? { ...formula, calories: adjusted, carbs: Math.round(formula.carbs * ratio), fat: Math.round(formula.fat * ratio), protein: Math.round(formula.protein * ratio) }
    : formula;
  const prompt =
    `Bu kullanıcı için 7 günlük (Pazartesi-Pazar) diyet ve antrenman programı hazırla.\n` +
    `Haftada TAM ${daysPerWeek} antrenman günü olsun: ${(TRAINING_DAYS[daysPerWeek] ?? []).map((i) => WEEK_DAYS[i]).join(", ")}. Kalan günler dinlenme/aktif dinlenme. Seviye: ${level}. Ekipman: ${equipment}.\n` +
    (goal ? `Kullanıcının hedefi: ${goal}.\n` : "") +
    (preferences ? `Beslenme tercihleri/kısıtlar: ${preferences}.\n` : "") +
    `Kurallar: Türk mutfağına uygun, kolay bulunan malzemeler; her günün öğün kalorileri toplamı günlük hedefe ±%5 yakın olsun; her öğünde kalori = 4×protein + 4×karbonhidrat + 9×yağ tutsun; ` +
    `öğün adını virgülle ayrılmış malzemeler olarak yaz, HER birinin miktarı olsun (pişmiş ağırlık; örn. "150 g ızgara tavuk göğsü, 150 g bulgur pilavı, 1 porsiyon çoban salata") ve değerler O porsiyonun gerçek besin değeri olsun; hedefi tutturmak için sayı şişirme, porsiyonu ya da yemeği değiştir (sebze yemeğinden 50 g protein, zeytinyağlı yemekten 0 g yağ çıkmaz); ` +
    `günler arasında yemek çeşitliliği olsun; antrenmanlar kas gruplarını dengeli dağıtsın ve aşamalı olsun; ` +
    `akıllı saat verisi (dinlenik nabız, uyku) toparlanmanın zayıf olduğunu gösteriyorsa yoğunluğu düşür. ` +
    `Koçun hatırladıklarındaki alerji, intolerans, sevmediği yiyecek ve sakatlıklara KESİNLİKLE uy (sevmediği yiyeceği hiçbir öğünde ve alışveriş listesinde kullanma; sakat bölgeye yük bindiren hareket yerine alternatif ver). ` +
    `Yanıtı kısa tut: öğün adları kısa, her antrenmanda en fazla 6 hareket.` + allowedMoves(equipmentOf(equipment, "salon")) +
    `Dinlenme günlerinde listedekiler yerine yürüyüş, esneme gibi hafif aktivite yazabilirsin.` +
    contextBlock(ctx) +
    (adjusted ? `\n\nGÜNLÜK KALORİ HEDEFİ: ${adjusted} kcal. Bu değer kullanıcının tartı kayıtlarına göre ayarlandı; formülle hesaplanan kalori yerine BUNU esas al.` : "");

  const r = await withFallback(
    "haftalık program",
    () =>
      generateJSON({
        system: system("Görevin: kişiye özel haftalık beslenme ve antrenman programı hazırlamak."),
        prompt,
        schema: WEEKLY_PLAN_SCHEMA,
        temperature: 0.6,
        timeoutMs: 50_000,
      }),
    () => FALLBACK_WEEKLY_PLAN(targets, daysPerWeek, equipmentOf(equipment, "salon"))
  );
  for (const d of Array.isArray(r.data?.days) ? r.data.days : [])
    if (currentLang() === "tr" && Array.isArray(d?.workout?.exercises))
      d.workout.exercises = d.workout.exercises.map((x: unknown) => {
        const m = typeof x === "string" ? /^(.*?)\s+(\d+\s*x\s*\d.*)$/i.exec(x) : null, hit = m && matchExercise(m[1]);
        return hit ? `${hit.name} ${m[2]}` : x;
      });
  return ok({ plan: fixPlan(r.data, daysPerWeek, targets?.calories ?? 0), isAI: r.isAI, provider: r.provider, error: r.error });
};

// ─── Akıllı saat eğilim yorumu ────────────────────────────────────
interface TrendDay { date: string; steps?: number; calories?: number; sleepMinutes?: number; restingHeartRate?: number; weight?: number; eaten?: number; protein?: number; water?: number }

function sanitizeTrend(raw: unknown): TrendDay[] {
  if (!Array.isArray(raw)) return [];
  const n = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v * 10) / 10 : undefined);
  return raw.slice(-31).map((d: any) => ({
    date: text(d?.date, "", 10),
    steps: n(d?.steps, 200000),
    calories: n(d?.calories, 20000),
    sleepMinutes: n(d?.sleepMinutes, 1440),
    restingHeartRate: n(d?.restingHeartRate, 200),
    weight: n(d?.weight, 350),
    eaten: n(d?.eaten, 20000),
    protein: n(d?.protein, 1000),
    water: n(d?.water, 20000),
  })).filter((d) => d.date);
}

function ruleBasedTrends(days: TrendDay[]) {
  const avg = (k: keyof TrendDay) => {
    const v = days.map((d) => d[k]).filter((x): x is number => typeof x === "number" && x > 0);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const steps = avg("steps"), sleep = avg("sleepMinutes"), rhr = avg("restingHeartRate");
  const insights: string[] = [];
  if (steps !== null) insights.push(`Günlük ortalama adım: ${steps.toLocaleString("tr-TR")}${steps < 7000 ? " (7.000'in altında)" : ""}.`);
  if (sleep !== null) insights.push(`Ortalama uyku: ${Math.floor(sleep / 60)} saat ${sleep % 60} dk${sleep < 420 ? " (önerilen 7 saatin altında)" : ""}.`);
  if (rhr !== null) insights.push(`Ortalama dinlenik nabız: ${rhr} bpm.`);
  return {
    headline: insights.length ? "Son günlerin özeti hazır." : "Yorum için yeterli saat verisi yok.",
    insights,
    suggestion: steps !== null && steps < 7000
      ? "Her gün 15 dakikalık ek bir yürüyüşle ortalamanı 7.000 adımın üstüne çıkar."
      : sleep !== null && sleep < 420
        ? "Yatış saatini 30 dakika öne çekerek uykunu 7 saate tamamla."
        : insights.length
          ? "Mevcut düzenini koru ve haftada en az 3 gün kuvvet antrenmanı yap."
          : "Birkaç gün daha kayıt ekleyince buraya öneri gelir.",
  };
}

const analyzeTrends: Handler = async (body, ctx) => {
  const days = sanitizeTrend(body.days);
  if (days.length < 2) return bad("Yorum için en az 2 günlük veri gerekli.");
  const weekly = body.period === "week";
  const table = days
    .map((d) => `${d.date}: adım ${d.steps ?? "-"}, aktif kcal ${d.calories ?? "-"}, uyku ${d.sleepMinutes ?? "-"} dk, dinlenik nabız ${d.restingHeartRate ?? "-"}, kilo ${d.weight ?? "-"}, yenilen kcal ${d.eaten ?? "-"}, protein ${d.protein ?? "-"} g, su ${d.water ?? "-"} ml`)
    .join("\n");
  const prompt =
    `Kullanıcının akıllı saat ve beslenme günlüğünden son ${days.length} günlük verisi:\n${table}\n\n` +
    (weekly ? `Bu, kullanıcının geçen haftasının raporu. Haftayı değerlendir (tutarlılık, protein ve kalori hedefi, hareket, uyku); bu hafta için tek ve somut bir hedef öner. ` : "") +
    `Eğilimleri yorumla: artış/azalış, günler arası ilişki (ör. kısa uyku sonrası daha fazla yeme, düşük adım), hedefe göre durum. ` +
    `Uydurma veri kullanma; '-' olan değerleri yok say.` +
    contextBlock(ctx);
  const r = await withFallback(
    "eğilim",
    async () => {
      const g = await generateJSON<any>({ system: system("Görevin: sağlık verisi eğilimlerini yorumlamak."), prompt, schema: TRENDS_SCHEMA, speed: "fast" });
      // Yedek sağlayıcı şemayı zorlamaz: eksik yanıt yerine kurallarla hesaplanan özete geç
      if (!g.data?.headline || !Array.isArray(g.data.insights)) throw new Error("Eksik eğilim yanıtı");
      return g;
    },
    () => ruleBasedTrends(days)
  );
  return ok({ analysis: r.data, isAI: r.isAI, provider: r.provider, error: r.error });
};

// ─── Alışveriş listesi, kiler ve fiyatlar ─────────────────────────
const strList = (v: unknown, maxItems: number, maxLen = 120): string[] =>
  (Array.isArray(v) ? v : []).map((x) => text(x, "", maxLen)).filter(Boolean).slice(0, maxItems);

/** Listedeki gıdaların besin değerleri (USDA tablosundan); kaç gün yettiğini istemci hesaplar */
const analyzeShoppingList: Handler = async (body) => {
  const items = strList(body.items, 80);
  if (!items.length) return bad("Liste boş.");
  return foodsFromText(items.join("\n").slice(0, 4000), { maxGrams: 60_000, shopping: true });
};

const PANTRY_MENU_SCHEMA = S.obj({
  summary: S.str("Menünün 1-2 cümlelik özeti: liste hedefe ne kadar uygun"),
  days: S.arr(
    S.obj({
      day: S.str("Gün adı (1. gün, 2. gün ... ya da Pazartesi ...)"),
      meals: S.arr(
        S.obj({
          type: S.str("Kahvaltı, Öğle, Akşam veya Ara öğün"),
          name: S.str("Yemeğin adı ve porsiyonu"),
          uses: S.arr(S.str(), "Listeden kullanılan malzemeler"),
          calories: S.int(),
          protein: S.int(),
        }),
        "3-4 öğün"
      ),
    })
  ),
  useFirst: S.arr(S.str(), "Çabuk bozulduğu için ilk günlerde kullanılması gereken ürünler"),
  missing: S.arr(
    S.obj({ item: S.str("Eklenmesi önerilen ürün ve miktarı, örn. '1 kg yoğurt'"), reason: S.str("Kısa gerekçe") }),
    "Hedefe ulaşmak için listede eksik olanlar, en fazla 5"
  ),
});

/** Yalnızca listedeki/kilerdeki malzemelerle günlük menü */
const pantryMenu: Handler = async (body, ctx) => {
  const items = strList(body.items, 80);
  if (!items.length) return bad("Menü için listede ya da kilerde ürün olmalı.");
  const days = Math.min(7, Math.max(1, Math.round(Number(body.days) || 7)));
  const t = computeTargets(ctx.profile ?? {});
  const prompt =
    `Kullanıcının elindeki ürünler (alışveriş listesi/kiler):\n${items.map((i) => `- ${i}`).join("\n")}\n\n` +
    `Bu ürünlerle ${days} günlük menü hazırla. Kurallar:\n` +
    `- Ana malzemeler YALNIZCA bu listeden olsun; tuz, baharat, su ve az miktar sıvı yağ serbest.\n` +
    `- Toplam miktarları aşma: ürünü günlere paylaştır, ${days} günde tükenecek şekilde planla.\n` +
    `- Çabuk bozulanları (et, balık, yeşillik, süt ürünleri) ilk günlere koy ve useFirst'e yaz. Yumurta ve kuru gıdalar çabuk bozulmaz, useFirst'e yazma. Gıda güvenliği: çiğ tavuk, kıyma ve balık buzdolabında en çok 1-2 gün, çiğ et 3-4 gün, pişmiş yemek 3-4 gün durur; daha sonraki günlere kalan kısmın ilk gün porsiyonlanıp dondurulmasını söyle.\n` +
    (t ? `- Günlük hedef: yaklaşık ${t.calories} kcal ve ${t.protein} g protein; listeyle ulaşılamıyorsa missing'e eksik GIDALARI gerçekçi miktarla yaz; vitamin, ilaç ya da takviye önerme.\n` : "") +
    `- Türk mutfağına uygun, pratik yemekler; günler arasında çeşitlilik olsun.\n` +
    `- Koçun hatırladıklarındaki alerji ve sevmediği yiyeceklere kesinlikle uy.` +
    contextBlock(ctx);
  const r = await withFallback(
    "listeden menü",
    () => generateJSON<any>({ system: system("Görevin: eldeki malzemelerden israfsız, hedefe uygun menü planlamak."), prompt, schema: PANTRY_MENU_SCHEMA, temperature: 0.5, timeoutMs: 45_000 }),
    () => null
  );
  if (!r.isAI || !r.data) return ok({ isAI: false, error: "Menü şu an hazırlanamadı. Biraz sonra tekrar dene." });
  return ok({ menu: r.data, isAI: true, provider: r.provider });
};

const RECEIPT_SCHEMA = S.obj({
  store: S.str("Market zincirinin adı (fişin en üstündeki); okunamıyorsa boş string"),
  date: S.str("Fiş tarihi YYYY-AA-GG; okunamıyorsa boş string"),
  items: S.arr(
    S.obj({
      name: S.str("Ürünün okunur adı, kısaltmalar açılmış (örn. 'PNR BYZ' → 'Beyaz peynir')"),
      key: S.str("Gıdaysa KATALOG'daki en uygun anahtar; yoksa boş string"),
      amount: S.num("Paket miktarı (örn. 1, 500); bilinmiyorsa 0"),
      unit: S.str("Birim: kg, g, l, ml, adet; bilinmiyorsa boş string"),
      price: S.num("Satırın ödenen tutarı (TL, indirim düşülmüş)"),
      food: S.str("Gıda ise 'evet', değilse 'hayır'"),
    }),
    "Fişteki ürün satırları"
  ),
  total: S.num("Fiş toplamı (TL); okunamıyorsa 0"),
});

const MENU_SCHEMA = S.obj({
  readable: S.str("Fotoğraf okunabilir bir yemek menüsüyse 'evet', değilse 'hayır'"),
  picks: S.arr(
    S.obj({
      name: S.str("Menüde yazdığı haliyle yemeğin adı"),
      why: S.str("Neden uygun: kalan kalori/protein hedefine göre tek cümle"),
      tip: S.str("Sipariş ederken küçük bir değişiklik önerisi (örn. sosu ayrı, pilav yerine salata); yoksa boş string"),
      calories: S.num("Standart restoran porsiyonu tahmini kalori"),
      protein: S.num("Protein (g)"),
      carbs: S.num("Karbonhidrat (g)"),
      fat: S.num("Yağ (g)"),
    }),
    "Menüden en uygun en fazla 3 seçim, en iyisi önce"
  ),
  avoid: S.arr(
    S.obj({ name: S.str("Yemeğin adı"), why: S.str("Neden kaçınılmalı, tek cümle") }),
    "Hedefe en az uyan en fazla 3 yemek"
  ),
});

/** Restoran menüsü fotoğrafı: günün kalan hedefine göre en iyi seçimler. Görsel saklanmaz. */
const analyzeMenu: Handler = async (body, ctx) => {
  const image = parseImage(body.image);
  if (!image) return bad("Fotoğraf okunamadı. 6 MB'den küçük bir JPEG, PNG veya WEBP görsel yükleyin.");
  const t = ctx.today ?? {};
  const left = t.calorieGoal ? Math.max(0, t.calorieGoal - (t.caloriesEaten ?? 0)) : null;
  const prompt =
    `Bu bir restoran/kafe menüsünün fotoğrafı. Yalnızca menüde gerçekten yazan yemeklerden seç; menüde olmayan yemek uydurma.\n` +
    (left != null ? `Kullanıcının bugün kalan kalorisi yaklaşık ${left} kcal. ` : "") +
    `Kullanıcının amacı: ${text(body.fitnessGoal, "Dengeli yaşam", 60)}.\n` +
    `Proteini yüksek, kalan kaloriye sığan, kızartma ve ağır soslardan uzak seçimleri öne al. Değerler standart Türkiye restoran porsiyonu için tahmindir.\n` +
    `Menü değilse readable 'hayır' olsun ve listeler boş kalsın.` +
    contextBlock(ctx);
  const r = await withFallback(
    "menü analizi",
    () => generateJSON<any>({ system: system("Görevin: restoran menüsünden kullanıcının hedefine en uygun yemekleri seçmek."), prompt, schema: MENU_SCHEMA, image, temperature: 0.2 }),
    () => null
  );
  if (!r.isAI || !r.data) return ok({ isAI: false, error: "Menü şu an okunamadı. Biraz sonra tekrar dene." });
  if (!/^e/i.test(String(r.data.readable || ""))) return ok({ isAI: true, picks: [], avoid: [], error: "Fotoğrafta okunabilir bir menü bulunamadı. Menüyü düz ve yakından çek." });
  const picks = (Array.isArray(r.data.picks) ? r.data.picks : []).slice(0, 3).map((p: any) => ({
    name: text(p.name, "Yemek", 80),
    why: text(p.why, "", 200),
    tip: text(p.tip, "", 160),
    ...reconcileEstimate({
      calories: Math.min(3000, Math.max(0, Math.round(Number(p.calories) || 0))),
      protein: Math.min(300, Math.max(0, Math.round(Number(p.protein) || 0))),
      carbs: Math.min(400, Math.max(0, Math.round(Number(p.carbs) || 0))),
      fat: Math.min(250, Math.max(0, Math.round(Number(p.fat) || 0))),
    }),
  })).filter((p: any) => p.calories > 0);
  const avoid = (Array.isArray(r.data.avoid) ? r.data.avoid : []).slice(0, 3).map((a: any) => ({ name: text(a.name, "Yemek", 80), why: text(a.why, "", 200) }));
  return ok({ isAI: true, provider: r.provider, remaining: left, picks, avoid });
};

const EXPIRY_SCHEMA = S.obj({
  date: S.str("Son kullanma / tavsiye edilen tüketim tarihi YYYY-AA-GG; yoksa ya da okunamıyorsa boş string"),
});

/** Ambalaj fotoğrafından son kullanma tarihi (SKT / TETT). Yalnızca tarih döner. */
const readExpiry: Handler = async (body) => {
  const image = parseImage(body.image);
  if (!image) return bad("Fotoğraf okunamadı. 6 MB'den küçük bir JPEG, PNG veya WEBP görsel yükleyin.");
  const prompt =
    `Bu bir gıda ambalajının fotoğrafı. Üzerindeki son kullanma (SKT, S.K.T.) ya da tavsiye edilen tüketim (TETT) tarihini bul.\n` +
    `Üretim tarihini (ÜT, Ü.T.) ASLA yazma. Yalnızca ay ve yıl varsa ayın son gününü yaz. Gün/ay sırası Türkiye'deki gibidir (GG.AA.YYYY).\n` +
    `Tarih yoksa ya da emin değilsen boş string döndür; tahmin etme.`;
  const r = await withFallback(
    "SKT okuma",
    () => generateJSON<any>({ system: system("Görevin: ambalajdan son kullanma tarihini okumak."), prompt, schema: EXPIRY_SCHEMA, image, temperature: 0 }),
    () => null
  );
  const date = r.isAI && /^\d{4}-\d{2}-\d{2}$/.test(String(r.data?.date)) ? String(r.data.date) : "";
  return ok({ isAI: r.isAI, date });
};

/** Market fişi: ürünler, fiyatlar, market, tarih (Premium). Kişisel bilgiler okunmaz, görsel saklanmaz. */
const scanReceipt: Handler = async (body) => {
  const image = parseImage(body.image);
  if (!image) return bad("Fiş fotoğrafı okunamadı. 6 MB'den küçük bir JPEG, PNG veya WEBP görsel yükleyin.");
  const prompt =
    `Bu bir Türk market fişi. Yalnızca ürün satırlarını, fiyatlarını, market adını, tarihi ve toplamı çıkar.\n` +
    `Kart numarası, müşteri/sadakat numarası, kasiyer adı, adres, vergi numarası gibi bilgileri ASLA yazma.\n` +
    `İndirim satırlarını ilgili ürünün fiyatından düş; poşet, depozito ve indirim satırlarını ayrı ürün yapma.\n` +
    `Tartılı ürünlerde (örn. 0,850 KG) amount ve unit'i yaz. Fiş değilse items boş olsun.\n` +
    `KATALOG (anahtar: ad):\n${catalogForPrompt()}`;
  const r = await withFallback(
    "fiş okuma",
    () => generateJSON<any>({ system: system("Görevin: market fişlerinden ürün ve fiyat okumak."), prompt, schema: RECEIPT_SCHEMA, image, temperature: 0.1 }),
    () => null
  );
  if (!r.isAI || !r.data) return ok({ isAI: false, error: "Fiş şu an okunamadı. Daha net bir fotoğrafla tekrar dene." });
  const items = (Array.isArray(r.data.items) ? r.data.items : []).slice(0, 120).map((it: any) => {
    const food = it.key ? BY_KEY[String(it.key).trim()] : undefined;
    const amount = Number(it.amount) || 0;
    const unit = String(it.unit || "");
    const grams = amount > 0 ? toGrams(food, amount, unit || (food?.u.adet ? "adet" : "g")) ?? 0 : 0;
    return {
      name: text(it.name, "Ürün", 80),
      key: food ? food.k : "",
      grams: Math.round(grams > 0 && grams < 100_000 ? grams : 0),
      price: Math.max(0, Math.round((Number(it.price) || 0) * 100) / 100),
      food: /^e/i.test(String(it.food || "")) || !!food,
      p100: food?.p, kcal100: food?.kcal,
    };
  }).filter((i: any) => i.price > 0);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(r.data.date)) ? String(r.data.date) : "";
  return ok({
    receipt: { store: text(r.data.store, "", 60), date, total: Math.max(0, Number(r.data.total) || 0), items },
    isAI: true, provider: r.provider,
  });
};

const LABEL_SCHEMA = S.obj({
  readable: S.str("Fotoğrafta okunabilir bir besin değerleri tablosu varsa 'evet', yoksa 'hayır'"),
  name: S.str("Ambalajda okunuyorsa ürünün adı ve markası; yoksa boş string"),
  basis: S.str("Değerlerin okunduğu sütun: '100g', '100ml' ya da 'porsiyon'"),
  servingSize: S.num("Bir porsiyonun ağırlığı (g veya ml); yazmıyorsa 0"),
  kcal: S.num("Enerji (kcal); yalnızca kJ yazıyorsa -1"),
  kj: S.num("Enerji (kJ); yazmıyorsa -1"),
  protein: S.num("Protein (g)"),
  carbs: S.num("Karbonhidrat (g)"),
  fat: S.num("Yağ (g)"),
  fiber: S.num("Lif (g); tabloda yoksa -1"),
  sugar: S.num("Şekerler (g); tabloda yoksa -1"),
  satFat: S.num("Doymuş yağ (g); tabloda yoksa -1"),
  salt: S.num("Tuz (g); yalnızca sodyum yazıyorsa sodyum (g) × 2,5; tabloda yoksa -1"),
});

/**
 * Ambalajın arkasındaki besin tablosu (barkod veritabanında olmayan ürünler için). Yalnızca tabloda yazan
 * sayılar okunur; değerler 100 g/ml'ye çevrilir ve tutarsız okuma reddedilir. Görsel saklanmaz.
 */
const readNutritionLabel: Handler = async (body) => {
  const image = parseImage(body.image);
  if (!image) return bad("Fotoğraf okunamadı. 6 MB'den küçük bir JPEG, PNG veya WEBP görsel yükleyin.");
  const prompt =
    `Bu bir gıda ambalajının besin değerleri tablosunun fotoğrafı. Tablodaki sayıları AYNEN oku; tahmin etme, hesaplama yapma.\n` +
    `Tabloda hem '100 g/100 ml' hem 'porsiyon' sütunu varsa 100 g/100 ml sütununu oku (basis '100g' ya da '100ml'). ` +
    `Yalnızca porsiyon sütunu varsa basis 'porsiyon' olsun ve porsiyon ağırlığını servingSize'a yaz.\n` +
    `Enerji satırında kcal ve kJ ayrı yazar; kcal'i kcal alanına, kJ'yi kj alanına yaz. "Karbonhidrat" satırını oku, "şekerler" satırını değil.\n` +
    `Okunamayan ya da tabloda olmayan alanlara -1 yaz. Fotoğrafta besin tablosu yoksa readable 'hayır' olsun.`;
  const r = await withFallback(
    "etiket okuma",
    () => generateJSON<any>({ system: system("Görevin: gıda ambalajındaki besin değerleri tablosunu okumak."), prompt, schema: LABEL_SCHEMA, image, temperature: 0 }),
    () => null
  );
  if (!r.isAI || !r.data) return ok({ isAI: false, error: "Etiket şu an okunamadı. Biraz sonra tekrar dene ya da değerleri elle gir." });
  const label = normalizeLabel(r.data);
  if (!label) return ok({ isAI: true, error: "Besin tablosu net okunamadı. Tabloyu düz, yakından ve parlamadan çek ya da değerleri elle gir." });
  return ok({ isAI: true, provider: r.provider, label });
};

const IMPORT_SCHEMA = S.obj({
  found: S.str("Metinde bir yemek tarifi ve malzeme listesi varsa 'evet', yoksa 'hayır'"),
  name: S.str("Tarifin adı"),
  servings: S.int("Kaç porsiyon/kişilik; yazmıyorsa 0"),
  items: S.arr(
    S.obj({
      line: S.str("Malzeme satırı, tarifteki gibi (örn. '2 su bardağı kırmızı mercimek')"),
      key: S.str("KATALOG'daki en uygun anahtar; karşılığı yoksa boş string"),
      amount: S.num("Satırdaki miktar; yoksa 0"),
      unit: S.str("Birim: g, ml, adet, dilim, yemek kaşığı, tatlı kaşığı, çay kaşığı, su bardağı, çay bardağı, kase, avuç, fincan, tutam"),
      grams: S.num("Toplam ağırlık tahmini (gram); 'tuz, karabiber' gibi miktarsız satırlarda 0"),
    }),
    "Tarifin malzemeleri, en fazla 40"
  ),
});

/**
 * Linkten tarif: tarif sitelerinin yayımladığı schema.org/Recipe verisi ya da sayfa metni okunur,
 * yapay zekâ yalnızca malzeme satırlarını besin tablosundaki karşılıklarıyla eşler. Kalori ve makrolar
 * uygulamada USDA tablosundan hesaplanır; tabloda olmayan malzemeler ayrıca listelenir (uydurma değer yok).
 */
const importRecipe: Handler = async (body) => {
  const url = text(body.url, "", 500);
  if (!url) return bad("Bir tarif bağlantısı yapıştır.");
  let page: { html: string; host: string };
  try {
    page = await fetchRecipePage(url);
  } catch (e: any) {
    return bad(e instanceof ImportError ? e.message : "Sayfa açılamadı. Bağlantıyı kontrol et.");
  }
  const ld = extractRecipeLd(page.html);
  const source = ld
    ? `Tarif: ${ld.name || "(adsız)"}\nPorsiyon: ${ld.servings ?? "belirtilmemiş"}\nMalzemeler:\n${ld.ingredients.map((l) => `- ${l}`).join("\n")}`
    : htmlToText(page.html);
  const prompt =
    (ld
      ? `Aşağıda bir yemek tarifinin malzeme listesi var. Her satırı ayrı bir item yap.\n`
      : `Aşağıda bir web sayfasının metni var. Sayfada bir yemek tarifi varsa adını, porsiyon sayısını ve malzeme listesini çıkar; ` +
        `yorumları, menüleri ve reklamları yok say. Tarif yoksa found 'hayır' olsun ve items boş kalsın.\n`) +
    `Her malzeme için KATALOG'daki en uygun anahtarı seç (çiğ malzeme; "pişmiş" değil). Miktarı satırdaki gibi amount + unit olarak yaz, ` +
    `grams alanına toplam gram tahminini yaz. Malzeme uydurma, yalnızca metinde yazanları ekle.\n` +
    `KATALOG (anahtar: ad):\n${catalogForPrompt()}\n\n"""${source}"""`;
  const r = await withFallback(
    "tarif aktarma",
    () => generateJSON<any>({ system: system("Görevin: tarif malzemelerini besin tablosundaki karşılıklarıyla eşlemek."), prompt, schema: IMPORT_SCHEMA, temperature: 0.1, timeoutMs: 45_000 }),
    () => null
  );
  if (!r.isAI || !r.data) return ok({ isAI: false, error: "Tarif şu an aktarılamadı. Biraz sonra tekrar dene." });
  if (!ld && !/^e/i.test(String(r.data.found || ""))) {
    return ok({ isAI: true, error: "Bu sayfada bir tarif bulunamadı. Malzeme listesi olan bir tarif sayfasının bağlantısını dene." });
  }
  const items: { key: string; grams: number; line: string }[] = [];
  const unmatched: string[] = [];
  for (const it of (Array.isArray(r.data.items) ? r.data.items : []).slice(0, 40)) {
    const line = text(it?.line, "", 160);
    let food = it?.key ? BY_KEY[String(it.key).trim()] : undefined;
    let grams = food ? toGrams(food, Number(it.amount) || 0, String(it.unit || "")) ?? (Number(it.grams) > 0 ? Number(it.grams) : null) : null;
    if (!food || grams == null) {
      const m = matchLine(line, parseWithCatalog, food?.k) ?? matchLine(line, parseWithCatalogEn, food?.k);
      if (m) { food = BY_KEY[m.key]; grams = m.grams; }
    }
    if (food && grams != null && grams > 0 && grams <= 5000) {
      const prev = items.find((x) => x.key === food.k);
      if (prev) prev.grams = Math.min(5000, prev.grams + Math.round(grams));
      else items.push({ key: food.k, grams: Math.round(grams), line });
    } else if (line) unmatched.push(line);
  }
  if (!items.length) return ok({ isAI: true, error: "Tarifin malzemeleri besin tablosunda bulunamadı. Malzemeleri elle ekleyebilirsin." });
  return ok({
    isAI: true,
    provider: r.provider,
    recipe: {
      name: (ld?.name || text(r.data.name, "", 80)).slice(0, 80),
      servings: ld?.servings ?? parseYield(r.data.servings) ?? 2,
      source: page.host,
      items,
      unmatched: unmatched.slice(0, 20),
    },
  });
};

const BUDGET_SCHEMA = S.obj({
  items: S.arr(
    S.obj({
      name: S.str("Ürün ve miktarı, örn. '2 kg tavuk göğsü'"),
      price: S.num("Tahmini tutar (TL)"),
      store: S.str("Fiyat kayıtlarından geldiyse market adı; yoksa boş string"),
      fromRecords: S.str("Fiyat kullanıcının kayıtlarından geldiyse 'evet', tahminse 'hayır'"),
    })
  ),
  total: S.num("Toplam (TL)"),
  calories: S.int("Listenin toplam kalorisi (yaklaşık)"),
  protein: S.int("Listenin toplam proteini (g, yaklaşık)"),
  notes: S.str("Bütçeyi verimli kullanma ipuçları, 1-2 cümle"),
});

/** Bütçeye göre hedefe uygun alışveriş listesi (Premium). Kayıtlı fiyat yoksa tutarlar "tahmini" işaretlenir. */
const budgetList: Handler = async (body, ctx) => {
  const budget = Math.round(Number(body.budget) || 0);
  if (budget < 50 || budget > 50_000) return bad("Bütçe 50 ile 50.000 TL arasında olmalı.");
  const days = Math.min(31, Math.max(1, Math.round(Number(body.days) || 7)));
  const prices = (Array.isArray(body.prices) ? body.prices : []).slice(0, 150).map((p: any) => ({
    name: text(p?.name, "", 60), store: text(p?.store, "", 30), price: Number(p?.price) || 0, grams: Number(p?.grams) || 0,
  })).filter((p: any) => p.name && p.price > 0);
  const t = computeTargets(ctx.profile ?? {});
  const prompt =
    `${budget} TL bütçeyle ${days} günlük, hedefe uygun bir market alışveriş listesi hazırla.\n` +
    (t ? `Günlük hedef ≈ ${t.calories} kcal, ${t.protein} g protein; toplamda ${days} gün yetecek miktarlar.\n` : "") +
    `Öncelik: TL başına protein ve besin değeri yüksek, temel gıdalar (bakliyat, yumurta, yoğurt, tavuk, yulaf, sebze, meyve).\n` +
    (prices.length
      ? `Kullanıcının fişlerinden bilinen fiyatlar (market, tutar, paket gramı):\n${prices.map((p: any) => `- ${p.name} | ${p.store} | ${p.price} TL | ${p.grams || "?"} g`).join("\n")}\n` +
        `Bu ürünlerde bu fiyatları ve en ucuz marketi kullan (fromRecords: evet). Diğerlerinde güncel Türkiye fiyatını tahmin et (fromRecords: hayır).\n`
      : `Kayıtlı fiyat yok: tüm tutarlar güncel Türkiye market fiyatı tahminidir (fromRecords: hayır).\n`) +
    `Toplam bütçeyi aşma. Koçun hatırladıklarındaki alerji ve sevmediği yiyeceklere uy.` +
    contextBlock(ctx);
  const r = await withFallback(
    "bütçe listesi",
    () => generateJSON<any>({ system: system("Görevin: sınırlı bütçeyle besleyici alışveriş listesi hazırlamak."), prompt, schema: BUDGET_SCHEMA, temperature: 0.4, timeoutMs: 45_000 }),
    () => null
  );
  if (!r.isAI || !r.data) return ok({ isAI: false, error: "Bütçe listesi şu an hazırlanamadı. Biraz sonra tekrar dene." });
  // "Kayıttan" denilen fiyat gerçekten kayıtlarda yoksa tahmini say (uydurma fiyatı kayıt gibi gösterme)
  const lowerTr = (s: string) => s.toLocaleLowerCase("tr-TR");
  const known = prices.map((p: any) => lowerTr(p.name));
  const items = (Array.isArray(r.data.items) ? r.data.items : []).slice(0, 40).map((i: any) => {
    const name = text(i.name, "Ürün", 80);
    const n = lowerTr(name);
    const fromRecords = /^e/i.test(String(i.fromRecords || "")) && known.some((k: string) => k && (n.includes(k) || k.includes(n)));
    return { name, price: Math.max(0, Math.round(Number(i.price) || 0)), store: fromRecords ? text(i.store, "", 30) : "", estimated: !fromRecords };
  });
  const total = items.reduce((s: number, i: any) => s + i.price, 0);
  return ok({
    list: { items, total, budget, days, calories: Math.max(0, Number(r.data.calories) || 0), protein: Math.max(0, Number(r.data.protein) || 0), notes: text(r.data.notes, "", 300) },
    isAI: true, provider: r.provider,
  });
};

const ACTIONS: Record<string, Handler> = {
  "analyze-shopping-list": analyzeShoppingList,
  "pantry-menu": pantryMenu,
  "scan-receipt": scanReceipt,
  "read-expiry": readExpiry,
  "read-nutrition-label": readNutritionLabel,
  "import-recipe": importRecipe,
  "analyze-menu": analyzeMenu,
  "budget-list": budgetList,
  "generate-recipe": generateRecipe,
  "generate-workout": generateWorkout,
  "analyze-meal-photo": analyzeMealPhoto,
  "parse-food-text": parseFoodText,
  "generate-fitness-plan": generateFitnessPlan,
  "generate-recipe-image": generateRecipeImage,
  "generate-health-report": generateHealthReport,
  "voice-coach": voiceCoach,
  "generate-weekly-plan": generateWeeklyPlan,
  "analyze-trends": analyzeTrends,
};

export async function runAction(action: string, body: unknown): Promise<ActionResult> {
  // Yalnızca tanımlı işlemler (prototipten gelen "constructor", "__proto__" vb. reddedilir)
  const handler = typeof action === "string" && Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : undefined;
  if (!handler) return { status: 404, body: { error: "Bilinmeyen işlem" } };
  const safeBody = body && typeof body === "object" ? (body as Record<string, any>) : {};
  try {
    return await handler(safeBody, sanitizeContext(safeBody.context));
  } catch (err: any) {
    console.error(`[ai] ${action} beklenmeyen hata:`, err);
    return { status: 500, body: { error: "Sunucu hatası" } };
  }
}
