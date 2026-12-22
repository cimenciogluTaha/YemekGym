// Akıllı saat / telefon sağlık verisi katmanı.
// Android: Health Connect (Samsung Health, Fitbit/Pixel, Xiaomi, Amazfit, Garmin... buraya senkronlar)
// iOS:     HealthKit (Apple Watch)
// Web/PWA: tarayıcılar sağlık verisine erişemez → yalnızca mobil uygulamada çalışır.
import { Health as HealthNative } from '@capgo/capacitor-health';
import { Capacitor } from '@capacitor/core';
import type { HealthDataType, HealthPlugin } from '@capgo/capacitor-health';
import { LOCALE } from '../i18n';
import { dailyTotals } from './healthSum';

export const HEALTH_DATA_KEY = 'vitacore_health_data';
export const HEALTH_META_KEY = 'vitacore_health_meta';

export type HealthPlatform = 'android' | 'ios' | 'web';

export interface WorkoutSummary {
  type: string;
  minutes: number;
  calories: number;
  source?: string;
}

export interface HealthSnapshot {
  // null: kayıt yok ya da izin verilmemiş (0 ile karıştırılmaz)
  steps: number | null;
  calories: number | null; // aktif yakılan kcal
  distance: number | null; // km
  heartRate: number | null; // son ölçülen nabız
  restingHeartRate: number | null;
  sleepMinutes: number | null; // dün gece
  weight: number | null; // kg, en son ölçüm
  workouts: WorkoutSummary[];
  sources: string[]; // veriyi yazan uygulamalar/cihazlar (örn. "Samsung Health")
}

export interface HealthMeta {
  syncedAt: string;
  simulated: boolean;
  platform: HealthPlatform;
}

export type Availability =
  | { ok: true; platform: 'android' | 'ios' }
  | { ok: false; platform: HealthPlatform; reason: 'web' | 'not-installed' | 'unsupported'; message: string };

// Okunacak veri türleri (izin ekranında bunlar istenir)
const READ_TYPES: HealthDataType[] = [
  'steps', 'calories', 'distance', 'heartRate', 'restingHeartRate', 'sleep', 'weight', 'workouts',
];

// Not: Capacitor eklentileri Proxy nesnesidir; bir Promise'ten doğrudan döndürülürse JS onu
// "thenable" sanıp .then() çağırır ve Android'de "Health.then() is not implemented" hatasıyla takılır.
// Bu yüzden eklenti statik içe aktarılır ve Promise'e sarılmadan kullanılır.
function getPlugin(): HealthPlugin | null {
  return Capacitor.isNativePlatform() ? (HealthNative as unknown as HealthPlugin) : null;
}

export function currentPlatform(): HealthPlatform {
  const p = Capacitor.getPlatform();
  return p === 'android' || p === 'ios' ? p : 'web';
}

export async function checkAvailability(): Promise<Availability> {
  const platform = currentPlatform();
  if (platform === 'web') {
    return {
      ok: false, platform, reason: 'web',
      message: 'Tarayıcılar sağlık verisine erişemez. Saat verileri için YemekGym mobil uygulamasını kullanın.',
    };
  }
  const Health = getPlugin();
  if (!Health) return { ok: false, platform, reason: 'unsupported', message: 'Sağlık eklentisi yüklenemedi.' };
  try {
    const res = await Health.isAvailable();
    if (res.available) return { ok: true, platform };
    return {
      ok: false, platform, reason: platform === 'android' ? 'not-installed' : 'unsupported',
      message: platform === 'android'
        ? 'Health Connect bulunamadı. Play Store\'dan "Health Connect" uygulamasını kurun (Android 14+ cihazlarda yerleşiktir).'
        : (res.reason || 'Bu cihazda Apple Sağlık kullanılamıyor.'),
    };
  } catch (e: any) {
    return { ok: false, platform, reason: 'unsupported', message: e?.message || 'Sağlık servisi kontrol edilemedi.' };
  }
}

