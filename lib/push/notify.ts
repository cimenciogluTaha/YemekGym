// Sosyal olaylar için anlık bildirim (FCM HTTP v1). firebase-admin yerine jose ile servis hesabı JWT'si:
// soğuk başlangıç küçük kalır. Ortam değişkeni: FIREBASE_SERVICE_ACCOUNT (servis hesabı JSON'u, tek satır).
// Servis hesabının yalnızca şu rollere ihtiyacı var: Firebase Cloud Messaging API Admin + Cloud Datastore User.
//
// Güvenlik: istemci yalnızca "şu belge için bildir" der. Sunucu belgeyi kendisi okur, çağıranın gerçekten
// gönderen taraf olduğunu doğrular, alıcıyı belgeden alır ve aynı olay için ikinci bildirimi engeller.
import { accessToken, DB, projectId } from "../google/serviceAccount.js";
import { verifyFirebaseUser, checkRateLimit } from "../ai/gateway.js";

type Result = { status: number; body: unknown; headers?: Record<string, string> };
type Fields = Record<string, any>;

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const FRESH_MS = 15 * 60_000; // yalnızca yeni oluşturulmuş belgeler için bildirim

// ─── Firestore REST yardımcıları ──────────────────────────────────
const val = (v: any): any =>
  v == null ? null
  : "stringValue" in v ? v.stringValue
  : "integerValue" in v ? Number(v.integerValue)
  : "doubleValue" in v ? v.doubleValue
  : "booleanValue" in v ? v.booleanValue
  : "timestampValue" in v ? Date.parse(v.timestampValue)
  : null;

async function getDoc(path: string, token: string): Promise<Fields | null> {
  const r = await fetch(`${DB()}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`firestore_get_${r.status}`);
  const j: any = await r.json();
  return Object.fromEntries(Object.entries(j.fields ?? {}).map(([k, v]) => [k, val(v)]));
}

/** Bildirim kaydı oluşturur; zaten varsa false (aynı olay için tek bildirim). */
async function claimOnce(id: string, token: string): Promise<boolean> {
  const r = await fetch(`${DB()}/pushSent?documentId=${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { at: { timestampValue: new Date().toISOString() } } }),
  });
  if (r.status === 409) return false;
  if (!r.ok) throw new Error(`firestore_claim_${r.status}`);
  return true;
}

