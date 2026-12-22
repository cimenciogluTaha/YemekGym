import { useEffect, useRef, useState } from 'react';

type Phase = 'off' | 'sync' | 'done' | 'on';

/**
 * Saat kartındaki canlı saat. Veri alınırken halkası döner, gelince onay çizer; sonra kalp, saatten okunan
 * gerçek nabzın hızında birkaç kez atıp durur. Nabız kaydı yoksa kalp atmaz.
 */
export default function WatchFace({ connected, syncing, failed, bpm }: { connected: boolean; syncing: boolean; failed: boolean; bpm: number | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const was = useRef(syncing);
  const [after, setAfter] = useState<'sync' | 'done' | null>(null);
  const [run, setRun] = useState(0); // ekrana her gelişte kalp yeniden atar

  useEffect(() => {
    const finished = was.current && !syncing;
    was.current = syncing;
    if (!finished || failed || !connected) return;
    // Okuma çoğu zaman bir an sürer: halka en az bir tur dönsün, sonra onay çizilsin
    setAfter('sync');
    const a = setTimeout(() => setAfter('done'), 800), b = setTimeout(() => setAfter(null), 2300);
    return () => { clearTimeout(a); clearTimeout(b); setAfter(null); };
  }, [syncing, failed, connected]);

  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setRun((n) => n + 1); }, { threshold: 0.6 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  const phase: Phase = syncing ? 'sync' : after ?? (connected ? 'on' : 'off');
  const beat = bpm && bpm >= 30 && bpm <= 230 ? 60 / bpm : null;
  return (
    <div ref={ref} className="watch" data-phase={phase} aria-hidden>
      <svg viewBox="0 0 72 92">
        <path className="w-strap" d="M22 24 25 4h22l3 20M22 68l3 20h22l3-20" />
        <rect className="w-crown" x="63" y="39" width="5" height="13" rx="2.5" />
        <rect className="w-case" x="8" y="18" width="56" height="56" rx="18" />
        <rect className="w-glass" x="12" y="22" width="48" height="48" rx="14.5" />
        <rect className="w-ring" x="15" y="25" width="42" height="42" rx="12" pathLength={100} />
        {phase === 'done' && <path className="w-check" d="M26 47l7 7 14-15" pathLength={100} />}
        {phase === 'on' && (
          <g key={run} className="w-heart" style={beat ? { animationDuration: `${beat.toFixed(2)}s` } : { animation: 'none' }}>
            <path transform={beat ? 'translate(0 -5)' : undefined} d="M36 56c-9-6-13-10-13-16 0-4 3-7 6.5-7 3 0 5 1.6 6.5 4 1.5-2.4 3.5-4 6.5-4 3.5 0 6.5 3 6.5 7 0 6-4 10-13 16z" />
          </g>
        )}
        {phase === 'on' && beat && <text x="36" y="63.5" textAnchor="middle">{bpm}</text>}
        {phase === 'off' && <path className="w-flat" d="M22 46h28" />}
      </svg>
      {phase === 'sync' && <span className="w-dots"><i /><i /><i /></span>}
    </div>
  );
}
