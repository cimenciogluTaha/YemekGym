/** Filiz'in kutladığı seriler (gün). İlki kullanıcının 7. günü; sonrakiler alevin büyüdüğü günler. */
export const PARTY_DAYS = [7, 14, 30, 100] as const;

/**
 * Bugünkü kayıtla tam bir kutlama gününe gelindi mi? `last`: en son kutlanan gün (0: yok).
 * Aynı kutlama, kayıt silinip yeniden eklense de tekrar etmez; seri gerçekten bozulunca baştan başlar.
 */
export function partyStep(last: number, count: number, today: boolean): { party: number | null; last: number } {
  if (today && (PARTY_DAYS as readonly number[]).includes(count) && last !== count) return { party: count, last: count };
  return { party: null, last: last > 0 && count < last - 1 ? 0 : last };
}
