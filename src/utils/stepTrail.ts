// Adım kartındaki patika: hedefe kadar eşit aralıklı ayak izleri

export const PRINTS = 20;

export interface Print { x: number; y: number; /** derece */ angle: number; left: boolean }

const curve = (t: number): [number, number] => [14 + t * 270, 62 - t * 18 + Math.sin(t * Math.PI * 2.6) * 24];

export const TRAIL: Print[] = Array.from({ length: PRINTS }, (_, i) => {
  const t = i / (PRINTS - 1);
  const [x, y] = curve(t), [x2, y2] = curve(t + 0.01);
  const a = Math.atan2(y2 - y, x2 - x), left = i % 2 === 0, off = left ? -6.5 : 6.5;
  return { x: x - Math.sin(a) * off, y: y + Math.cos(a) * off, angle: (a * 180) / Math.PI + 90, left };
});

/** Kaç iz tam basıldı ve sıradaki izin doluluğu (0–1) */
export function trailState(steps: number, goal: number): { full: number; part: number } {
  if (!(goal > 0) || !(steps > 0)) return { full: 0, part: 0 };
  const p = Math.min(PRINTS, (steps / goal) * PRINTS);
  const full = Math.floor(p + 1e-9);
  return { full, part: Math.max(0, p - full) };
}
