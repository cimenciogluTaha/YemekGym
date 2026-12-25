// Premium hakları: entitlements/{uid} belgesi (Firestore kuralları kullanıcının kendine premium vermesini engeller).
// Premium yalnızca davet koduyla, yöneticinin vermesiyle ya da satın almayla açılır; ücretsiz deneme yok.
//  plan: 'trial'   → eski ücretsiz deneme kaydı (2026-12'de kaldırıldı): hak VERMEZ
//  plan: 'invite'  → davet kodu (süresi koda göre)
//  plan: 'premium' → ücretli abonelik (yalnızca sunucu/yönetici yazar; ödeme bağlanınca, bkz. billing.ts)
import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, writeBatch, increment, getDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../firebase';
import { toEntitlement } from './entitlement';
export { toEntitlement };

export type PremiumPlan = 'trial' | 'invite' | 'premium';

/** Hangi özellikler premium? Değiştirmek için yalnızca bu listeyi düzenle. */
export const PREMIUM_FEATURES = {
  autoplan: 'Haftalık programın tartıya göre ayarlanması',
  charts: 'Biyometrik grafikler',
  sleep: 'Sirkadyen ritim ve uyku analizi',
  prices: 'Fiş tarama, market fiyat karşılaştırma ve bütçe listesi',
  report: 'Diyetisyen için PDF rapor ve yapay zekâ özeti',
  micros: 'Mikro besin takibi (lif, tuz, vitamin, mineral)',
  projection: 'Hedef tarihi tahmini',
  strength: 'Güç rekorları (1RM)',
} as const;
export type PremiumFeature = keyof typeof PREMIUM_FEATURES;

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
}

const EMPTY: Entitlement = { plan: null, expiresAt: null, trialUsed: false };


function derive(e: Entitlement, loading: boolean): PremiumState {
  const now = Date.now();
  const isPremium = !!e.plan && e.plan !== 'trial' && e.expiresAt != null && e.expiresAt > now;
  return {
    ...e,
    loading,
    isPremium,
    daysLeft: isPremium ? Math.ceil((e.expiresAt! - now) / DAY) : 0,
  };
}

/** Bu hesabın bu telefonda sunucudan öğrenilmiş son hakkı; hiç öğrenilmediyse null. */
function readCache(): Entitlement | null {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    return c && c.uid === auth.currentUser?.uid ? c.value : null;
  } catch {
    return null;
  }
}
/** Sunucudan yanıt yokken: bilinen son hak geçerli; hiç bilinmiyorsa "premium değil" denmez, beklenir (internet yoksa kilitli). */
const unknown = (): PremiumState => { const c = readCache(); return derive(c ?? EMPTY, !c && navigator.onLine); };

/** Oturumdaki kullanıcının premium durumunu canlı izler (çevrimdışıyken son bilinen durum). */
export function usePremium(): PremiumState {
  const [state, setState] = useState<PremiumState>(() => derive(readCache() ?? EMPTY, true));

  useEffect(() => {
    let unsubDoc: (() => void) | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined, tries = 0;
    const listen = (uid: string) => {
      unsubDoc = onSnapshot(
        doc(db, 'entitlements', uid),
        { includeMetadataChanges: true }, // önbellekten "yok" gelirse sunucunun "yok"u da ayrıca bildirilsin
        (snap) => {
          const { fromCache } = snap.metadata;
          if (!snap.exists() && fromCache) { setState(unknown()); return; }
          tries = 0;
          const e = toEntitlement(snap.exists() ? snap.data() : null);
          try { localStorage.setItem(CACHE_KEY, JSON.stringify({ uid, value: e })); } catch { /* yok say */ }
          setState(derive(e, false));
        },
        (err) => { // dinleyici hatadan sonra kapanır: yeniden bağlanılmazsa uygulama kapanana dek kilitli kalırdı
          console.warn('[premium] okunamadı, yeniden denenecek:', err?.code);
          const s = unknown();
          setState(tries < 4 ? s : { ...s, loading: false });
          retry = setTimeout(() => listen(uid), Math.min(60_000, 1000 * 2 ** tries++));
        }
      );
    };
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      unsubDoc?.();
      unsubDoc = null;
      clearTimeout(retry);
      tries = 0;
      if (!u) { setState(derive(EMPTY, false)); return; }
      setState(derive(readCache() ?? EMPTY, true));
      listen(u.uid);
    });
    const onVisible = () => { if (!document.hidden) setState((s) => derive(s, s.loading)); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { unsubAuth(); unsubDoc?.(); clearTimeout(retry); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  // Süre dolunca ekranı güncelle: dakikada bir yoklamak yerine bitiş anına (en çok 1 saate) kurulur
  useEffect(() => {
    if (!state.isPremium || state.expiresAt == null) return;
    const id = setTimeout(() => setState((s) => derive(s, s.loading)), Math.min(3_600_000, Math.max(0, state.expiresAt - Date.now()) + 500));
    return () => clearTimeout(id);
  }, [state]);

  return state;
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
