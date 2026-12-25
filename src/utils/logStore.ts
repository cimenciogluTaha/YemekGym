/**
 * Günlük kayıtlar üzerinde ortak hesaplar: seriler, rozetler, sık yenenler,
 * haftalık özet ve Firestore eşitlemesi (users/{uid}/logs/{YYYY-MM-DD}).
 * Kayıtlar önce cihazda (localStorage) tutulur; internet yokken de çalışır,
 * bağlantı gelince buluta yazılır.
 */
import { isLocalDataSealed } from './localOwner';
import { doc, getDoc, getDocs, setDoc, collection, query, where, documentId } from 'firebase/firestore';
import { chain } from './streakCore';
import { db } from '../firebase';
import { loadHistory } from './health';
import type { DailyLog, FoodLogItem } from '../types';

export const dayKey = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function daysAgo(n: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return dayKey(d);
}

export function readLog(date: string): DailyLog | null {
  try {
    const v = JSON.parse(localStorage.getItem(`vitacore_log_${date}`) || 'null');
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

export function proteinTarget(): number {
  try {
    const m = JSON.parse(localStorage.getItem('vitacore_profile_macros') || 'null');
    if (m && Number(m.protein) > 0) return Number(m.protein);
  } catch { /* yok say */ }
  return 0;
}

const sum = (arr: FoodLogItem[] | undefined, k: 'calories' | 'protein' | 'carbs' | 'fat') =>
  Math.round((arr || []).reduce((a, f) => a + (Number(f?.[k]) || 0), 0));

/** Saat geçmişinden o günün adımı (varsa), yoksa günlükteki adım. */
function stepsOn(date: string, log: DailyLog | null): number {
  const h = loadHistory()?.list.find((d) => d.date === date);
  return Math.max(Number(h?.steps) || 0, Number(log?.stepsCount) || 0);
}

export interface DayFacts {
  date: string;
  logged: boolean;
  calories: number;
  protein: number;
  water: number;
  waterGoalMet: boolean;
  proteinGoalMet: boolean;
  steps: number;
  stepsGoalMet: boolean;
  calorieGoalMet: boolean;
}

export function factsFor(date: string): DayFacts {
  const log = readLog(date);
  const pt = proteinTarget();
  const calories = sum(log?.foodLogs, 'calories');
  const protein = sum(log?.foodLogs, 'protein');
  const steps = stepsOn(date, log);
  const goal = Number(log?.calorieGoal) || 0;
  return {
    date,
    logged: !!log?.foodLogs?.length,
    calories,
    protein,
    water: Number(log?.waterConsumed) || 0,
    waterGoalMet: !!log && Number(log.waterConsumed) > 0 && Number(log.waterConsumed) >= (Number(log.waterLimit) || 3000),
    proteinGoalMet: pt > 0 && protein >= pt,
    steps,
    stepsGoalMet: steps >= (Number(log?.stepsGoal) || 10000),
    // Kalori hedefi: hedefin ±%10'u içinde
    calorieGoalMet: !!log?.foodLogs?.length && goal > 0 && Math.abs(calories - goal) <= goal * 0.1,
  };
}

export type StreakKind = 'logged' | 'waterGoalMet' | 'proteinGoalMet' | 'stepsGoalMet';

/**
 * Bugünden geriye kesintisiz gün sayısı. Bugün henüz tamamlanmadıysa dünden başlar.
 * Kayıt serisinde 7 günde 1 kaçırılan gün seriyi bozmaz (sayıya eklenmez; `protected` kaç kez kullanıldığını söyler).
 */
export function streak(kind: StreakKind, max = 365): { count: number; today: boolean; protected: number } {
  const memo = new Map<number, boolean>();
  const met = (i: number) => { if (!memo.has(i)) memo.set(i, !!factsFor(daysAgo(i))[kind]); return memo.get(i)!; };
  const today = met(0);
  const r = chain(met, today ? 0 : 1, max, kind === 'logged');
  return { count: r.count, today, protected: r.protected };
}

export function bestLoggedDays(window = 60): number {
  let n = 0;
  for (let i = 0; i < window; i++) if (factsFor(daysAgo(i)).logged) n++;
  return n;
}

// ─── Rozetler ────────────────────────────────────────────────────
export interface BadgeDef { id: string; name: string; desc: string; unlocked: boolean; progress: string }

export function computeBadges(): BadgeDef[] {
  const log = streak('logged');
  const water = streak('waterGoalMet');
  const protein = streak('proteinGoalMet');
  const steps = streak('stepsGoalMet');
  const total = bestLoggedDays(90);
  const p = (v: number, max: number) => `${Math.min(v, max)}/${max}`;
  return [
    { id: 'first_log', name: 'İlk kayıt', desc: 'İlk öğününü kaydet', unlocked: total >= 1, progress: p(total, 1) },
    { id: 'streak_3', name: 'İstikrarlı', desc: '3 gün üst üste kayıt', unlocked: log.count >= 3, progress: p(log.count, 3) },
    { id: 'streak_7', name: 'Bir hafta', desc: '7 gün üst üste kayıt', unlocked: log.count >= 7, progress: p(log.count, 7) },
    { id: 'water_3', name: 'Su ustası', desc: '3 gün su hedefi', unlocked: water.count >= 3, progress: p(water.count, 3) },
    { id: 'protein_5', name: 'Protein avcısı', desc: '5 gün protein hedefi', unlocked: protein.count >= 5, progress: p(protein.count, 5) },
    { id: 'steps_7', name: 'Yürüyüşçü', desc: '7 gün adım hedefi', unlocked: steps.count >= 7, progress: p(steps.count, 7) },
    { id: 'days_30', name: 'Alışkanlık', desc: 'Son 90 günde 30 gün kayıt', unlocked: total >= 30, progress: p(total, 30) },
  ];
}

const SEEN_KEY = 'vitacore_badges_seen';
/** Bugüne kadar açılmış rozetler: seri bozulsa da kazanılan kıyafet geri alınmaz */
export function seenBadges(): string[] {
  try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** Daha önce gösterilmemiş yeni açılan rozetleri döndürür ve işaretler. */
export function takeNewBadges(badges: BadgeDef[]): BadgeDef[] {
  let seen: string[] = [];
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch { /* yok say */ }
  const fresh = badges.filter((b) => b.unlocked && !seen.includes(b.id));
  if (fresh.length) localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, ...fresh.map((b) => b.id)]));
  return fresh;
}

