// Saf (Firebase'siz) hak yardımcıları: hem uygulama hem testler kullanır.
import type { Entitlement } from './premium';

const DAY = 86_400_000;
const EMPTY: Entitlement = { plan: null, expiresAt: null, trialUsed: false };

export function toEntitlement(data: any): Entitlement {
  if (!data) return EMPTY;
  const started = data.startedAt?.toMillis?.() ?? (typeof data.startedAt === 'number' ? data.startedAt : null);
  const days = Number(data.days) || 0;
  return {
    plan: (['trial', 'invite', 'premium'] as const).includes(data.plan) ? data.plan : null,
    // Ücretsiz deneme kaldırıldı: eski deneme kayıtları hak vermez
    expiresAt: data.plan !== 'trial' && started != null && days > 0 ? started + days * DAY : null,
    trialUsed: data.trialUsed === true,
  };
}

// Karıştırılabilecek karakterler (0/O, 1/I/L) yok
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Tahmin edilemez davet kodu (kriptografik rastgele, varsayılan 12 karakter ≈ 59 bit). */
export function genInviteCode(len = 12, rand: (n: Uint32Array) => Uint32Array = (a) => crypto.getRandomValues(a)): string {
  const out: string[] = [];
  // Modulo sapması olmasın: alfabe boyunun katının altındaki değerler kabul edilir
  const max = Math.floor(0x1_0000_0000 / CODE_ALPHABET.length) * CODE_ALPHABET.length;
  while (out.length < len) {
    for (const v of rand(new Uint32Array(len))) {
      if (v < max && out.length < len) out.push(CODE_ALPHABET[v % CODE_ALPHABET.length]);
    }
  }
  return out.join('');
}

/** Kutlama anı: bu kullanıcı bu telefonda en son premium değildi ('0'), şimdi premium. Hiç kayıt yoksa (null) gösterilmez. */
export const premiumMoment = (seen: string | null, isPremium: boolean): boolean => seen === '0' && isPremium;

/** Hak belgesinin okunur durumu. */
export function describeEntitlement(data: any, now = Date.now()): { label: string; active: boolean; daysLeft: number } {
  const e = toEntitlement(data);
  if (!e.plan) return { label: 'Yok', active: false, daysLeft: 0 };
  const name = e.plan === 'premium' ? 'Premium' : 'Davet';
  if (e.plan === 'trial') return { label: 'Deneme (kaldırıldı)', active: false, daysLeft: 0 };
  if (e.expiresAt == null) return { label: `${name} (geri alındı)`, active: false, daysLeft: 0 };
  const active = e.expiresAt > now;
  const daysLeft = active ? Math.ceil((e.expiresAt - now) / DAY) : 0;
  return { label: active ? `${name} · ${daysLeft} gün` : `${name} (bitti)`, active, daysLeft };
}


/** Yönetici ekleme sonrası toplam gün: etkin hakkın kalan günü + eklenen (en çok 400). 0 → geri al. */
export function premiumDaysAfter(current: any, addDays: number, now = Date.now()): number {
  if (!(addDays > 0)) return 0;
  const left = describeEntitlement(current, now).daysLeft;
  return Math.min(400, left + Math.round(addDays));
}
