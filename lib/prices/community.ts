// Topluluk fiyatları: kullanıcıların kendi fişlerinden, açık rızayla paylaştığı fiyatlar.
//
// Gizlilik:
//  - İstemciler communityPrices koleksiyonuna doğrudan erişemez (Firestore kuralı: kapalı); her şey bu uçtan geçer.
//  - Kullanıcı kimliği yerine uid'den türetilen takma kimlik (cid) tutulur; ad/e-posta/konum yok. Bu anonimleştirme
//    DEĞİLDİR (uid'yi bilen yeniden hesaplayabilir); yalnızca diğer kullanıcılara kimin paylaştığını göstermemeye yarar.
//  - Okuyan kullanıcıya tek tek kayıt değil, market başına medyan döner; en az 3 farklı kişinin verisi yoksa gösterilmez.
// Kötüye kullanım:
//  - Yalnızca doğrulanmış e-postalı Premium kullanıcılar paylaşır/okur; istek sınırı var.
//  - Kişi başına ürün+market+birim için tek kayıt (yenisi eskisinin üzerine yazar); 30 günden eskiler sayılmaz.
//  - Bilinen zincirler dışındaki market adları ve gerçek dışı fiyatlar reddedilir; medyanın 1/3'ü ile 3 katı dışı atılır.
import { createHash } from "node:crypto";
import { accessToken, DB, serviceAccountConfigured, projectId } from "../google/serviceAccount.js";
import { verifyFirebaseUser, checkRateLimit, type RateWindow } from "../ai/gateway.js";
import { hasPremium } from "../ai/entitlement.js";

type Result = { status: number; body: unknown; headers?: Record<string, string> };

const DAY = 86_400_000;
export const MAX_AGE_DAYS = 30;
export const MIN_CONTRIBUTORS = 3;
const MAX_SHARE = 40;
const MAX_QUERY = 30; // Firestore "in" sınırı
const READ_LIMIT = 300; // bir sorguda okunacak en fazla belge

// Firestore ücretsiz kotası (günde 20 bin yazma / 50 bin okuma) tek kullanıcıyla tükenmesin diye
// yapay zekâdan ayrı, çok daha sıkı sınırlar. Kullanıcı başına günde en fazla ~400 yazma, ~6 bin okuma.
export const LIMITS: Record<"share" | "get" | "delete", RateWindow[]> = {
  share: [{ ms: 60_000, max: 3, label: "dakika" }, { ms: 86_400_000, max: 10, label: "gün" }],
  get: [{ ms: 60_000, max: 5, label: "dakika" }, { ms: 86_400_000, max: 20, label: "gün" }],
  delete: [{ ms: 86_400_000, max: 5, label: "gün" }],
};

/** Varsayılan KAPALI: Vercel'de COMMUNITY_PRICES_ENABLED=1 tanımlanınca açılır. */
export const communityEnabled = () => process.env.COMMUNITY_PRICES_ENABLED === "1" && serviceAccountConfigured();

export const STORES = new Set(["Migros", "A101", "ŞOK", "BİM", "CarrefourSA", "File", "Hakmar", "Metro", "Tarım Kredi", "Onur Market", "Happy Center"]);
const MATCH_RE = /^[\p{L}\p{N} _-]{2,60}$/u;

export type Unit = "kg" | "adet";
export interface ShareItem { match: string; store: string; unit: Unit; unitPrice: number }
export interface Entry extends ShareItem { cid: string; at: number }
export interface StoreStat { store: string; median: number; contributors: number; latest: number }

/** Takma katkıcı kimliği: aynı kişi için hep aynı, kayıtlarda uid'nin kendisi görünmez. */
export function contributorId(uid: string): string {
  return createHash("sha256").update(`yemekgym-community-v1:${projectId()}:${uid}`).digest("hex").slice(0, 32);
}

/** İstemciden gelen { match, store, price, grams } → doğrulanmış birim fiyat; geçersizse null. */
export function toShareItem(raw: any): ShareItem | null {
  const match = String(raw?.match ?? "").trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, " ");
  const store = String(raw?.store ?? "");
  const price = Number(raw?.price);
  const grams = Number(raw?.grams) || 0;
  if (!MATCH_RE.test(match) || !STORES.has(store)) return null;
  if (!(price > 0 && price < 100_000)) return null;
  if (grams > 0) {
    if (grams < 10 || grams > 50_000) return null;
    const unitPrice = Math.round((price / grams) * 1000 * 100) / 100; // TL/kg
    return unitPrice >= 1 && unitPrice <= 20_000 ? { match, store, unit: "kg", unitPrice } : null;
  }
  return { match, store, unit: "adet", unitPrice: Math.round(price * 100) / 100 };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Ürün+birim başına, market market medyan birim fiyat. Eski kayıtlar ve uç değerler atılır,
 * MIN_CONTRIBUTORS'dan az farklı kişinin verisi olan marketler gösterilmez.
 */
