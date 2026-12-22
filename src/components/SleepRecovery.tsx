import { useEffect, useMemo, useState } from 'react';
import { Moon, BatteryCharging, Watch, Dumbbell } from 'lucide-react';
import { loadSnapshot, HEALTH_DATA_KEY, HEALTH_EVENT } from '../utils/health';
import { recoveryScore, rhrBaseline, addRhr, trainingAdvice, RHR_HISTORY_KEY, type RhrHistory } from '../utils/recovery';
import { mergeLoad, readLoad, overallFatigue, fatigueOf, REGION_BY_ID, type RegionId } from '../utils/bodyRegions';
import { readLifts } from '../utils/training';

const MAJOR: RegionId[] = ['gogus', 'sirt_ust', 'on_bacak', 'arka_bacak', 'omuz', 'kalca'];
const todayKey = () => {
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
function readRhr(): RhrHistory {
  try { const v = JSON.parse(localStorage.getItem(RHR_HISTORY_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
const TONE = { push: 'text-emerald-400', normal: 'text-sky-400', light: 'text-amber-400', rest: 'text-rose-400' } as const;

const fmt = (m: number) => `${Math.floor(m / 60)}s ${m % 60}dk`;

export default function SleepRecovery() {
  const [showDetail, setShowDetail] = useState(false);
  const [snap, setSnap] = useState(() => loadSnapshot());

  // Saat senkronu olunca (DeviceSync localStorage'a yazar) yenile
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === HEALTH_DATA_KEY) setSnap(loadSnapshot()); };
    const onSync = () => setSnap(loadSnapshot());
    window.addEventListener(HEALTH_EVENT, onSync);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(HEALTH_EVENT, onSync); window.removeEventListener('storage', onStorage); };
  }, []);

  const real = snap.data && snap.meta && !snap.meta.simulated ? snap.data : null;
  const sleep = real?.sleepMinutes ?? null;
  const rhr = real?.restingHeartRate ?? null;
  // Dinlenik nabız kişinin kendi 14 günlük ortalamasıyla karşılaştırılır
  const today = todayKey();
  const baseline = useMemo(() => {
    let hist = readRhr();
    if (rhr) {
      const next = addRhr(hist, today, rhr);
      if (next !== hist) { try { localStorage.setItem(RHR_HISTORY_KEY, JSON.stringify(next)); } catch { /* yer yoksa geç */ } hist = next; }
    }
    return rhrBaseline(hist, today);
  }, [rhr, today]);
  const score = recoveryScore(sleep, rhr, baseline);
  const advice = useMemo(() => {
    const load = mergeLoad(readLoad(), readLifts());
    const ready = MAJOR.filter((id) => fatigueOf(load[id]) === 'ready').map((id) => REGION_BY_ID[id].label);
    return trainingAdvice(score, overallFatigue(load).value, ready);
  }, [score, snap]);
  const label = score === null ? 'Veri yok' : score >= 80 ? 'İyi' : score >= 60 ? 'Orta' : 'Düşük';
  const C = 2 * Math.PI * 36;

  return (
    <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 relative overflow-hidden flex flex-col cursor-pointer transition-all hover:border-white/10" onClick={() => setShowDetail(!showDetail)}>
      <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 blur-3xl rounded-full pointer-events-none"></div>

      <div className="flex justify-between items-start mb-6 relative z-10">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Moon className="w-5 h-5 text-indigo-400" /> Uyku & Toparlanma
        </h3>
        <span className="text-xs bg-indigo-500/10 text-indigo-400 px-3 py-1 rounded-full font-bold">{label}</span>
      </div>

      {score === null ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-4 relative z-10">
          <Watch className="w-8 h-8 text-gray-500" />
          <p className="text-xs text-gray-400 max-w-[220px] leading-relaxed">
            Uyku ve toparlanma, mobil uygulamada saatin bağlandığında dün gecenin verisiyle hesaplanır.
          </p>
        </div>
      ) : (
        <>
          <div className="flex-1 flex items-center justify-between relative z-10 mb-4">
            <div>
              <span className="text-4xl font-extrabold tracking-tight text-white block">
                {score}
                <span className="text-xl text-gray-500 ml-1">/100</span>
              </span>
              <span className="text-[10px] text-gray-400 uppercase tracking-widest font-bold block mt-1">Toparlanma</span>
            </div>
            <div className="relative flex items-center justify-center">
              <svg className="w-20 h-20 transform -rotate-90">
                <circle cx="40" cy="40" r="36" stroke="currentColor" strokeWidth="6" fill="transparent" className="text-gray-800" />
                <circle
                  cx="40" cy="40" r="36"
                  stroke="currentColor" strokeWidth="6" fill="transparent"
                  strokeDasharray={C}
                  strokeDashoffset={C - (score / 100) * C}
                  className="text-indigo-500 transition-all duration-1000 ease-out"
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-indigo-400">
                <BatteryCharging className="w-6 h-6" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-auto relative z-10">
            <div className="bg-[#0E1116] p-3 rounded-2xl border border-white/5 flex flex-col">
              <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold mb-1">Uyku süresi</span>
              <span className="text-sm text-gray-200 font-semibold">{sleep ? fmt(sleep) : '—'}</span>
            </div>
            <div className="bg-[#0E1116] p-3 rounded-2xl border border-white/5 flex flex-col">
              <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold mb-1">Dinlenik nabız</span>
              <span className="text-sm text-emerald-400 font-semibold">{rhr ? `${rhr} bpm` : '—'}</span>
              {rhr && baseline ? (
                <span className="text-[10px] text-gray-500 mt-0.5">
                  ortalaman {Math.round(baseline)}{rhr - baseline >= 5 ? ' · yüksek' : ''}
                </span>
              ) : null}
            </div>
          </div>

          {showDetail && (
            <div className="mt-4 pt-4 border-t border-white/5 animate-fade-in relative z-10">
              <p className="text-xs text-gray-400 leading-relaxed">
                Uyku süresi, dinlenik nabzın {baseline ? 'kendi ortalamana göre sapması' : 'değeri'} ve kaslarındaki yorgunluktan hesaplanan kaba bir göstergedir; tıbbi ölçüm değildir.
              </p>
            </div>
          )}
        </>
      )}
      <div className="mt-4 pt-4 border-t border-white/5 relative z-10 flex gap-3 items-start">
        <Dumbbell className={`w-4 h-4 mt-0.5 shrink-0 ${TONE[advice.intensity]}`} aria-hidden />
        <div>
          <p className={`text-xs font-bold ${TONE[advice.intensity]}`}>Bugün: {advice.title}</p>
          <p className="text-[11px] text-gray-400 leading-relaxed mt-0.5">{advice.text}</p>
        </div>
      </div>
    </div>
  );
}
