// Besin değeri hesaplama: yapay zekâ "ne yenmiş, ne kadar" bilgisini çıkarır, değerler buradan gelir.
// Kaynak tablo: USDA FoodData Central (bkz. catalog.ts). Tabloda olmayan yiyecekler "tahmini" işaretlenir.
import { CATALOG, type CatalogFood, type Micros, type MicroKey } from "./catalog.js";

export type { CatalogFood };
export type FoodSource = "usda" | "recipe" | "ai";

export const BY_KEY: Record<string, CatalogFood> = Object.fromEntries(CATALOG.map((f) => [f.k, f]));

const lower = (s: string) => s.toLocaleLowerCase("tr-TR");

// Birim eş anlamlıları → standart ad
const UNIT_ALIASES: Record<string, string> = {
  g: "g", gr: "g", gram: "g", grams: "g",
  kg: "kg", kilo: "kg", kilogram: "kg",
  ml: "ml", mililitre: "ml", cl: "cl", lt: "l", l: "l", litre: "l",
  adet: "adet", tane: "tane", parça: "adet", piece: "adet",
  dilim: "dilim", "ince dilim": "dilim", "kalın dilim": "dilim",
  "yemek kaşığı": "yemek kaşığı", yk: "yemek kaşığı", "y.k.": "yemek kaşığı", "kaşık": "yemek kaşığı", tbsp: "yemek kaşığı", tablespoon: "yemek kaşığı", tablespoons: "yemek kaşığı",
  "tatlı kaşığı": "tatlı kaşığı", tk: "tatlı kaşığı",
  "çay kaşığı": "çay kaşığı", ck: "çay kaşığı", tsp: "çay kaşığı", teaspoon: "çay kaşığı", teaspoons: "çay kaşığı",
  "su bardağı": "su bardağı", sb: "su bardağı", bardak: "bardak", "bardağı": "bardak", cup: "su bardağı", cups: "su bardağı",
  "çay bardağı": "çay bardağı",
  kase: "kase", "kâse": "kase", "çorba kasesi": "kase",
  porsiyon: "porsiyon", tabak: "tabak", avuç: "avuç", fincan: "fincan", kupa: "kupa", kepçe: "kepçe",
  ölçek: "ölçek", scoop: "ölçek", kutu: "kutu", paket: "paket", şişe: "şişe", kadeh: "kadeh",
  yarım: "yarım", çeyrek: "çeyrek", top: "top", külah: "külah", kare: "kare", küp: "küp",
  salkım: "salkım", demet: "demet", yaprak: "yaprak", diş: "diş", tava: "tava",
};

// Ev ölçüsünün hacmi (ml); yiyeceğe özel gram yoksa yoğunlukla çevrilir
const UNIT_ML: Record<string, number> = {
  "su bardağı": 200, bardak: 200, "çay bardağı": 100, "yemek kaşığı": 15, "tatlı kaşığı": 7.5,
  "çay kaşığı": 2.5, fincan: 65, kupa: 240, kepçe: 125, kase: 250, kadeh: 150,
};

export function normalizeUnit(unit: string | undefined | null): string {
  const u = lower((unit || "").trim()).replace(/\s+/g, " ").replace(/\.$/, "");
  return UNIT_ALIASES[u] ?? u;
}

/** Miktar + birimi grama çevirir. Bilinmeyen birimde null döner. */
export function toGrams(food: CatalogFood | undefined, amount: number, unitRaw: string): number | null {
  if (!(amount > 0)) return null;
  const unit = normalizeUnit(unitRaw);
  const d = food?.d ?? 1;
  if (unit === "g") return amount;
  if (unit === "kg") return amount * 1000;
  if (unit === "ml") return amount * d;
  if (unit === "cl") return amount * 10 * d;
  if (unit === "l") return amount * 1000 * d;
  if (food) {
    const u = food.u;
    if (u[unit] != null) return amount * u[unit];
    if (unit === "tane" && u.adet != null) return amount * u.adet;
    if (unit === "adet" && u.tane != null) return amount * u.tane;
    if (unit === "bardak" && u["su bardağı"] != null) return amount * u["su bardağı"];
    if (unit === "tabak" && u.porsiyon != null) return amount * u.porsiyon * 1.3;
    if (unit === "yarım" && u.adet != null) return amount * u.adet * 0.5;
    if (unit === "çeyrek" && u.adet != null) return amount * u.adet * 0.25;
  }
  if (UNIT_ML[unit] != null) return amount * UNIT_ML[unit] * d;
  return null;
}

