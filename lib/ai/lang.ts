// İsteğin dili. Uygulama her yapay zekâ isteğinde { lang: 'en' } gönderebilir (yoksa Türkçe).
// Tüm işleyicilere parametre taşımamak için AsyncLocalStorage: aynı anda gelen istekler karışmaz.
import { AsyncLocalStorage } from "node:async_hooks";

export type Lang = "tr" | "en";
const store = new AsyncLocalStorage<Lang>();

export const langOf = (body: unknown): Lang => ((body as any)?.lang === "en" ? "en" : "tr");
export const withLang = <T>(lang: Lang, fn: () => T): T => store.run(lang, fn);
export const currentLang = (): Lang => store.getStore() ?? "tr";

/**
 * İngilizce modda her yapay zekâ isteğinin sonuna eklenen talimat. Prompt'lar Türkçe kalır;
 * yalnızca çıktı dili değişir. Uygulamanın anahtar olarak kullandığı alanlar Türkçe bırakılır
 * (ekranda sözlükle çevrilirler).
 */
export const EN_OUTPUT =
  "\n\n=== OUTPUT LANGUAGE (overrides every earlier language rule) ===\n" +
  "The user speaks English. Write ALL human-readable text values in natural English, even though these instructions, " +
  "the schema descriptions and the examples are in Turkish. User input may be in English.\n" +
  "Keep these values exactly as the schema asks, in Turkish, because the app uses them as codes: " +
  "`key` (catalogue key), `unit`, `day` when it is a weekday name (Pazartesi, Salı, Çarşamba, Perşembe, Cuma, Cumartesi, Pazar), " +
  "`type` (Kahvaltı, Öğle, Akşam, Ara öğün), `focus` on a rest day (Dinlenme), and evet/hayır flags.\n" +
  "For `unit` prefer g or ml: convert US/UK measures yourself (1 cup = 240 ml, 1 tbsp = 15 ml, 1 tsp = 5 ml, 1 oz = 28 g, 1 lb = 454 g) " +
  "and put the converted number in `amount`. For countable foods use adet, for slices dilim, for a serving porsiyon.\n" +
  "Where the instructions mention Turkish cuisine or Turkish portions, use widely available international foods and typical portions instead. " +
  "Use metric units in texts.";

/** İsteğin en sonunda tekrarlanır: Türkçe prompt ve şemadan sonra modeller dili unutabiliyor */
export const EN_REMINDER =
  "IMPORTANT: Write every text value in English (no Turkish words). Only the code fields key, unit, weekday `day`, meal `type`, rest-day `focus` (Dinlenme) and evet/hayır stay in Turkish.";

const CODE_FIELDS = new Set(["key", "unit", "day", "type", "focus"]);
/** Cevaptaki metinlerin en az üçte biri Türkçe harf içeriyorsa dil talimatı atlanmış demektir. */
export function looksTurkish(data: unknown): boolean {
  let total = 0, tr = 0;
  const walk = (v: unknown) => {
    if (typeof v === "string") { if (/[a-z]{3,}/i.test(v)) { total++; if (/[çğışÇĞİŞ]/.test(v)) tr++; } }
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!CODE_FIELDS.has(k)) walk(x);
  };
  walk(data);
  return total > 0 && tr / total >= 1 / 3;
}
