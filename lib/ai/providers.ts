// Ücretsiz yapay zekâ sağlayıcıları: önce Gemini (Google AI Studio ücretsiz katman),
// o başarısız olursa Groq (ücretsiz katman). İkisi de yoksa çağıran taraf yerel yedeğe düşer.
import { currentLang, EN_OUTPUT, EN_REMINDER, looksTurkish } from "./lang.js";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";

export type Schema = Record<string, any>;

export interface ImageInput {
  mimeType: string;
  data: string; // base64, "data:" öneki olmadan
}

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export interface JsonRequest {
  system: string;
  prompt: string;
  schema: Schema;
  image?: ImageInput | null;
  history?: ChatTurn[];
  temperature?: number;
  /** Uzun çıktılar (haftalık program) için model başına süre sınırı (ms) */
  timeoutMs?: number;
  /**
   * "fast": sohbet gibi anında yanıt beklenen işler — önce hafif model (~1 sn, günde 500 istek).
   * "quality" (varsayılan): program/rapor gibi işler — önce güçlü model (ücretsiz katmanda günde ~20 istek), sonra hafif.
   */
  speed?: "fast" | "quality";
}

export interface JsonResult<T> {
  data: T;
  provider: "gemini" | "groq";
}

/** Hiçbir sağlayıcı için API anahtarı tanımlı değil. */
export class NoProviderError extends Error {
  constructor() {
    super("Yapay zekâ sağlayıcısı yapılandırılmamış (GEMINI_API_KEY / GROQ_API_KEY).");
  }
}

const REQUEST_TIMEOUT_MS = 30_000;
const GEMINI_MODEL_TIMEOUT_MS = 20_000; // model başına; iki deneme toplamda ~40 sn'yi aşmaz

const isSet = (v?: string) => !!v && v.trim() !== "" && !v.startsWith("MY_");

// ─── Şema yardımcıları (Gemini formatı; Groq için JSON Schema'ya çevrilir) ───
export const S = {
  str: (description?: string): Schema => ({ type: Type.STRING, description }),
  int: (description?: string): Schema => ({ type: Type.INTEGER, description }),
  num: (description?: string): Schema => ({ type: Type.NUMBER, description }),
  arr: (items: Schema, description?: string): Schema => ({ type: Type.ARRAY, items, description }),
  /** optional: model atlarsa cevap yine geçerli sayılır */
  obj: (properties: Record<string, Schema>, description?: string, optional: string[] = []): Schema => ({
    type: Type.OBJECT,
    properties,
    required: Object.keys(properties).filter((k) => !optional.includes(k)),
    description,
  }),
};

function toJsonSchema(schema: Schema): Schema {
  const out: Schema = {};
  for (const [k, v] of Object.entries(schema)) {
    if (v === undefined) continue;
    if (k === "type" && typeof v === "string") out.type = v.toLowerCase();
    else if (k === "properties") {
      out.properties = Object.fromEntries(Object.entries(v as Schema).map(([p, s]) => [p, toJsonSchema(s)]));
    } else if (k === "items") out.items = toJsonSchema(v);
    else out[k] = v;
  }
  // Groq'un kesin şema modu: her nesnede fazladan alan yasak, bütün alanlar zorunlu
  if (out.type === "object") { out.additionalProperties = false; out.required = Object.keys(out.properties ?? {}); }
  return out;
}

/** Gemini sohbet geçmişi kullanıcı mesajıyla başlamalı; baştaki asistan mesajlarını at. */
function normalizeHistory(history: ChatTurn[] = []): ChatTurn[] {
  const firstUser = history.findIndex((t) => t.role === "user");
  return firstUser === -1 ? [] : history.slice(firstUser);
}

/**
 * Model çıktısını şemaya göre doğrular ve tamsayıları düzeltir.
 * Eksik/yanlış tipte alan varsa hata fırlatır (bir sonraki sağlayıcıya geçilir).
 */
