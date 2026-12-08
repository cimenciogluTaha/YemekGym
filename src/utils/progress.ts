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

/** 1 kg vücut ağırlığı değişimi ≈ 7700 kcal. */
export const KCAL_PER_KG = 7700;

export interface AdaptiveTarget { tdee: number; target: number; avgIntake: number; days: number }

/**
 * Uyarlanan kalori hedefi: kaydedilen ortalama alım ve tartı eğiliminden gerçek günlük harcamayı
 * (TDEE ≈ alım − kilo değişimi × 7700) hesaplar, hedef yönüne göre güvenli bir hedef önerir.
 * Eksik kayıtlı günler (< 800 kcal) yanıltmasın diye dışarıda kalır; en az 10 gün ve 14 günlük eğilim gerekir.
 */
export function adaptiveTarget(
  dailyIntakes: number[],
  trend: { perDay: number; spanDays: number } | null,
  direction: -1 | 0 | 1,
): AdaptiveTarget | null {
  const days = dailyIntakes.filter((k) => k >= 800 && k <= 8000);
  if (days.length < 10 || !trend || trend.spanDays < 14) return null;
  const avgIntake = days.reduce((a, b) => a + b, 0) / days.length;
  const tdee = Math.round(avgIntake - trend.perDay * KCAL_PER_KG);
  if (tdee < 1200 || tdee > 5000) return null; // gerçekçi değil: kayıtlar eksik ya da tartı hatalı
  const delta = direction < 0 ? -Math.min(500, Math.round(tdee * 0.2)) : direction > 0 ? 300 : 0;
  const target = Math.max(1200, Math.round((tdee + delta) / 10) * 10);
  return { tdee, target, avgIntake: Math.round(avgIntake), days: days.length };
}

export interface NextSet { kg: number; reps: number; kind: 'add-weight' | 'add-rep' | 'deload'; note: string }

const BIG_LIFTS = /squat|deadlift|leg press|hip thrust|çömel|ölü/i;
const roundTo = (v: number, step: number) => Math.round(v / step) * step;

/**
 * Kademeli yüklenme (çift ilerleme): 6–10 tekrar aralığında önce tekrar artırılır, 10'a ulaşınca ağırlık
 * artırılıp 6 tekrara dönülür. Son iki seans düşüşteyse (%5+) %10 hafifletme önerilir.
 * sets: en yeniden eskiye.
 */
export function suggestNextSet(exercise: string, sets: { kg: number; reps: number }[]): NextSet | null {
  const last = sets[0];
  if (!last || !(last.kg > 0) || !(last.reps >= 1)) return null;
  const big = BIG_LIFTS.test(exercise);
  const step = big && last.kg >= 60 ? 5 : 2.5;
  if (sets.length >= 3) {
    const [a, b, c] = sets.slice(0, 3).map((s) => estimate1RM(s.kg, s.reps));
    if (a < b * 0.95 && b < c) {
      const kg = Math.max(step, roundTo(last.kg * 0.9, 2.5));
      return { kg, reps: 8, kind: 'deload', note: 'Son seanslarda düşüş var; bir hafta hafiflet, toparlan.' };
    }
  }
  if (last.reps >= 10) return { kg: last.kg + step, reps: 6, kind: 'add-weight', note: `10 tekrara ulaştın: +${step} kg ile 6 tekrardan başla.` };
  if (last.reps < 6) return { kg: last.kg, reps: last.reps + 1, kind: 'add-rep', note: 'Aynı ağırlıkla bir tekrar daha dene.' };
  return { kg: last.kg, reps: last.reps + 1, kind: 'add-rep', note: '10 tekrara kadar aynı ağırlıkta tekrar artır.' };
}

/** Planlı yüklenme bloğu: 3 hafta yüklenme + 1 hafta deload. */
export const BLOCK_WEEKS = 4;
/** Bu kadar gün antrenman yapılmazsa blok sıfırlanır (ara sonrası ilk antrenman yeni bloğu başlatır). */
const BLOCK_BREAK_DAYS = 14;

export interface BlockState {
  /** 1..BLOCK_WEEKS */
  week: number;
  deload: boolean;
  /** Bu döngünün ilk günü (ms) */
  cycleStart: number;
  /** Döngüdeki deload haftasının ilk günü (ms) */
  deloadStartsAt: number;
}

const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/**
 * Antrenman yapılan günlerden (ms) şu anki blok haftası. Kesintisiz antrenman dizisinin ilk gününden
 * itibaren 4'er haftalık döngüler sayılır; 4. hafta deload. restartAt: kullanıcı bloğu elle yeniden başlattıysa.
 * Hiç antrenman yoksa ya da 14 günden uzun ara verildiyse null.
 */
export function trainingBlock(days: number[], now = Date.now(), restartAt?: number | null): BlockState | null {
  const ts = [...new Set(days.filter((t) => t > 0 && t <= now + DAY).map(startOfDay))].sort((a, b) => a - b);
  if (!ts.length || now - ts[ts.length - 1] > BLOCK_BREAK_DAYS * DAY) return null;
  let start = ts[ts.length - 1];
  for (let i = ts.length - 1; i > 0 && ts[i] - ts[i - 1] <= BLOCK_BREAK_DAYS * DAY; i--) start = ts[i - 1];
  if (restartAt && restartAt > start && restartAt <= now) start = startOfDay(restartAt);
  // Yaz saati kayması olmasın diye yarım gün payı
  const weeks = Math.max(0, Math.floor((startOfDay(now) - start + DAY / 2) / (7 * DAY)));
  const cyc = weeks % BLOCK_WEEKS;
  const cycleStart = start + (weeks - cyc) * 7 * DAY;
  return { week: cyc + 1, deload: cyc === BLOCK_WEEKS - 1, cycleStart, deloadStartsAt: cycleStart + (BLOCK_WEEKS - 1) * 7 * DAY };
}

/** Deload haftası seti: ağırlık ~%10 azalır (2,5 kg'a yuvarlanır), tekrar aynı kalır; set sayısı yarıya iner. */
export function deloadTarget(kg: number, reps: number, sets: number): { kg: number; reps: number; sets: number } {
  return { kg: kg > 0 ? Math.max(2.5, roundTo(kg * 0.9, 2.5)) : 0, reps, sets: Math.max(1, Math.ceil(sets / 2)) };
}

/**
 * Yumuşatılmış kilo eğilimi (üstel hareketli ortalama). Su ve tuz kaynaklı günlük oynamaları
 * bastırır; çizgi gerçek yağ/kas değişimini daha iyi gösterir. alpha küçüldükçe çizgi düzleşir.
 */
export function smoothWeights(weights: number[], alpha = 0.3): number[] {
  const out: number[] = [];
  for (const w of weights) {
    if (!(w > 0)) { out.push(out.length ? out[out.length - 1] : 0); continue; }
    out.push(out.length && out[out.length - 1] > 0 ? round1(out[out.length - 1] + alpha * (w - out[out.length - 1])) : w);
  }
  return out;
}
