// Haftalık antrenman kartının hesapları. Her şey gerçek günlük kayıtlarından gelir.
import type { ExerciseLogItem } from '../types';
import { dayString } from './dayRollover';

export type WorkoutKind = 'strength' | 'cardio' | 'flex';

/** Pazartesiden pazara 7 tarih. offset 0: bu hafta, -1: geçen hafta */
export function weekDates(offset: number, now = new Date()): string[] {
  const monday = now.getDate() - ((now.getDay() + 6) % 7) + offset * 7;
  return Array.from({ length: 7 }, (_, i) => dayString(new Date(now.getFullYear(), now.getMonth(), monday + i, 12)));
}

const CARDIO = /kardiyo|cardio|koş|run|yürü|walk|bisiklet|cycl|bike|yüz(me|düm)|swim|hiit|ip atla|jump|eliptik|elliptical|kürek çek|rowing machine|dans|dance|futbol|football|basket|tenis|tennis/i;
const FLEX = /yoga|esne|stretch|pilates|mobil/i;
export const kindOf = (name: string): WorkoutKind => (FLEX.test(name) ? 'flex' : CARDIO.test(name) ? 'cardio' : 'strength');

export interface WorkoutDay { date: string; items: ExerciseLogItem[]; minutes: number; kcal: number; kind: WorkoutKind | null }

export function workoutDay(date: string, items: ExerciseLogItem[] = []): WorkoutDay {
  const by: Partial<Record<WorkoutKind, number>> = {};
  let minutes = 0, kcal = 0;
  for (const x of items) {
    const m = Math.max(0, Number(x.duration) || 0), k = kindOf(x.name || '');
    minutes += m; kcal += Math.max(0, Number(x.caloriesBurned) || 0);
    by[k] = (by[k] ?? 0) + m + 0.1; // süresi yazılmamış kayıt da türünü belirler
  }
  const kind = (Object.entries(by).sort((a, b) => b[1]! - a[1]!)[0]?.[0] ?? null) as WorkoutKind | null;
  return { date, items, minutes, kcal: Math.round(kcal), kind };
}

// Compendium of Physical Activities ortalama değerleri
const MET: Record<WorkoutKind, number> = { strength: 5, cardio: 7, flex: 2.5 };
/** Kiloya göre tahmini kalori (MET × kg × saat); kilo bilinmiyorsa null */
export const estimateKcal = (kind: WorkoutKind, minutes: number, kg: number | null): number | null =>
  kg && kg >= 30 && kg <= 300 ? Math.round((MET[kind] * kg * minutes) / 60) : null;

export const GOAL_KEY = 'yemekgym_week_goal';
export const REST_KEY = 'yemekgym_rest_days';
export const readGoal = (planned: number): number => {
  const n = Number(localStorage.getItem(GOAL_KEY));
  return n >= 1 && n <= 7 ? n : planned >= 1 && planned <= 7 ? planned : 3;
};
export const readRest = (): string[] => {
  try { const a = JSON.parse(localStorage.getItem(REST_KEY) || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; } catch { return []; }
};
