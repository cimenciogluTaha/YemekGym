// Premium hakları: entitlements/{uid} belgesi (Firestore kuralları kullanıcının kendine premium vermesini engeller).
//  plan: 'trial'   → 14 günlük ücretsiz deneme (hesap başına bir kez)
//  plan: 'invite'  → davet kodu (süresi koda göre)
//  plan: 'premium' → ücretli abonelik (yalnızca sunucu/yönetici yazar; ödeme bağlanınca, bkz. billing.ts)
import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc, serverTimestamp, writeBatch, increment, getDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../firebase';

export type PremiumPlan = 'trial' | 'invite' | 'premium';

/** Hangi özellikler premium? Değiştirmek için yalnızca bu listeyi düzenle. */
export const PREMIUM_FEATURES = {
  charts: 'Biyometrik grafikler',
  sleep: 'Sirkadyen ritim ve uyku analizi',
  shopping: 'Akıllı alışveriş listesi',
  report: 'Yapay zekâ sağlık özeti',
  micros: 'Mikro besin takibi (lif, tuz, vitamin, mineral)',
  projection: 'Hedef tarihi tahmini',
  strength: 'Güç rekorları (1RM)',
} as const;
export type PremiumFeature = keyof typeof PREMIUM_FEATURES;

export const TRIAL_DAYS = 14;
const DAY = 86_400_000;
const CACHE_KEY = 'yemekgym_entitlement';

export interface Entitlement {
  plan: PremiumPlan | null;
  /** Bitiş zamanı (ms). null: hak yok */
  expiresAt: number | null;
  trialUsed: boolean;
}

export interface PremiumState extends Entitlement {
  loading: boolean;
  isPremium: boolean;
  daysLeft: number;
  canStartTrial: boolean;
}

const EMPTY: Entitlement = { plan: null, expiresAt: null, trialUsed: false };

function toEntitlement(data: any): Entitlement {
  if (!data) return EMPTY;
  const started = data.startedAt?.toMillis?.() ?? (typeof data.startedAt === 'number' ? data.startedAt : null);
  const days = Number(data.days) || 0;
  return {
    plan: (['trial', 'invite', 'premium'] as const).includes(data.plan) ? data.plan : null,
    expiresAt: started != null && days > 0 ? started + days * DAY : null,
    trialUsed: data.trialUsed === true,
  };
}

function derive(e: Entitlement, loading: boolean): PremiumState {
  const now = Date.now();
  const isPremium = !!e.plan && e.expiresAt != null && e.expiresAt > now;
  return {
    ...e,
    loading,
    isPremium,
    daysLeft: isPremium ? Math.ceil((e.expiresAt! - now) / DAY) : 0,
    // Belge hiç yoksa deneme başlatılabilir (kural da yalnızca "oluşturma"ya izin verir)
    canStartTrial: !loading && e.plan == null && !e.trialUsed,
  };
}

function readCache(): Entitlement {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    return c && c.uid === auth.currentUser?.uid ? c.value : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** Oturumdaki kullanıcının premium durumunu canlı izler (çevrimdışıyken son bilinen durum). */
export function usePremium(): PremiumState {
  const [state, setState] = useState<PremiumState>(() => derive(readCache(), true));

  useEffect(() => {
    let unsubDoc: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      unsubDoc?.();
      unsubDoc = null;
      if (!u) { setState(derive(EMPTY, false)); return; }
      setState(derive(readCache(), true));
      unsubDoc = onSnapshot(
        doc(db, 'entitlements', u.uid),
        (snap) => {
          const e = toEntitlement(snap.exists() ? snap.data() : null);
          try { localStorage.setItem(CACHE_KEY, JSON.stringify({ uid: u.uid, value: e })); } catch { /* yok say */ }
          setState(derive(e, false));
        },
        () => setState((s) => ({ ...s, loading: false }))
      );
    });
    // Süre dolunca ekranı güncelle
    const tick = setInterval(() => setState((s) => derive(s, s.loading)), 60_000);
    return () => { unsubAuth(); unsubDoc?.(); clearInterval(tick); };
  }, []);

  return state;
}

/** 14 günlük ücretsiz denemeyi başlatır (hesap başına bir kez). */
export async function startTrial(): Promise<void> {
  const u = auth.currentUser;
  if (!u) throw new Error('Önce giriş yapmalısın.');
  try {
    await setDoc(doc(db, 'entitlements', u.uid), {
      plan: 'trial', startedAt: serverTimestamp(), days: TRIAL_DAYS, trialUsed: true,
    });
  } catch (e: any) {
    if (e?.code === 'permission-denied') throw new Error('Ücretsiz deneme hakkını daha önce kullanmışsın.');
    throw new Error('Deneme başlatılamadı. İnternet bağlantını kontrol et.');
  }
}

/** Davet kodunu kullanır. Kod büyük/küçük harf duyarlıdır, boşluklar yok sayılır. */
export async function redeemInviteCode(raw: string): Promise<number> {
  const u = auth.currentUser;
  if (!u) throw new Error('Önce giriş yapmalısın.');
  const code = raw.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(code)) throw new Error('Kod geçersiz.');

  const codeRef = doc(db, 'inviteCodes', code);
  const snap = await getDoc(codeRef).catch(() => null);
  if (!snap?.exists()) throw new Error('Bu davet kodu bulunamadı.');
  const { days, maxUses, uses } = snap.data() as { days: number; maxUses: number; uses: number };
  if (uses >= maxUses) throw new Error('Bu davet kodunun kullanım hakkı dolmuş.');

  const entRef = doc(db, 'entitlements', u.uid);
  const current = await getDoc(entRef).catch(() => null);
  const cur = current?.exists() ? current.data() : null;
  if (cur?.plan === 'premium') throw new Error('Zaten ücretli premium üyesisin.');

  const b = writeBatch(db);
  b.update(codeRef, { uses: increment(1) });
  b.set(doc(db, 'inviteCodes', code, 'redemptions', u.uid), { at: serverTimestamp() });
  b.set(entRef, { plan: 'invite', startedAt: serverTimestamp(), days, trialUsed: cur?.trialUsed === true, code });
  try {
    await b.commit();
  } catch (e: any) {
    if (e?.code === 'permission-denied') throw new Error('Bu kodu daha önce kullanmışsın ya da kodun süresi dolmuş.');
    throw new Error('Kod kullanılamadı. İnternet bağlantını kontrol et.');
  }
  return days;
}
