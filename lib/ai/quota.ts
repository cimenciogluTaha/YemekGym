// Kalıcı günlük yapay zekâ kotası: Vercel'de her sunucusuz örnek kendi bellek sayacını tutar, bu yüzden
// istekleri örneklere dağıtarak bellek sınırı aşılabilir. Günlük sayaç Firestore'da atomik artırılır
// (aiUsage/{uid}_{gün}); istemci bu koleksiyona erişemez (varsayılan kapalı kural).
// Servis hesabı yoksa ya da Firestore'a ulaşılamazsa null döner: bellek sınırı yine çalışır.
import { accessToken, projectId, serviceAccountConfigured } from "../google/serviceAccount.js";

/** Türkiye saatine göre gün (YYYY-MM-DD). */
export function dayKey(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function usageDocId(uid: string, now = new Date()): string {
  return `${uid}_${dayKey(now)}`;
}

/** Bu isteği sayar ve günün yeni toplamını döndürür. */
export async function countDailyUsage(uid: string, now = new Date()): Promise<number | null> {
  if (!serviceAccountConfigured() || !/^[A-Za-z0-9_-]{1,128}$/.test(uid)) return null;
  try {
    const token = await accessToken();
    const name = `projects/${projectId()}/databases/(default)/documents/aiUsage/${usageDocId(uid, now)}`;
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents:commit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        writes: [{ transform: { document: name, fieldTransforms: [{ fieldPath: "count", increment: { integerValue: "1" } }] } }],
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) return null;
    const j: any = await r.json();
    const v = j?.writeResults?.[0]?.transformResults?.[0]?.integerValue;
    return v == null ? null : Number(v);
  } catch {
    return null;
  }
}
