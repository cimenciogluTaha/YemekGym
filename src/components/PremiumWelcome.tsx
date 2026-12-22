// Premium açılınca bir kez: kilit açılır, taca dönüşür, açılan araçlar sırayla işaretlenir.
// Satın alma, davet kodu ve yöneticinin vermesi aynı hak belgesinden geldiği için hepsinde çalışır.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Crown } from 'lucide-react';
import { auth } from '../firebase';
import { PREMIUM_FEATURES, usePremium } from '../utils/premium';
import { premiumMoment } from '../utils/entitlement';
import { useBackClose } from '../utils/backButton';
import { useDarkStage } from '../utils/darkStage';
import { tap } from '../utils/native';
import { reducedMotion } from './Liquid';

const seenKey = (uid: string) => `yemekgym_premium_seen_${uid}`;
const OPEN_MS = 1150; // kilidin açıldığı an (motion.css ile aynı)

/** Hak "yok"tan "var"a geçince kutlamayı açar; zaten premium olan kullanıcıya güncellemeden sonra göstermez. */
export default function PremiumWelcomeWatcher({ onExplore }: { onExplore: () => void }) {
  const p = usePremium();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (p.loading || !uid || !navigator.onLine) return;
    const key = seenKey(uid);
    if (premiumMoment(localStorage.getItem(key), p.isPremium)) setOpen(true);
    try { localStorage.setItem(key, p.isPremium ? '1' : '0'); } catch { /* depolama dolu */ }
  }, [p.loading, p.isPremium]);
  if (!open || !p.isPremium) return null;
  return <PremiumWelcome daysLeft={p.daysLeft} onClose={() => setOpen(false)} onExplore={() => { setOpen(false); onExplore(); }} />;
}

function PremiumWelcome({ daysLeft, onClose, onExplore }: { daysLeft: number; onClose: () => void; onExplore: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  useBackClose(true, onClose);
  useDarkStage('#14100A');
  useEffect(() => {
    root.current?.focus();
    if (reducedMotion()) { tap('success'); return; }
    let live = true;
    const id = setTimeout(() => {
      tap('success');
      import('canvas-confetti').then(({ default: confetti }) => {
        if (live) confetti({ particleCount: 70, spread: 100, startVelocity: 32, gravity: 0.8, scalar: 0.8, origin: { y: 0.3 }, zIndex: 320, colors: ['#F2C46D', '#FFE9B8', '#C98A1E', '#FFFFFF'] });
      }).catch(() => { /* çevrimdışı */ });
    }, OPEN_MS);
    return () => { live = false; clearTimeout(id); };
  }, []);

  return createPortal(
    <div ref={root} className="crowning" role="dialog" aria-modal="true" aria-labelledby="crowning-title" tabIndex={-1} data-no-swipe
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="crowning-body">
        <div className="crowning-badge" aria-hidden>
          <span className="crowning-halo" />
          <svg className="crowning-ring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="56" pathLength={100} /></svg>
          <svg className="crowning-lock" viewBox="0 0 24 24">
            <path className="shackle" d="M8 11V7.5a4 4 0 0 1 8 0V11" />
            <rect x="5" y="11" width="14" height="10" rx="2.5" />
          </svg>
          <Crown className="crowning-crown" />
        </div>
        <h2 id="crowning-title">Premium açıldı</h2>
        <p className="crowning-days">{daysLeft} gün boyunca tüm araçlar senin.</p>
        <ul>
          {Object.entries(PREMIUM_FEATURES).map(([id, label], i) => (
            <li key={id} style={{ animationDelay: `${1.75 + i * 0.11}s` }}><Check aria-hidden /> <span>{label}</span></li>
          ))}
        </ul>
        <div className="crowning-actions">
          <button type="button" className="crowning-go" onClick={onExplore}>Araçları keşfet</button>
          <button type="button" className="crowning-later" onClick={onClose}>Sonra bakarım</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
