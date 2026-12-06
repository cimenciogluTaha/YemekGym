// Premium ilerleme hesapları: kilo eğilimi → hedef tarihi, kaldırışlardan tahmini 1RM.
// Saf fonksiyonlar (tests/progress.test.ts).

const DAY = 86_400_000;
const TR_MONTHS = ['oca', 'şub', 'mar', 'nis', 'may', 'haz', 'tem', 'ağu', 'eyl', 'eki', 'kas', 'ara'];

export interface WeightPoint { date: string; weight: number; iso?: string }

/** Kayıt tarihini çözer. Eski kayıtlarda yıl yok ("5 Ara"): bugünden sonraya düşüyorsa geçen yıl sayılır. */
export function entryTime(e: WeightPoint, now = new Date()): number | null {
  if (e.iso && /^\d{4}-\d{2}-\d{2}$/.test(e.iso)) {
    const [y, m, d] = e.iso.split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
  }
  const m = /^(\d{1,2})\s+(\S+)/.exec(e.date || '');
  if (!m) return null;
  const mi = TR_MONTHS.indexOf(m[2].toLocaleLowerCase('tr-TR').replace('.', '').slice(0, 3));
  if (mi < 0) return null;
  let t = new Date(now.getFullYear(), mi, Number(m[1])).getTime();
  if (t > now.getTime() + DAY) t = new Date(now.getFullYear() - 1, mi, Number(m[1])).getTime();
  return t;
}

/** En küçük kareler eğimi (kg/gün). En az 2 kayıt ve 7 günlük aralık gerekir. */
export function weightTrend(history: WeightPoint[], now = new Date()): { perDay: number; spanDays: number; points: number } | null {
  const pts = history
    .map(e => ({ t: entryTime(e, now), w: Number(e.weight) }))
    .filter((p): p is { t: number; w: number } => p.t != null && p.w > 0)
    .sort((a, b) => a.t - b.t);
  if (pts.length < 2) return null;
  const spanDays = (pts[pts.length - 1].t - pts[0].t) / DAY;
  if (spanDays < 7) return null;
  const xs = pts.map(p => (p.t - pts[0].t) / DAY);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = pts.reduce((a, p) => a + p.w, 0) / pts.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (pts[i].w - my); den += (x - mx) ** 2; });
  if (!den) return null;
  return { perDay: num / den, spanDays: Math.round(spanDays), points: pts.length };
}

/** Güvenli varsayılan hız: haftada 0,5 kg. */
export const SAFE_RATE_PER_DAY = 0.5 / 7;

export type Projection =
  | { status: 'reached' }
  | { status: 'eta'; days: number; date: Date; perWeek: number; basis: 'trend' | 'safe' }
  | { status: 'wrongWay'; perWeek: number }
  | { status: 'flat' };

/**
 * Hedefe kalan süre. Eğilim yoksa (az kayıt) güvenli hızla tahmin edilir.
 * 3 yıldan uzun süren eğilimler "yatay" sayılır.
 */
export function projectGoal(current: number, target: number, trend: { perDay: number } | null, now = new Date()): Projection {
  const diff = target - current;
  if (Math.abs(diff) < 0.3) return { status: 'reached' };
  const dir = Math.sign(diff);
  let perDay: number, basis: 'trend' | 'safe';
  if (trend) {
    if (Math.abs(trend.perDay) < 0.005) return { status: 'flat' };
    if (Math.sign(trend.perDay) !== dir) return { status: 'wrongWay', perWeek: round1(trend.perDay * 7) };
    perDay = trend.perDay; basis = 'trend';
  } else {
    perDay = dir * SAFE_RATE_PER_DAY; basis = 'safe';
  }
  const days = Math.ceil(diff / perDay);
  if (days > 3 * 365) return { status: 'flat' };
  return { status: 'eta', days, date: new Date(now.getTime() + days * DAY), perWeek: round1(perDay * 7), basis };
}

/** Epley formülü. 12 tekrardan sonrası güvenilmez olduğundan 12'de kesilir. */
export function estimate1RM(kg: number, reps: number): number {
  if (!(kg > 0) || !(reps >= 1)) return 0;
  const r = Math.min(Math.round(reps), 12);
  return r === 1 ? kg : Math.round(kg * (1 + r / 30) * 10) / 10;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
