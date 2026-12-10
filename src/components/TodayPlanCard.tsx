import { useEffect, useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { getPlanLocal, syncPlan, PLAN_EVENT, type SavedPlan } from '../utils/userData';
import { planVerdict, todayName, wearableBonus } from '../utils/planToday';
import { scalePlan } from '../utils/planAdjust';
import { usePremium } from '../utils/premium';

/** Özet ekranı için bugünün planı kartı. */
export default function TodayPlanCard({ onOpen, calorieGoal, currentWeight }: { onOpen: () => void; calorieGoal: number; currentWeight: number | null }) {
  const [saved, setSaved] = useState<SavedPlan | null>(() => getPlanLocal());
  useEffect(() => {
    syncPlan().then(setSaved);
    // Program ekranında yapılan değişiklik kartta hemen görünsün
    const refresh = () => setSaved(getPlanLocal());
    window.addEventListener(PLAN_EVENT, refresh);
    return () => window.removeEventListener(PLAN_EVENT, refresh);
  }, []);
  const premium = usePremium();
  const day = saved && scalePlan(saved.plan, saved.calories).plan.days.find((d) => d.day === todayName());
  const ready = useMemo(() => !!saved && premium.isPremium && planVerdict(saved, calorieGoal).kind === 'change', [saved, premium.isPremium, calorieGoal, currentWeight]);
  const bonus = wearableBonus();

  return (
    <button
      onClick={onOpen}
      className="w-full text-left bg-[#15181F] p-5 rounded-3xl border border-white/5 hover:border-emerald-500/30 transition-all cursor-pointer"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 shrink-0"><CalendarDays className="w-5 h-5" /></div>
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-widest text-gray-500 font-bold">Bugünün programı</span>
            {day ? (
              <p className="text-sm text-white font-bold truncate">
                {day.focus} · {day.meals.reduce((a, m) => a + m.calories, 0)} kcal{saved?.done?.includes(day.day) ? ' · ✓ tamamlandı' : ''}
              </p>
            ) : (
              <p className="text-sm text-white font-bold">Haftalık diyet ve antrenman programını oluştur</p>
            )}
            {ready && <p className="text-xs text-emerald-400 font-semibold">Tartına göre yeni kalori önerin hazır</p>}
            {day && bonus > 0 && <p className="text-[10px] text-sky-300">Saatine göre bugün +{bonus} kcal ekleyebilirsin</p>}
          </div>
        </div>
        <span className="text-xs text-emerald-400 font-bold shrink-0">Aç →</span>
      </div>
    </button>
  );
}
