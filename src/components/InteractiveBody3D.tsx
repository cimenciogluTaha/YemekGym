import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, RotateCcw, Check, Eraser, Loader2, Play, ChevronDown, Dumbbell } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  REGIONS, REGION_BY_ID, fatigueOf, hoursToReady, mergeLoad, readLoad, markWorked, clearWorked, isRegionId, overallFatigue,
  type RegionId, type LoadMap, type Fatigue,
} from '../utils/bodyRegions';
import { tap } from '../utils/native';
import { readSetLog, weeklySets, volumeLevel, volumeHint, exercisesFor, buildWorkout, type VolumeLevel } from '../utils/training';
import { EQUIPMENT_LABEL, type Equipment } from '../data/exercises';
import type { Workout } from '../types';

const EQUIP_KEY = 'yemekgym_equipment';
const VOLUME_DOT: Record<VolumeLevel, string> = { none: 'bg-[#c08a6c]', low: 'bg-[#5b9cf0]', ideal: 'bg-lime-400', high: 'bg-purple-400' };
const VOLUME_LABEL: Record<VolumeLevel, string> = { none: 'Çalışılmadı', low: 'Az (<10 set)', ideal: 'İdeal (10–20)', high: 'Fazla (>20)' };

const Body3D = lazy(() => import('./Body3D'));

function strengthLifts(): { exercise: string; date: string }[] {
  try {
    const v = JSON.parse(localStorage.getItem('vitacore_strength_log') || '[]');
    return Array.isArray(v) ? v.filter((l) => l && typeof l.exercise === 'string' && typeof l.date === 'string') : [];
  } catch { return []; }
}

