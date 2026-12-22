import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from './Liquid';

export type Mood = 'idle' | 'talk' | 'listen' | 'think' | 'happy' | 'oops';
type Act = 'blink' | 'look' | 'wave' | 'lift' | 'hop';

const LENGTH: Record<Act, number> = { blink: 140, look: 900, wave: 1300, lift: 1800, hop: 700 };
const IDLE: Act[] = ['blink', 'look', 'blink', 'wave', 'blink', 'lift', 'blink', 'hop'];

/**
 * YemekGym maskotu: logodaki yaprak ve dambıldan doğan filiz. Boştayken arada bir göz kırpar, el sallar,
 * dambıl kaldırır; dokunulmazsa bir turdan sonra (pil için) yalnızca göz kırpar, ekranda görünmüyorken hiç çalışmaz. `poke` artınca hemen bir hareket yapar.
 */
export default function Mascot({ mood = 'idle', poke = 0 }: { mood?: Mood; poke?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [act, setAct] = useState<Act | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    setAct(null);
    if (!visible || reducedMotion()) return;
    const acts: Act[] = mood === 'idle' ? IDLE : ['blink'];
    let i = 0, id = 0;
    const play = (a: Act) => { setAct(a); id = window.setTimeout(() => { setAct(null); wait(); }, LENGTH[a]); };
    const wait = () => { id = window.setTimeout(() => { if (document.hidden) wait(); else play(acts[i++] ?? 'blink'); }, (i < acts.length ? 1800 : 5000) + Math.random() * 1800); };
    if (mood === 'idle') play(poke ? (['hop', 'lift', 'wave'] as const)[poke % 3] : 'wave'); else wait();
    return () => clearTimeout(id);
  }, [visible, mood, poke]);

  const open = mood === 'talk' || mood === 'happy';
  return (
    <svg ref={ref} viewBox="0 0 140 146" className="mascot" data-mood={mood} data-act={act ?? undefined} aria-hidden>
      <ellipse cx="70" cy="140" rx="34" ry="4.5" fill="#000" opacity=".22" />
      <g className="m-all">
        <g className="m-leaves">
          <path d="M70 42C69 32 69 27 71 20" stroke="#0B8A5B" strokeWidth="5" strokeLinecap="round" fill="none" />
          <path d="M70 25C52 27 41 18 39 3c17-2 30 6 31 22z" fill="#12B77A" />
          <path d="M71 23C72 10 82 2 98 4c0 14-11 22-27 19z" fill="#4BE6A4" />
        </g>
        <path d="M53 126v9M87 126v9" stroke="#0B8A5B" strokeWidth="11" strokeLinecap="round" />
        <path d="M70 38c27 0 43 20 43 48 0 29-17 46-43 46S27 115 27 86c0-28 16-48 43-48z" fill="#1CCB86" />
        <path d="M70 99c16 0 26 6 28 17-7 10-16 14-28 14s-21-4-28-14c2-11 12-17 28-17z" fill="#8CF2C4" />
        <path d="M32 61c8-13 21-20 38-20s30 7 38 20l2 8C100 58 87 52 70 52s-30 6-40 17z" fill="#4B55E0" />
        <g className="m-eyes">
          <ellipse cx="53" cy="75" rx="11" ry="12.5" fill="#fff" /><ellipse cx="87" cy="75" rx="11" ry="12.5" fill="#fff" />
          <g className="m-pupils">
            <circle cx="55" cy="76" r="6" fill="#0F1D2B" /><circle cx="85" cy="76" r="6" fill="#0F1D2B" />
            <circle cx="57.5" cy="73.5" r="2" fill="#fff" /><circle cx="87.5" cy="73.5" r="2" fill="#fff" />
          </g>
        </g>
        <ellipse cx="39" cy="90" rx="5.5" ry="3.5" fill="#FF8A7A" opacity=".75" /><ellipse cx="101" cy="90" rx="5.5" ry="3.5" fill="#FF8A7A" opacity=".75" />
        {open ? (
          <g className="m-mouth-open"><path d="M58 87h24c0 9-5 14-12 14s-12-5-12-14z" fill="#0F1D2B" /><path d="M63 98c2-3 12-3 14 0-2 2-4 3-7 3s-5-1-7-3z" fill="#FF7A6B" /></g>
        ) : (
          <path d={mood === 'oops' ? 'M61 95c5-6 13-6 18 0' : mood === 'think' ? 'M64 93h11' : 'M59 89c5 8 17 8 22 0'} stroke="#0F1D2B" strokeWidth="4" strokeLinecap="round" fill="none" />
        )}
        <g className="m-bell"><path d="M34 32h72" stroke="#C9D2DE" strokeWidth="5" /><path d="M30 20v24M110 20v24" stroke="#4B55E0" strokeWidth="9" strokeLinecap="round" /><path d="M20 25v14M120 25v14" stroke="#7C86FF" strokeWidth="7" strokeLinecap="round" /></g>
        <path className="m-arm-l" d="M32 88c-9 6-12 14-11 23" stroke="#12B77A" strokeWidth="11" strokeLinecap="round" fill="none" />
        <path className="m-arm-r" d="M108 88c9 6 12 14 11 23" stroke="#12B77A" strokeWidth="11" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
}

/** Sohbet balonlarının yanındaki küçük, hareketsiz yüz */
export function MascotFace() {
  return (
    <svg viewBox="24 0 92 104" className="w-6 h-6" aria-hidden>
      <path d="M70 25C52 27 41 18 39 3c17-2 30 6 31 22z" fill="#12B77A" /><path d="M71 23C72 10 82 2 98 4c0 14-11 22-27 19z" fill="#4BE6A4" />
      <path d="M71 20v24" stroke="#0B8A5B" strokeWidth="5" />
      <path d="M70 34c27 0 43 16 43 38S97 104 70 104 27 94 27 72s16-38 43-38z" fill="#1CCB86" />
      <circle cx="53" cy="68" r="8" fill="#0F1D2B" /><circle cx="87" cy="68" r="8" fill="#0F1D2B" />
      <path d="M58 84c5 8 19 8 24 0" stroke="#0F1D2B" strokeWidth="5" strokeLinecap="round" fill="none" />
    </svg>
  );
}
