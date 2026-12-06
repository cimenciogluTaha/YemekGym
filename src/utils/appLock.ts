/**
 * İsteğe bağlı uygulama kilidi (parmak izi / yüz / ekran kilidi PIN'i). Yalnızca telefon uygulamasında.
 * Açıkken: soğuk açılışta ve uygulama 60 sn'den uzun arka planda kaldıktan sonra kilit ekranı gelir.
 * Ayar bu cihazda tutulur (yemekgym_app_lock); kilit, kayıtlı verileri şifrelemez, ekranı korur.
 */
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { BiometricAuth, BiometryErrorType } from '@aparajita/capacitor-biometric-auth';

const KEY = 'yemekgym_app_lock';
const RELOCK_AFTER_MS = 60_000;

export const appLockSupported = () => Capacitor.isNativePlatform();
export const isAppLockOn = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

/** Cihazda parmak izi/yüz ya da en azından ekran kilidi var mı? */
export async function canUseAppLock(): Promise<{ ok: boolean; reason?: string }> {
  if (!appLockSupported()) return { ok: false, reason: 'Yalnızca telefon uygulamasında kullanılabilir.' };
  try {
    const r = await BiometricAuth.checkBiometry();
    if (r.isAvailable || r.deviceIsSecure) return { ok: true };
    return { ok: false, reason: 'Telefonunda parmak izi, yüz tanıma ya da ekran kilidi ayarlı değil.' };
  } catch {
    return { ok: false, reason: 'Bu cihaz desteklemiyor.' };
  }
}

/** Kilidi açmayı dener. Başarılıysa true; kullanıcı vazgeçtiyse false. */
export async function unlock(reason = 'YemekGym kilidini aç'): Promise<boolean> {
  try {
    await BiometricAuth.authenticate({
      reason,
      androidTitle: 'YemekGym',
      androidSubtitle: reason,
      cancelTitle: 'Vazgeç',
      allowDeviceCredential: true, // parmak izi yoksa/başarısızsa telefonun PIN'i
    });
    return true;
  } catch (e: any) {
    if (e?.code === BiometryErrorType.userCancel || e?.code === BiometryErrorType.appCancel || e?.code === BiometryErrorType.systemCancel) return false;
    return false;
  }
}

/** Ayarı değiştirir; açarken kimlik doğrulaması ister. */
export async function setAppLock(on: boolean): Promise<boolean> {
  if (on) {
    const c = await canUseAppLock();
    if (!c.ok) throw new Error(c.reason);
    if (!(await unlock('Uygulama kilidini açmak için doğrula'))) return false;
  }
  try { on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch { /* yok say */ }
  window.dispatchEvent(new Event('yemekgym-applock-changed'));
  return true;
}

/** Arka planda geçen süreye göre kilitlenme gerekip gerekmediğini bildirir. */
export function watchAppLock(onLock: () => void): () => void {
  if (!appLockSupported()) return () => {};
  let hiddenAt = 0;
  let h: { remove: () => void } | null = null;
  App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) { hiddenAt = Date.now(); return; }
    // Sıfırla: kimlik doğrulama ekranından dönüşte gelen ikinci "aktif" sinyali yeniden kilitlemesin
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    if (isAppLockOn() && away > RELOCK_AFTER_MS) onLock();
  }).then((x) => { h = x; });
  return () => h?.remove();
}
