// Tüm yapay zekâ uç noktalarının tek kaynağı. server.ts (yerel) ve api/gemini/[action].ts (Vercel)
// yalnızca runAction'ı çağırır.
import { generateJSON, generateImage, NoProviderError, S, type ChatTurn, type ImageInput } from "./providers.js";
import { contextBlock, sanitizeContext, computeTargets, type UserContext } from "./context.js";
import {
  FALLBACK_RECIPES,
  FALLBACK_WORKOUTS,
  FALLBACK_PHOTO_RECIPE,
  FALLBACK_MEAL_ANALYSIS,
  FALLBACK_FITNESS_PLAN,
  OFFLINE_COACH_REPLY,
  offlineParseFood,
  pickStockImage,
} from "./fallbacks.js";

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
  "Kurallar: Daima Türkçe yanıt ver. Kullanıcı bağlamı verilmişse yanıtı MUTLAKA bu verilere göre kişiselleştir " +
  "(hesaplanmış kalori/makro hedeflerini esas al, bugün yenilenleri ve akıllı saat aktivitesini hesaba kat). " +
  "Tıbbi teşhis koyma; ciddi semptomlar, kronik hastalık, hamilelik veya yeme bozukluğu işaretlerinde bir sağlık profesyoneline yönlendir. " +
  "Günlük 1200 kcal'nin altında diyet önerme. Yalnızca istenen JSON şemasına uyan çıktı üret.";

const system = (role: string) => `${PERSONA}\n${role}\n${RULES}`;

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
  name: S.str("Hareketin Türkçe adı"),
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
      calories: S.int("kcal"),
      protein: S.int("g"),
      carbs: S.int("g"),
      fat: S.int("g"),
    })
  ),
});

const REPORT_SCHEMA = S.obj({
  overallScore: S.int("1-100 genel skor"),
  metabolismScore: S.int("1-100 beslenme/metabolizma skoru"),
  sleepScore: S.int("1-100 uyku skoru"),
  activityScore: S.int("1-100 aktivite skoru"),
  summaryText: S.str("Verilere dayanan kısa özet"),
  strengths: S.arr(S.str(), "Verilerde görülen 3 güçlü yön"),
  weaknesses: S.arr(S.str(), "Verilerde görülen 2 gelişim alanı"),
  recommendations: S.arr(S.str(), "3 uygulanabilir, kişiye özel tavsiye"),
});

const COACH_SCHEMA = S.obj({ reply: S.str("Koçun kısa yanıtı (en fazla 3 cümle)") });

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
    () => {
      if (image) return FALLBACK_PHOTO_RECIPE;
      const lower = ingredients.toLocaleLowerCase("tr-TR");
      if (lower.includes("yulaf")) return FALLBACK_RECIPES[1];
      if (lower.includes("makarna") || lower.includes("yoğurt")) return FALLBACK_RECIPES[2];
      if (ingredients) return ingredientFallbackRecipe(ingredients);
      return FALLBACK_RECIPES[0];
    }
  );
  return ok({ recipe: r.data, isAI: r.isAI, provider: r.provider, error: r.error });
};

const generateWorkout: Handler = async (body, ctx) => {
  const region = text(body.targetRegion, "Tüm Vücut", 60);
  const prompt =
    `Evde veya salonda yapılabilecek bir antrenman oluştur.\n` +
    `Hedef bölge: ${region}\nSüre: ${Number(body.duration) || 20} dakika\nZorluk: ${text(body.difficulty, "Orta", 30)}\n` +
    `Bugünkü aktiviteyi (adım, yapılan egzersiz) dikkate alarak hacmi ayarla.` +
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
  return ok({ workout: r.data, isAI: r.isAI, provider: r.provider, error: r.error });
};

