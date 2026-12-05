// Yapay zekâ uç noktalarına tek giriş noktası.
// Her isteğe kullanıcı bağlamını (profil, bugünkü kayıtlar, akıllı saat verisi) otomatik ekler.
import { auth } from '../firebase';
import { getMemoryLocal } from './userData';

export type AIAction =
  | 'generate-recipe'
  | 'generate-workout'
  | 'analyze-meal-photo'
  | 'parse-food-text'
  | 'generate-fitness-plan'
  | 'generate-recipe-image'
  | 'generate-health-report'
  | 'voice-coach'
  | 'generate-weekly-plan'
  | 'analyze-trends';

export const PROFILE_STORAGE_KEY = 'vitacore_user_profile';
export const HEALTH_META_KEY = 'vitacore_health_meta';

// Android (Capacitor) derlemesinde API başka bir sunucudadır: VITE_API_BASE_URL ile verilir.
const API_BASE: string = ((import.meta as any).env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

function readJSON<T = any>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function todayKey(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Sunucunun lib/ai/context.ts içinde beklediği biçimde kullanıcı bağlamı. */
export function buildUserContext() {
  // Profil, kaydedildiği hesaba aittir; başka bir kullanıcı giriş yaptıysa gönderme.
  const storedProfile = readJSON<any>(PROFILE_STORAGE_KEY);
  const uid = auth.currentUser?.uid ?? null;
  const profile = storedProfile && (storedProfile.uid ?? null) === uid
    ? { age: storedProfile.age, gender: storedProfile.gender, height: storedProfile.height,
        weight: storedProfile.weight, targetWeight: storedProfile.targetWeight, activityLevel: storedProfile.activityLevel }
    : undefined;

  const date = todayKey();
  const log = readJSON<any>(`vitacore_log_${date}`);
  const foods: any[] = Array.isArray(log?.foodLogs) ? log.foodLogs : [];
  const exercises: any[] = Array.isArray(log?.exerciseLogs) ? log.exerciseLogs : [];
  const sum = (arr: any[], k: string) => arr.reduce((a, x) => a + (Number(x?.[k]) || 0), 0);
  const today = log
    ? {
        date,
        calorieGoal: log.calorieGoal,
        caloriesEaten: sum(foods, 'calories'),
        protein: sum(foods, 'protein'),
        carbs: sum(foods, 'carbs'),
        fat: sum(foods, 'fat'),
        waterConsumed: log.waterConsumed,
        waterLimit: log.waterLimit,
        steps: log.stepsCount,
        stepsGoal: log.stepsGoal,
        exerciseMinutes: sum(exercises, 'duration'),
        caloriesBurned: sum(exercises, 'caloriesBurned'),
        foods: foods.map((f) => f?.name).filter(Boolean).slice(-25),
      }
    : undefined;

  // Saat verisi yalnızca bugün gerçek cihazdan senkronlandıysa gönderilir (simülasyon/eski veri gönderilmez).
  const health = readJSON<any>('vitacore_health_data');
  const meta = readJSON<{ syncedAt?: string; simulated?: boolean }>(HEALTH_META_KEY);
  const syncedToday = !!meta?.syncedAt && todayKey(new Date(meta.syncedAt)) === date;
  const wearable = health && syncedToday && !meta?.simulated
    ? { steps: health.steps, calories: health.calories, heartRate: health.heartRate, distance: health.distance,
        restingHeartRate: health.restingHeartRate ?? undefined, sleepMinutes: health.sleepMinutes ?? undefined,
        weight: health.weight ?? undefined,
        workouts: Array.isArray(health.workouts)
          ? health.workouts.slice(0, 10).map((w: any) => `${w.type} ${w.minutes} dk${w.calories ? ` ${w.calories} kcal` : ''}`).join(', ') || undefined
          : undefined,
        syncedAt: new Date(meta!.syncedAt!).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) }
    : undefined;

  // Koçun bu kullanıcı hakkında hatırladıkları (hesaba bağlı)
  const memory = getMemoryLocal().map((m) => m.text);

  return { profile, today, wearable, memory: memory.length ? memory : undefined };
}

/**
 * Yapay zekâ işlemini çağırır. Ağ hatası veya 4xx/5xx durumunda hata fırlatır;
 * sunucu AI'a ulaşamazsa yine 200 döner ve yanıtta `isAI: false` olur.
 */
export async function callAI<T = any>(action: AIAction, body: Record<string, unknown> = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    /* oturum yoksa anonim devam */
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('İnternet bağlantısı yok. Bağlanınca tekrar dene.');
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90_000);
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/gemini/${action}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...body, context: buildUserContext() }),
      signal: ctrl.signal,
    });
  } catch (e: any) {
    throw new Error(e?.name === 'AbortError'
      ? 'Yapay zekâ çok uzun sürdü. Biraz sonra tekrar dene.'
      : 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.');
  } finally {
    clearTimeout(timer);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const s = response.status;
    const msg = s === 429 ? 'Kısa sürede çok fazla istek gönderildi. Bir dakika bekleyip tekrar dene.'
      : s === 401 || s === 403 ? 'Oturumun sona ermiş olabilir. Çıkış yapıp tekrar giriş yap.'
      : s === 413 ? 'Gönderilen dosya çok büyük. Daha küçük bir fotoğraf dene.'
      : s >= 500 ? 'Yapay zekâ şu an yanıt veremiyor. Biraz sonra tekrar dene.'
      : `İstek başarısız oldu (${s}).`;
    throw new Error(data?.error && s < 500 ? data.error : msg);
  }
  return data as T;
}