export function conform(schema: Schema, value: any, path = "$"): any {
  switch (schema.type) {
    case Type.OBJECT: {
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${path}: nesne bekleniyordu`);
      const out: Record<string, any> = {};
      for (const [key, sub] of Object.entries<Schema>(schema.properties ?? {})) {
        if (value[key] === undefined || value[key] === null) {
          if ((schema.required ?? []).includes(key)) throw new Error(`${path}.${key}: eksik`);
          continue;
        }
        out[key] = conform(sub, value[key], `${path}.${key}`);
      }
      return out;
    }
    case Type.ARRAY:
      if (!Array.isArray(value)) throw new Error(`${path}: dizi bekleniyordu`);
      return value.map((v, i) => conform(schema.items, v, `${path}[${i}]`));
    case Type.INTEGER: {
      const cleaned = typeof value === "string" ? value.replace(/[^\d.-]/g, "") : null;
      const n = cleaned === null ? value : cleaned === "" ? NaN : Number(cleaned);
      if (typeof n !== "number" || !Number.isFinite(n)) throw new Error(`${path}: sayı bekleniyordu`);
      return Math.round(n);
    }
    case Type.NUMBER: {
      const cleaned = typeof value === "string" ? value.replace(",", ".").replace(/[^\d.-]/g, "") : null;
      const n = cleaned === null ? value : cleaned === "" ? NaN : Number(cleaned);
      if (typeof n !== "number" || !Number.isFinite(n)) throw new Error(`${path}: sayı bekleniyordu`);
      return n;
    }
    case Type.STRING:
      if (typeof value === "number") return String(value);
      if (typeof value !== "string") throw new Error(`${path}: metin bekleniyordu`);
      return value;
    default:
      return value;
  }
}

function parseJson(text: string | undefined | null): any {
  const raw = (text ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
  return JSON.parse(raw);
}

// ─── Gemini ───────────────────────────────────────────────────────
let geminiClient: GoogleGenAI | null | undefined;
function getGemini(): GoogleGenAI | null {
  if (geminiClient === undefined) {
    const key = process.env.GEMINI_API_KEY;
    geminiClient = isSet(key)
      ? new GoogleGenAI({ apiKey: key!, httpOptions: { timeout: REQUEST_TIMEOUT_MS } })
      : null;
  }
  return geminiClient;
}

async function viaGemini(req: JsonRequest): Promise<any | null> {
  const ai = getGemini();
  if (!ai) return null;

  const userParts: any[] = [];
  if (req.image) userParts.push({ inlineData: req.image });
  userParts.push({ text: req.prompt });

  const contents = [
    ...normalizeHistory(req.history).map((t) => ({
      role: t.role === "assistant" ? "model" : "user",
      parts: [{ text: t.text }],
    })),
    { role: "user", parts: userParts },
  ];

  // "gemini-flash-latest" en yeni (ve yavaş) modele gidebildiği için sabit model kullanılır;
  // ana model hata verirse/zaman aşımına uğrarsa (ya da günlük kotası dolarsa) diğer modele geçilir.
  const strong = process.env.GEMINI_MODEL || "gemini-3.5-flash";
  const light = process.env.GEMINI_FALLBACK_MODEL || "gemini-flash-lite-latest";
  const models = req.speed === "fast" ? [light, strong] : [strong, light];
  // Varsayılan "düşünme" modeli kendisi belirler ve basit bir soruda bile 6-14 sn sürebiliyor.
  // Düşük seviyede yanıtlar ~1-1,5 sn'de ve aynı kalitede geliyor (ölçüldü).
  const thinkingLevel = (process.env.GEMINI_THINKING_LEVEL || "LOW").toUpperCase() as ThinkingLevel;
  let lastError: unknown;
  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: req.system,
          responseMimeType: "application/json",
          responseSchema: req.schema,
          temperature: req.temperature,
          thinkingConfig: { thinkingLevel },
          httpOptions: { timeout: req.timeoutMs ?? GEMINI_MODEL_TIMEOUT_MS },
        },
      });
      return parseJson(response.text);
    } catch (err: any) {
      lastError = err;
      console.error(`[ai] gemini/${model} başarısız:`, String(err?.message ?? err).slice(0, 200));
    }
  }
  throw lastError;
}

// ─── Groq (OpenAI uyumlu uç nokta) ────────────────────────────────
async function viaGroq(req: JsonRequest): Promise<any | null> {
  const key = process.env.GROQ_API_KEY;
  if (!isSet(key)) return null;

  // Groq hesabında görsel destekli model yoksa (GROQ_VISION_MODEL boş) fotoğraflı istekleri atla.
  if (req.image && !isSet(process.env.GROQ_VISION_MODEL)) return null;
  const model = req.image ? process.env.GROQ_VISION_MODEL! : process.env.GROQ_MODEL || "openai/gpt-oss-120b";

  const system =
    `${req.system}\n\nYanıtını YALNIZCA aşağıdaki JSON şemasına uyan geçerli bir JSON nesnesi olarak ver, başka metin ekleme:\n` +
    JSON.stringify(toJsonSchema(req.schema)) + (currentLang() === "en" ? `\n\n${EN_REMINDER}` : "");

  const userContent = req.image
    ? [
        { type: "text", text: req.prompt },
        { type: "image_url", image_url: { url: `data:${req.image.mimeType};base64,${req.image.data}` } },
      ]
    : req.prompt;

  // Kesin şema modunda model eksik alan bırakamaz (bir "tip" alanı eksik diye bütün haftalık program atılıyordu).
  // Yalnızca gpt-oss destekler; istek reddedilirse serbest JSON ile bir kez daha denenir.
  const call = (strict: boolean) => fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(Math.max(REQUEST_TIMEOUT_MS, req.timeoutMs ?? 0)),
    body: JSON.stringify({
      model,
      temperature: req.temperature ?? 0.6,
      // gpt-oss "akıl yürütme" modelidir; düşük seviye yanıtı ~0,5-1 sn'ye indirir
      ...(/gpt-oss/.test(model) ? { reasoning_effort: process.env.GROQ_REASONING_EFFORT || "low" } : {}),
      response_format: strict
        ? { type: "json_schema", json_schema: { name: "cevap", strict: true, schema: toJsonSchema(req.schema) } }
        : { type: "json_object" },
      messages: [
        { role: "system", content: system },
        ...normalizeHistory(req.history).map((t) => ({ role: t.role, content: t.text })),
        { role: "user", content: userContent },
      ],
    }),
  });
  // Uzun çıktılarda (timeoutMs) kesin mod çıktı sınırına takılıp ücretsiz kotayı boşa harcıyor
  const strict = /gpt-oss/.test(model) && !req.timeoutMs;
  let res = await call(strict);
  if (strict && res.status === 400) {
    console.error("[ai] groq kesin şemayı reddetti:", (await res.text()).slice(0, 200));
    res = await call(false);
  }
  // Ücretsiz dakikalık kota dolduysa ve bekleme kısaysa uzun işlerde (haftalık program) bir kez daha dene
  const wait = Number(res.headers.get("retry-after"));
  if (res.status === 429 && req.timeoutMs && wait > 0 && wait <= 15) {
    await new Promise((r) => setTimeout(r, wait * 1000 + 300));
    res = await call(strict);
  }
  if (!res.ok) {
    throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const json: any = await res.json();
  return parseJson(json.choices?.[0]?.message?.content);
}

/**
 * Şemaya uyan JSON üretir. Önce Gemini denenir; HEDGE_MS içinde yanıt gelmezse (ya da Gemini hata verirse)
 * Groq da başlatılır ve ilk geçerli yanıt kullanılır. Böylece yavaş/zaman aşımına giden bir modelde
 * kullanıcı 40 sn beklemez; hızlı yanıtlarda ikinci sağlayıcı hiç çağrılmaz.
 * Hiç anahtar yoksa NoProviderError, hepsi hata verirse son hatayı fırlatır.
 */
export async function generateJSON<T = any>(req: JsonRequest): Promise<JsonResult<T>> {
  // Dil talimatı en sonda: önceki "Türkçe yanıt ver" kuralını geçersiz kılar
  const run = (r: JsonRequest) => raceProviders<T>(r, [["gemini", viaGemini], ["groq", viaGroq]], Number(process.env.AI_HEDGE_MS) || HEDGE_MS);
  if (currentLang() !== "en") return run(req);
  const en = { ...req, system: req.system + EN_OUTPUT, prompt: `${req.prompt}\n\n${EN_REMINDER}` };
  const started = Date.now();
  const first = await run(en);
  // Uzun süren isteklerde yeniden deneme sunucu süre sınırını aşabilir
  if (!looksTurkish(first.data) || Date.now() - started > 15_000) return first;
  // Model talimatı atladıysa bir kez daha denenir; ikinci deneme hata verirse ilk cevap kullanılır
  return run({ ...en, prompt: `${en.prompt}\nYour previous answer was in Turkish. Write it in English this time.` }).catch(() => first);
}

const HEDGE_MS = 7_000;
type ProviderFn = (req: JsonRequest) => Promise<any | null>;

/** Sağlayıcıları sırayla, gecikmeli yedekle çalıştırır (test edilebilsin diye ayrı). */
export function raceProviders<T>(req: JsonRequest, providers: readonly (readonly [string, ProviderFn])[], hedgeMs: number): Promise<JsonResult<T>> {
  return new Promise((resolve, reject) => {
    let next = 0, running = 0, settled = false, anyConfigured = false;
    let lastError: unknown = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finishIfIdle = () => {
      if (settled || running > 0 || next < providers.length) return;
      settled = true;
      if (!anyConfigured) reject(new NoProviderError());
      else reject(lastError instanceof Error ? lastError : new Error(String(lastError)));
    };
    const startNext = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (settled || next >= providers.length) return finishIfIdle();
      const [name, fn] = providers[next++];
      running++;
      // Bu sağlayıcı geç kalırsa sıradakini de başlat
      if (next < providers.length) timer = setTimeout(startNext, hedgeMs);
      fn(req).then(
        (data) => {
          running--;
          if (settled) return;
          if (data === null) return startNext(); // anahtar yok / bu istek desteklenmiyor
          anyConfigured = true;
          try {
            settled = true;
            if (timer) clearTimeout(timer);
            resolve({ data: conform(req.schema, data) as T, provider: name as JsonResult<T>["provider"] });
          } catch (err) {
            settled = false;
            lastError = err;
            console.error(`[ai] ${name} yanıtı şemaya uymadı:`, String((err as any)?.message ?? err).slice(0, 200));
            startNext();
          }
        },
        (err: any) => {
          running--;
          anyConfigured = true;
          lastError = err;
          console.error(`[ai] ${name} başarısız:`, err?.message ?? err);
          if (settled) return;
          startNext();
          finishIfIdle();
        }
      );
    };
    startNext();
  });
}

/** Görsel üretimi (Imagen) ücretlidir; yalnızca AI_ENABLE_IMAGEN=true ise denenir. */
export async function generateImage(prompt: string): Promise<string | null> {
  const ai = getGemini();
  if (!ai || process.env.AI_ENABLE_IMAGEN !== "true") return null;
  const response = await ai.models.generateImages({
    model: process.env.IMAGEN_MODEL || "imagen-4.0-generate-001",
    prompt,
    config: { numberOfImages: 1, outputMimeType: "image/jpeg", aspectRatio: "1:1" },
  });
  const bytes = response.generatedImages?.[0]?.image?.imageBytes;
  return bytes ? `data:image/jpeg;base64,${bytes}` : null;
}
