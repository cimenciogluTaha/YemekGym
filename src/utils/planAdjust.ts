// Haftalık programın tartıya göre ayarlanması. Saf fonksiyonlar (tests/planAdjust.test.ts).
// Yalnızca öneri üretir; uygulama kullanıcının onayıyla olur.
import { entryTime, smoothWeights, weightTrend, KCAL_PER_KG, type WeightPoint } from './progress';

const DAY = 86_400_000;
/** Su ve tuz oynaması yanıltmasın diye en az bu kadar tartı ve gün gerekir */
export const MIN_WEIGHINS = 3;
export const MIN_SPAN_DAYS = 10;
/** Son tartı bundan eskiyse öneri yapılmaz */
const FRESH_DAYS = 7;
const WINDOW_DAYS = 28;
/** Tek seferde en fazla değişiklik (kcal) */
export const MAX_STEP = 150;
const MIN_STEP = 50;

export interface BodyInfo { age?: number; gender?: string; height?: number; targetWeight?: number }

export interface AdjustInput {
  history: WeightPoint[];
  body: BodyInfo;
  /** Şu anki günlük kalori hedefi */
  calorieGoal: number;
  /** Programın günlük kalorisi (uygulama hedefinden farklı olabilir) */
  planCalories?: number;
  /** Bugünkü hedefin geçerli olduğu ilk an (ms): öncesindeki tartılar sayılmaz */
  since: number;
  /** Son 14 günün kaydedilen kalori toplamları (kayıt yoksa 0) */
  intakes: number[];
  now?: number;
}

export type Verdict =
  | { kind: 'noTarget' }
  /** Yeterli tartı yok: kaç tartı var, en erken kaç gün sonra */
  | { kind: 'needData'; have: number; daysLeft: number }
  | { kind: 'unsafe'; why: 'underweight' | 'target' | 'minor' }
  | { kind: 'keep'; perWeek: number; band: [number, number] }
  | { kind: 'adherence'; perWeek: number; band: [number, number]; avg: number; over: boolean }
  | { kind: 'floor'; perWeek: number; band: [number, number]; floor: number }
  | { kind: 'change'; perWeek: number; band: [number, number]; from: number; to: number };

const bmi = (kg: number, cm: number) => kg / (cm / 100) ** 2;
const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** Hedefin geçerli olduğu dönemdeki tartılar (en çok son 28 gün), eskiden yeniye */
export function recentWeighIns(history: WeightPoint[], since: number, now = Date.now()): { t: number; weight: number }[] {
  const from = Math.max(startOfDay(since), startOfDay(now) - WINDOW_DAYS * DAY);
  return history
    .map((e) => ({ t: entryTime(e, new Date(now)), weight: Number(e.weight) }))
    .filter((p): p is { t: number; weight: number } => p.t != null && p.t >= from && p.t <= now && p.weight > 0)
    .sort((a, b) => a.t - b.t);
}

/** Güvenli en düşük günlük kalori: cinsiyet alt sınırı ile bazal metabolizmanın büyüğü */
export function calorieFloor(kg: number, b: BodyInfo): number {
  const male = b.gender === 'Erkek';
  const min = male ? 1500 : 1200;
  if (!b.age || !b.height) return min;
  const bmr = 10 * kg + 6.25 * b.height - 5 * b.age + (male ? 5 : -161);
  return Math.max(min, Math.round(bmr / 10) * 10);
}

/** Haftalık sağlıklı değişim aralığı ve orta hedef (kg; kilo vermede eksi) */
export function weeklyBand(kg: number, dir: -1 | 0 | 1): { band: [number, number]; aim: number } {
  if (dir < 0) return { band: [-kg * 0.01, -kg * 0.0025], aim: -kg * 0.005 };
  if (dir > 0) return { band: [kg * 0.001, kg * 0.005], aim: kg * 0.0025 };
  return { band: [-kg * 0.002, kg * 0.002], aim: 0 };
}