/** İzin ekranını açar. En az bir veri türüne izin verildiyse true. */
export async function requestPermissions(): Promise<{ granted: HealthDataType[]; denied: HealthDataType[] }> {
  const Health = getPlugin();
  if (!Health) return { granted: [], denied: READ_TYPES };
  const res = await Health.requestAuthorization({ read: READ_TYPES, write: [] });
  return { granted: res.readAuthorized, denied: res.readDenied };
}

export async function openHealthSettings(): Promise<void> {
  const Health = getPlugin();
  await Health?.openHealthConnectSettings();
}

/** Okuma izni verilmiş en az bir veri türü var mı? (Soru sormadan kontrol eder) */
export async function hasReadAccess(): Promise<boolean> {
  const Health = getPlugin();
  if (!Health) return false;
  try {
    const r = await Health.checkAuthorization({ read: READ_TYPES, write: [] });
    return (r.readAuthorized?.length ?? 0) > 0;
  } catch {
    return true; // kontrol edilemiyorsa okumayı engelleme
  }
}

export class NoHealthPermissionError extends Error {
  constructor() { super('Sağlık verisi okuma izni yok.'); this.name = 'NoHealthPermissionError'; }
}

const RAW_LIMIT = 5000;

/** Bir sorgu izin yoksa ya da veri yoksa bütün senkronu bozmasın. */
async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    console.warn('[health] sorgu başarısız:', (e as any)?.message ?? e);
    return fallback;
  }
}

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

/** Bugünün (ve dün gecenin uykusunun) verilerini okur. */
export async function fetchToday(): Promise<HealthSnapshot> {
  const Health = getPlugin();
  if (!Health) throw new Error('Sağlık servisi kullanılamıyor.');
  if (!(await hasReadAccess())) throw new NoHealthPermissionError();

  const now = new Date();
  const today = startOfToday();
  const range = { startDate: today.toISOString(), endDate: now.toISOString() };
  const sources = new Set<string>();

  const sumToday = (dataType: HealthDataType) =>
    safe(async () => {
      const r = await Health.queryAggregated({ ...range, dataType, bucket: 'day', aggregation: 'sum' });
      // Kayıt yokken eklenti boş liste ya da 0 döndürür; ikisi de "kayıt yok" sayılır
      const total = r.samples.reduce((a, s) => a + (Number(s.value) || 0), 0);
      if (total > 0) return total;
      const raw = await Health.readSamples({ ...range, dataType, limit: RAW_LIMIT, ascending: false });
      const best = dailyTotals(raw.samples, () => 'd').get('d');
      if (best?.source) sources.add(best.source);
      return best?.total ?? null;
    }, null as number | null);

  const latest = (dataType: HealthDataType, daysBack: number) =>
    safe(async () => {
      const start = new Date(now.getTime() - daysBack * 86_400_000);
      const r = await Health.readSamples({
        dataType, startDate: start.toISOString(), endDate: now.toISOString(), limit: 1, ascending: false,
      });
      const s = r.samples[0];
      if (!s) return null;
      if (s.sourceName) sources.add(s.sourceName);
      return Number(s.value);
    }, null as number | null);

  // Uyku: dün 18:00'den bugüne kadar başlayan oturumlar
  const sleepMinutes = safe(async () => {
    const start = new Date(today.getTime() - 6 * 3_600_000);
    const r = await Health.readSamples({ dataType: 'sleep', startDate: start.toISOString(), endDate: now.toISOString(), limit: 50 });
    if (!r.samples.length) return null;
    let minutes = 0;
    for (const s of r.samples) {
      if (s.sourceName) sources.add(s.sourceName);
      if (s.stages?.length) {
        minutes += s.stages.filter((st) => st.stage !== 'awake' && st.stage !== 'inBed').reduce((a, st) => a + st.durationMinutes, 0);
      } else if (s.sleepState !== 'awake' && s.sleepState !== 'inBed') {
        minutes += (new Date(s.endDate).getTime() - new Date(s.startDate).getTime()) / 60_000;
      }
    }
    return Math.round(minutes) || null;
  }, null as number | null);

  const workouts = safe(async () => {
    const r = await Health.queryWorkouts({ ...range, limit: 20 });
    return r.workouts.map((w) => {
      if (w.sourceName) sources.add(w.sourceName);
      return {
        type: w.workoutType,
        minutes: Math.round((w.duration || 0) / 60),
        calories: Math.round(w.totalEnergyBurned || 0),
        source: w.sourceName,
      };
    });
  }, [] as WorkoutSummary[]);

  const [steps, calories, distanceM, heartRate, restingHeartRate, sleep, weight, workoutList] = await Promise.all([
    sumToday('steps'),
    sumToday('calories'),
    sumToday('distance'),
    latest('heartRate', 1),
    latest('restingHeartRate', 7),
    sleepMinutes,
    latest('weight', 60),
    workouts,
  ]);

  return {
    steps: steps !== null ? Math.round(steps) : null,
    calories: calories !== null ? Math.round(calories) : null,
    distance: distanceM !== null ? Number((distanceM / 1000).toFixed(2)) : null,
    heartRate: heartRate !== null ? Math.round(heartRate) : null,
    restingHeartRate: restingHeartRate !== null ? Math.round(restingHeartRate) : null,
    sleepMinutes: sleep,
    weight: weight !== null ? Number(weight.toFixed(1)) : null,
    workouts: workoutList,
    sources: [...sources],
  };
}

