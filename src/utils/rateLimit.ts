// Topluluk yazımlarında hız sınırı (spam ve ücretsiz Firestore kotasının tüketilmesine karşı).
// Asıl denetim firestore.rules'ta: tarif/yorum/istek/düello, AYNI işlemde rateLimits/{uid} belgesine
// sunucu saati yazılmadan ve önceki kayıttan bu yana yeterli süre geçmeden kabul edilmez.
// Buradaki bellek sayacı yalnızca kullanıcıya "şu kadar saniye bekle" diyebilmek için.
import { doc, serverTimestamp, type WriteBatch } from 'firebase/firestore';
import { db } from '../firebase';

export type RateKey = 'recipeAt' | 'commentAt' | 'friendAt' | 'duelAt' | 'reportAt';

/** firestore.rules'taki stampOk süreleriyle aynı olmalı */
export const RATE_GAP_MS: Record<RateKey, number> = {
  recipeAt: 60_000,
  commentAt: 5_000,
  friendAt: 10_000,
  duelAt: 30_000,
  reportAt: 10_000,
};

const last = new Map<RateKey, number>();

/** Bu işlemle birlikte kişinin zaman damgasını sunucu saatine ayarlar (kurallar bunu şart koşar). */
export function stampRate(batch: WriteBatch, uid: string, key: RateKey): void {
  batch.set(doc(db, 'rateLimits', uid), { [key]: serverTimestamp() }, { merge: true });
}

/** Bu oturumda son yazımdan beri süre dolmadıysa kalan saniye, dolduysa 0. */
export function rateWaitSeconds(key: RateKey, now = Date.now()): number {
  const t = last.get(key);
  if (t == null) return 0;
  const left = RATE_GAP_MS[key] - (now - t);
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

/** Başarılı yazımdan sonra çağrılır. */
export function markRate(key: RateKey, now = Date.now()): void {
  last.set(key, now);
}

export const rateWaitMessage = (s: number) => `Biraz bekle: ${s} saniye sonra tekrar deneyebilirsin.`;
