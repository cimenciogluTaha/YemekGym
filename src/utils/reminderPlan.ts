// Aynı günün hatırlatmaları birbirine yakınsa yalnızca en önemlisi kalır.
export const MIN_GAP_MIN = 180;

/** rank küçükse önemli. Önemliden başlayarak, seçilenlere gapMin'den yakın olanlar elenir. */
export function spaceOut<T extends { at: Date; rank: number }>(list: T[], gapMin = MIN_GAP_MIN): T[] {
  const kept: T[] = [];
  for (const n of [...list].sort((a, b) => a.rank - b.rank || a.at.getTime() - b.at.getTime())) {
    if (kept.every((k) => Math.abs(k.at.getTime() - n.at.getTime()) >= gapMin * 60_000)) kept.push(n);
  }
  return kept.sort((a, b) => a.at.getTime() - b.at.getTime());
}
