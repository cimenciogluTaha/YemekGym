// Diyetisyen raporunun hesapları. Yalnızca kullanıcının kayıtları kullanılır:
// kaydı olmayan her şey null kalır ve raporda "kayıt yok" yazılır; hiçbir değer varsayılmaz.
import type { DailyLog, FoodLogItem } from '../types';
import { entryTime, weightTrend, type WeightPoint } from './progress';
import { dayMicros, MICRO_KEYS, type MicroKey } from './micros';

export interface SleepEntry { id: string; duration: number }
export interface ReportInput {
  dates: string[];
  logs: Record<string, DailyLog | null>;
  steps: Record<string, number>;
  weights: WeightPoint[];
  sleepLogs: SleepEntry[];
  /** Saatten gelen uyku (dakika), gün → değer */
  watchSleep: Record<string, number>;
  /** Kullanıcının şu anki kendi hedefi; hiç hedef belirlemediyse null */
  ownGoal?: number | null;
  now?: Date;
}

/** Hedef belirlenmeden önce günlüklere yazılan genel değer (NutritionContext); kişinin hedefi sayılmaz */
const GENERAL_GOAL = 2500;

export interface ReportDay {
  date: string;
  logged: boolean;
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  goal: number | null;
  water: number | null;
  steps: number | null;
  sleepH: number | null;
  weight: number | null;
  exerciseMin: number | null;
  foods: FoodLogItem[];
}

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
export const mean = (v: (number | null)[]): number | null => {
  const k = v.filter((x): x is number => x !== null);
  return k.length ? k.reduce((a, b) => a + b, 0) / k.length : null;
};

/** 'last30': dünden geriye 30 tam gün (bugün bitmediği için alınmaz); 'month': geçen takvim ayı */
export function reportDates(kind: 'last30' | 'month', now = new Date()): string[] {
  const y = now.getFullYear(), m = now.getMonth();
  if (kind === 'month') return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => isoDay(new Date(y, m - 1, i + 1)));
  return Array.from({ length: 30 }, (_, i) => isoDay(new Date(y, m, now.getDate() - 30 + i)));
}

/** Uyku kaydının günü: saatten gelen "watch-YYYY-MM-DD", elle girilen kayıt zamanı (ms) */
export function sleepDay(e: SleepEntry): string | null {
  const w = /^watch-(\d{4}-\d{2}-\d{2})$/.exec(e.id);
  if (w) return w[1];
  const t = Number(e.id);
  return t > 1.5e12 ? isoDay(new Date(t)) : null;
}

const clock = (s: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})/.exec(s || '');
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
};

