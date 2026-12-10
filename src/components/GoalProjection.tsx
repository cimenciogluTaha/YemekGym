import { useMemo, type ReactNode } from 'react';
import { Target, TrendingDown, TrendingUp, Minus, CalendarCheck, Info, Gauge } from 'lucide-react';
import { entryTime, weightTrend, projectGoal, adaptiveTarget, type WeightPoint } from '../utils/progress';
import { readLog, daysAgo } from '../utils/logStore';
import { PROFILE_STORAGE_KEY } from '../utils/aiClient';
import { LOCALE } from '../i18n';

function readJson<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}

/** Kilo kayıtlarındaki eğilimden hedef kiloya ulaşma tarihini tahmin eder. */
/** Son 28 günde kaydedilen günlük kalori toplamları (kayıt yoksa 0). */
function recentIntakes(n = 28): number[] {
  const out: number[] = [];
  for (let i = 1; i <= n; i++) out.push((readLog(daysAgo(i))?.foodLogs || []).reduce((a, f) => a + (Number(f.calories) || 0), 0));
  return out;
}

export default function GoalProjection({ currentWeight, calorieGoal, onApplyGoal }: { currentWeight: number | null; calorieGoal?: number; onApplyGoal?: (kcal: number) => void }) {
  const { target, history } = useMemo(() => ({
    target: Number(readJson<any>(PROFILE_STORAGE_KEY, {})?.targetWeight) || 0,
    history: readJson<WeightPoint[]>('vitacore_weight_history', []),
  }), [currentWeight]);

  const trend = useMemo(() => weightTrend(history), [history]);
  const p = target && currentWeight ? projectGoal(currentWeight, target, trend) : null;
  const direction: -1 | 0 | 1 = !target || !currentWeight || Math.abs(target - currentWeight) < 0.5 ? 0 : target < currentWeight ? -1 : 1;
  // Kalori kayıtları son 28 günden geldiği için tartı eğilimi de aynı dönemden alınır
  const adapt = useMemo(() => {
    const from = Date.now() - 29 * 86_400_000;
    return adaptiveTarget(recentIntakes(), weightTrend(history.filter((e) => (entryTime(e) ?? 0) >= from)), direction);
  }, [history, direction]);
  const fmtDate = (d: Date) => d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
  const TrendIcon = !trend ? Minus : trend.perDay < 0 ? TrendingDown : TrendingUp;

  return (
    <div className="rounded-3xl border border-white/5 bg-[#121620] p-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 flex items-center justify-center">
          <Target className="w-5 h-5 text-emerald-400" aria-hidden />
        </div>
        <div>
          <h3 className="text-base font-black text-white">Hedef tarihi tahmini</h3>
          <p className="text-[11px] text-gray-400">Tartı kayıtlarının eğilimine göre</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <Stat label="Şu an" value={currentWeight ? `${currentWeight} kg` : '—'} />
        <Stat label="Hedef" value={target ? `${target} kg` : '—'} />
        <Stat
          label="Haftalık"
          value={trend ? `${trend.perDay > 0 ? '+' : ''}${(trend.perDay * 7).toFixed(1)} kg` : '—'}
          icon={<TrendIcon className="w-3.5 h-3.5 text-gray-400" aria-hidden />}
        />
      </div>

      {!!target && !currentWeight && (
        <Note>Henüz tartı kaydın yok. Kilonu girince tahmin burada görünür.</Note>
      )}

      {!target && (
        <Note>Profilinde hedef kilo yok. Profil sekmesinden hedef kilonu girince tahmin burada görünür.</Note>
      )}

      {p?.status === 'reached' && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-4 text-sm font-bold text-emerald-400">
          Hedef kilondasın. Tebrikler! Şimdi korumaya odaklan.
        </div>
      )}

      {p?.status === 'eta' && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-4 space-y-1">
          <p className="text-[11px] text-emerald-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
            <CalendarCheck className="w-3.5 h-3.5" aria-hidden /> Tahmini varış
          </p>
          <p className="text-2xl font-black text-white">{fmtDate(p.date)}</p>
          <p className="text-xs text-gray-400">
            Yaklaşık {p.days < 14 ? `${p.days} gün` : `${Math.round(p.days / 7)} hafta`} ·{' '}
            {p.basis === 'trend'
              ? `son ${trend!.spanDays} gündeki ${trend!.points} tartıya göre`
              : 'haftada 0,5 kg güvenli hızla (yeterli tartı kaydı yok)'}
          </p>
        </div>
      )}

      {p?.status === 'wrongWay' && (
        <Note>
          Kilon şu an hedefin ters yönünde değişiyor (haftada {p.perWeek > 0 ? '+' : ''}{p.perWeek} kg). Kalori hedefini ve günlük kayıtlarını gözden geçir.
        </Note>
      )}

      {p?.status === 'flat' && (
        <Note>Kilon son kayıtlarda neredeyse sabit; bu hızla hedefe ulaşmak çok uzun sürer.</Note>
      )}

      {adapt && (
        <div className="rounded-2xl bg-white/[0.03] border border-white/5 p-4 space-y-1.5">
          <p className="text-[11px] text-gray-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5" aria-hidden /> Uyarlanan kalori hedefi
          </p>
          <p className="text-sm text-white">
            Gerçek günlük harcaman yaklaşık <b>{adapt.tdee.toLocaleString(LOCALE)} kcal</b>. Önerilen hedef:{' '}
            <b>{adapt.target.toLocaleString(LOCALE)} kcal</b>
            {calorieGoal ? <span className="text-gray-400"> (şu an {calorieGoal.toLocaleString(LOCALE)})</span> : null}
          </p>
          <p className="text-[11px] text-gray-400">
            Son {adapt.days} günlük kaydın (ort. {adapt.avgIntake.toLocaleString(LOCALE)} kcal) ve tartı eğilimine göre.
          </p>
          {onApplyGoal && calorieGoal !== adapt.target && Math.abs((calorieGoal || 0) - adapt.target) >= 50 && (
            <button
              type="button"
              onClick={() => onApplyGoal(adapt.target)}
              className="mt-1 w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-sm font-bold py-2.5"
            >
              Hedefi {adapt.target.toLocaleString(LOCALE)} kcal yap
            </button>
          )}
        </div>
      )}

      {(!trend || trend.points < 4) && target > 0 && p?.status !== 'reached' && (
        <p className="text-[11px] text-gray-500 flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden />
          Daha isabetli tahmin için haftada en az bir kez, aynı saatte tartılıp Biyometrik Grafikler'e kaydet.
        </p>
      )}
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/[0.03] border border-white/5 p-3">
      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider flex items-center justify-center gap-1">{icon}{label}</p>
      <p className="text-sm font-black text-white mt-1">{value}</p>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl bg-amber-500/10 border border-amber-500/20 p-4 text-xs text-amber-500 font-semibold">{children}</div>;
}
