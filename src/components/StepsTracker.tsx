import { memo, useEffect, useRef, useState } from 'react';
import { Check, Footprints, Undo2, Zap } from 'lucide-react';
import { useCountUp, useSeen } from './Liquid';
import { TRAIL, trailState } from '../utils/stepTrail';
import { tap } from '../utils/native';
import { LOCALE } from '../i18n';

// Sağ ayak izi (taban + topuk); sol iz aynalanır
const SOLE = 'M-1.2 -7.4 C2.6 -8.2 4.2 -4.6 3.5 -1.4 C3 .8 1.8 1.7 -.4 1.5 C-2.8 1.2 -3.5 -1 -3.6 -3.2 C-3.6 -5.4 -2.8 -7 -1.2 -7.4 Z';
const HEEL = 'M-.2 3 C1.9 3 2.7 4.3 2.4 5.8 C2.1 7.3 1 8 -.2 7.8 C-1.7 7.6 -2.3 6.4 -2.2 5 C-2.1 3.7 -1.4 3 -.2 3 Z';

function Trail({ steps, goal, label }: { steps: number; goal: number; label: string }) {
  const { full, part } = trailState(steps, goal);
  // Yeni basılan izler patika boyunca sırayla belirir: her iz kendi gecikmesini ilk basıldığında alır
  const delays = useRef<number[]>([]);
  const prev = useRef(full);
  for (let i = prev.current; i < full; i++) delays.current[i] = (i - prev.current) * 90;
  useEffect(() => { prev.current = full; }, [full]);
  const done = full >= TRAIL.length;
  return (
    <svg viewBox="0 0 320 104" className="trail" role="img" aria-label={label}>
      {TRAIL.map((p, i) => (
        <g key={i} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.angle.toFixed(1)}) scale(${p.left ? -1.15 : 1.15} 1.15)`}>
          <path d={SOLE} className="trail-empty" /><path d={HEEL} className="trail-empty" />
          {i < full && (
            <g className="trail-print" style={{ animationDelay: `${delays.current[i] || 0}ms` }}><path d={SOLE} /><path d={HEEL} /></g>
          )}
          {i === full && part > 0 && <g style={{ opacity: 0.15 + part * 0.55 }} className="trail-next"><path d={SOLE} /><path d={HEEL} /></g>}
        </g>
      ))}
      <g transform="translate(301 12)">
        <path d="M0 0 V42" className="trail-pole" />
        <path d="M1 1 C6 -2 10 4 16 1 V13 C10 16 6 10 1 13 Z" className="trail-cloth" data-done={done || undefined} />
      </g>
    </svg>
  );
}

const ADDS = [
  { steps: 500, label: 'Kısa yürüyüş', Icon: Footprints },
  { steps: 2000, label: 'Koşu', Icon: Zap },
];

interface Props { steps: number; goal: number; onAddSteps: (amount: number) => void }

function StepsTracker({ steps, goal, onAddSteps }: Props) {
  const card = useRef<HTMLElement>(null);
  const seen = useSeen(steps, card);
  const shown = useCountUp(seen);
  const [history, setHistory] = useState<number[]>([]);
  const left = Math.max(0, goal - steps);
  const done = goal > 0 && left === 0;
  const undo = Math.min(history[history.length - 1] ?? 0, steps);
  const n = (v: number) => v.toLocaleString(LOCALE);
  // Ortalama adım boyu 0,7 m
  const km = ((steps * 0.7) / 1000).toLocaleString(LOCALE, { maximumFractionDigits: 1 });

  const add = (amount: number) => {
    tap(!done && steps + amount >= goal ? 'success' : 'light');
    setHistory((h) => [...h.slice(-19), amount]);
    onAddSteps(amount);
  };

  return (
    <section ref={card} id="steps-tracker-card" className="track-card steps-card" data-done={done || undefined} aria-labelledby="steps-title">
      <div className="steps-head">
        <div>
          <h3 id="steps-title">Adım</h3>
          <p className="track-amount"><span>{n(shown)}</span></p>
        </div>
        <div className="steps-side">
          <p className="track-muted">Hedef {n(goal)}</p>
          {steps > 0 && <p className="track-muted">{`Yaklaşık ${km} km`}</p>}
        </div>
      </div>
      <Trail steps={seen} goal={goal} label={`Adım: ${steps} / ${goal}`} />
      <div className="steps-foot">
        <p className="track-left" aria-live="polite">
          {done ? <><Check aria-hidden /> <span>Bugünkü hedef tamam</span></> : <span>{`${n(left)} adım kaldı`}</span>}
        </p>
        {undo > 0 && (
          <button type="button" className="track-undo" onClick={() => { tap('light'); setHistory((h) => h.slice(0, -1)); onAddSteps(-undo); }}>
            <Undo2 aria-hidden /> <span>Geri al</span>
          </button>
        )}
      </div>
      <div className="track-chips">
        {ADDS.map(({ steps: s, label, Icon }) => (
          <button key={s} type="button" onClick={() => add(s)} aria-label={`${s} adım ekle`}>
            <Icon aria-hidden />
            <b>+{n(s)}</b>
            <span>{label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default memo(StepsTracker, (a, b) => a.steps === b.steps && a.goal === b.goal);