export function buildReport(input: ReportInput) {
  const now = input.now ?? new Date();
  const inRange = new Set(input.dates);
  const sleep = new Map<string, number>();
  for (const e of input.sleepLogs) {
    const d = sleepDay(e);
    // Liste yeniden eskiye sıralı: aynı günün ilk kaydı geçerli
    if (d && !sleep.has(d) && e.duration >= 1 && e.duration <= 16) sleep.set(d, e.duration);
  }
  for (const [d, min] of Object.entries(input.watchSleep)) if (min >= 60) sleep.set(d, min / 60);

  const weigh = input.weights
    .map((w) => { const t = entryTime(w, now); return { iso: t == null ? '' : isoDay(new Date(t)), kg: num(w.weight) }; })
    .filter((w) => w.kg > 0 && inRange.has(w.iso))
    .sort((a, b) => a.iso.localeCompare(b.iso));
  const weightOn = new Map(weigh.map((w) => [w.iso, w.kg]));

  const days: ReportDay[] = input.dates.map((date) => {
    const log = input.logs[date];
    const foods = Array.isArray(log?.foodLogs) ? log.foodLogs : [];
    const logged = foods.length > 0;
    const sum = (k: 'calories' | 'protein' | 'carbs' | 'fat') => (logged ? Math.round(foods.reduce((a, f) => a + num(f?.[k]), 0)) : null);
    const ex = Array.isArray(log?.exerciseLogs) ? log.exerciseLogs.reduce((a, e) => a + num(e?.duration), 0) : 0;
    return {
      date, logged, foods,
      kcal: sum('calories'), protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat'),
      goal: num(log?.calorieGoal) === GENERAL_GOAL && input.ownGoal !== GENERAL_GOAL ? null : num(log?.calorieGoal) || null,
      water: num(log?.waterConsumed) || null,
      steps: num(input.steps[date]) || null,
      sleepH: sleep.get(date) ?? null,
      weight: weightOn.get(date) ?? null,
      exerciseMin: ex || null,
    };
  });

  const logged = days.filter((d) => d.logged);
  const withGoal = logged.filter((d) => d.goal);
  const ratio = (d: ReportDay) => d.kcal! / d.goal!;
  const macro = { protein: mean(logged.map((d) => d.protein)), carbs: mean(logged.map((d) => d.carbs)), fat: mean(logged.map((d) => d.fat)) };
  const energy = macro.protein !== null ? macro.protein * 4 + macro.carbs! * 4 + macro.fat! * 9 : 0;
  const pct = (g: number | null, k: number) => (g !== null && energy > 0 ? Math.round((g * k * 100) / energy) : null);
  const weekend = (d: ReportDay) => { const [y, m, g] = d.date.split('-').map(Number); return [0, 6].includes(new Date(y, m - 1, g).getDay()); };
  const atLeast = (v: ReportDay[]) => (v.length >= 2 ? mean(v.map((d) => d.kcal)) : null);

  const times = logged.map((d) => d.foods.map((f) => clock(f.time)).filter((t): t is number => t !== null).sort((a, b) => a - b)).filter((t) => t.length >= 2);
  const trend = weightTrend(weigh.map((w) => ({ date: '', iso: w.iso, weight: w.kg })), now);

  // Mikro besinler: yalnızca bilgisi olan kayıtlardan; kapsam ayrıca yazılır
  const all = dayMicros(logged.flatMap((d) => d.foods));
  const micros = MICRO_KEYS.filter((k) => all.totals[k] != null && logged.length).map((k: MicroKey) => ({ key: k, perDay: all.totals[k]! / logged.length, coverage: all.coverage[k] }));

  const foods = new Map<string, { name: string; count: number; kcal: number }>();
  for (const f of logged.flatMap((d) => d.foods)) {
    const name = String(f.name ?? '').trim(), key = name.toLocaleLowerCase('tr-TR');
    if (!key) continue;
    const cur = foods.get(key) ?? { name, count: 0, kcal: 0 };
    cur.count++; cur.kcal += num(f.calories);
    foods.set(key, cur);
  }

  return {
    from: input.dates[0], to: input.dates[input.dates.length - 1], days,
    loggedDays: logged.length,
    kcal: mean(logged.map((d) => d.kcal)),
    goal: mean(withGoal.map((d) => d.goal)),
    onGoal: withGoal.filter((d) => Math.abs(ratio(d) - 1) <= 0.1).length,
    above: withGoal.filter((d) => ratio(d) > 1.1).length,
    below: withGoal.filter((d) => ratio(d) < 0.9).length,
    macro,
    macroPct: { protein: pct(macro.protein, 4), carbs: pct(macro.carbs, 4), fat: pct(macro.fat, 9) },
    weekday: atLeast(logged.filter((d) => !weekend(d))),
    weekend: atLeast(logged.filter(weekend)),
    firstMeal: mean(times.map((t) => t[0])),
    lastMeal: mean(times.map((t) => t[t.length - 1])),
    weights: weigh,
    weightChange: weigh.length >= 2 ? Math.round((weigh[weigh.length - 1].kg - weigh[0].kg) * 10) / 10 : null,
    weeklyTrend: trend ? Math.round(trend.perDay * 70) / 10 : null,
    water: mean(days.map((d) => d.water)), waterDays: days.filter((d) => d.water).length,
    steps: mean(days.map((d) => d.steps)), stepsDays: days.filter((d) => d.steps).length,
    sleepH: mean(days.map((d) => d.sleepH)), sleepDays: days.filter((d) => d.sleepH).length,
    exerciseDays: days.filter((d) => d.exerciseMin).length,
    exerciseMin: days.reduce((a, d) => a + (d.exerciseMin ?? 0), 0),
    micros,
    topFoods: [...foods.values()].sort((a, b) => b.count - a.count || b.kcal - a.kcal).slice(0, 10).map((f) => ({ name: f.name, count: f.count, kcal: Math.round(f.kcal / f.count) })),
  };
}

export type MonthlyReport = ReturnType<typeof buildReport>;
/** Raporda gösterilecek en az bir kayıt var mı */
export const hasReportData = (r: MonthlyReport) => r.loggedDays > 0 || r.weights.length > 0 || r.waterDays + r.stepsDays + r.sleepDays + r.exerciseDays > 0;
