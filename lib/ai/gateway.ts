// Yapay zekâ uç noktalarının kapısı: Firebase oturum doğrulama + kullanıcı başına istek sınırı.
// server.ts ve api/gemini/[action].ts yalnızca handleAIRequest'i çağırır.
import { createRemoteJWKSet, jwtVerify } from "jose";
import { runAction, type ActionResult } from "./handlers.js";

// Firebase ID token'larını imzalayan Google anahtarları (önbelleğe alınır).
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

const projectId = () => process.env.FIREBASE_PROJECT_ID || "yemekgym-48c92";

/** Geçerli bir Firebase oturumu varsa kullanıcının uid'sini, yoksa null döndürür. */
export async function verifyFirebaseUser(authorization?: string | string[]): Promise<string | null> {
  const header = Array.isArray(authorization) ? authorization[0] : authorization;
  const token = header?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId()}`,
      audience: projectId(),
    });
    return typeof payload.sub === "string" && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

// ─── İstek sınırı ─────────────────────────────────────────────────
// Bellek içi: tek sunucuda (npm run dev / npm start) tam çalışır. Vercel'de her sunucusuz
// örnek kendi sayacını tutar; yine de tek bir kullanıcının kotayı hızla tüketmesini büyük ölçüde engeller.
const WINDOWS = [
  { ms: 60_000, max: Number(process.env.AI_LIMIT_PER_MINUTE) || 12, label: "dakika" },
  { ms: 86_400_000, max: Number(process.env.AI_LIMIT_PER_DAY) || 300, label: "gün" },
];
const hits = new Map<string, number[]>();

/** İzin verilirse null, aşıldıysa kaç saniye sonra tekrar denenebileceğini döndürür. */
export function checkRateLimit(key: string, now = Date.now()): { retryAfter: number; label: string } | null {
  const longest = Math.max(...WINDOWS.map((w) => w.ms));
  const list = (hits.get(key) ?? []).filter((t) => now - t < longest);
  for (const w of WINDOWS) {
    const inWindow = list.filter((t) => now - t < w.ms);
    if (inWindow.length >= w.max) {
      hits.set(key, list);
      return { retryAfter: Math.ceil((inWindow[0] + w.ms - now) / 1000), label: w.label };
    }
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) {
    // Eski kullanıcıları temizle (bellek sızıntısını önle)
    for (const [k, v] of hits) if (!v.some((t) => now - t < longest)) hits.delete(k);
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
  const uid = await verifyFirebaseUser(authorization);
  if (!uid) {
    return { status: 401, body: { error: "Yapay zekâ özelliklerini kullanmak için giriş yapmalısınız." } };
  }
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
  return runAction(action, body);
}