function webglOk(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

const FATIGUE_LABEL: Record<Fatigue, string> = { fatigued: 'Yorgun', recovering: 'Toparlanıyor', ready: 'Hazır' };
const FATIGUE_DOT: Record<Fatigue, string> = { fatigued: 'bg-red-500', recovering: 'bg-amber-500', ready: 'bg-[#c08a6c]' };

/**
 * 3D kas haritası: gövdeyi parmakla döndür, kas bölgelerine dokunarak seç.
 * Seçilen bölgeye göre egzersiz listesi süzülür; çalışılan bölgeler 72 saatte toparlanır
 * (güç rekorlarındaki son 3 günün kayıtları da otomatik işlenir).
 */
export default function InteractiveBody3D({
  theme = 'dark',
  onRegionSelect,
  onStartWorkout,
}: {
  theme?: 'light' | 'dark';
  onRegionSelect?: (group: string) => void;
  /** Haritadan oluşturulan antrenmanı canlı seansta başlatır */
  onStartWorkout?: (w: Workout) => void;
}) {
  const [mode, setMode] = useState<'fatigue' | 'volume'>('fatigue');
  const setLog = useMemo(readSetLog, []);
  const weekly = useMemo(() => weeklySets(setLog), [setLog]);
  const hint = useMemo(() => volumeHint(weekly, setLog), [weekly, setLog]);
  const [equipment, setEquipment] = useState<Equipment>(() => {
    const v = localStorage.getItem(EQUIP_KEY);
    return v === 'vucut' || v === 'dumbbell' || v === 'salon' ? v : 'dumbbell';
  });
  const pickEquipment = (e: Equipment) => { setEquipment(e); localStorage.setItem(EQUIP_KEY, e); };
  const [openTip, setOpenTip] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<RegionId>>(() => new Set());
  const [manual, setManual] = useState<LoadMap>(readLoad);
  const [use3d, setUse3d] = useState(webglOk);
  const load = useMemo(() => mergeLoad(manual, strengthLifts()), [manual]);

  // Toparlanma zamanla değişir: dakikada bir yenile
  const [, setTick] = useState(0);
  useEffect(() => { const iv = setInterval(() => setTick((t) => t + 1), 60_000); return () => clearInterval(iv); }, []);

  // Egzersiz listesini seçime göre süz (son seçilen bölgenin grubu; seçim boşsa hepsi)
  const [lastPicked, setLastPicked] = useState<RegionId | null>(null);
  useEffect(() => {
    if (!onRegionSelect) return;
    const pick = lastPicked && selected.has(lastPicked) ? lastPicked : [...selected].pop();
    onRegionSelect(pick ? REGION_BY_ID[pick].group : 'all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, lastPicked]);

  const toggle = useCallback((id: RegionId) => {
    if (!isRegionId(id)) return;
    tap('light');
    setLastPicked(id);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const clearSel = () => setSelected(new Set());

  const worked = () => {
    const ids = [...selected];
    setManual(markWorked(ids));
    tap('success');
    toast.success(`${ids.map((i) => REGION_BY_ID[i].label).join(', ')} çalışıldı olarak işaretlendi`);
    clearSel();
  };
  const rested = () => {
    const ids = [...selected];
    setManual(clearWorked(ids));
    toast(`${ids.length} bölge dinlenmiş işaretlendi`, { icon: '🧘' });
    clearSel();
  };

  const light = theme === 'light';
  const sel = [...selected];
  const moves = sel.length ? exercisesFor(sel, equipment).slice(0, 6) : [];
  // Açık olan hareketi 3B figür yapar
  const demo = moves.find((m) => m.name === openTip) ?? null;
  const stageRef = useRef<HTMLDivElement>(null);
  const openMove = (name: string) => setOpenTip(openTip === name ? null : name);
  // Hareket açılınca figür üst çubuğun altında kalmadan görünsün
  useEffect(() => {
    const top = stageRef.current?.getBoundingClientRect().top ?? 0;
    if (demo && top < 136) window.scrollBy({ top: top - 136, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo?.name]);
  const fatigued = REGIONS.filter((r) => fatigueOf(load[r.id]) !== 'ready');
  const overall = overallFatigue(load);

  return (
    <div className={`w-full max-w-lg mx-auto p-5 rounded-3xl ${light ? 'bg-white shadow-xl' : 'bg-[#15181F] border border-white/5 shadow-2xl'}`}>
      <div className="flex items-center justify-between gap-3 mb-1">
        <h3 className={`text-lg font-black flex items-center gap-2 ${light ? 'text-zinc-900' : 'text-white'}`}>
          <Activity className="w-5 h-5 text-emerald-500" aria-hidden /> 3D Kas Haritası
        </h3>
        <div className="flex rounded-xl p-0.5 text-[11px] font-bold bg-black/20" role="group" aria-label="Harita modu">
          {([['fatigue', 'Yorgunluk'], ['volume', 'Haftalık hacim']] as const).map(([m, l]) => (
            <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m}
              className={`px-2.5 min-h-[32px] rounded-lg ${mode === m ? 'bg-emerald-500 text-black' : light ? 'text-zinc-600' : 'text-gray-300'}`}>{l}</button>
          ))}
        </div>
      </div>

      {mode === 'volume' && (
        <p className={`rounded-2xl p-3 mb-3 text-[11px] ${light ? 'bg-zinc-50 border border-zinc-200 text-zinc-700' : 'bg-black/25 border border-white/5 text-gray-300'}`}>
          Son 7 günde her kas için yapılan set sayısı. Kas gelişimi için haftada 10–20 set önerilir.
          {setLog.length === 0 ? ' Henüz seans kaydı yok: canlı seansta setleri işaretledikçe burası dolar.' : hint ? ` ${hint}` : ' Büyük kas gruplarının hepsi yeterli çalışılmış.'}
        </p>
      )}
      {/* Günlük yorgunluk: tüm kasların toparlanma durumundan */}
      {mode === 'fatigue' && <div className={`rounded-2xl p-3 mb-3 ${light ? 'bg-zinc-50 border border-zinc-200' : 'bg-black/25 border border-white/5'}`}>
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className={light ? 'text-zinc-700' : 'text-gray-300'}>Günlük yorgunluk</span>
          <span className={light ? 'text-zinc-900' : 'text-white'}>{overall.label}</span>
        </div>
        <div className="relative h-2 mt-2 rounded-full bg-gradient-to-r from-emerald-500 via-yellow-400 to-red-500"
          role="meter" aria-label="Günlük yorgunluk" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(overall.value * 100)} aria-valuetext={overall.label}>
          <span className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-zinc-900 shadow"
            style={{ left: `${Math.max(3, Math.min(97, overall.value * 100))}%` }} />
        </div>
        <div className={`flex justify-between text-[10px] mt-1 ${light ? 'text-zinc-500' : 'text-gray-400'}`}><span>Dinç</span><span>Çok yüksek</span></div>
      </div>}
      <p className={`text-xs mb-3 ${light ? 'text-zinc-600' : 'text-gray-400'}`}>
        {use3d ? 'Solda ön, sağda arka görünüm. Kasa dokunarak seç, sürükleyerek çevir; iki parmakla ya da çift dokunarak yakınlaştır.' : 'Kas bölgelerini aşağıdan seç.'}
      </p>

      {use3d && (
        <div ref={stageRef} className={`relative w-full aspect-[5/6] max-h-[500px] mx-auto rounded-2xl overflow-hidden ${light ? 'bg-gradient-to-b from-zinc-50 to-zinc-200' : 'bg-[radial-gradient(ellipse_at_50%_35%,#232833_0%,#0B0D11_75%)]'}`}>
          <Suspense fallback={<div className="absolute inset-0 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-500" aria-label="Yükleniyor" /></div>}>
            <Body3D selected={selected} load={load} mode={mode} volume={weekly} demo={demo} onCloseDemo={() => setOpenTip(null)} onToggle={toggle}
              onError={() => { setUse3d(false); toast('3D desteklenmiyor; liste görünümü açıldı.'); }} />
          </Suspense>
          <div className="absolute bottom-2 left-2 right-2 flex flex-wrap justify-center gap-x-3 gap-y-1 px-3 py-1.5 rounded-xl bg-black/55 pointer-events-none">
            {(demo ? [['bg-emerald-500', 'Ana kas'], ...(demo.regions.length > 1 ? [['bg-[#5b9cf0]', 'Yardımcı kas']] : [])]
              : mode === 'fatigue'
              ? [['bg-[#c08a6c]', 'Hazır'], ['bg-yellow-400', 'Hafif'], ['bg-orange-500', 'Orta'], ['bg-red-500', 'Yoğun'], ['bg-emerald-500', 'Seçili']] as const
              : [['bg-[#c08a6c]', '0'], ['bg-[#5b9cf0]', '<10'], ['bg-lime-400', '10–20'], ['bg-purple-400', '>20'], ['bg-emerald-500', 'Seçili']] as const).map(([c, l]) => (
              <span key={l} className="flex items-center gap-1.5 text-[10px] font-bold text-white"><span className={`w-2.5 h-2.5 rounded-full ${c}`} />{l}</span>
            ))}
          </div>
        </div>
      )}

      {/* Erişilebilir seçim: ekran okuyucu ve klavye için tüm bölgeler düğme olarak da var */}
      <div className="flex flex-wrap gap-1.5 mt-3" role="group" aria-label="Kas bölgeleri">
        {REGIONS.map((r) => {
          const f = fatigueOf(load[r.id]);
          const on = selected.has(r.id);
          const vl = volumeLevel(weekly[r.id]);
          const dot = mode === 'volume' ? VOLUME_DOT[vl] : FATIGUE_DOT[f];
          const status = mode === 'volume' ? `${Math.round(weekly[r.id] ?? 0)} set, ${VOLUME_LABEL[vl]}` : FATIGUE_LABEL[f];
          return (
            <button key={r.id} type="button" onClick={() => toggle(r.id)} aria-pressed={on}
              title={mode === 'volume' ? status : f === 'ready' ? 'Hazır' : `${FATIGUE_LABEL[f]} · ~${hoursToReady(load[r.id])} sa`}
              className={`flex items-center gap-1.5 px-2.5 min-h-[32px] rounded-full text-[11px] font-bold border transition-colors ${
                on ? 'bg-emerald-500 text-black border-emerald-500' : light ? 'bg-zinc-50 text-zinc-700 border-zinc-200' : 'bg-white/[0.03] text-gray-300 border-white/10'
              }`}>
              <span className={`w-2 h-2 rounded-full ${dot}`} aria-hidden />
              {r.label}
              <span className="sr-only">, {status}</span>
            </button>
          );
        })}
      </div>

      {sel.length > 0 && (
        <div className={`mt-3 rounded-2xl p-3 border ${light ? 'bg-emerald-50 border-emerald-200' : 'bg-emerald-500/10 border-emerald-500/20'}`} aria-live="polite">
          <p className={`text-xs font-bold ${light ? 'text-zinc-800' : 'text-white'}`}>Seçili: {sel.map((i) => REGION_BY_ID[i].label).join(', ')}</p>
          <div className="flex flex-wrap gap-2 mt-2">
            <button type="button" onClick={worked} className="flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-emerald-500 text-black text-xs font-extrabold">
              <Check className="w-3.5 h-3.5" aria-hidden /> Bugün çalıştım
            </button>
            <button type="button" onClick={rested} className={`flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl text-xs font-bold ${light ? 'bg-white text-zinc-700 border border-zinc-200' : 'bg-white/5 text-gray-200'}`}>
              <Eraser className="w-3.5 h-3.5" aria-hidden /> Dinlenmiş işaretle
            </button>
            <button type="button" onClick={clearSel} className={`flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl text-xs font-bold ${light ? 'text-zinc-600' : 'text-gray-400'}`}>
              <RotateCcw className="w-3.5 h-3.5" aria-hidden /> Seçimi temizle
            </button>
          </div>
        </div>
      )}

      {/* Antrenman oluştur + seçili kasları çalıştıran hareketler */}
      {onStartWorkout && (
        <div className={`mt-3 rounded-2xl p-3 border ${light ? 'bg-zinc-50 border-zinc-200' : 'bg-black/20 border-white/5'}`}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className={`text-xs font-bold ${light ? 'text-zinc-800' : 'text-white'}`}>
              {sel.length ? 'Bu kasları çalıştıran hareketler' : 'Bugün için antrenman'}
            </p>
            <div className="flex rounded-lg p-0.5 bg-black/20 text-[10px] font-bold" role="group" aria-label="Ekipman">
              {(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((e) => (
                <button key={e} type="button" onClick={() => pickEquipment(e)} aria-pressed={equipment === e}
                  className={`px-2 min-h-[30px] rounded-md ${equipment === e ? 'bg-emerald-500 text-black' : light ? 'text-zinc-600' : 'text-gray-300'}`}>{EQUIPMENT_LABEL[e]}</button>
              ))}
            </div>
          </div>
          {sel.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {moves.map((ex) => (
                <li key={ex.name} className={`rounded-xl ${light ? 'bg-white border border-zinc-200' : 'bg-white/[0.03] border border-white/5'}`}>
                  <button type="button" onClick={() => openMove(ex.name)} aria-expanded={openTip === ex.name}
                    className="w-full flex items-center justify-between gap-2 px-3 min-h-[40px] text-left">
                    <span className={`text-xs font-bold ${light ? 'text-zinc-800' : 'text-gray-200'}`}>{ex.name}</span>
                    <span className="flex items-center gap-1.5 text-[10px] text-gray-400 shrink-0">{ex.setsReps}<ChevronDown className={`w-3.5 h-3.5 transition-transform ${openTip === ex.name ? 'rotate-180' : ''}`} aria-hidden /></span>
                  </button>
                  {openTip === ex.name && <p className={`px-3 pb-2 text-[11px] leading-relaxed ${light ? 'text-zinc-600' : 'text-gray-400'}`}>{ex.tip}</p>}
                </li>
              ))}
              {moves.length === 0 && <li className="text-[11px] text-gray-400">Bu ekipmanla uygun hareket yok; başka ekipman seç.</li>}
            </ul>
          )}
          <button type="button" onClick={() => {
            const w = buildWorkout(sel, load, equipment);
            if (!w) { toast('Büyük kasların hepsi yorgun görünüyor; bugün dinlenmeyi ya da hafif kardiyo düşün.', { icon: '🧘' }); return; }
            tap('success');
            onStartWorkout(w);
          }} className="mt-3 w-full flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-emerald-500 text-black text-xs font-extrabold">
            {sel.length ? <Play className="w-4 h-4" aria-hidden /> : <Dumbbell className="w-4 h-4" aria-hidden />}
            {sel.length ? 'Bu kaslarla antrenman oluştur ve başla' : 'Dinlenmiş kaslara göre antrenman oluştur'}
          </button>
        </div>
      )}

      {fatigued.length > 0 && sel.length === 0 && (
        <p className={`mt-3 text-[11px] ${light ? 'text-zinc-600' : 'text-gray-400'}`}>
          Toparlanan bölgeler: {fatigued.map((r) => `${r.label} (~${hoursToReady(load[r.id])} sa)`).join(', ')}. Bugün başka bölgelere odaklanabilirsin.
        </p>
      )}
    </div>
  );
}