export interface Macros { calories: number; protein: number; carbs: number; fat: number }

export function macrosFor(food: CatalogFood, grams: number): Macros {
  const s = grams / 100;
  return {
    calories: Math.round(food.kcal * s),
    protein: Math.round(food.p * s),
    carbs: Math.round(food.c * s),
    fat: Math.round(food.f * s),
  };
}

/** Porsiyonun mikro besinleri (yalnızca katalogda değeri bilinenler). mg tam sayı, g/µg 1 basamak. */
export function microsFor(food: CatalogFood, grams: number): Micros | undefined {
  if (!food.m || !(grams > 0)) return undefined;
  const out: Micros = {};
  for (const [k, v] of Object.entries(food.m) as [MicroKey, number][]) {
    const x = (v * grams) / 100;
    out[k] = k === "sodium" || k === "potassium" || k === "calcium" || k === "vitC" ? Math.round(x) : Math.round(x * 10) / 10;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Yapay zekâ tahmininde kalori makrolarla çelişiyorsa (4/4/9 kuralı) makrolardan hesapla. */
export function reconcileEstimate(m: Macros): Macros {
  const fromMacros = 4 * m.protein + 4 * m.carbs + 9 * m.fat;
  if (fromMacros > 0 && Math.abs(m.calories - fromMacros) > Math.max(30, fromMacros * 0.25)) {
    return { ...m, calories: Math.round(fromMacros) };
  }
  return m;
}

/** Yapay zekâya verilecek kısa katalog listesi: "anahtar: Ad" */
export function catalogForPrompt(): string {
  return CATALOG.map((f) => `${f.k}: ${f.n}`).join("\n");
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toString().replace(".", ",");
export function sourceLabel(food: CatalogFood): string {
  return food.src === "recipe" ? "USDA malzemeleriyle standart tarif" : `USDA FoodData Central #${food.id}`;
}

// ─── Yapay zekâ olmadan: tablodan ayrıştırma ─────────────────────
const NUM_WORDS: Record<string, number> = {
  yarım: 0.5, çeyrek: 0.25, bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10,
  "bir buçuk": 1.5, "iki buçuk": 2.5, birkaç: 3,
};

// Eş anlamlıları uzundan kısaya: "haşlanmış yumurta" "yumurta"dan önce denenir
const ALIASES: [string, CatalogFood][] = CATALOG.flatMap((f) => [f.n, ...f.a].map((a) => [lower(a), f] as [string, CatalogFood]))
  .sort((x, y) => y[0].length - x[0].length);
const UNIT_WORDS = Object.keys(UNIT_ALIASES).sort((a, b) => b.length - a.length);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const UNIT_RE = new RegExp(`^(${UNIT_WORDS.map(esc).join("|")})(?=\\s|$|[^a-zçğıöşü])`, "u");

// Türkçe ekleri tolere et: "yumurtayı", "zeytinler" (en fazla 4 harf ek)
const ALIAS_RES: [RegExp, CatalogFood, number][] = ALIASES.map(([alias, food]) => [
  new RegExp(`(^|[^a-zçğıöşüâî])${esc(alias)}(?=[a-zçğıöşüâî]{0,4}(?:[^a-zçğıöşüâî]|$))`, "gu"), food, alias.length,
]);

/** Türkçede asıl isim sondadır ("3 yumurtalı menemen" → menemen): en sonda biten, eşitse en uzun eşleşme. */
function findFood(seg: string): { food: CatalogFood; start: number; end: number } | undefined {
  let best: { end: number; len: number; food: CatalogFood; start: number } | undefined;
  for (const [re, food, len] of ALIAS_RES) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(seg))) {
      const end = m.index + m[0].length;
      // "1 çay kaşığı tuz" bir ölçüdür, çay değil
      if (/^\s+(?:kaşı|barda|finca)/.test(seg.slice(end))) continue;
      if (!best || end > best.end || (end === best.end && len > best.len)) best = { end, len, food, start: m.index + m[1].length };
      if (re.lastIndex === m.index) re.lastIndex++;
    }
  }
  return best && { food: best.food, start: best.start, end: best.end };
}

