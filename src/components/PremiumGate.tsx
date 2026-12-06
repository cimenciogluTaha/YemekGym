import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Crown, Check, Gift, Sparkles, X, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { PREMIUM_FEATURES, TRIAL_DAYS, startTrial, redeemInviteCode, usePremium, type PremiumFeature } from '../utils/premium';
import { BILLING_ENABLED, PLANS, purchase } from '../utils/billing';
import { useBackCloseWhileMounted } from '../utils/backButton';

const BENEFITS = [
  ...Object.values(PREMIUM_FEATURES),
  'Yeni premium özelliklere ilk erişim',
];

/** Premium değilse içeriğin yerine tanıtım ekranı gösterir. */
export default function PremiumGate({ feature, children }: { feature: PremiumFeature; children: ReactNode }) {
  const p = usePremium();
  const [open, setOpen] = useState(false);

  if (p.isPremium) return <>{children}</>;
  if (p.loading) {
    return <div className="h-48 rounded-3xl bg-white/[0.03] animate-pulse" aria-hidden="true" />;
  }

  return (
    <>
      <div className="rounded-3xl border border-amber-400/30 bg-[#121620] p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-400/15 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6 text-amber-500" aria-hidden />
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-amber-500">Premium</p>
          <h3 className="text-lg font-black text-white mt-1">{PREMIUM_FEATURES[feature]}</h3>
          <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">Bu araç YemekGym Premium'un parçası. {p.canStartTrial ? `${TRIAL_DAYS} gün ücretsiz deneyebilirsin.` : ''}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-400 text-black font-extrabold text-sm"
        >
          <Crown className="w-4 h-4" /> {p.canStartTrial ? 'Ücretsiz dene' : "Premium'a geç"}
        </button>
      </div>
      {open && <Paywall onClose={() => setOpen(false)} />}
    </>
  );
}

export function Paywall({ onClose }: { onClose: () => void }) {
  useBackCloseWhileMounted(onClose);
  const p = usePremium();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);

  const run = async (fn: () => Promise<unknown>, success: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      toast.success(success);
      onClose();
    } catch (e: any) {
      toast.error(e?.message || 'Bir hata oluştu.');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[300] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="YemekGym Premium">
      <div className="w-full sm:max-w-md bg-[#121620] border border-white/10 rounded-t-3xl sm:rounded-3xl p-6 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-amber-500 flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5" /> YemekGym Premium</p>
            <h2 className="text-xl font-black text-white mt-1">Takibini bir üst seviyeye taşı</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Kapat" className="p-2 -m-2 text-gray-400"><X className="w-5 h-5" /></button>
        </div>

        <ul className="space-y-2.5">
          {BENEFITS.map((b) => (
            <li key={b} className="flex items-center gap-2.5 text-sm text-gray-200">
              <span className="w-5 h-5 rounded-full bg-emerald-400/15 flex items-center justify-center shrink-0"><Check className="w-3 h-3 text-emerald-300" /></span>
              {b}
            </li>
          ))}
        </ul>

        {p.canStartTrial && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(startTrial, `🎉 ${TRIAL_DAYS} günlük Premium denemen başladı!`)}
            className="w-full py-3.5 rounded-xl bg-amber-400 text-black font-extrabold text-sm disabled:opacity-60"
          >
            {TRIAL_DAYS} gün ücretsiz dene
          </button>
        )}

        <div className="grid grid-cols-2 gap-3">
          {PLANS.map((plan) => (
            <button
              key={plan.id}
              type="button"
              disabled={!BILLING_ENABLED || busy}
              onClick={() => run(() => purchase(plan), 'Premium etkinleştirildi.')}
              className="relative p-4 rounded-2xl border border-white/10 bg-white/[0.03] text-left disabled:opacity-60"
            >
              {plan.note && <span className="absolute -top-2 right-3 text-[9px] font-bold bg-emerald-400 text-black px-2 py-0.5 rounded-full">{plan.note}</span>}
              <span className="block text-sm font-bold text-white">{plan.title}</span>
              <span className="block text-xs text-gray-400 mt-0.5">{plan.priceLabel}</span>
            </button>
          ))}
        </div>
        {!BILLING_ENABLED && <p className="text-[11px] text-gray-500 text-center -mt-2">Satın alma yakında açılacak.</p>}

        {showCode ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => { e.preventDefault(); run(async () => { const d = await redeemInviteCode(code); return d; }, '🎁 Davet kodu kabul edildi, Premium açıldı!'); }}
          >
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Davet kodu"
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={64}
              className="flex-1 bg-[#1A1E29] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-emerald-400"
            />
            <button type="submit" disabled={busy || !code.trim()} className="px-4 rounded-xl bg-white/10 text-white text-sm font-bold disabled:opacity-50">Kullan</button>
          </form>
        ) : (
          <button type="button" onClick={() => setShowCode(true)} className="w-full text-xs text-gray-400 flex items-center justify-center gap-1.5">
            <Gift className="w-3.5 h-3.5" /> Davet kodum var
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Profilde premium durumu kartı */
export function PremiumStatusCard() {
  const p = usePremium();
  const [open, setOpen] = useState(false);
  if (p.loading) return null;
  const label = p.plan === 'trial' ? 'Ücretsiz deneme' : p.plan === 'invite' ? 'Davet kodu' : 'Premium';
  return (
    <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-4 flex items-center gap-3">
      <Crown className="w-6 h-6 text-amber-500 shrink-0" aria-hidden />
      <div className="flex-1">
        {p.isPremium ? (
          <>
            <p className="text-sm font-bold text-white">YemekGym Premium · {label}</p>
            <p className="text-xs text-gray-400">{p.daysLeft} gün kaldı</p>
          </>
        ) : (
          <>
            <p className="text-sm font-bold text-white">YemekGym Premium</p>
            <p className="text-xs text-gray-400">{p.plan ? 'Premium süren doldu.' : p.canStartTrial ? `${TRIAL_DAYS} gün ücretsiz dene.` : 'Gelişmiş araçların kilidini aç.'}</p>
          </>
        )}
      </div>
      {!p.isPremium && (
        <button type="button" onClick={() => setOpen(true)} className="px-3 py-2 rounded-xl bg-amber-400 text-black text-xs font-extrabold">
          {p.canStartTrial ? 'Dene' : 'İncele'}
        </button>
      )}
      {open && <Paywall onClose={() => setOpen(false)} />}
    </div>
  );
}