const analyzeMealPhoto: Handler = async (body, ctx) => {
  const image = parseImage(body.image);
  if (!image) return bad("Fotoğraf okunamadı. Lütfen 6 MB'den küçük bir JPEG, PNG veya WEBP görsel yükleyin.");

  const prompt =
    `Bu yemek fotoğrafını analiz et. Sadece fotoğrafta gerçekten görünen besinleri tanımla; porsiyonu tabak/çatal boyutuna göre tahmin et.\n` +
    `Kullanıcının amacı: ${text(body.fitnessGoal, "Dengeli yaşam", 60)}.\n` +
    `Önerilerde bu öğünden sonra günlük hedefe kalan kalori/protein miktarını belirt.` +
    contextBlock(ctx);

  const r = await withFallback(
    "fotoğraf analizi",
    () => generateJSON({ system: system("Görevin: yemek fotoğraflarından porsiyon ve makro tahmini yapmak."), prompt, schema: MEAL_ANALYSIS_SCHEMA, image, temperature: 0.2 }),
    () => FALLBACK_MEAL_ANALYSIS
  );
  return ok({ analysis: r.data, isAI: r.isAI, provider: r.provider, error: r.error });
};

const parseFoodText: Handler = async (body) => {
  const input = text(body.text, "", 1000);
  if (!input) return bad("İçerik boş olamaz.");

  const prompt =
    `Aşağıdaki metindeki tüm yiyecekleri ve malzemeleri miktarlarıyla çıkar; her biri için kalori ve makroları hesapla.\n` +
    `Kurallar:\n` +
    `- Metin tek bir yemeğin/tarifin malzemelerini anlatıyorsa (örn. "muzlu pankek yaptım, içinde 3 yumurta...") mealName'e yemeğin adını yaz ve foods'a her malzemeyi ayrı satır olarak koy.\n` +
    `- SADECE metinde miktarıyla birlikte açıkça sayılan malzemeleri ekle. Yemeğin adında geçen ama malzeme listesinde olmayan bir şeyi (örn. "muzlu" denip muz sayılmadıysa muz) EKLEME, uydurma; bunu assumptions'ta belirt.\n` +
    `- Kişi yemeğin bir kısmını yediğini söylüyorsa (örn. "yarısını yedim") tüm malzemeleri o oranla ölçekle ve bunu assumptions'ta belirt.\n` +
    `- Su, sade çay, sade kahve gibi kalorisizleri 0 kcal olarak yaz.\n` +
    `- "ölçek/scoop" gibi markaya göre değişen birimlerde yaygın değeri kullan (protein tozu 1 ölçek ≈ 30 g, cream of rice 1 ölçek ≈ 25 g) ve assumptions'ta belirt.\n` +
    `- Türk mutfağı standart porsiyonları: 1 dilim ekmek ≈ 25-30 g, 1 su bardağı ≈ 200 ml, 1 çay bardağı ≈ 100 ml, 1 yemek kaşığı ≈ 15 g.\n` +
    `- Malzeme adlarını miktarıyla yaz (örn. "3 adet yumurta", "2.5 ölçek (≈62 g) cream of rice").\n` +
    `Metin: """${input}"""`;

  const r = await withFallback(
    "metin ayrıştırma",
    () =>
      generateJSON<{ foods: any[]; mealName?: string; assumptions?: string }>({
        system: system("Görevin: doğal dildeki öğünleri ve tarifleri besin değerlerine çevirmek."),
        prompt,
        schema: FOODS_SCHEMA,
        temperature: 0.1,
      }),
    () => ({ foods: offlineParseFood(input), mealName: "", assumptions: "" })
  );
  const time = nowTime();
  const foods = (r.data.foods ?? []).map((f: any, i: number) => ({ ...f, id: f.id ?? `ai-${Date.now()}-${i}`, time: f.time ?? time }));
  return ok({
    foods,
    mealName: (r.data.mealName ?? "").trim(),
    assumptions: (r.data.assumptions ?? "").trim(),
    isAI: r.isAI,
    provider: r.provider,
    error: r.error,
  });
};

