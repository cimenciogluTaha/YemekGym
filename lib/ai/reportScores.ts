// Sağlık karnesi puanları: kaydı olmayan alana puan verilmez (yapay zekâ verse bile).

export interface ScoreSources { food: boolean; sleep: boolean; activity: boolean }

const score = (v: unknown, has: boolean): number | null =>
  has && typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.min(100, Math.max(1, Math.round(v))) : null;

/** Genel puan, puanı olan alanların ortalamasıdır; hiçbiri yoksa null. */
export function honestScores(r: Record<string, unknown>, has: ScoreSources) {
  const metabolismScore = score(r.metabolismScore, has.food);
  const sleepScore = score(r.sleepScore, has.sleep);
  const activityScore = score(r.activityScore, has.activity);
  const known = [metabolismScore, sleepScore, activityScore].filter((n): n is number => n !== null);
  return {
    metabolismScore, sleepScore, activityScore,
    overallScore: known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : null,
  };
}
