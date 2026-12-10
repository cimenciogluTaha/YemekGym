// Haftalık programın Özet kartı ve program ekranında ortak kullanılan hesapları
import { PROFILE_STORAGE_KEY } from './aiClient';
import { todayActiveCalories } from './health';
import { daysAgo, readLog } from './logStore';
import { evaluatePlan, type Verdict } from './planAdjust';
import { readWeights } from './weightLog';
import type { SavedPlan } from './userData';

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const todayName = () => DAYS[(new Date().getDay() + 6) % 7];

/** Bugün saatin ölçtüğü ek aktivite planlanan günü aşıyorsa önerilen ek kalori. */
export function wearableBonus(): number {
  const active = todayActiveCalories();
  // Plan, günlük hayat aktivitesini (≈300 kcal) zaten içerir; fazlasının yarısını telafi et
  return active > 300 ? Math.min(600, Math.round(((active - 300) * 0.5) / 10) * 10) : 0;
}

export const KEEP_KEY = 'yemekgym_plan_keep_until';

export const planSince = (saved: SavedPlan) => Date.parse(saved.since || saved.createdAt) || Date.now();

/** Cihazdaki tartı, profil ve beslenme kayıtlarından bu haftanın önerisi */
export function planVerdict(saved: SavedPlan, calorieGoal: number): Verdict {
  let body = {};
  try { body = JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) || '{}') || {}; } catch { /* yok say */ }
  const intakes = Array.from({ length: 14 }, (_, i) =>
    (readLog(daysAgo(i + 1))?.foodLogs || []).reduce((a, f) => a + (Number(f.calories) || 0), 0));
  const v = evaluatePlan({ history: readWeights(), body, calorieGoal, planCalories: saved.calories ?? saved.plan.dailyCalories, since: planSince(saved), intakes });
  // "Böyle kalsın" denmişse bir hafta yeniden sorulmaz
  if (v.kind === 'change' && Number(localStorage.getItem(KEEP_KEY)) > Date.now()) return { kind: 'keep', perWeek: v.perWeek, band: v.band };
  return v;
}