const SIZE_WORDS = "(?:orta boy|büyük boy|küçük boy|orta|büyük|küçük|tam|dolu|silme|tepeleme)";
const NUM_RE = String.raw`(\d+(?:\.\d+)?|` + Object.keys(NUM_WORDS).sort((a, b) => b.length - a.length).map(esc).join("|") + ")";
const UNIT_ALT = UNIT_WORDS.map(esc).join("|");
// Sayı yiyeceğin hemen önünde ("2 adet orta boy muz") ya da hemen arkasında ("muz 2 adet") olmalı;
// "3 yumurtalı menemen"deki 3 yumurtaya aittir, menemene uygulanmaz.
const BEFORE_RE = new RegExp(NUM_RE + String.raw`\s*(` + UNIT_ALT + String.raw`)?\.?\s*(?:` + SIZE_WORDS + String.raw`\s*)?$`, "u");
// Birim açıkça yazılmışsa araya en fazla 3 sözcük girebilir: "150 gram tavada pişmiş dana kıyma"
const BEFORE_LOOSE_RE = new RegExp(NUM_RE + String.raw`\s*(` + UNIT_ALT + String.raw`)\.?(?:\s+[a-zçğıöşüâî%]+){1,3}\s*$`, "u");
const AFTER_RE = new RegExp(String.raw`^[a-zçğıöşüâî]{0,4}\s*[:(]?\s*` + NUM_RE + String.raw`\s*(` + UNIT_ALT + String.raw`)?(?=\s|$|[^a-zçğıöşü])`, "u");

function parseAmount(seg: string, start: number, end: number): { amount: number; unit: string } | null {
  const toNum = (x: string) => NUM_WORDS[x] ?? Number(x);
  const before = seg.slice(0, start).trimEnd();
  const b = before.match(BEFORE_RE);
  if (b) {
    const unit = b[2] || ((b[1] === "yarım" || b[1] === "çeyrek") ? "adet" : "");
    return { amount: toNum(b[1]), unit };
  }
  const bl = before.match(BEFORE_LOOSE_RE);
  if (bl && bl[2]) return { amount: toNum(bl[1]), unit: bl[2] };
  const a = seg.slice(end).match(AFTER_RE);
  if (a) return { amount: toNum(a[1]), unit: a[2] || "" };
  return null;
}

export interface ResolvedFood extends Macros {
  name: string; grams: number; source: FoodSource; ref?: string; key?: string; micros?: Micros;
}

/** Varsayılan porsiyon: adet > porsiyon > dilim > 100 g */
function defaultGrams(food: CatalogFood): { grams: number; label: string } {
  for (const u of ["adet", "porsiyon", "dilim", "kase", "su bardağı"]) {
    if (food.u[u] != null) return { grams: food.u[u], label: `1 ${u}` };
  }
  return { grams: 100, label: "100 g" };
}

export function resolve(food: CatalogFood, grams: number, label: string): ResolvedFood {
  return {
    name: label, grams: Math.round(grams), key: food.k, source: food.src,
    ref: sourceLabel(food), ...macrosFor(food, grams), micros: microsFor(food, grams),
  };
}

/** Metni tablodan ayrıştırır (yapay zekâ yanıt vermediğinde). Bulunamayanları ayrıca döndürür. */
// Miktar/birim/boyut dışında kalan sözcük sayısı: 0 ise cümle tablodan güvenle hesaplanabilir
const FILLER = new Set(["bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz", "on", "yarım", "çeyrek", "buçuk",
  "orta", "boy", "büyük", "küçük", "tam", "dolu", "silme", "tepeleme", "tane", "adet", "gram", "gr", "g", "sabah", "öğle", "öğlen", "akşam", "kahvaltıda", "kahvaltı"]);
