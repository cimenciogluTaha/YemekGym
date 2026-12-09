import { pct as percent } from '../i18n';
import { useMemo, useState } from 'react';
import { Leaf, Info, AlertTriangle, CheckCircle2, Lightbulb } from 'lucide-react';
import type { FoodLogItem } from '../types';
import { MICRO_KEYS, MICRO_META, dayMicros, microTips, type MicroKey, type Micros } from '../utils/micros';
import { readLog, daysAgo } from '../utils/logStore';
import { PROFILE_STORAGE_KEY } from '../utils/aiClient';
import { LOCALE } from '../i18n';

function profileSex(): string {
  try { return JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) || '{}')?.gender || ''; } catch { return ''; }
}

type Range = 'today' | 'week';

/** Son 7 günün (bugün hariç) kayıt olan günlerinin ortalaması. */
function weekAverage(): { totals: Micros; coverage: Record<MicroKey, number>; anyCoverage: number; days: number } {
  const days = [];
  for (let i = 1; i <= 7; i++) {
    const log = readLog(daysAgo(i));
    if (log?.foodLogs?.length) days.push(dayMicros(log.foodLogs));
  }
  const totals: Micros = {};
  const coverage = Object.fromEntries(MICRO_KEYS.map(k => [k, 0])) as Record<MicroKey, number>;
  for (const k of MICRO_KEYS) {
    const vals = days.map(d => d.totals[k]).filter((v): v is number => v != null);
    if (vals.length) totals[k] = vals.reduce((a, b) => a + b, 0) / vals.length;
    coverage[k] = days.length ? days.reduce((a, d) => a + d.coverage[k], 0) / days.length : 0;
  }
  const anyCoverage = days.length ? days.reduce((a, d) => a + d.anyCoverage, 0) / days.length : 0;
  return { totals, coverage, anyCoverage, days: days.length };
}

const fmt = (k: MicroKey, v: number) =>
  MICRO_META[k].unit === 'mg' ? Math.round(v).toLocaleString(LOCALE) : (Math.round(v * 10) / 10).toLocaleString(LOCALE);

