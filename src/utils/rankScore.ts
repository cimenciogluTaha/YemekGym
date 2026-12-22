// Liderlik ve düello puanı. Sınırlar firestore.rules → isValidPublicProfile ile AYNI olmalı.
export const MAX_RANK_STEPS = 50_000;
export const MAX_RANK_STREAK = 365;
/** Puana en çok 30 günlük seri sayılır: uzun seri uydurarak öne geçilemesin. */
export const STREAK_SCORE_DAYS = 30;

export const rankScore = (steps: number, streak: number): number => Math.round(steps * 0.15 + Math.min(streak, STREAK_SCORE_DAYS) * 50);

/**
 * Sıralamaya giren adım: yalnızca sağlık servisinden okunan. Elle eklenen adımlar (+500 / +2.000) sayılmaz.
 * Sağlık verisi okuyamayan cihaz (ör. web) telefonun bugün yazdığı değeri sıfırlamasın diye büyüğü korunur.
 */
export function rankSteps(sensorSteps: number, savedToday: number): number {
  const ok = (v: number) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return Math.min(MAX_RANK_STEPS, Math.max(ok(sensorSteps), ok(savedToday)));
}
