// Hafif grafikler için ölçek yardımcıları (kütüphanesiz). Saf fonksiyonlar: test edilebilir.

/** Eksen üst sınırını okunur bir sayıya yuvarlar (1, 2, 2.5, 5 × 10^n). */
export function niceMax(max: number): number {
  if (!(max > 0) || !Number.isFinite(max)) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(max)));
  const f = max / exp;
  const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return step * exp;
}

/** Çizgi grafiği için alt/üst sınır: veriye biraz pay bırakır, tek değerde de çökmez. */
export function lineDomain(values: number[], pad = 2): [number, number] {
  const v = values.filter((x) => Number.isFinite(x));
  if (!v.length) return [0, 1];
  let lo = Math.min(...v) - pad;
  let hi = Math.max(...v) + pad;
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  return [lo, hi];
}

/**
 * Çizgi noktalarını 0–100 koordinatlarına çevirir; null değerler atlanır ama araları bağlanır.
 * Dönen yol SVG "d" özniteliğine doğrudan verilir.
 */
export function linePath(values: (number | null)[], [lo, hi]: [number, number]): { d: string; points: { i: number; x: number; y: number }[] } {
  const n = values.length;
  const points: { i: number; x: number; y: number }[] = [];
  values.forEach((v, i) => {
    if (v === null || !Number.isFinite(v)) return;
    const x = n <= 1 ? 50 : ((i + 0.5) / n) * 100;
    const y = 100 - ((v - lo) / (hi - lo)) * 100;
    points.push({ i, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
  });
  const d = points.map((p, k) => `${k ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');
  return { d, points };
}

/** Kısa eksen etiketi: 12500 → "12,5k", 900 → "900". */
export function shortNum(v: number): string {
  if (Math.abs(v) >= 1000) {
    const k = Math.round(v / 100) / 10;
    return `${String(k).replace('.', ',')}k`;
  }
  return String(Math.round(v * 10) / 10).replace('.', ',');
}
