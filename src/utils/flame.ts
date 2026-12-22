/** Seri alevinin evreleri: gün sayısına göre büyür ve renk değiştirir. */
export const FLAME_STEPS = [1, 3, 7, 14, 30, 100] as const;

/** 0: köz (seri yok) … 6: 100+ gün */
export const flameStage = (days: number): number => FLAME_STEPS.filter((s) => days >= s).length;

/** Sonraki evreye kalan gün; son evrede null */
export const daysToNextFlame = (days: number): number | null => {
  const next = FLAME_STEPS.find((s) => s > days);
  return next === undefined ? null : next - days;
};