// ─── Sık yenenler ────────────────────────────────────────────────
export interface FrequentFood { name: string; calories: number; protein: number; carbs: number; fat: number; count: number; micros?: FoodLogItem['micros'] }

export function frequentFoods(days = 30, limit = 8): FrequentFood[] {
  const map = new Map<string, FrequentFood & { last: number }>();
  for (let i = 0; i < days; i++) {
    const log = readLog(daysAgo(i));
    for (const f of log?.foodLogs || []) {
      const key = (f.name || '').trim().toLocaleLowerCase('tr-TR');
      if (!key) continue;
      const cur = map.get(key);
      if (cur) cur.count++;
      else map.set(key, {
        name: f.name.trim(), calories: Number(f.calories) || 0, protein: Number(f.protein) || 0,
        carbs: Number(f.carbs) || 0, fat: Number(f.fat) || 0, count: 1, last: i,
        ...(f.micros ? { micros: f.micros } : {}),
      });
    }
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count || a.last - b.last)
    .slice(0, limit)
    .map(({ last, ...f }) => f);
}

export function yesterdayFoods(): FoodLogItem[] {
  return readLog(daysAgo(1))?.foodLogs || [];
}

// ─── Haftalık özet (Pazartesi-Pazar) ─────────────────────────────
export function lastWeekRange(): { start: string; end: string; dates: string[]; key: string } {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7; // Pazartesi = 0
  const thisMonday = new Date(d);
  thisMonday.setDate(d.getDate() - dow);
  const start = new Date(thisMonday);
  start.setDate(thisMonday.getDate() - 7);
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const x = new Date(start);
    x.setDate(start.getDate() + i);
    dates.push(dayKey(x));
  }
  return { start: dates[0], end: dates[6], dates, key: dates[0] };
}

