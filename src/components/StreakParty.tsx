// Filiz'in seri kutlaması: kayıt serisi 7, 14, 30 ve 100. güne ulaştığı an bir kez açılır.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { auth } from '../firebase';
import { useNutrition } from '../contexts/NutritionContext';
import { streak } from '../utils/logStore';
import { flameStage } from '../utils/flame';
import { partyStep } from '../utils/streakParty';
import { getReminderSettings, requestReminderPermission, saveReminderSettings } from '../utils/reminders';
import { useBackClose } from '../utils/backButton';
import { useDarkStage } from '../utils/darkStage';
import { tap } from '../utils/native';
import { growFiliz } from '../utils/filiz';
import { t } from '../i18n';
import { reducedMotion } from './Liquid';
import CountUp from './CountUp';
import Mascot from './Mascot';
import toast from 'react-hot-toast';

const partyKey = (uid: string) => `yemekgym_streak_party_${uid}`;

export default function StreakPartyWatcher({ onReminders }: { onReminders: () => void }) {
  const { dailyLog } = useNutrition();
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => {
    let id = 0;
    const check = () => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      // Başka bir pencere ya da antrenman açıkken araya girmez
      if (document.hidden || document.querySelector('[aria-modal="true"], .workout-live')) { id = window.setTimeout(check, 4000); return; }
      const s = streak('logged');
      growFiliz(s.count);
      const key = partyKey(uid), last = Number(localStorage.getItem(key)) || 0;
      const step = partyStep(last, s.count, s.today);
      if (step.last !== last) try { localStorage.setItem(key, String(step.last)); } catch { /* depolama dolu */ }
      if (step.party) setDays(step.party);
    };
    // Kayıt telefona yazılsın ve öğün halkaya uçup insin, sonra kutla
    id = window.setTimeout(check, 1800);
    return () => clearTimeout(id);
  }, [dailyLog]);
  return days === null ? null : <StreakParty days={days} onClose={() => setDays(null)} onReminders={onReminders} />;
}

function StreakParty({ days, onClose, onReminders }: { days: number; onClose: () => void; onReminders: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [offer] = useState(() => !getReminderSettings().streak);
  useBackClose(true, onClose);
  useDarkStage('#0B1512');
  useEffect(() => {
    root.current?.focus();
    tap('success');
    if (reducedMotion()) return;
    let live = true;
    const id = setTimeout(() => import('canvas-confetti').then(({ default: confetti }) => {
      if (live) confetti({ particleCount: 90, spread: 110, startVelocity: 36, gravity: 0.8, scalar: 0.9, origin: { y: 0.45 }, zIndex: 320, colors: ['#1CCB86', '#8CF2C4', '#7C86FF', '#FFA53C', '#FFFFFF'] });
    }).catch(() => { /* çevrimdışı */ }), 350);
    return () => { live = false; clearTimeout(id); };
  }, []);

  const remind = async () => {
    const ok = await requestReminderPermission().catch(() => false);
    if (!ok) { toast.error('Bildirim izni verilmedi. Telefon/tarayıcı ayarlarından açabilirsin.'); return; }
    await saveReminderSettings({ ...getReminderSettings(), streak: true });
    onReminders();
    toast.success('Tamam! Kaydı unuttuğun akşam sana haber vereceğim.');
    onClose();
  };

  return createPortal(
    <div ref={root} className="party" role="dialog" aria-modal="true" aria-labelledby="party-title" tabIndex={-1} data-no-swipe
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="party-body">
        <p className="coach-bubble"><span>{days === 7 ? 'Bir haftayı birlikte devirdik!' : 'Alevin yine büyüdü, helal sana!'}</span></p>
        <div className="party-mascot"><Mascot mood="happy" /></div>
        <h2 id="party-title" className="party-days" data-stage={flameStage(days)}><CountUp value={days} /></h2>
        <p className="party-sub">gün üst üste kayıt</p>
        {days < 100 && <p className="party-note">{t('Sıradaki kutlama: {n}. gün', { n: days === 7 ? 14 : days === 14 ? 30 : 100 })}</p>}
        <div className="party-actions">
          {offer && <button type="button" className="party-go" onClick={remind}>Unutursam Filiz hatırlatsın</button>}
          <button type="button" className={offer ? 'party-later' : 'party-go'} onClick={onClose}>Devam et</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