export function aggregate(entries: Entry[], now = Date.now()): Record<string, StoreStat[]> {
  const fresh = entries.filter((e) => now - e.at <= MAX_AGE_DAYS * DAY && e.at <= now + DAY);
  const groups = new Map<string, Entry[]>();
  for (const e of fresh) {
    const k = `${e.match}|${e.unit}`;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const out: Record<string, StoreStat[]> = {};
  for (const [k, list] of groups) {
    // Uç değer: ürünün tüm marketlerdeki medyanına göre
    const mid = median(list.map((e) => e.unitPrice));
    const sane = list.filter((e) => e.unitPrice >= mid / 3 && e.unitPrice <= mid * 3);
    const byStore = new Map<string, Entry[]>();
    for (const e of sane) byStore.set(e.store, [...(byStore.get(e.store) ?? []), e]);
    const stats: StoreStat[] = [];
    for (const [store, es] of byStore) {
      const contributors = new Set(es.map((e) => e.cid)).size;
      if (contributors < MIN_CONTRIBUTORS) continue;
      stats.push({ store, median: Math.round(median(es.map((e) => e.unitPrice)) * 100) / 100, contributors, latest: Math.max(...es.map((e) => e.at)) });
    }
    if (stats.length) out[k] = stats.sort((a, b) => a.median - b.median);
  }
  return out;
}

// ─── Firestore REST ───────────────────────────────────────────────
const docId = (cid: string, it: ShareItem) =>
  `${cid}_${createHash("sha256").update(`${it.match}|${it.store}|${it.unit}`).digest("hex").slice(0, 24)}`;

async function upsert(cid: string, it: ShareItem, token: string) {
  const fields = {
    cid: { stringValue: cid },
    match: { stringValue: it.match },
    store: { stringValue: it.store },
    unit: { stringValue: it.unit },
    unitPrice: { doubleValue: it.unitPrice },
    at: { timestampValue: new Date().toISOString() },
  };
  const r = await fetch(`${DB()}/communityPrices/${docId(cid, it)}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error(`firestore_write_${r.status}`);
}

async function runQuery(where: unknown, token: string, limit = READ_LIMIT): Promise<any[]> {
  const r = await fetch(`${DB()}:runQuery`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "communityPrices" }], where, limit } }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`firestore_query_${r.status}`);
  const rows: any[] = await r.json();
  return rows.filter((x) => x.document).map((x) => x.document);
}

const toEntry = (d: any): Entry | null => {
  const f = d?.fields ?? {};
  const e = {
    cid: f.cid?.stringValue, match: f.match?.stringValue, store: f.store?.stringValue, unit: f.unit?.stringValue,
    unitPrice: Number(f.unitPrice?.doubleValue ?? f.unitPrice?.integerValue), at: Date.parse(f.at?.timestampValue ?? ""),
  };
  return e.cid && e.match && e.store && (e.unit === "kg" || e.unit === "adet") && e.unitPrice > 0 && Number.isFinite(e.at) ? (e as Entry) : null;
};

// ─── Uç: { op: 'share' | 'get' | 'delete' } ─────────────────────────
export async function handleCommunityPrices(body: any, authorization?: string | string[]): Promise<Result> {
  const user = await verifyFirebaseUser(authorization);
  if (!user) return { status: 401, body: { error: "Giriş gerekli." } };
  const op = String(body?.op ?? "") as keyof typeof LIMITS;
  if (!Object.hasOwn(LIMITS, op)) return { status: 400, body: { error: "Geçersiz istek." } };
  // Silme, özellik kapalıyken de çalışır (daha önce paylaşılmış veri kalmasın)
  if (op !== "delete" && !communityEnabled()) return { status: 200, body: { disabled: true } };
  if (!serviceAccountConfigured()) return { status: 200, body: { disabled: true } };
  const limited = checkRateLimit(`cp-${op}:${user.uid}`, Date.now(), LIMITS[op]);
  if (limited) return { status: 429, headers: { "Retry-After": String(limited.retryAfter) }, body: { error: `Bu ${limited.label} için topluluk fiyatı sınırına ulaştın. Sonra tekrar dene.` } };
  const cid = contributorId(user.uid);
  try {
    const token = await accessToken();
    if (op === "delete") {
      // Hesap silinirken ya da paylaşım kapatılınca: kişinin tüm katkıları
      // Kişi başına ürün+market+birim için tek kayıt olduğundan 500 fazlasıyla yeter
      const docs = await runQuery({ fieldFilter: { field: { fieldPath: "cid" }, op: "EQUAL", value: { stringValue: cid } } }, token, 500);
      await Promise.all(docs.map((d) => fetch(`https://firestore.googleapis.com/v1/${d.name}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }).catch(() => {})));
      return { status: 200, body: { deleted: docs.length } };
    }
    if (!user.emailVerified) return { status: 403, body: { error: "Önce e-posta adresini doğrula.", code: "verify_email" } };
    if (!(await hasPremium(user.uid))) return { status: 403, body: { error: "Topluluk fiyatları Premium'a dahil.", code: "premium_required" } };
    if (op === "share") {
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, MAX_SHARE).map(toShareItem).filter(Boolean) as ShareItem[];
      // Aynı istekte aynı ürün+market+birim bir kez
      const uniq = [...new Map(items.map((i) => [`${i.match}|${i.store}|${i.unit}`, i])).values()];
      await Promise.all(uniq.map((i) => upsert(cid, i, token)));
      return { status: 200, body: { shared: uniq.length } };
    }
    const matches = [...new Set((Array.isArray(body.matches) ? body.matches : [])
      .map((m: unknown) => String(m ?? "").trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, " "))
      .filter((m: string) => MATCH_RE.test(m)))].slice(0, MAX_QUERY) as string[];
    if (!matches.length) return { status: 200, body: { prices: {} } };
    const docs = await runQuery({
      fieldFilter: { field: { fieldPath: "match" }, op: "IN", value: { arrayValue: { values: matches.map((m) => ({ stringValue: m })) } } },
    }, token);
    const entries = docs.map(toEntry).filter(Boolean) as Entry[];
    return { status: 200, body: { prices: aggregate(entries), minContributors: MIN_CONTRIBUTORS } };
  } catch (e: any) {
    console.error("community-prices", e?.message);
    return { status: 502, body: { error: "Topluluk fiyatlarına şu an ulaşılamadı." } };
  }
}