/** Yeni saat verisi kaydedilince yayımlanır */
export const HEALTH_EVENT = 'yemekgym:health';

export function saveSnapshot(snapshot: HealthSnapshot, simulated: boolean) {
  localStorage.setItem(HEALTH_DATA_KEY, JSON.stringify(snapshot));
  const meta: HealthMeta = { syncedAt: new Date().toISOString(), simulated, platform: currentPlatform() };
  localStorage.setItem(HEALTH_META_KEY, JSON.stringify(meta));
  window.dispatchEvent(new Event(HEALTH_EVENT));
}

export function loadSnapshot(): { data: HealthSnapshot | null; meta: HealthMeta | null } {
  try {
    const raw = JSON.parse(localStorage.getItem(HEALTH_DATA_KEY) || 'null');
    const meta = JSON.parse(localStorage.getItem(HEALTH_META_KEY) || 'null');
    // Eski sürümün kaydettiği biçimi (eksik alanlar) tamamla
    const data: HealthSnapshot | null = raw && typeof raw === 'object' ? {
      steps: Number(raw.steps) || null,
      calories: Number(raw.calories) || null,
      distance: Number(raw.distance) || null,
      heartRate: raw.heartRate ?? null,
      restingHeartRate: raw.restingHeartRate ?? null,
      sleepMinutes: raw.sleepMinutes ?? null,
      weight: raw.weight ?? null,
      workouts: Array.isArray(raw.workouts) ? raw.workouts : [],
      sources: Array.isArray(raw.sources) ? raw.sources : [],
    } : null;
    return { data, meta };
  } catch {
    return { data: null, meta: null };
  }
}

/** Web'de arayüzü denemek için örnek veri (her zaman "DEMO" olarak işaretlenir, AI'a gönderilmez). */
export function demoSnapshot(): HealthSnapshot {
  return {
    steps: 6842, calories: 312, distance: 4.9, heartRate: 74, restingHeartRate: 58,
    sleepMinutes: 432, weight: null, workouts: [{ type: 'walking', minutes: 35, calories: 160 }], sources: ['Demo'],
  };
}

// ─── Geçmiş (eğilim grafikleri) ───────────────────────────────────
export const HEALTH_HISTORY_KEY = 'vitacore_health_history';

export interface HistoryDay {
  date: string; // YYYY-MM-DD (yerel)
  steps?: number;
  calories?: number;
  distance?: number; // km
  sleepMinutes?: number; // o sabah biten uyku
  restingHeartRate?: number;
  weight?: number;
  eaten?: number; // günlükten: yenilen kcal
}