export function evaluatePlan({ history, body, calorieGoal, planCalories, since, intakes, now = Date.now() }: AdjustInput): Verdict {
  const target = Number(body.targetWeight) || 0;
  if (!target || !(calorieGoal > 0)) return { kind: 'noTarget' };

  const pts = recentWeighIns(history, since, now);
  const last = pts[pts.length - 1];
  const span = pts.length ? (last.t - pts[0].t) / DAY : 0;
  // Yaz saati geçişinde bir gün 23 saat olabilir: yarım gün pay
  const enough = pts.length >= MIN_WEIGHINS && span >= MIN_SPAN_DAYS - 0.5 && startOfDay(now) - last.t <= (FRESH_DAYS + 0.5) * DAY;
  if (!enough) {
    const elapsed = pts.length ? Math.round((startOfDay(now) - pts[0].t) / DAY) : 0;
    return { kind: 'needData', have: pts.length, daysLeft: Math.max(0, MIN_SPAN_DAYS - elapsed) };
  }

  const smooth = smoothWeights(pts.map((p) => p.weight));
  const kg = smooth[smooth.length - 1];
  const dir: -1 | 0 | 1 = Math.abs(target - kg) < 0.5 ? 0 : target < kg ? -1 : 1;
  if (dir < 0) {
    if (body.age && body.age < 18) return { kind: 'unsafe', why: 'minor' };
    if (body.height && bmi(kg, body.height) < 18.5) return { kind: 'unsafe', why: 'underweight' };
    if (body.height && bmi(target, body.height) < 18.5) return { kind: 'unsafe', why: 'target' };
  }

  const trend = weightTrend(pts.map((p) => {
    const d = new Date(p.t), pad = (n: number) => String(n).padStart(2, '0');
    return { date: '', iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, weight: p.weight };
  }), new Date(now));
  if (!trend) return { kind: 'needData', have: pts.length, daysLeft: 1 };
  const perWeek = trend.perDay * 7;
  const { band, aim } = weeklyBand(kg, dir);
  const base = { perWeek, band };
  if (perWeek >= band[0] && perWeek <= band[1]) return { kind: 'keep', ...base };

  const raw = ((aim - perWeek) * KCAL_PER_KG) / 7;
  const step = Math.round(Math.max(-MAX_STEP, Math.min(MAX_STEP, raw)) / 10) * 10;
  if (Math.abs(step) < MIN_STEP) return { kind: 'keep', ...base };

  // Kayıtlar hedeften zaten sapıyorsa sorun hedefte değil uyumdadır: hedefi oynatmak sapmayı büyütür
  const logged = intakes.filter((k) => k >= 800 && k <= 8000);
  if (logged.length >= 5) {
    const avg = Math.round(logged.reduce((a, b) => a + b, 0) / logged.length);
    if (step < 0 && avg > calorieGoal + 150) return { kind: 'adherence', ...base, avg, over: true };
    if (step > 0 && avg < calorieGoal - 150) return { kind: 'adherence', ...base, avg, over: false };
  }

  // Program ile uygulama hedefi farklıysa: azaltırken küçüğü, artırırken büyüğü esas alınır;
  // yoksa "azalt" önerisi programı büyütebilirdi
  const plan = planCalories && planCalories > 0 ? planCalories : calorieGoal;
  const from = step < 0 ? Math.min(calorieGoal, plan) : Math.max(calorieGoal, plan);
  let to = from + step;
  if (step < 0) {
    const floor = calorieFloor(kg, body);
    if (from - MIN_STEP < floor) return { kind: 'floor', ...base, floor };
    to = Math.max(to, floor);
  }
  return { kind: 'change', ...base, from, to: Math.min(to, 6000) };
}

export interface MacroGoals { protein: number; carbs: number; fat: number; fiber?: number }

/** Yeni kaloriye göre makrolar: protein korunur, yağ oranı korunur, fark karbonhidrattan karşılanır */
export function macrosFor(kcal: number, prev: MacroGoals): MacroGoals {
  const prevKcal = prev.protein * 4 + prev.carbs * 4 + prev.fat * 9;
  const share = prevKcal > 0 ? Math.max(0.2, Math.min(0.35, (prev.fat * 9) / prevKcal)) : 0.25;
  const protein = Math.round(Math.min(prev.protein, (kcal * 0.4) / 4));
  const fat = Math.round((kcal * share) / 9);
  return { ...prev, protein, fat, carbs: Math.max(50, Math.round((kcal - protein * 4 - fat * 9) / 4)) };
}

interface PlanLike {
  dailyCalories: number; protein: number; carbs: number; fat: number;
  days: { meals: { calories: number; protein: number; carbs: number; fat: number }[] }[];
}

/** Programı yeni kaloriye ölçekler: öğünler aynı kalır, porsiyonlar değişir. Asıl program bozulmaz. */
export function scalePlan<T extends PlanLike>(plan: T, calories?: number): { plan: T; factor: number } {
  if (!calories || !(plan.dailyCalories > 0) || calories === plan.dailyCalories) return { plan, factor: 1 };
  const factor = calories / plan.dailyCalories;
  const s = (n: number) => Math.round((Number(n) || 0) * factor);
  const m = <M extends { calories: number; protein: number; carbs: number; fat: number }>(x: M): M =>
    ({ ...x, calories: s(x.calories), protein: s(x.protein), carbs: s(x.carbs), fat: s(x.fat) });
  return {
    factor,
    plan: {
      ...plan, dailyCalories: calories, protein: s(plan.protein), carbs: s(plan.carbs), fat: s(plan.fat),
      days: plan.days.map((d) => ({ ...d, meals: d.meals.map(m) })),
    },
  };
}
