// Aynı günün hatırlatmaları birbirine yakınsa yalnızca en önemlisi kalır.
export const MIN_GAP_MIN = 180;

// ─── Kişinin seçtiği saatler ───
export interface ReminderTimes { water: number[]; quietFrom: number; quietTo: number }
export const DEFAULT_TIMES: ReminderTimes = { water: [10, 12, 15, 18], quietFrom: 23, quietTo: 7 };
export const MAX_WATER = 6; // bildirim kimlikleri 1000–1005
const hour = (v: unknown, d: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 23 ? (v as number) : d);

export function parseTimes(raw: string | null): ReminderTimes {
  try {
    const v = JSON.parse(raw || 'null');
    if (!v || typeof v !== 'object') return DEFAULT_TIMES;
    const water = Array.isArray(v.water) ? [...new Set(v.water.filter((h: unknown) => Number.isInteger(h) && (h as number) >= 0 && (h as number) <= 23) as number[])].sort((a, b) => a - b).slice(0, MAX_WATER) : [];
    return { water: water.length ? water : DEFAULT_TIMES.water, quietFrom: hour(v.quietFrom, DEFAULT_TIMES.quietFrom), quietTo: hour(v.quietTo, DEFAULT_TIMES.quietTo) };
  } catch { return DEFAULT_TIMES; }
}
/** Sessiz saat mi? Başlangıç dahil, bitiş hariç; gece yarısını aşabilir. İkisi eşitse sessiz saat yoktur. */
export function isQuiet(t: Pick<ReminderTimes, 'quietFrom' | 'quietTo'>, h: number): boolean {
  if (t.quietFrom === t.quietTo) return false;
  return t.quietFrom < t.quietTo ? h >= t.quietFrom && h < t.quietTo : h >= t.quietFrom || h < t.quietTo;
}

// ─── "Yemedim" ───
/** Bugün atlandıysa ya da son 3 atlama art arda günlerse (sonuncusundan sonraki 7 gün) o öğün sorulmaz. days: YYYY-MM-DD */
export function mealSilenced(days: string[], today: string): boolean {
  const n = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
  const s = [...new Set(days)].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && n(d) <= n(today)).map(n).sort((a, b) => b - a);
  if (s[0] === n(today)) return true;
  return s.length >= 3 && s[0] - s[2] === 2 && n(today) - s[0] <= 7;
}


/** rank küçükse önemli. Önemliden başlayarak, seçilenlere gapMin'den yakın olanlar elenir. */
export function spaceOut<T extends { at: Date; rank: number }>(list: T[], gapMin = MIN_GAP_MIN): T[] {
  const kept: T[] = [];
  for (const n of [...list].sort((a, b) => a.rank - b.rank || a.at.getTime() - b.at.getTime())) {
    if (kept.every((k) => Math.abs(k.at.getTime() - n.at.getTime()) >= gapMin * 60_000)) kept.push(n);
  }
  return kept.sort((a, b) => a.at.getTime() - b.at.getTime());
}
