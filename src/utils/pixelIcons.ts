// Tema düğmesindeki piksel ay ve güneş. Parçacıklar biri dağılıp ötekine toplanır.

/** Izgara kenarı (hücre) */
export const GRID = 17;

export interface Px { x: number; y: number; /** 0–1 parlaklık */ a: number }
export interface Particle { sun: Px; moon: Px; /** dağılma yönü ve uzaklığı (hücre) */ dx: number; dy: number }

const C = (GRID - 1) / 2;
const inDisk = (x: number, y: number, cx: number, cy: number, r: number) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

function grid(test: (x: number, y: number) => number): Px[] {
  const out: Px[] = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const a = test(x, y); if (a) out.push({ x, y, a }); }
  return out;
}

export const MOON: Px[] = grid((x, y) => {
  // Sağ üstte küçük yıldız
  if ((x === 14 && y >= 1 && y <= 3) || (y === 2 && x >= 13 && x <= 15)) return 0.9;
  if (!inDisk(x, y, C - 1, C + 1, 6.2)) return 0;
  if (!inDisk(x, y, C + 2, C - 1.5, 5)) return 1;
  // Gölgede kalan kısım seyrek ve soluk
  return (x + y) % 2 ? 0.28 : 0;
});

export const SUN: Px[] = grid((x, y) => {
  if (inDisk(x, y, C, C, 3.4)) return 1;
  const dx = Math.abs(x - C), dy = Math.abs(y - C), far = Math.max(dx, dy);
  if ((dx === 0 || dy === 0) && far >= 6 && far <= 7) return 0.9;
  return dx === dy && far >= 4 && far <= 5 ? 0.9 : 0;
});

/** Her açılışta aynı dağılım (titremesin) */
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x1_0000_0000; };
}

function shuffled<T>(list: T[], r: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Sayılar farklı olduğundan azı fazlasına tekrar edilerek eşlenir */
export const PARTICLES: Particle[] = (() => {
  const r = rng(7), m = shuffled(MOON, r), s = shuffled(SUN, r), n = Math.max(m.length, s.length);
  return Array.from({ length: n }, (_, i) => {
    const ang = r() * Math.PI * 2, d = 1.5 + r() * 6;
    return { moon: m[i % m.length], sun: s[i % s.length], dx: Math.cos(ang) * d, dy: Math.sin(ang) * d };
  });
})();

/** t: 0 güneş, 1 ay. Ortada parçacıklar dağınık, uçlarda tam yerinde. */
export function particleAt(p: Particle, t: number): { x: number; y: number; a: number } {
  const k = Math.max(0, Math.min(1, t)), e = k * k * (3 - 2 * k), burst = Math.sin(Math.PI * k);
  // Dağılırken merkeze de toplanır: iki şekil arasında bulut gibi durur
  const x = p.sun.x + (p.moon.x - p.sun.x) * e, y = p.sun.y + (p.moon.y - p.sun.y) * e;
  return {
    x: x + (C - x) * 0.45 * burst + p.dx * burst,
    y: y + (C - y) * 0.45 * burst + p.dy * burst,
    a: p.sun.a + (p.moon.a - p.sun.a) * e,
  };
}
