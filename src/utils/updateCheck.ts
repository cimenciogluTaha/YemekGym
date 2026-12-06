/**
 * Uygulama içi güncelleme uyarısı (yalnızca GitHub'dan yan yüklenen Android APK için).
 * Açılışta günde en fazla bir kez android-latest sürümündeki version.json okunur; daha yeni
 * derleme varsa "Yeni sürüm" uyarısı gösterilir, indirme sistem tarayıcısında açılır.
 *
 * ⚠️ PLAY STORE: Google Play, mağaza dışından güncellemeye yönlendirmeyi yasaklar.
 * Play'de yayınlamadan önce UPDATE_CHECK_ENABLED = false yap (ya da bu dosyayı kaldır).
 */
import { App } from '@capacitor/app';
import { Capacitor, CapacitorHttp } from '@capacitor/core';

export const UPDATE_CHECK_ENABLED = true;

const BASE = 'https://github.com/cimenciogluTaha/YemekGym/releases/download/android-latest';
export const APK_URL = `${BASE}/YemekGym.apk`;
const VERSION_URL = `${BASE}/version.json`;
const LAST_KEY = 'yemekgym_update_checked';
const SKIP_KEY = 'yemekgym_update_skip';
const DAY = 86_400_000;

export interface UpdateInfo { current: number; latest: number }

/** Yeni sürüm varsa bilgisini döndürür; yoksa ya da kontrol edilemezse null. */
export async function checkForUpdate(force = false): Promise<UpdateInfo | null> {
  if (!UPDATE_CHECK_ENABLED || !Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return null;
  try {
    const last = Number(localStorage.getItem(LAST_KEY) || 0);
    if (!force && Date.now() - last < DAY) return null;
    const current = Number((await App.getInfo()).build);
    // Yerel geliştirme derlemeleri (versionCode 1) için uyarı gösterme
    if (!Number.isFinite(current) || current <= 1) return null;
    const res = await CapacitorHttp.get({ url: VERSION_URL, headers: { Accept: 'application/json' }, connectTimeout: 8000, readTimeout: 8000 });
    localStorage.setItem(LAST_KEY, String(Date.now()));
    if (res.status !== 200) return null;
    const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    const latest = Number(data?.versionCode);
    if (!Number.isFinite(latest) || latest <= current) return null;
    if (Number(localStorage.getItem(SKIP_KEY) || 0) >= latest) return null; // "Sonra" denmiş
    return { current, latest };
  } catch {
    return null; // çevrimdışı ya da dosya yok: sessizce geç
  }
}

/** "Sonra" denince bu sürüm için bir daha sorma (daha yenisi çıkınca yine sorar). */
export function skipUpdate(latest: number) {
  try { localStorage.setItem(SKIP_KEY, String(latest)); } catch { /* yok say */ }
}

/** İndirmeyi sistem tarayıcısında açar (uygulama kendini kurmaz). */
export function openApkDownload() {
  window.open(APK_URL, '_blank');
}
