import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { daysToNextFlame, flameStage } from '../utils/flame';
import CountUp from './CountUp';

/**
 * Kayıt serisi alevi. Seri uzadıkça büyür, rengi değişir; bugün kayıt yoksa kısılır.
 * Pil için sürekli oynamaz: ekrana gelince ya da dokununca birkaç saniye dalgalanıp durur (motion.css).
 */
export default function StreakFlame({ days, today, protectedDays }: { days: number; today: boolean; protectedDays: number }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setRun((n) => n + 1); }, { threshold: 0.6 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  const stage = flameStage(days), next = daysToNextFlame(days);
  const hint = days === 0 ? 'Bugün bir öğün kaydet, alevin yansın.'
    : !today ? 'Bugün kayıt ekle, alevin sönmesin.'
    : next === null ? 'En büyük alev sende.'
    : next === 1 ? 'Alevin yarın büyüyecek.'
    : t('Alevin {n} gün sonra büyüyecek.', { n: next });

  return (
    <div className="flame-row">
      <button ref={ref} type="button" className="flame" data-stage={stage} data-dim={(days > 0 && !today) || undefined} onClick={() => setRun((n) => n + 1)} aria-label="Alevi canlandır">
        <svg key={run} viewBox="0 0 64 80" aria-hidden>
          <g className="flame-outer"><path d="M33 3c3 12 21 21 21 43 0 16-10 29-22 29S10 63 10 48c0-10 5-16 9-22 1 6 3 9 6 10-1-12 2-24 8-33z" /></g>
          <g className="flame-mid"><path d="M33 27c2 8 12 13 12 26 0 11-6 19-13 19s-14-7-14-17c0-7 3-10 6-14 1 4 2 5 4 6 0-7 1-14 5-20z" /></g>
          <g className="flame-core"><path d="M32 47c1 5 7 8 7 15 0 6-3 10-7 10s-8-4-8-9c0-6 6-9 8-16z" /></g>
          {stage >= 5 && [[16, 22], [48, 18], [40, 8]].map(([x, y], i) => <circle key={i} className="flame-spark" cx={x} cy={y} r="1.8" style={{ animationDelay: `${i * 0.35}s` }} />)}
        </svg>
      </button>
      <div>
        <p className="flame-count"><CountUp value={days} /> <span>gün kayıt serisi</span></p>
        <p className="flame-hint">{hint}</p>
        {protectedDays > 0 && <p className="flame-hint">🛡️ {t('{n} koruma kullanıldı', { n: protectedDays })}</p>}
      </div>
    </div>
  );
}
