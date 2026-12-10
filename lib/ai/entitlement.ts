// Sunucu tarafı premium denetimi: premium yapay zekâ işlemleri yalnızca uygulamadaki kilide güvenmez
// (istemci kontrolü atlanıp API doğrudan çağrılabilir). entitlements/{uid} belgesi servis hesabıyla okunur.
import { accessToken, DB, serviceAccountConfigured } from "../google/serviceAccount.js";

const DAY = 86_400_000;

/** Premium gerektiren işlemler (src/utils/premium.ts → PREMIUM_FEATURES ile eş) */
export const PREMIUM_ACTIONS = new Set(["generate-health-report", "scan-receipt", "budget-list"]);

/** Firestore REST belgesinden hak bitiş zamanı (uygulamadaki toEntitlement ile aynı kural) */
export function expiresFromDoc(doc: any): number | null {
  const f = doc?.fields;
  if (!f) return null;
  const plan = f.plan?.stringValue;
  // Ücretsiz deneme kaldırıldı: eski "trial" kayıtları hak vermez
  if (!["invite", "premium"].includes(plan)) return null;
  const started = Date.parse(f.startedAt?.timestampValue ?? "");
  const days = Number(f.days?.integerValue ?? f.days?.doubleValue ?? 0);
  if (!Number.isFinite(started) || !(days > 0)) return null;
  return started + days * DAY;
}

/**
 * Kullanıcının etkin premium hakkı var mı. Servis hesabı yoksa (yerel geliştirme) true;
 * Firestore'a ulaşılamazsa false (güvenli taraf: premium işlem verilmez).
 */
export async function hasPremium(uid: string, now = Date.now()): Promise<boolean> {
  if (!serviceAccountConfigured()) return true;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) return false;
  try {
    const r = await fetch(`${DB()}/entitlements/${uid}`, {
      headers: { Authorization: `Bearer ${await accessToken()}` },
      signal: AbortSignal.timeout(3000),
    });
    if (r.status === 404) return false;
    if (!r.ok) return false;
    const exp = expiresFromDoc(await r.json());
    return exp != null && exp > now;
  } catch {
    return false;
  }
}
