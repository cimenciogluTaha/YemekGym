// Gün dönümü: uygulama gece bellekte açık kalınca yeni gün, dünün kaydıyla başlamasın.
import type { DailyLog } from '../types';

export const dayString = (d = new Date()): string => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Yeni günün boş kaydı: yalnızca hedefler taşınır, yenenler/su/adım/egzersiz taşınmaz. */
export const emptyDay = (date: string, goals?: Partial<DailyLog> | null): DailyLog => ({
  date,
  waterLimit: goals?.waterLimit || 3000,
  waterConsumed: 0,
  calorieGoal: goals?.calorieGoal || 2500,
  stepsGoal: goals?.stepsGoal || 10000,
  stepsCount: 0,
  foodLogs: [],
  exerciseLogs: [],
});

/** Gece yarısını en az 1 sn geçene kadar kalan süre (ms) */
export function msToNextDay(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 1000;
}
