// Yapay zekâ uç noktalarının kapısı: Firebase oturum doğrulama + kullanıcı başına istek sınırı.
// server.ts ve api/gemini/[action].ts yalnızca handleAIRequest'i çağırır.
import { createRemoteJWKSet, jwtVerify } from "jose";
import { PREMIUM_ACTIONS, hasPremium } from "./entitlement.js";
import { runAction, type ActionResult } from "./handlers.js";
import { countDailyUsage } from "./quota.js";
import { langOf, withLang } from "./lang.js";

// Firebase ID token'larını imzalayan Google anahtarları (önbelleğe alınır).
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

const projectId = () => process.env.FIREBASE_PROJECT_ID || "yemekgym-48c92";

export interface VerifiedUser { uid: string; emailVerified: boolean }

/**
 * Geçerli bir Firebase oturumu varsa kullanıcıyı döndürür, yoksa null.
 * E-posta/şifre hesapları doğrulanmadıysa emailVerified=false olur (Google hesapları zaten doğrulanmıştır).
 */
export async function verifyFirebaseUser(authorization?: string | string[]): Promise<VerifiedUser | null> {
  const header = Array.isArray(authorization) ? authorization[0] : authorization;
  const token = header?.match(/^Bearer +(\S+)$/i)?.[1];
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId()}`,
      audience: projectId(),
    });
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    const provider = (payload as any).firebase?.sign_in_provider;
    // Anonim oturumlara yapay zekâ verilmez
    if (provider === "anonymous") return null;
    return { uid: payload.sub, emailVerified: payload.email_verified === true || provider === "google.com" };
  } catch {
    return null;
  }
}

// ─── İstek sınırı ─────────────────────────────────────────────────
// Bellek içi: tek sunucuda (npm run dev / npm start) tam çalışır. Vercel'de her sunucusuz
// örnek kendi sayacını tutar; yine de tek bir kullanıcının kotayı hızla tüketmesini büyük ölçüde engeller.
export interface RateWindow { ms: number; max: number; label: string }
const WINDOWS: RateWindow[] = [
  { ms: 60_000, max: Number(process.env.AI_LIMIT_PER_MINUTE) || 12, label: "dakika" },
  // Ücretsiz Gemini/Groq kotası tüm kullanıcılarca paylaşılır: tek kişi hepsini tüketemesin.
  // Sesli koç her cümlede 1 istek harcar; 80 yoğun bir günde de yeter. Vercel'de AI_LIMIT_PER_DAY ile değiştirilebilir.
  { ms: 86_400_000, max: Number(process.env.AI_LIMIT_PER_DAY) || 80, label: "gün" },
];
const hits = new Map<string, number[]>();

/**
 * İzin verilirse null, aşıldıysa kaç saniye sonra tekrar denenebileceğini döndürür.
 * windows: yapay zekâ dışındaki uçlar kendi (daha sıkı) sınırlarını verebilir; anahtar önekleri ayrı tutulmalı.
 */
export function checkRateLimit(key: string, now = Date.now(), windows: RateWindow[] = WINDOWS): { retryAfter: number; label: string } | null {
  const longest = Math.max(...windows.map((w) => w.ms));
  const list = (hits.get(key) ?? []).filter((t) => now - t < longest);
  for (const w of windows) {
    const inWindow = list.filter((t) => now - t < w.ms);
    if (inWindow.length >= w.max) {
      hits.set(key, list);
      return { retryAfter: Math.ceil((inWindow[0] + w.ms - now) / 1000), label: w.label };
    }
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) {
    // Eski kullanıcıları temizle (bellek sızıntısını önle); en uzun pencere 1 gün
    for (const [k, v] of hits) if (!v.some((t) => now - t < 86_400_000)) hits.delete(k);
  }
  return null;
}

export interface GatewayResult extends ActionResult {
  headers?: Record<string, string>;
}

export async function handleAIRequest(
  action: string,
  body: unknown,
  authorization?: string | string[]
): Promise<GatewayResult> {
  const user = await verifyFirebaseUser(authorization);
  if (!user) {
    return { status: 401, body: { error: "Yapay zekâ özelliklerini kullanmak için giriş yapmalısınız." } };
  }
  // Sınırsız sahte hesapla ücretsiz kotanın tüketilmesini önler
  if (!user.emailVerified && process.env.AI_REQUIRE_VERIFIED_EMAIL !== "false") {
    return {
      status: 403,
      body: { error: "Yapay zekâ özellikleri için e-posta adresini doğrulamalısın. Gelen kutundaki bağlantıya tıkla.", code: "verify_email" },
    };
  }
  const uid = user.uid;
  const limited = checkRateLimit(uid);
  if (limited) {
    return {
      status: 429,
      headers: { "Retry-After": String(limited.retryAfter) },
      body: {
        error:
          limited.label === "dakika"
            ? `Çok hızlı istek gönderdiniz. ${limited.retryAfter} saniye sonra tekrar deneyin.`
            : "Bugünkü yapay zekâ kullanım sınırınıza ulaştınız. Yarın tekrar deneyin.",
      },
    };
  }
  // Premium işlemler sunucuda da denetlenir (uygulamadaki kilit atlanıp API doğrudan çağrılabilir)
  if (PREMIUM_ACTIONS.has(action) && !(await hasPremium(uid))) {
    return { status: 403, body: { error: "Bu özellik Premium üyelere açık.", code: "premium_required" } };
  }
  // Kalıcı günlük kota (tüm sunucu örnekleri ortak): bellek sınırını aşan dağıtık kullanımı da durdurur
  const used = await countDailyUsage(uid);
  if (used != null && used > WINDOWS[1].max) {
    return { status: 429, headers: { "Retry-After": "3600" }, body: { error: "Bugünkü yapay zekâ kullanım sınırınıza ulaştınız. Yarın tekrar deneyin." } };
  }
  return withLang(langOf(body), () => runAction(action, body));
}