const dayKey = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Son `days` günün günlük özetini saatten okur ve beslenme günlüğüyle birleştirir. */
export async function fetchHistory(days: number): Promise<HistoryDay[]> {
  const Health = getPlugin();
  if (!Health) throw new Error('Sağlık servisi kullanılamıyor.');
  if (!(await hasReadAccess())) throw new NoHealthPermissionError();

  const end = new Date();
  const start = startOfToday();
  start.setDate(start.getDate() - (days - 1));
  const range = { startDate: start.toISOString(), endDate: end.toISOString() };

  const map = new Map<string, HistoryDay>();
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    map.set(dayKey(d), { date: dayKey(d) });
  }
  const at = (iso: string) => map.get(dayKey(new Date(iso)));

  const aggregate = (dataType: HealthDataType, field: 'steps' | 'calories' | 'distance', scale = 1) =>
    safe(async () => {
      const r = await Health.queryAggregated({ ...range, dataType, bucket: 'day', aggregation: 'sum' });
      for (const s of r.samples) {
        const day = at(s.startDate);
        if (day && Number(s.value) > 0) day[field] = Math.round(Number(s.value) * scale * 100) / 100;
      }
      if (r.samples.some((s) => Number(s.value) > 0)) return;
      const raw = await Health.readSamples({ ...range, dataType, limit: RAW_LIMIT, ascending: false });
      for (const [k, t] of dailyTotals(raw.samples, (iso) => dayKey(new Date(iso)))) {
        const day = map.get(k);
        if (day) day[field] = Math.round(t.total * scale * 100) / 100;
      }
    }, undefined);

  const resting = safe(async () => {
    const r = await Health.readSamples({ ...range, dataType: 'restingHeartRate', limit: 500 });
    const acc = new Map<string, number[]>();
    for (const s of r.samples) {
      const k = dayKey(new Date(s.startDate));
      acc.set(k, [...(acc.get(k) ?? []), Number(s.value)]);
    }
    for (const [k, v] of acc) {
      const day = map.get(k);
      if (day) day.restingHeartRate = Math.round(v.reduce((a, b) => a + b, 0) / v.length);
    }
  }, undefined);

  const sleep = safe(async () => {
    const sleepStart = new Date(start.getTime() - 12 * 3_600_000);
    const r = await Health.readSamples({ dataType: 'sleep', startDate: sleepStart.toISOString(), endDate: end.toISOString(), limit: 1000 });
    for (const s of r.samples) {
      const day = at(s.endDate); // uyku, uyanılan günün gecesi sayılır
      if (!day) continue;
      let minutes = 0;
      if (s.stages?.length) {
        minutes = s.stages.filter((st) => st.stage !== 'awake' && st.stage !== 'inBed').reduce((a, st) => a + st.durationMinutes, 0);
      } else if (s.sleepState !== 'awake' && s.sleepState !== 'inBed') {
        minutes = (new Date(s.endDate).getTime() - new Date(s.startDate).getTime()) / 60_000;
      }
      day.sleepMinutes = Math.round((day.sleepMinutes ?? 0) + minutes) || undefined;
    }
  }, undefined);

  const weight = safe(async () => {
    const r = await Health.readSamples({ ...range, dataType: 'weight', limit: 200, ascending: true });
    for (const s of r.samples) {
      const day = at(s.startDate);
      if (day) day.weight = Math.round(Number(s.value) * 10) / 10;
    }
  }, undefined);

  await Promise.all([
    aggregate('steps', 'steps'),
    aggregate('calories', 'calories'),
    aggregate('distance', 'distance', 1 / 1000),
    resting,
    sleep,
    weight,
  ]);

  // Saatten adım gelmeyen günlerde uygulamaya elle girilen adım gösterilir (haftalık kartla aynı)
  const own = new Map(historyFromLogs(days).map((d) => [d.date, d.steps]));
  const list = [...map.values()].map((d) => ({ ...d, steps: d.steps ?? own.get(d.date), eaten: eatenOn(d.date) }));
  localStorage.setItem(HEALTH_HISTORY_KEY, JSON.stringify({ savedAt: new Date().toISOString(), days, list }));
  return list;
}

/** Beslenme günlüğünden o gün yenilen toplam kalori (kayıt yoksa undefined). */
export function eatenOn(date: string): number | undefined {
  try {
    const log = JSON.parse(localStorage.getItem(`vitacore_log_${date}`) || 'null');
    if (!log || !Array.isArray(log.foodLogs) || !log.foodLogs.length) return undefined;
    return Math.round(log.foodLogs.reduce((a: number, f: any) => a + (Number(f?.calories) || 0), 0));
  } catch {
    return undefined;
  }
}