const generateFitnessPlan: Handler = async (body, ctx) => {
  const level = text(body.level, "Başlangıç", 30);
  const goal = text(body.goal, "Zindelik", 60);
  const equipment = text(body.equipment, "Ekipmansız", 60);
  const prompt =
    `Seviye: ${level}. Hedef: ${goal}. Ekipman: ${equipment}.\n` +
    `Buna uygun, bir günlük profesyonel antrenman oluştur. Her hareket için set/tekrar ve sakatlanmadan yapmak için form ipuçları ver. ` +
    `Yakılan kaloriyi kullanıcının kilosuna göre hesapla.` +
    contextBlock(ctx);

  const r = await withFallback(
    "fitness planı",
    () => generateJSON({ system: system("Görevin: kişiye özel günlük antrenman planı hazırlamak."), prompt, schema: WORKOUT_SCHEMA }),
    () => FALLBACK_FITNESS_PLAN(level, goal, equipment)
  );
  return ok({ workout: r.data, isAI: r.isAI, provider: r.provider, error: r.error });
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

/** AI yokken kullanıcının yazdığı malzemelerden basit bir tarif kurar. */
function ingredientFallbackRecipe(ingredients: string) {
  const items = ingredients.split(",").map((i) => i.trim()).filter(Boolean).slice(0, 10);
  return {
    recipeName: `${items[0] ? items[0].charAt(0).toLocaleUpperCase("tr-TR") + items[0].slice(1) : "Pratik"} ve Sebzeli Sağlıklı Tabak`,
    prepTime: "20 dk",
    calories: 340, protein: 24, carbs: 32, fat: 10,
    ingredients: [...items.map((i) => `Dilediğiniz miktarda ${i}`), "1 tatlı kaşığı zeytinyağı", "Kekik, tuz ve karabiber"],
    steps: [
      "Malzemeleri yıkayıp küp şeklinde doğrayın.",
      "Hafif ısıtılmış zeytinyağında, pişme süresi uzun olandan başlayarak soteleyin.",
      "Baharatları ekleyip sıcak servis edin.",
    ],
    tips: "Yapay zekâ çevrimdışı: değerler ortalama tahmindir. Tabağa avuç içi kadar protein eklemeyi unutmayın.",
  };
}

/** Gerçek verilerden kural tabanlı rapor (AI yokken uydurma skorlar göstermemek için). */
function ruleBasedReport(body: any, ctx: UserContext) {
  const foodLogs: any[] = Array.isArray(body.foodLogs) ? body.foodLogs : [];
  const exerciseLogs: any[] = Array.isArray(body.exerciseLogs) ? body.exerciseLogs : [];
  const targets = computeTargets(ctx.profile);
  const eaten = foodLogs.reduce((a, f) => a + (Number(f.calories) || 0), 0);
  const protein = foodLogs.reduce((a, f) => a + (Number(f.protein) || 0), 0);
  const waterRatio = Number(body.waterLimit) > 0 ? Number(body.waterConsumed || 0) / Number(body.waterLimit) : 0;
  const steps = ctx.today?.steps ?? ctx.wearable?.steps ?? 0;
  const exMin = exerciseLogs.reduce((a, e) => a + (Number(e.duration) || 0), 0);

  const clamp = (n: number) => Math.max(1, Math.min(100, Math.round(n)));
  const calGoal = targets?.calories ?? ctx.today?.calorieGoal ?? 2000;
  const calDev = eaten ? Math.abs(eaten - calGoal) / calGoal : 1;
  const metabolismScore = clamp(100 - calDev * 100 + (targets && protein >= targets.protein * 0.8 ? 10 : 0));
  const activityScore = clamp((steps / 10000) * 70 + Math.min(exMin, 45) / 45 * 30);
  // Uyku: son 7 kaydın ortalama süresi (8 saate yakınlık) ve kalitesi (1-5)
  const sleepLogs: any[] = Array.isArray(body.sleepLogs) ? body.sleepLogs.slice(-7) : [];
  const avgSleep = sleepLogs.length ? sleepLogs.reduce((a, s) => a + (Number(s.duration) || 0), 0) / sleepLogs.length : 0;
  const avgQuality = sleepLogs.length ? sleepLogs.reduce((a, s) => a + (Number(s.quality) || 3), 0) / sleepLogs.length : 0;
  const sleepScore = sleepLogs.length
    ? clamp(((100 - Math.min(Math.abs(avgSleep - 8), 4) * 20) + avgQuality * 20) / 2)
    : 50;
  const overallScore = clamp((metabolismScore + activityScore + sleepScore + waterRatio * 100) / 4);

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  if (waterRatio >= 0.8) strengths.push("Su hedefinin büyük kısmına ulaşılmış."); else weaknesses.push("Su tüketimi hedefin altında.");
  if (steps >= 8000) strengths.push(`Günlük ${steps} adım ile aktivite iyi.`); else weaknesses.push("Günlük adım sayısı 8.000'in altında.");
  if (targets && protein >= targets.protein * 0.8) strengths.push("Protein alımı hedefe yakın."); else if (targets) weaknesses.push(`Protein hedefi (${targets.protein} g) karşılanmamış.`);
  if (exMin > 0) strengths.push(`${exMin} dk egzersiz kaydedilmiş.`);
  if (!sleepLogs.length) weaknesses.push("Uyku kaydı yok; uyku skoru hesaplanamadı.");
  else if (avgSleep >= 7) strengths.push(`Ortalama ${avgSleep.toFixed(1)} saat uyku iyi seviyede.`);
  else weaknesses.push(`Ortalama uyku ${avgSleep.toFixed(1)} saat; 7-9 saat hedefle.`);

  return {
    overallScore, metabolismScore, sleepScore, activityScore,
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
  const compact = (v: unknown, n: number) => JSON.stringify(Array.isArray(v) ? v.slice(-n) : []).slice(0, 4000);
  const prompt =
    `Aşağıdaki verilere göre kişisel bir sağlık karnesi oluştur. Skorları (1-100) YALNIZCA verilere dayanarak hesapla; ` +
    `veri olmayan alan için orta bir skor ver ve bunu özet metninde belirt.\n` +
    `Mevcut ağırlık: ${Number(body.currentWeight) || "bilinmiyor"} kg\n` +
    `Wellness puanı: ${Number(body.wellnessPoints) || 0}\n` +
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
  return ok({ report: r.data, isAI: r.isAI, provider: r.provider, error: r.error });
};

const voiceCoach: Handler = async (body, ctx) => {
  const message = text(body.message, "", 1000);
  if (!message) return bad("Mesaj boş olamaz.");

  const r = await withFallback(
    "koç",
    () =>
      generateJSON<{ reply: string }>({
        system:
          system("Görevin: kullanıcıyla sohbet eden kişisel koç olmak. Yanıtın sesli okunacak; en fazla 2-3 kısa cümle kur, madde işareti kullanma.") +
          contextBlock(ctx),
        prompt: message,
        history: sanitizeHistory(body.history),
        schema: COACH_SCHEMA,
        temperature: 0.8,
      }),
    () => ({ reply: OFFLINE_COACH_REPLY })
  );
  return ok({ reply: r.data.reply || OFFLINE_COACH_REPLY, isAI: r.isAI, provider: r.provider, error: r.error });
};

const ACTIONS: Record<string, Handler> = {
  "generate-recipe": generateRecipe,
  "generate-workout": generateWorkout,
  "analyze-meal-photo": analyzeMealPhoto,
  "parse-food-text": parseFoodText,
  "generate-fitness-plan": generateFitnessPlan,
  "generate-recipe-image": generateRecipeImage,
  "generate-health-report": generateHealthReport,
  "voice-coach": voiceCoach,
};

export async function runAction(action: string, body: unknown): Promise<ActionResult> {
  const handler = ACTIONS[action];
  if (!handler) return { status: 404, body: { error: `Bilinmeyen işlem: ${action}` } };
  const safeBody = body && typeof body === "object" ? (body as Record<string, any>) : {};
  try {
    return await handler(safeBody, sanitizeContext(safeBody.context));
  } catch (err: any) {
    console.error(`[ai] ${action} beklenmeyen hata:`, err);
    return { status: 500, body: { error: "Sunucu hatası" } };
  }
}
