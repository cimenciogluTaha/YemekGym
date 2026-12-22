// Düello puanı: iki tarafın herkese açık profilindeki BUGÜNKÜ puanı. Düello belgesindeki puan alanları
// kurallar gereği hep 0'dır (kimse kendi puanını elle yazamasın); canlı değer profilden okunur.
export interface DuelProfile { score?: unknown; updatedAt?: unknown }

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function isToday(updatedAt: unknown, now = new Date()): boolean {
  if (typeof updatedAt !== 'string') return false;
  const at = new Date(updatedAt);
  return !Number.isNaN(at.getTime()) && dayKey(at) === dayKey(now);
}

/** Profil bugün güncellenmişse puanı; dünden kalmışsa ya da hiç yoksa null ("bugün kayıt yok"). */
export function todayScore(p: DuelProfile | null | undefined, now = new Date()): number | null {
  if (!p || !isToday(p.updatedAt, now)) return null;
  const s = Number(p.score);
  return Number.isFinite(s) && s >= 0 ? s : null;
}

export type DuelResult = 'win' | 'lose' | 'tie';
export function duelResult(mine: number | null, theirs: number | null): DuelResult {
  const a = mine ?? 0, b = theirs ?? 0;
  return a === b ? 'tie' : a > b ? 'win' : 'lose';
}
