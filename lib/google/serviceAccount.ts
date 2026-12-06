// Servis hesabıyla Google erişim belirteci (firebase-admin yok: jose ile JWT, soğuk başlangıç küçük).
// Ortam değişkeni: FIREBASE_SERVICE_ACCOUNT (servis hesabı JSON'u). Gereken roller:
// Firebase Cloud Messaging API Admin + Cloud Datastore User. Anahtar yalnızca sunucuda (Vercel) durur.
import { SignJWT, importPKCS8 } from "jose";

export const projectId = () => process.env.FIREBASE_PROJECT_ID || "yemekgym-48c92";
export const DB = () => `https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents`;
export const serviceAccountConfigured = () => !!process.env.FIREBASE_SERVICE_ACCOUNT;

// ─── Google erişim belirteci (servis hesabı) ──────────────────────
let cached: { token: string; exp: number } | null = null;

export async function accessToken(): Promise<string> {
  if (cached && cached.exp - 60_000 > Date.now()) return cached.token;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("push_not_configured");
  const sa = JSON.parse(raw);
  const key = await importPKCS8(String(sa.private_key).replace(/\\n/g, "\n"), "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore",
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!r.ok) throw new Error(`oauth_${r.status}`);
  const j: any = await r.json();
  cached = { token: j.access_token, exp: Date.now() + Number(j.expires_in || 3600) * 1000 };
  return cached.token;
}