export function loadHistory(): { savedAt: string; days: number; list: HistoryDay[] } | null {
  try {
    return JSON.parse(localStorage.getItem(HEALTH_HISTORY_KEY) || 'null');
  } catch {
    return null;
  }
}

/** Saat verisi olmadan (web) yalnızca beslenme günlüğünden son günler. */
export function historyFromLogs(days: number): HistoryDay[] {
  const out: HistoryDay[] = [];
  const start = startOfToday();
  start.setDate(start.getDate() - (days - 1));
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const date = dayKey(d);
    let steps: number | undefined;
    try {
      const log = JSON.parse(localStorage.getItem(`vitacore_log_${date}`) || 'null');
      steps = log?.stepsCount || undefined;
    } catch { /* yok say */ }
    out.push({ date, eaten: eatenOn(date), steps });
  }
  return out;
}

/** Bugün saatten gelen gerçek aktif kalori (simülasyon/eski veri değilse). */
export function todayActiveCalories(): number {
  return todaySnapshot()?.calories ?? 0;
}

/** Bugün saatten gelen gerçek adım. Dünün kaydı ya da demo veri bugüne sayılmaz. */
export function todayWatchSteps(): number {
  return todaySnapshot()?.steps ?? 0;
}

function todaySnapshot(): HealthSnapshot | null {
  const { data, meta } = loadSnapshot();
  if (!data || !meta || meta.simulated) return null;
  return dayKey(new Date(meta.syncedAt)) === dayKey(new Date()) ? data : null;
}

/** Okuma başarılı ama hiç kayıt yok (saat uygulaması Health Connect'e yazmıyor olabilir) */
export const isEmptySnapshot = (d: HealthSnapshot): boolean =>
  [d.steps, d.calories, d.distance, d.heartRate, d.restingHeartRate, d.sleepMinutes, d.weight].every((x) => x === null) && !d.workouts.length;

export interface SleepSession {
  date: string; // uyanılan gün (YYYY-MM-DD)
  bedTime: string; // HH:MM
  wakeTime: string;
  minutes: number; // uyanık kalınan süre hariç
}

/** Son günlerin uyku oturumları (gece başına birleştirilmiş). */
export async function fetchSleepSessions(days: number): Promise<SleepSession[]> {
  const Health = getPlugin();
  if (!Health) throw new Error('Sağlık servisi kullanılamıyor.');
  if (!(await hasReadAccess())) throw new NoHealthPermissionError();
  const end = new Date();
  const start = startOfToday();
  start.setDate(start.getDate() - days);
  start.setHours(12);
  const r = await Health.readSamples({ dataType: 'sleep', startDate: start.toISOString(), endDate: end.toISOString(), limit: 1000 });
  const nights = new Map<string, { start: Date; end: Date; minutes: number }>();
  for (const s of r.samples) {
    const st = new Date(s.startDate), en = new Date(s.endDate);
    let minutes = 0;
    if (s.stages?.length) minutes = s.stages.filter((x) => x.stage !== 'awake' && x.stage !== 'inBed').reduce((a, x) => a + x.durationMinutes, 0);
    else if (s.sleepState !== 'awake' && s.sleepState !== 'inBed') minutes = (en.getTime() - st.getTime()) / 60_000;
    const k = dayKey(en);
    const n = nights.get(k);
    if (!n) nights.set(k, { start: st, end: en, minutes });
    else {
      if (st < n.start) n.start = st;
      if (en > n.end) n.end = en;
      n.minutes += minutes;
    }
  }
  const hm = (d: Date) => d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  return [...nights.entries()]
    .filter(([, n]) => n.minutes >= 60)
    .map(([date, n]) => ({ date, bedTime: hm(n.start), wakeTime: hm(n.end), minutes: Math.round(n.minutes) }))
    .sort((a, b) => b.date.localeCompare(a.date));
}
