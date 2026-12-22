// Yapay zekâ uç noktalarına tek giriş noktası.
// Her isteğe kullanıcı bağlamını (profil, bugünkü kayıtlar, akıllı saat verisi) otomatik ekler.
import { auth } from '../firebase';
import { getMemoryLocal } from './userData';
import { LANG } from '../i18n';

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
  | 'analyze-trends'
  | 'analyze-shopping-list'
  | 'pantry-menu'
  | 'scan-receipt'
  | 'read-expiry'
  | 'read-nutrition-label'
  | 'import-recipe'
  | 'analyze-menu'
  | 'budget-list';

export const PROFILE_STORAGE_KEY = 'vitacore_user_profile';
export const HEALTH_META_KEY = 'vitacore_health_meta';

// Android (Capacitor) derlemesinde API başka bir sunucudadır: VITE_API_BASE_URL ile verilir.
export const API_BASE: string = ((import.meta as any).env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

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
        weight: Number(localStorage.getItem('vitacore_current_weight')) || storedProfile.weight, targetWeight: storedProfile.targetWeight, activityLevel: storedProfile.activityLevel }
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
    ? { steps: health.steps ?? undefined, calories: health.calories ?? undefined, heartRate: health.heartRate ?? undefined, distance: health.distance ?? undefined,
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
// ─── Metin ayrıştırma önbelleği ───────────────────────────────────
// Aynı cümle tekrar yazılırsa sunucuya/yapay zekâya gitmeden önceki sonuç kullanılır (kota harcanmaz).
const PARSE_CACHE_KEY = 'yemekgym_parse_cache';
const PARSE_CACHE_MAX = 60;
const PARSE_CACHE_TTL = 30 * 86_400_000;
const normText = (t: unknown) => String(t ?? '').toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();
// Önbellek anahtarı dile bağlı: İngilizce sonuç Türkçe ekranda (ya da tersi) çıkmasın
const cacheKey = (t: string) => (LANG === 'tr' ? '' : `${LANG}:`) + normText(t);

function readParseCache(text: string): any | null {
  const all = readJSON<Record<string, { at: number; data: any }>>(PARSE_CACHE_KEY) || {};
  const hit = all[cacheKey(text)];
  return hit && Date.now() - hit.at < PARSE_CACHE_TTL ? hit.data : null;
}

function writeParseCache(text: string, data: any) {
  try {
    const all = readJSON<Record<string, { at: number; data: any }>>(PARSE_CACHE_KEY) || {};
    all[cacheKey(text)] = { at: Date.now(), data };
    const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at);
    for (const k of keys.slice(PARSE_CACHE_MAX)) delete all[k];
    localStorage.setItem(PARSE_CACHE_KEY, JSON.stringify(all));
  } catch { /* depolama doluysa önbelleksiz devam */ }
}

/** İnternet yokken ya da sunucuya ulaşılamazken: telefondaki USDA tablosuyla ayrıştır (uydurma değer yok) */
// Besin kataloğu (~80 KB) ana pakette değil: yalnızca çevrimdışı/yedek ayrıştırmada yüklenir.
// Android'de dosyalar uygulamanın içindedir; web'de PWA önbelleği (precache) kapsar.
async function localParse(text: string, reason: string) {
  const r = LANG === 'en'
    ? (await import('../../lib/nutrition/en')).parseWithCatalogEn(text)
    : (await import('../../lib/nutrition/index')).parseWithCatalog(text);
  const notes = [...r.notes];
  if (r.unmatched.length) notes.push(`Tabloda bulunamadı, elle ekleyin: ${r.unmatched.join(', ')}`);
  const time = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const stamp = Date.now();
  return {
    foods: r.foods.map((f, i) => ({ ...f, id: `loc-${stamp}-${i}`, time })),
    mealName: '', assumptions: notes.join('. '),
    isAI: r.confident, partial: r.unmatched.length > 0, offline: true,
    error: r.foods.length ? undefined : `${reason} Yazdıkların telefondaki besin tablosunda bulunamadı; değerleri elle gir.`,
  };
}

/** Önbellekten dönen sonuca yeni kimlik ve saat verilir (aynı öğün iki kez eklenebilsin). */
function freshFoods(data: any) {
  const time = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const stamp = Date.now();
  return { ...data, cached: true, foods: (data.foods || []).map((f: any, i: number) => ({ ...f, id: `c-${stamp}-${i}`, time })) };
}

export async function callAI<T = any>(action: AIAction, body: Record<string, unknown> = {}, _retried = false): Promise<T> {
  if (action === 'parse-food-text') {
    const cached = readParseCache(body.text as string);
    if (cached) return freshFoods(cached) as T;
  }
  // Aynı alışveriş listesi (sırası farklı olsa da) yeniden analiz edilmez: kota ve bekleme korunur
  const listKey = action === 'analyze-shopping-list' && Array.isArray(body.items)
    ? 'liste:' + (body.items as unknown[]).map(normText).sort().join('|')
    : null;
  // fresh: kullanıcı aynı liste için açıkça "Yenile" dedi; önbellek atlanır (yeni sonuç yine yazılır)
  if (listKey && !body.fresh) {
    const cached = readParseCache(listKey);
    if (cached) return { ...cached, cached: true } as T;
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    /* oturum yoksa anonim devam */
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (action === 'parse-food-text') return (await localParse(String(body.text ?? ''), 'İnternet bağlantısı yok.')) as T;
    throw new Error('İnternet bağlantısı yok. Bağlanınca tekrar dene.');
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90_000);
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/gemini/${action}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...body, lang: LANG, context: buildUserContext() }),
      signal: ctrl.signal,
    });
  } catch (e: any) {
    if (action === 'parse-food-text') return (await localParse(String(body.text ?? ''), 'Sunucuya ulaşılamadı.')) as T;
    throw new Error(e?.name === 'AbortError'
      ? 'Yapay zekâ çok uzun sürdü. Biraz sonra tekrar dene.'
      : 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.');
  } finally {
    clearTimeout(timer);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok && response.status === 403 && (data as any)?.code === 'verify_email') {
    // Kullanıcı bağlantıya az önce tıklamış olabilir: oturumu tazeleyip bir kez daha dene
    const u = auth.currentUser;
    if (u && !_retried) {
      await u.reload().catch(() => {});
      if (u.emailVerified) {
        await u.getIdToken(true).catch(() => {});
        return callAI<T>(action, body, true);
      }
    }
    window.dispatchEvent(new Event('yemekgym-verify-email'));
    if (action === 'parse-food-text') return (await localParse(String(body.text ?? ''), 'E-posta adresin doğrulanmadığı için yapay zekâ kapalı.')) as T;
  }
  if (!response.ok) {
    const s = response.status;
    const msg = s === 429 ? 'Kısa sürede çok fazla istek gönderildi. Bir dakika bekleyip tekrar dene.'
      : s === 401 || s === 403 ? 'Oturumun sona ermiş olabilir. Çıkış yapıp tekrar giriş yap.'
      : s === 413 ? 'Gönderilen dosya çok büyük. Daha küçük bir fotoğraf dene.'
      : s >= 500 ? 'Yapay zekâ şu an yanıt veremiyor. Biraz sonra tekrar dene.'
      : `İstek başarısız oldu (${s}).`;
    throw new Error(data?.error && s < 500 ? data.error : msg);
  }
  if (action === 'parse-food-text' && (data as any)?.isAI && !(data as any)?.partial && (data as any)?.foods?.length) {
    writeParseCache(body.text as string, data);
  }
  if (listKey && (data as any)?.isAI && (data as any)?.foods?.length) writeParseCache(listKey, data);
  return data as T;
}
