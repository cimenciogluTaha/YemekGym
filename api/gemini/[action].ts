import type { IncomingMessage, ServerResponse } from 'node:http';

// Vercel Node çalışma zamanının eklediği alanlar (yalnızca kullanılanlar). @vercel/node paketi
// yalnızca bu tipler için gerekiyordu; açık barındıran bağımlılıklarıyla birlikte kaldırıldı.
type VercelRequest = IncomingMessage & { query: Record<string, string | string[] | undefined>; body: unknown };
type VercelResponse = ServerResponse & { status(code: number): VercelResponse; json(body: unknown): VercelResponse };
import { handleAIRequest } from '../../lib/ai/gateway.js';
import { handleNotify } from '../../lib/push/notify.js';
import { handleBillingWebhook } from '../../lib/billing/revenuecat.js';
import { handleCommunityPrices } from '../../lib/prices/community.js';

// Android (Capacitor) uygulaması API'yi farklı bir origin'den çağırır; yalnızca onlara izin ver.
const ALLOWED_ORIGINS = new Set(['capacitor://localhost', 'https://localhost', 'http://localhost']);

// Vercel sunucusuz fonksiyonu: tüm mantık lib/ai/handlers.ts içinde (server.ts ile ortak).
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const action = Array.isArray(req.query.action) ? req.query.action[0] : req.query.action;
  // Anlık bildirim ayrı bir Vercel fonksiyonu açmadan aynı uçtan geçer (Hobby planı fonksiyon sınırı)
  // Ödeme bildirimi de aynı uçtan; REVENUECAT_WEBHOOK_SECRET tanımlanana dek kapalı (503)
  const result: { status: number; body: unknown; headers?: Record<string, string> } = action === 'notify'
    ? await handleNotify(req.body, req.headers.authorization)
    : action === 'billing-webhook'
      ? await handleBillingWebhook(req.body, req.headers.authorization)
      : action === 'community-prices'
        ? await handleCommunityPrices(req.body, req.headers.authorization)
        : await handleAIRequest(action ?? '', req.body, req.headers.authorization);
  for (const [k, v] of Object.entries(result.headers ?? {})) res.setHeader(k, v);
  return res.status(result.status).json(result.body);
}