function leftoverWords(seg: string, start: number, end: number): number {
  const rest = (seg.slice(0, start) + " " + seg.slice(end)).replace(/\d+(?:\.\d+)?/g, " ");
  let r = " " + rest + " ";
  for (const u of UNIT_WORDS) r = r.split(` ${u} `).join(" ");
  return r.split(/[^a-zçğıöşüâî]+/u).filter((w) => w.length > 1 && !FILLER.has(w) && !UNIT_WORDS.includes(w)).length;
}

/**
 * Metni tablodan ayrıştırır. Bulunamayanları ayrıca döndürür.
 * confident: her parça yalnızca "miktar + birim + yiyecek"ten oluşuyor; yapay zekâya gerek yok.
 */
/**
 * Yapay zekânın eşleyemediği tarif satırı tablodan bulunur. key yoksa satırda tanınmayan sözcük kalmamalı
 * ("hindistan cevizi unu" düz un değildir); key verilmişse yalnızca o besinin eksik miktarı okunur.
 */
export function matchLine(line: string, parse: (t: string) => { foods: ResolvedFood[]; notes: string[]; confident: boolean }, key?: string): { key: string; grams: number } | null {
  if (!/\d/.test(line)) return null;
  const { foods, notes, confident } = parse(line);
  const f = foods.length === 1 ? foods[0] : null;
  if (!f?.key || (key ? f.key !== key : !confident)) return null;
  if (!notes.length) return f.grams > 0 ? { key: f.key, grams: f.grams } : null;
  // Ayrıştırıcı miktarı varsaydıysa kullanılmaz; yalnızca satır başındaki açık ölçü kabul edilir ("1 tbsp sunflower or vegetable oil")
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*((?:yemek|tatlı|çay) kaşığı|(?:su|çay) bardağı|[a-zçğıöşü]+)/.exec(lower(line));
  const g = m && toGrams(BY_KEY[f.key], Number(m[1].replace(",", ".")), m[2]);
  return g ? { key: f.key, grams: g } : null;
}

export function parseWithCatalog(text: string): { foods: ResolvedFood[]; unmatched: string[]; notes: string[]; confident: boolean } {
  let confident = true;
  const foods: ResolvedFood[] = [];
  const unmatched: string[] = [];
  const notes: string[] = [];
  const segments = lower(text)
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/\b(yedim|içtim|yiyorum|yedik|içtik|vardı|var|aldım|ile birlikte)\b/gu, " ")
    .split(/[,;\n+]|\bve\b|\bile\b|\bartı\b/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
  for (const seg of segments) {
    const hit = findFood(seg);
    if (!hit) { unmatched.push(seg); continue; }
    const food = hit.food;
    const q = parseAmount(seg, hit.start, hit.end);
    if (!q || leftoverWords(seg, hit.start, hit.end) > 0) confident = false;
    let grams: number | null = null;
    let label = "";
    if (q) {
      grams = q.unit ? toGrams(food, q.amount, q.unit) : toGrams(food, q.amount, "adet") ?? toGrams(food, q.amount, "porsiyon");
      label = `${fmt(q.amount)} ${q.unit || (food.u.adet ? "adet" : "porsiyon")} ${food.n}`;
      if (grams == null && !q.unit && q.amount >= 20) { grams = q.amount; label = `${fmt(q.amount)} g ${food.n}`; }
    }
    if (grams == null) {
      const dg = defaultGrams(food);
      grams = dg.grams * (q?.amount && !q.unit ? q.amount : 1);
      label = `${q?.amount && !q.unit ? fmt(q.amount) + " × " : ""}${dg.label} ${food.n}`;
      notes.push(`${food.n} için miktar anlaşılamadı, ${dg.label} (${Math.round(dg.grams)} g) kabul edildi`);
    }
    foods.push(resolve(food, grams, `${label} (≈${Math.round(grams)} g)`));
  }
  if (!foods.length || unmatched.length || notes.length || /yarı|yarısı|kısmı|çeyreği|hariç|olmadan|(^|\s)az(\s|$)|azıcık/u.test(lower(text))) confident = false;
  return { foods, unmatched, notes, confident };
}
