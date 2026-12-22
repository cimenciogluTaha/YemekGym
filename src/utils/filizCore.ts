// Filiz'in büyümesi ve kıyafetleri (saf kısım). Büyüme kişinin EN UZUN serisine bağlıdır: seri bozulsa da küçülmez.
export const STAGES = [
  { from: 0, name: 'Minik filiz' },
  { from: 3, name: 'Fide' },
  { from: 7, name: 'Gür fide' },
  { from: 30, name: 'Tomurcuk' },
  { from: 100, name: 'Çiçek' },
] as const;

/** 1–5 */
export function stageOf(best: number): number {
  return STAGES.filter((s) => best >= s.from).length || 1;
}
export const nextStage = (best: number) => STAGES.find((s) => s.from > best) ?? null;

/** Her kıyafet bir rozetle açılır (logStore.computeBadges kimlikleri) */
export const OUTFITS = [
  { id: 'papyon', name: 'Papyon', badge: 'first_log' },
  { id: 'gozluk', name: 'Güneş gözlüğü', badge: 'streak_3' },
  { id: 'kasket', name: 'Kasket', badge: 'streak_7' },
  { id: 'snorkel', name: 'Şnorkel', badge: 'water_3' },
  { id: 'asci', name: 'Aşçı şapkası', badge: 'protein_5' },
  { id: 'madalya', name: 'Madalya', badge: 'steps_7' },
  { id: 'tac', name: 'Taç', badge: 'days_30' },
] as const;
export type Outfit = (typeof OUTFITS)[number]['id'];

export interface FilizState { best: number; wear: Outfit | null }

/** Yedek dönerken: büyüme ve kazanılmış rozetler hiçbir zaman azalmaz */
export function mergeFiliz(local: string, cloud: string): string {
  const l = parseFiliz(local), c = parseFiliz(cloud);
  return c.best > l.best ? JSON.stringify({ best: c.best, wear: l.wear ?? c.wear }) : local;
}
export function mergeBadges(local: string, cloud: string): string {
  const list = (s: string): string[] => { try { const v = JSON.parse(s); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
  const l = list(local), extra = list(cloud).filter((x) => !l.includes(x));
  return extra.length ? JSON.stringify([...l, ...extra]) : local;
}

export function parseFiliz(raw: string | null): FilizState {
  try {
    const v = JSON.parse(raw || '{}');
    const best = Math.floor(Number(v?.best));
    return { best: best > 0 && best <= 3650 ? best : 0, wear: OUTFITS.some((o) => o.id === v?.wear) ? v.wear : null };
  } catch { return { best: 0, wear: null }; }
}
