// Biten seansın özeti: yalnızca kullanıcının işaretlediği setlerden hesaplanır.
import { parseSetsReps, regionsFor, type SetEntry, type SessionResult } from './training';
import type { RegionId } from './bodyRegions';
import type { Workout } from '../types';

export interface SessionSummary {
  name: string;
  minutes: number;
  sets: number;
  /** kg × tekrar toplamı; süreyle yapılan hareketler sayılmaz, ağırlık yoksa 0 */
  volume: number;
  /** En çok set yapılan kas önce */
  regions: RegionId[];
  prs: SessionResult['prs'];
}

export function summarize(workout: Workout, minutes: number, sets: SetEntry[], prs: SessionResult['prs']): SessionSummary {
  const timed = new Set(workout.exercises.filter((e) => parseSetsReps(e.setsReps).timed).map((e) => e.name));
  const score = new Map<RegionId, number>();
  // Ana kas 1, yardımcı kas yarım set (haftalık hacimle aynı)
  for (const s of sets) regionsFor(s.exercise).forEach((r, i) => score.set(r, (score.get(r) ?? 0) + (i === 0 ? 1 : 0.5)));
  return {
    name: workout.workoutName, minutes, sets: sets.length, prs,
    volume: Math.round(sets.reduce((a, s) => a + (timed.has(s.exercise) ? 0 : s.kg * s.reps), 0)),
    regions: [...score].sort((a, b) => b[1] - a[1]).map(([r]) => r),
  };
}
