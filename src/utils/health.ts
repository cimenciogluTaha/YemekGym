// Akıllı saat / telefon sağlık verisi katmanı.
// Android: Health Connect (Samsung Health, Fitbit/Pixel, Xiaomi, Amazfit, Garmin... buraya senkronlar)
// iOS:     HealthKit (Apple Watch)
// Web/PWA: tarayıcılar sağlık verisine erişemez → yalnızca mobil uygulamada çalışır.
import { Capacitor } from '@capacitor/core';
import type { HealthDataType, HealthPlugin } from '@capgo/capacitor-health';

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
  steps: number;
  calories: number; // aktif yakılan kcal
  distance: number; // km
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

let pluginPromise: Promise<HealthPlugin | null> | null = null;
function getPlugin(): Promise<HealthPlugin | null> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve(null);
  pluginPromise ??= import('@capgo/capacitor-health').then((m) => m.Health).catch(() => null);
  return pluginPromise;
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
  const Health = await getPlugin();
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
  const Health = await getPlugin();
  if (!Health) return { granted: [], denied: READ_TYPES };
  const res = await Health.requestAuthorization({ read: READ_TYPES, write: [] });
  return { granted: res.readAuthorized, denied: res.readDenied };
}

export async function openHealthSettings(): Promise<void> {
  const Health = await getPlugin();
  await Health?.openHealthConnectSettings();
}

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
  const Health = await getPlugin();
  if (!Health) throw new Error('Sağlık servisi kullanılamıyor.');

  const now = new Date();
  const today = startOfToday();
  const range = { startDate: today.toISOString(), endDate: now.toISOString() };
  const sources = new Set<string>();

  const sumToday = (dataType: HealthDataType) =>
    safe(async () => {
      const r = await Health.queryAggregated({ ...range, dataType, bucket: 'day', aggregation: 'sum' });
      return r.samples.reduce((a, s) => a + (Number(s.value) || 0), 0);
    }, 0);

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
    steps: Math.round(steps),
    calories: Math.round(calories),
    distance: Number((distanceM / 1000).toFixed(2)),
    heartRate: heartRate !== null ? Math.round(heartRate) : null,
    restingHeartRate: restingHeartRate !== null ? Math.round(restingHeartRate) : null,
    sleepMinutes: sleep,
    weight: weight !== null ? Number(weight.toFixed(1)) : null,
    workouts: workoutList,
    sources: [...sources],
  };
}

export function saveSnapshot(snapshot: HealthSnapshot, simulated: boolean) {
  localStorage.setItem(HEALTH_DATA_KEY, JSON.stringify(snapshot));
  const meta: HealthMeta = { syncedAt: new Date().toISOString(), simulated, platform: currentPlatform() };
  localStorage.setItem(HEALTH_META_KEY, JSON.stringify(meta));
}

export function loadSnapshot(): { data: HealthSnapshot | null; meta: HealthMeta | null } {
  try {
    const raw = JSON.parse(localStorage.getItem(HEALTH_DATA_KEY) || 'null');
    const meta = JSON.parse(localStorage.getItem(HEALTH_META_KEY) || 'null');
    // Eski sürümün kaydettiği biçimi (eksik alanlar) tamamla
    const data: HealthSnapshot | null = raw && typeof raw === 'object' ? {
      steps: Number(raw.steps) || 0,
      calories: Number(raw.calories) || 0,
      distance: Number(raw.distance) || 0,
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
