// Ödeme bildirimi (RevenueCat webhook) → entitlements/{uid}. ŞU AN KAPALI:
// REVENUECAT_WEBHOOK_SECRET ortam değişkeni tanımlanmadıkça her istek 503 "billing_disabled" alır.
//
// Açmak için (Play yayınından sonra, src/utils/billing.ts adımlarıyla birlikte):
//  1. RevenueCat → Project → Integrations → Webhooks: URL https://<alan>/api/gemini/billing-webhook,
//     Authorization başlığına uzun rastgele bir değer yaz.
//  2. Vercel'de REVENUECAT_WEBHOOK_SECRET = aynı değer (FIREBASE_SERVICE_ACCOUNT zaten tanımlı olmalı).
//  3. Uygulamada Purchases.logIn(firebaseUid) çağrılmalı: app_user_id = Firebase uid.
// Deneme ortamı (SANDBOX) olayları yalnızca BILLING_ALLOW_SANDBOX=1 iken işlenir.
import { timingSafeEqual } from "node:crypto";
import { accessToken, DB, serviceAccountConfigured } from "../google/serviceAccount.js";

const DAY = 86_400_000;

export interface BillingEvent {
  uid: string;
  type: string;
  productId: string;
  sandbox: boolean;
  /** Hakkın başladığı an (ms) */
  startedAt: number;
  /** Hakkın bittiği an (ms); süresiz/bilinmiyorsa null */
  expiresAt: number | null;
}

/** Hakkı açan/uzatan olaylar */
const GRANT = new Set(["INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION", "PRODUCT_CHANGE", "NON_RENEWING_PURCHASE", "SUBSCRIPTION_EXTENDED"]);
/** Hakkı bitiren olaylar (iptal tek başına bitirmez: dönem sonuna kadar sürer) */
const REVOKE = new Set(["EXPIRATION"]);

/** RevenueCat gövdesini doğrular ve sadeleştirir; tanınmayan/eksik olay null. */
export function parseEvent(body: unknown): BillingEvent | null {
  const e = (body as any)?.event;
  if (!e || typeof e !== "object") return null;
  const type = String(e.type || "");
  if (!GRANT.has(type) && !REVOKE.has(type)) return null;
  const uid = String(e.app_user_id || "");
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) return null; // anonim ($RCAnonymousID:...) kullanıcılar yok sayılır
  const startedAt = Number(e.purchased_at_ms);
  const exp = e.expiration_at_ms == null ? null : Number(e.expiration_at_ms);
  if (!Number.isFinite(startedAt) || startedAt <= 0) return null;
  if (exp != null && !Number.isFinite(exp)) return null;
  return { uid, type, productId: String(e.product_id || "").slice(0, 100), sandbox: e.environment === "SANDBOX", startedAt, expiresAt: exp };
}

/**
 * Uygulamanın hak modeli { plan, startedAt, days }: bitiş = startedAt + days.
 * Süresiz satın alma 100 yıl sayılır; bitmiş olayda bitiş anına kadar (geçmişte) yazılır.
 */
export function entitlementFor(ev: BillingEvent, now = Date.now()): { startedAt: number; days: number } {
  if (REVOKE.has(ev.type)) {
    const end = Math.min(ev.expiresAt ?? now, now);
    return { startedAt: Math.min(ev.startedAt, end - DAY), days: 1 };
  }
  const end = ev.expiresAt ?? ev.startedAt + 36_500 * DAY;
  return { startedAt: ev.startedAt, days: Math.max(1, Math.ceil((end - ev.startedAt) / DAY)) };
}

/** Sabit zamanlı karşılaştırma: "Bearer x" ya da yalın x kabul edilir. */
export function authorized(header: string | undefined, secret: string): boolean {
  if (!secret || !header) return false;
  const got = Buffer.from(header.replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(secret);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function handleBillingWebhook(body: unknown, authHeader: string | undefined): Promise<{ status: number; body: unknown }> {
  const secret = process.env.REVENUECAT_WEBHOOK_SECRET || "";
  if (!secret || !serviceAccountConfigured()) return { status: 503, body: { error: "billing_disabled" } };
  if (!authorized(authHeader, secret)) return { status: 401, body: { error: "unauthorized" } };
  const ev = parseEvent(body);
  // Tanınmayan olaylara 200 dönülür; yoksa RevenueCat boşuna yeniden dener
  if (!ev) return { status: 200, body: { ok: true, ignored: true } };
  if (ev.sandbox && process.env.BILLING_ALLOW_SANDBOX !== "1") return { status: 200, body: { ok: true, ignored: "sandbox" } };
  const { startedAt, days } = entitlementFor(ev);
  const fields = {
    plan: { stringValue: "premium" },
    startedAt: { timestampValue: new Date(startedAt).toISOString() },
    days: { integerValue: String(days) },
    source: { stringValue: "revenuecat" },
    productId: { stringValue: ev.productId },
    lastEvent: { stringValue: ev.type },
    updatedAt: { timestampValue: new Date().toISOString() },
  };
  const mask = Object.keys(fields).map((f) => `updateMask.fieldPaths=${f}`).join("&");
  try {
    const r = await fetch(`${DB()}/entitlements/${ev.uid}?${mask}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
      signal: AbortSignal.timeout(5000),
    });
    // 5xx: RevenueCat daha sonra yeniden dener
    if (!r.ok) return { status: 502, body: { error: "store_failed" } };
    return { status: 200, body: { ok: true } };
  } catch {
    return { status: 502, body: { error: "store_failed" } };
  }
}
