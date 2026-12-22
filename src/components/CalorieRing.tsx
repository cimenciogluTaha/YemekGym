import { memo, useEffect, useRef, useState } from 'react';
import { useCountUp, useSeen } from './Liquid';
import { flightLeft } from '../utils/flyFood';
import { LOCALE } from '../i18n';
import { t } from '../i18n';
import { tap } from '../utils/native';

/** Günlük kalori halkası: eklenen öğün uçup varınca dolar; hedefe (%95–110) ulaşılınca bir kez parlar. */
function CalorieRing({ eaten, goal, onGoal }: { eaten: number; goal: number; onGoal: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const seen = useSeen(eaten, box, 0.4);
  const [arrived, setArrived] = useState(eaten);
  useEffect(() => {
    const id = setTimeout(() => setArrived(seen), flightLeft());
    return () => clearTimeout(id);
  }, [seen]);
  const left = useCountUp(Math.max(0, goal - arrived));
  const part = goal > 0 ? Math.min(1, arrived / goal) : 0;

  const prev = useRef(arrived);
  useEffect(() => {
    const before = prev.current; prev.current = arrived;
    const lo = goal * 0.95, hi = goal * 1.1, el = svg.current;
    if (!(goal > 0 && before < lo && arrived >= lo && arrived <= hi) || !el) return;
    el.classList.remove('ring-hit'); void el.getBoundingClientRect(); el.classList.add('ring-hit');
    tap('success');
    onGoal();
  }, [arrived, goal]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={box} id="calorie-ring" className="relative flex items-center justify-center">
      <svg ref={svg} viewBox="0 0 160 160" onAnimationEnd={(e) => e.currentTarget.classList.remove('ring-hit')} className="w-40 h-40 -rotate-90"
        role="img" aria-label={`${t('Kcal Kaldı')}: ${Math.max(0, goal - eaten)}`}>
        <circle cx="80" cy="80" r="74" stroke="currentColor" strokeWidth="6" fill="transparent" className="text-gray-800" />
        {part > 0 && <circle cx="80" cy="80" r="74" pathLength={100} stroke="currentColor" strokeWidth="8" strokeLinecap="round" fill="transparent"
          strokeDasharray="100 100" strokeDashoffset={100 * (1 - part)} className="calorie-arc text-emerald-500" />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        <span className="text-3xl font-extrabold tracking-tight text-white tabular-nums">{left.toLocaleString(LOCALE)}</span>
        <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Kcal Kaldı</span>
      </div>
    </div>
  );
}
export default memo(CalorieRing, (a, b) => a.eaten === b.eaten && a.goal === b.goal);