async function deleteDoc(path: string, token: string) {
  await fetch(`${DB()}/${path}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
}

// ─── Olaylar ──────────────────────────────────────────────────────
export type PushEvent = "friendRequest" | "friendAccepted" | "duel";

interface Plan { to: string; dedupe: string; title: string; body: string; en: { title: string; body: string } }

const clip = (s: unknown, n = 40) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** Adı olmayan kullanıcı (bildirim metninde; alıcının diline göre) */
const NO_NAME = "Bir kullanıcı";
const enName = (n: string) => (n === NO_NAME ? "Someone" : n);

async function displayName(uid: string, token: string) {
  const p = await getDoc(`publicProfiles/${uid}`, token).catch(() => null);
  return clip(p?.displayName) || NO_NAME;
}

/** Belgeyi okuyup çağıranın hakkını doğrular; uygun değilse null. */
export async function planFor(event: PushEvent, id: string, caller: string, token: string, now = Date.now()): Promise<Plan | null> {
  const day = new Date(now).toISOString().slice(0, 10);
  if (event === "friendRequest" || event === "friendAccepted") {
    const d = await getDoc(`friendRequests/${id}`, token);
    if (!d) return null;
    if (event === "friendRequest") {
      if (d.senderId !== caller || d.status !== "pending" || !(now - (d.createdAt ?? 0) < FRESH_MS)) return null;
      const name = await displayName(caller, token);
      return {
        to: d.receiverId,
        // Aynı kişiye günde en fazla bir istek bildirimi (iptal edip yeniden göndermeyle taciz edilemez)
        dedupe: `fr_${caller}_${d.receiverId}_${day}`,
        title: "Yeni arkadaşlık isteği",
        body: `${name} seni arkadaş olarak eklemek istiyor.`,
        en: { title: "New friend request", body: `${enName(name)} wants to add you as a friend.` },
      };
    }
    if (d.receiverId !== caller || d.status !== "accepted") return null;
    const name = await displayName(caller, token);
    return {
      to: d.senderId,
      dedupe: `fa_${id}`,
      title: "Arkadaşlık isteğin kabul edildi",
      body: `${name} artık arkadaşın. Bir düelloya ne dersin?`,
      en: { title: "Friend request accepted", body: `${enName(name)} is now your friend. How about a duel?` },
    };
  }
  const d = await getDoc(`duels/${id}`, token);
  if (!d || d.challengerId !== caller || d.status !== "active" || !(now - (d.createdAt ?? 0) < FRESH_MS)) return null;
  const name = clip(d.challengerName) || NO_NAME;
  return {
    to: d.challengedId,
    dedupe: `du_${caller}_${d.challengedId}_${day}`,
    title: "Düello daveti ⚔️",
    body: `${name} sana meydan okudu!`,
    en: { title: "Duel invite ⚔️", body: `${enName(name)} challenged you!` },
  };
}

async function sendFcm(to: string, plan: Plan, event: PushEvent, token: string): Promise<"sent" | "no_token" | "stale"> {
  const t = await getDoc(`pushTokens/${to}`, token);
  const fcm = typeof t?.token === "string" ? t.token : "";
  if (!fcm) return "no_token";
  // Metin alıcının dilinde (belirteçle birlikte kaydedilir; yoksa Türkçe)
  const { title, body } = t?.lang === "en" ? plan.en : plan;
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId()}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        token: fcm,
        notification: { title, body },
        data: { tab: "social", event },
        android: { priority: "high", notification: { icon: "ic_stat_yemekgym", color: "#10B981", channel_id: "social" } },
      },
    }),
  });
  if (r.status === 404 || r.status === 400) {
    // Uygulama kaldırılmış / belirteç geçersiz: sil ki tekrar denenmesin
    const j: any = await r.json().catch(() => ({}));
    if (r.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(JSON.stringify(j))) await deleteDoc(`pushTokens/${to}`, token);
    return "stale";
  }
  if (!r.ok) throw new Error(`fcm_${r.status}`);
  return "sent";
}

export async function handleNotify(body: any, authorization?: string | string[]): Promise<Result> {
  const user = await verifyFirebaseUser(authorization);
  if (!user) return { status: 401, body: { error: "Giriş gerekli." } };
  // Sahte hesaplarla bildirim yağdırılamasın: yalnızca doğrulanmış e-posta
  if (!user.emailVerified) return { status: 200, body: { result: "skipped" } };
  const event = body?.event as PushEvent;
  const id = String(body?.id ?? "");
  if (!["friendRequest", "friendAccepted", "duel"].includes(event) || !ID_RE.test(id)) {
    return { status: 400, body: { error: "Geçersiz istek." } };
  }
  // Yapay zekâ sayacından ayrı, daha sıkı bir sınır
  const limited = checkRateLimit(`push:${user.uid}`);
  if (limited) return { status: 429, headers: { "Retry-After": String(limited.retryAfter) }, body: { error: "Çok fazla istek." } };
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) return { status: 200, body: { result: "disabled" } };
  try {
    const token = await accessToken();
    const plan = await planFor(event, id, user.uid, token);
    if (!plan || !ID_RE.test(plan.to) || plan.to === user.uid) return { status: 200, body: { result: "skipped" } };
    if (!(await claimOnce(plan.dedupe, token))) return { status: 200, body: { result: "duplicate" } };
    return { status: 200, body: { result: await sendFcm(plan.to, plan, event, token) } };
  } catch (e: any) {
    console.error("push", e?.message);
    return { status: 502, body: { error: "Bildirim gönderilemedi." } };
  }
}
