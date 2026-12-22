// Canlı antrenmanda ekranın kapanmasını önler. Android'de pencere bayrağı (FLAG_KEEP_SCREEN_ON; izin gerektirmez),
// diğerlerinde tarayıcının Screen Wake Lock'u. Seans bitince/kapatılınca bırakılır; uygulama arka plana geçince
// sistem kilidi zaten bırakır, öne gelince yeniden alınır.
import { useEffect } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';

const Bridge = registerPlugin<{ setKeepAwake(o: { on: boolean }): Promise<void> }>('WidgetBridge');

type Sentinel = { release(): Promise<void>; released?: boolean };

export function useKeepAwake(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let lock: Sentinel | null = null;
    let native = false;

    const webLock = async () => {
      const wl = (navigator as any).wakeLock;
      if (stopped || !wl || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try { lock = await wl.request('screen'); if (stopped) lock?.release().catch(() => {}); } catch { /* izin yok / desteklenmiyor */ }
    };

    if (Capacitor.getPlatform() === 'android') {
      Bridge.setKeepAwake({ on: true }).then(() => { native = true; }).catch(() => webLock()); // eski APK: yöntem yok
    } else webLock();

    const onVis = () => { if (!native) webLock(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVis);
      if (Capacitor.getPlatform() === 'android') Bridge.setKeepAwake({ on: false }).catch(() => {});
      lock?.release().catch(() => {});
    };
  }, [active]);
}
