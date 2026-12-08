// Topluluk fiyatları (istemci). Sunucu tarafı ve gizlilik kuralları: lib/prices/community.ts.
// Paylaşım varsayılan olarak KAPALI; kullanıcı Fiyatlar sekmesinden açar. Kapatınca katkıları silinir.
import { auth } from '../firebase';
import { API_BASE } from './aiClient';
import type { PriceEntry } from './pantry';

export const SHARE_PRICES_KEY = 'yemekgym_share_prices';

export interface StoreStat { store: string; median: number; contributors: number; latest: number }
/** Anahtar: "eşleştirme|birim" (birim: kg ya da adet) */
export type CommunityPrices = Record<string, StoreStat[]>;

export const sharingEnabled = () => localStorage.getItem(SHARE_PRICES_KEY) === '1';

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const token = await auth.currentUser?.getIdToken().catch(() => undefined);
  if (!token) throw new Error('Giriş gerekli.');
  const r = await fetch(`${API_BASE}/api/gemini/community-prices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const data: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error || 'Topluluk fiyatlarına ulaşılamadı.');
  return data as T;
}

/** Fişten kaydedilen fiyatları paylaşır (paylaşım açıksa). Yalnızca ürün anahtarı, zincir adı, fiyat ve gram gider. */
export async function shareEntries(entries: PriceEntry[]): Promise<number> {
  if (!sharingEnabled() || !entries.length) return 0;
  const items = entries.map((e) => ({ match: e.match, store: e.store, price: e.price, grams: e.grams }));
  const r = await call<{ shared?: number }>({ op: 'share', items });
  return r.shared ?? 0;
}

export async function fetchCommunity(matches: string[]): Promise<{ prices: CommunityPrices; disabled?: boolean }> {
  const r = await call<{ prices?: CommunityPrices; disabled?: boolean }>({ op: 'get', matches: matches.slice(0, 30) });
  return { prices: r.prices ?? {}, disabled: r.disabled };
}

/** Paylaşımı kapatır ve bu hesabın tüm katkılarını sunucudan siler. */
export async function stopSharing(): Promise<void> {
  localStorage.setItem(SHARE_PRICES_KEY, '0');
  await call({ op: 'delete' });
}

/** Hesap silinirken: katkıları sil (hata hesabı silmeyi engellemez). */
export async function deleteContributions(): Promise<void> {
  await call({ op: 'delete' }).catch(() => {});
}