export interface WeekSummary {
  loggedDays: number;
  avgCalories: number | null;
  avgProtein: number | null;
  avgSteps: number | null;
  avgSleep: number | null;
  waterDays: number;
  proteinDays: number;
  stepsDays: number;
  weightChange: number | null;
  days: { date: string; steps?: number; calories?: number; sleepMinutes?: number; restingHeartRate?: number; weight?: number; eaten?: number; protein?: number; water?: number }[];
}

export function weekSummary(dates: string[]): WeekSummary {
  const hist = loadHistory()?.list || [];
  const facts = dates.map(factsFor);
  const avg = (v: number[]) => (v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null);
  const logged = facts.filter((f) => f.logged);
  const days = dates.map((date, i) => {
    const h = hist.find((x) => x.date === date);
    const f = facts[i];
    return {
      date,
      steps: f.steps || undefined,
      calories: h?.calories,
      sleepMinutes: h?.sleepMinutes,
      restingHeartRate: h?.restingHeartRate,
      weight: h?.weight,
      eaten: f.logged ? f.calories : undefined,
      protein: f.logged ? f.protein : undefined,
      water: f.water || undefined,
    };
  });
  const weights = days.map((d) => d.weight).filter((w): w is number => !!w);
  return {
    loggedDays: logged.length,
    avgCalories: avg(logged.map((f) => f.calories)),
    avgProtein: avg(logged.map((f) => f.protein)),
    avgSteps: avg(facts.map((f) => f.steps).filter((s) => s > 0)),
    avgSleep: avg(days.map((d) => d.sleepMinutes).filter((s): s is number => !!s)),
    waterDays: facts.filter((f) => f.waterGoalMet).length,
    proteinDays: facts.filter((f) => f.proteinGoalMet).length,
    stepsDays: facts.filter((f) => f.stepsGoalMet).length,
    weightChange: weights.length >= 2 ? Math.round((weights[weights.length - 1] - weights[0]) * 10) / 10 : null,
    days,
  };
}

// ─── Firestore eşitleme ─────────────────────────────────────────
const MAX_ITEMS = 200;
function cleanLog(log: DailyLog): DailyLog {
  return {
    date: log.date,
    waterLimit: Number(log.waterLimit) || 0,
    waterConsumed: Number(log.waterConsumed) || 0,
    calorieGoal: Number(log.calorieGoal) || 0,
    stepsGoal: Number(log.stepsGoal) || 0,
    stepsCount: Number(log.stepsCount) || 0,
    foodLogs: (log.foodLogs || []).slice(0, MAX_ITEMS),
    exerciseLogs: (log.exerciseLogs || []).slice(0, MAX_ITEMS),
  };
}

/** Günlüğü buluta yazar. Çevrimdışıysa Firestore sırada tutar ve bağlantı gelince gönderir. */
export async function pushLog(uid: string, log: DailyLog): Promise<void> {
  if (!uid || isLocalDataSealed() || !/^\d{4}-\d{2}-\d{2}$/.test(log.date)) return;
  await setDoc(doc(db, 'users', uid, 'logs', log.date), { ...cleanLog(log), updatedAt: Date.now() });
}

/** Buluttan gelen günü ekrandakiyle birleştirir: indirme sürerken eklenen öğün kaybolmaz. */
export const mergeDay = (shown: DailyLog, cloud: DailyLog): DailyLog => ({
  ...shown, ...cloud,
  foodLogs: byId(cloud.foodLogs, shown.foodLogs),
  exerciseLogs: byId(cloud.exerciseLogs, shown.exerciseLogs),
  waterConsumed: Math.max(shown.waterConsumed || 0, cloud.waterConsumed || 0),
  stepsCount: Math.max(shown.stepsCount || 0, cloud.stepsCount || 0),
});

const byId = <T extends { id: string }>(a: T[] = [], b: T[] = []) => {
  const seen = new Set(a.map((x) => x.id));
  return [...a, ...b.filter((x) => !seen.has(x.id))];
};

