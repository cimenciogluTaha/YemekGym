// Canlı seansta sıradaki seti kullanıcıyla aynı tempoda yapan 3B figür ve tekrar sayacı.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ChevronDown, Loader2, Play, Square } from 'lucide-react';
import { matchExercise } from '../data/exercises';
import { useFigureSex } from '../utils/figureSex';
import { LEAD_SEC, REP_SEC, holdSeconds, paceAt, perSide } from '../utils/setPace';
import { tap } from '../utils/native';

const Body3D = lazy(() => import('./Body3D'));
const OPEN_KEY = 'yemekgym_live_figure';
const NONE = new Set<never>(), NO_LOAD = {};
const noop = () => {};

interface Props {
  name: string;
  setsReps: string;
  /** Sıradaki yapılmamış setin numarası (0'dan); hepsi bittiyse null */
  set: number | null;
  /** O sette hedeflenen tekrar */
  reps: number | null;
  timed: boolean;
  /** Seans duraklatıldı */
  paused: boolean;
  resting: boolean;
  onStart: () => void;
  say: (text: string) => void;
}

export default function LivePace({ name, setsReps, set, reps, timed, paused, resting, onStart, say }: Props) {
  const sex = useFigureSex();
  const def = matchExercise(name);
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) !== '0');
  const [failed, setFailed] = useState(false);
  // Setin saati: t0 başlangıç, frozen duraklatıldığı an
  const run = useRef<{ t0: number; frozen: number | null } | null>(null);
  const [sec, setSec] = useState<number | null>(null);
  const read = () => (run.current ? ((run.current.frozen ?? Date.now()) - run.current.t0) / 1000 : null);
  const target = timed ? holdSeconds(setsReps) : reps;
  // Hedefe ulaşınca figür başlangıç duruşunda bekler
  const end = useRef(Infinity);
  end.current = target && !timed ? target * REP_SEC : Infinity;
  const clock = useRef(() => { const s = read(); return s == null ? null : Math.min(s - LEAD_SEC, end.current); }).current;
  const pace = sec == null ? null : paceAt(sec, target, timed);
  const running = !!pace && pace.stage !== 'done';

  const stop = () => { run.current = null; setSec(null); };
  // Set işaretlenince, hareket değişince ya da dinlenme başlayınca sayaç sıfırlanır
  useEffect(stop, [name, set]);
  useEffect(() => { if (resting) stop(); }, [resting]); // dinlenirken "Seti başlat" dinlenmeyi kapatır, sayacı sıfırlamaz
  useEffect(() => {
    const r = run.current;
    if (!r) return;
    if (paused && r.frozen == null) r.frozen = Date.now();
    else if (!paused && r.frozen != null) { r.t0 += Date.now() - r.frozen; r.frozen = null; }
  }, [paused]);
  useEffect(() => {
    if (!running || paused) return;
    const iv = setInterval(() => setSec(read()), 100);
    return () => clearInterval(iv);
  }, [running, paused]);

  // Sayı değişince titreşim, sesli koç açıksa sesli sayım (sürede yalnızca 10'da bir)
  const mark = pace ? `${pace.stage}:${pace.stage === 'lead' ? pace.left : pace.n}` : '';
  useEffect(() => {
    if (!pace) return;
    if (pace.stage === 'lead') { say(String(pace.left)); return; }
    if (pace.stage === 'done') { tap('success'); say(timed ? 'Süre doldu.' : 'Hedef tamam.'); return; }
    if (!pace.n) return;
    if (!timed) { tap('light'); say(String(pace.n)); } else if (pace.n % 10 === 0) say(String(pace.n));
  }, [mark]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => { onStart(); tap('light'); run.current = { t0: Date.now(), frozen: null }; setSec(0); };
  const toggle = () => { localStorage.setItem(OPEN_KEY, open ? '0' : '1'); setOpen(!open); };
  const figure = !!def && open && !failed;
  const sides = perSide(setsReps);

  return (
    <div className="mt-3 rounded-2xl overflow-hidden border border-white/5 bg-black/20">
      {figure && (
        <div className="relative h-56 bg-[radial-gradient(ellipse_at_50%_35%,#232833_0%,#0B0D11_75%)]">
          <Suspense fallback={<div className="absolute inset-0 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-500" aria-label="Yükleniyor" /></div>}>
            <Body3D key={sex} sex={sex} selected={NONE} load={NO_LOAD} demo={def} clock={clock} onToggle={noop} onError={() => setFailed(true)} />
          </Suspense>
          {pace && (
            <div className="absolute top-2 left-3 pointer-events-none text-[#fff]" aria-hidden>
              <span key={mark} className="block text-5xl font-black tabular-nums leading-none animate-fade-in">{pace.stage === 'lead' ? pace.left : pace.n}</span>
            </div>
          )}
        </div>
      )}
      <div className="p-2.5 flex items-center gap-2">
        <div className="flex-1 min-w-0" role="status">
          <p className="text-sm font-black text-white tabular-nums">
            {!pace ? <span>Birlikte yapalım</span>
              : pace.stage === 'lead' ? <span>Hazırlan…</span>
              : <span>{pace.n}{target ? ` / ${target}` : ''} {timed ? 'sn' : 'tekrar'}</span>}
          </p>
          <p className="text-[11px] text-gray-400">
            {pace?.stage === 'done' ? (sides ? 'Diğer tarafı da yap, sonra seti işaretle.' : 'Seti aşağıdan işaretle.') : 'Sayaç tempoyu gösterir, seti sen işaretlersin.'}
          </p>
        </div>
        {def && !failed && (
          <button type="button" onClick={toggle} aria-expanded={open} aria-label={open ? 'Karakteri gizle' : 'Karakteri göster'}
            className="w-10 h-10 shrink-0 rounded-xl bg-white/5 text-gray-300 flex items-center justify-center">
            <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
        {running
          ? <button type="button" onClick={stop} className="shrink-0 px-3 min-h-[40px] rounded-xl bg-white/5 text-gray-200 text-xs font-bold flex items-center gap-1.5"><Square className="w-3.5 h-3.5" aria-hidden /> Durdur</button>
          : <button type="button" onClick={start} disabled={set == null || paused} className="shrink-0 px-3 min-h-[40px] rounded-xl bg-emerald-500 text-black text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-40"><Play className="w-3.5 h-3.5" aria-hidden /> {pace ? <span>Tekrar başlat</span> : <span>Seti başlat</span>}</button>}
      </div>
    </div>
  );
}