/** Bugünkü ve son 7 günlük mikro besin alımı; günlük önerilere göre. */
export default function MicroNutrients({ foodLogs, calorieGoal }: { foodLogs: FoodLogItem[]; calorieGoal: number }) {
  const [range, setRange] = useState<Range>('today');
  const sex = useMemo(profileSex, []);
  const today = useMemo(() => dayMicros(foodLogs), [foodLogs]);
  const week = useMemo(weekAverage, []);
  const data = range === 'today' ? today : week;
  const empty = range === 'today' ? foodLogs.length === 0 : week.days === 0;
  // Öneriler 7 günlük ortalamadan (tek gün yanıltıcı); haftalık veri yoksa bugünden
  const tips = useMemo(() => {
    const src = week.days >= 3 ? week : today;
    return microTips(src.totals, src.coverage, sex, calorieGoal);
  }, [week, today, sex, calorieGoal]);

  return (
    <div className="rounded-3xl border border-white/5 bg-[#121620] p-6 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-lime-500/15 flex items-center justify-center">
            <Leaf className="w-5 h-5 text-lime-400" aria-hidden />
          </div>
          <div>
            <h3 className="text-base font-black text-white">Mikro besinler</h3>
            <p className="text-[11px] text-gray-400">Lif, şeker, tuz, mineraller ve vitaminler</p>
          </div>
        </div>
        <div className="flex rounded-xl bg-white/[0.04] border border-white/10 p-0.5 text-[11px] font-bold" role="tablist">
          {(['today', 'week'] as Range[]).map(r => (
            <button key={r} type="button" role="tab" aria-selected={range === r} onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-lg ${range === r ? 'bg-lime-500 text-black' : 'text-gray-400'}`}>
              {r === 'today' ? 'Bugün' : '7 gün ort.'}
            </button>
          ))}
        </div>
      </div>

      {empty ? (
        <p className="text-xs text-gray-500 text-center py-8">
          {range === 'today' ? 'Bugün henüz yemek eklemedin.' : 'Son 7 günde kayıt yok.'}
        </p>
      ) : (
        <>
          <Coverage value={data.anyCoverage} days={range === 'week' ? week.days : undefined} />
          <ul className="space-y-3">
            {MICRO_KEYS.map(k => (
              <li key={k}><Row k={k} value={data.totals[k]} coverage={data.coverage[k]} ref_={MICRO_META[k].ref(sex, calorieGoal)} /></li>
            ))}
          </ul>
          {tips.length > 0 && (
            <div className="rounded-2xl bg-white/[0.03] border border-white/5 p-4 space-y-2">
              <p className="text-[11px] font-bold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5 text-amber-400" aria-hidden /> Öneriler {week.days >= 3 ? '(7 gün ort.)' : '(bugün)'}
              </p>
              <ul className="space-y-1.5">
                {tips.map(t => (
                  <li key={t.key} className="text-xs text-gray-300">
                    <b className="text-white">{t.label}</b> {t.kind === 'min' ? `önerinin %${t.pct}'i.` : `sınırın %${t.pct}'i.`} {t.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <p className="text-[10px] text-gray-500 leading-relaxed">
        Değerler USDA FoodData Central ve ürün ambalajlarından (Open Food Facts) hesaplanır; yapay zekâ tahminiyle eklenen yemeklerde
        mikro besin bilgisi yoktur. Öneriler yetişkinler içindir (DSÖ, EFSA). Tıbbi tavsiye değildir; özel bir durumun varsa doktoruna danış.
      </p>
    </div>
  );
}

function Coverage({ value, days }: { value: number; days?: number }) {
  const pct = Math.round(value * 100);
  const good = pct >= 70;
  return (
    <div className={`rounded-2xl p-3 text-[11px] flex items-start gap-2 border ${good ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-amber-500/10 border-amber-500/20 text-amber-500'}`}>
      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden />
      <span>
        {days != null ? `${days} günün ortalaması. ` : ''}
        Kalorinin <b>{percent(pct)}</b>'i için mikro besin verisi var.
        {!good && ' Kalanı yapay zekâ tahmini ya da elle girildi; gerçek değerler daha yüksek olabilir.'}
      </span>
    </div>
  );
}

function Row({ k, value, coverage, ref_ }: { k: MicroKey; value?: number; coverage: number; ref_: number }) {
  const meta = MICRO_META[k];
  const v = value ?? 0;
  const pct = ref_ > 0 ? (v / ref_) * 100 : 0;
  const over = meta.kind === 'max' && pct > 100;
  const near = meta.kind === 'max' && pct > 80 && !over;
  const met = meta.kind === 'min' && pct >= 100;
  const bar = over ? 'bg-rose-500' : near ? 'bg-amber-500' : met ? 'bg-emerald-500' : meta.kind === 'max' ? 'bg-sky-500' : 'bg-lime-500';
  const thin = coverage < 0.5;
  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-bold text-white flex items-center gap-1.5">
          {meta.label}
          {over && <AlertTriangle className="w-3 h-3 text-rose-400" aria-label="Sınır aşıldı" />}
          {met && <CheckCircle2 className="w-3 h-3 text-emerald-400" aria-label="Hedefe ulaşıldı" />}
          {thin && <span className="text-[9px] font-bold text-gray-500 uppercase">az veri</span>}
        </span>
        <span className="text-[11px] text-gray-400 font-mono">
          {value == null ? '—' : fmt(k, v)} / {meta.kind === 'max' ? 'en çok ' : ''}{fmt(k, ref_)} {meta.unit}
        </span>
      </div>
      <div className="h-2 rounded-full bg-white/[0.06] mt-1.5 overflow-hidden" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={meta.label}>
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      {meta.note && <p className="text-[10px] text-gray-500 mt-1">{meta.note}</p>}
    </>
  );
}