/**
 * Geçmiş bir günün kaydını değiştirir (son 7 gün). Başka cihazda girilmiş kayıtlar ezilmesin diye
 * önce buluttaki sürüm okunup cihazdakiyle birleştirilir; internet yoksa cihazdaki kullanılır.
 */
export async function editPastDay(uid: string | null, date: string, change: (log: DailyLog) => DailyLog): Promise<DailyLog> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date >= daysAgo(0) || date < daysAgo(7)) throw new Error('Yalnızca son 7 güne eklenebilir.');
  // O gün hiç kayıt yoksa hedefler uydurulmaz: bugünkü (yoksa en yakın günün) hedefleri kullanılır
  let goals: DailyLog | null = null;
  for (let i = 0; i <= 30 && !goals; i++) goals = readLog(daysAgo(i));
  let base: DailyLog = readLog(date) ?? { date, waterLimit: goals?.waterLimit ?? 3000, waterConsumed: 0, calorieGoal: goals?.calorieGoal ?? 2500, stepsGoal: goals?.stepsGoal ?? 10000, stepsCount: 0, foodLogs: [], exerciseLogs: [] };
  if (uid) {
    try {
      const snap = await getDoc(doc(db, 'users', uid, 'logs', date));
      if (snap.exists()) {
        const { updatedAt, ...r } = snap.data() as any;
        base = { ...r, ...base, foodLogs: byId(base.foodLogs, r.foodLogs), exerciseLogs: byId(base.exerciseLogs, r.exerciseLogs), waterConsumed: Math.max(base.waterConsumed || 0, r.waterConsumed || 0) };
      }
    } catch { /* çevrimdışı: cihazdaki kayıtla devam */ }
  }
  const next = { ...change({ ...base, date }), date };
  localStorage.setItem(`vitacore_log_${date}`, JSON.stringify(next));
  if (uid) pushLog(uid, next).catch(() => { /* bağlantı gelince Firestore gönderir */ });
  return next;
}

const itemCount = (l: DailyLog | null) => (l?.foodLogs?.length || 0) + (l?.exerciseLogs?.length || 0) + (l?.waterConsumed ? 1 : 0);

/**
 * Son N günün bulut kayıtlarını cihaza indirir. Cihazda o gün yoksa ya da bulutta
 * daha fazla kayıt varsa (örn. başka telefonda girilmiş) bulut sürümü alınır.
 * Cihazda olup bulutta olmayan günler buluta yüklenir.
 * firstTime: bu hesap bu cihazda ilk kez okunuyor; iki tarafta da kayıt varsa biri seçilmez, birleştirilir.
 * Sunucuya ulaşılamadıysa hata verir (önbellekteki boş yanıt "bulutta kayıt yok" sayılmaz).
 */
export async function pullLogs(uid: string, days = 60, firstTime = false): Promise<string[]> {
  if (!uid) return [];
  const from = daysAgo(days - 1);
  const snap = await getDocs(query(collection(db, 'users', uid, 'logs'), where(documentId(), '>=', from)));
  if (snap.metadata.fromCache) throw new Error('Sunucuya ulaşılamadı');
  const remote = new Map<string, DailyLog>();
  snap.forEach((d) => remote.set(d.id, d.data() as DailyLog));
  const changed: string[] = [];
  for (let i = 0; i < days; i++) {
    const date = daysAgo(i);
    const local = readLog(date);
    const r = remote.get(date);
    if (firstTime && r && local) {
      const { updatedAt, ...rest } = r as any;
      localStorage.setItem(`vitacore_log_${date}`, JSON.stringify({ ...mergeDay(local, rest), date }));
      changed.push(date);
    } else if (r && itemCount(r) > itemCount(local)) {
      const { updatedAt, ...rest } = r as any;
      localStorage.setItem(`vitacore_log_${date}`, JSON.stringify({ ...rest, date }));
      changed.push(date);
    } else if (local && itemCount(local) > itemCount(r || null)) {
      pushLog(uid, { ...local, date }).catch(() => { /* sonra tekrar denenir */ });
    }
  }
  return changed;
}
