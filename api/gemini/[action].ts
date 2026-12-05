import type { VercelRequest, VercelResponse } from '@vercel/node';
import { runAction } from '../../lib/ai/handlers.js';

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
  const result = await runAction(action ?? '', req.body);
  return res.status(result.status).json(result.body);
}
