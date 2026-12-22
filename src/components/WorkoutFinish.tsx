// Antrenman bitince: çalışan kaslar 3D figürde tek tek yanar, sayılar sayarak gelir, özet görsel olarak paylaşılır.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Share2, Trophy } from 'lucide-react';
import toast from 'react-hot-toast';
import { REGION_BY_ID, type RegionId } from '../utils/bodyRegions';
import type { SessionSummary } from '../utils/sessionSummary';
import { useFigureSex } from '../utils/figureSex';
import { useBackClose } from '../utils/backButton';
import { useDarkStage } from '../utils/darkStage';
import { shareWorkout } from '../utils/shareCard';
import { isShareCancel } from '../utils/shareFile';
import { tap } from '../utils/native';
import { reducedMotion } from './Liquid';
import CountUp from './CountUp';

const Body3D = lazy(() => import('./Body3D'));
const NO_LOAD = {};
const noop = () => {};
const STEP_MS = 420;

export default function WorkoutFinish({ summary, onClose }: { summary: SessionSummary; onClose: () => void }) {
  const { regions, prs } = summary;
  const sex = useFigureSex();
  const [figure, setFigure] = useState(regions.length > 0);
  const [ready, setReady] = useState(!regions.length);
  const [lit, setLit] = useState<Set<RegionId>>(new Set());
  const [busy, setBusy] = useState(false);
  const capture = useRef<(() => HTMLCanvasElement | null) | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useBackClose(true, onClose);
  useDarkStage('#0D1613');

  useEffect(() => {
    tap('success');
    root.current?.focus();
    // Model yüklenemezse de kas adları gelsin
    const id = setTimeout(() => setReady(true), 4000);
    return () => clearTimeout(id);
  }, []);

  // Kaslar en çok çalışandan başlayarak sırayla yanar
  useEffect(() => {
    if (!ready || lit.size >= regions.length) return;
    if (reducedMotion()) { setLit(new Set(regions)); return; }
    const id = setTimeout(() => { tap('light'); setLit(new Set(regions.slice(0, lit.size + 1))); }, lit.size ? STEP_MS : 500);
    return () => clearTimeout(id);
  }, [ready, lit, regions]);

  const share = async () => {
    setBusy(true);
    try { await shareWorkout(summary, figure ? capture.current?.() ?? null : null); }
    catch (e) { if (!isShareCancel(e)) toast.error('Paylaşılamadı. Tekrar dene.'); }
    finally { setBusy(false); }
  };

  return createPortal(
    <div ref={root} className="finish" role="dialog" aria-modal="true" aria-labelledby="finish-title" tabIndex={-1} data-no-swipe
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="finish-body">
        <div>
          <h2 id="finish-title">Antrenman tamam</h2>
          <p className="finish-name">{summary.name}</p>
        </div>
        {figure && (
          <div className="finish-stage">
            <Suspense fallback={null}>
              <Body3D key={sex} sex={sex} selected={lit} load={NO_LOAD} onToggle={noop} onReady={() => setReady(true)} captureRef={capture}
                onError={() => { setFigure(false); setReady(true); }} />
            </Suspense>
          </div>
        )}
        {regions.length > 0 && (
          <ul className="finish-muscles" aria-label="Çalışan kaslar">
            {regions.map((id) => <li key={id} data-lit={lit.has(id) || undefined}>{REGION_BY_ID[id].label}</li>)}
          </ul>
        )}
        <dl className="finish-stats" style={summary.volume ? undefined : { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <div><dd><CountUp value={summary.minutes} delay={450} /></dd><dt>dakika</dt></div>
          <div><dd><CountUp value={summary.sets} delay={600} /></dd><dt>set</dt></div>
          {summary.volume > 0 && <div><dd><CountUp value={summary.volume} delay={750} /></dd><dt>kg toplam</dt></div>}
        </dl>
        {prs.length > 0 && (
          <div className="finish-pr" style={{ animationDelay: '.9s' }}>
            <Trophy aria-hidden />
            <div>
              <b>Yeni rekor</b>
              {prs.map((p) => <p key={p.exercise}><span>{p.exercise}</span> <span>{p.kg} kg × {p.reps}</span></p>)}
            </div>
          </div>
        )}
        <div className="finish-actions">
          <button type="button" className="finish-close" onClick={onClose}>Kapat</button>
          <button type="button" className="finish-share" onClick={share} disabled={busy}><Share2 aria-hidden /> <span>Paylaş</span></button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
