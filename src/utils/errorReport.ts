// Hata takibi (ücretsiz): uygulamada yakalanmayan hatalar Firestore'daki clientErrors koleksiyonuna
// kısa bir rapor olarak yazılır. Kişisel veri yok (kullanıcı kimliği, e-posta, içerik gönderilmez);
// yalnızca hata mesajı, kısaltılmış yığın, sayfa, platform ve sürüm. Okuma yalnızca Firebase konsolundan.
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';
import { auth, db } from '../firebase';

const MAX_PER_SESSION = 5;
let sent = 0;
const seen = new Set<string>();
const APP_VERSION = (import.meta as any).env?.VITE_APP_VERSION || 'dev';

// E-posta ve uzun sayı dizileri gibi kişisel olabilecek parçaları maskele
const scrub = (s: string) => s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<e-posta>').replace(/\d{6,}/g, '<sayı>');

export function reportError(error: unknown, where = 'window') {
  try {
    if (sent >= MAX_PER_SESSION || !auth.currentUser) return;
    const e = error instanceof Error ? error : new Error(String((error as any)?.message ?? error));
    const message = scrub(String(e.message || 'Bilinmeyen hata')).slice(0, 300);
    if (/ResizeObserver loop|Load failed|NetworkError|Failed to fetch|AbortError/i.test(message)) return; // gürültü
    const key = `${where}:${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    sent++;
    addDoc(collection(db, 'clientErrors'), {
      message,
      stack: scrub(String(e.stack || '')).slice(0, 1500),
      where: where.slice(0, 40),
      page: location.pathname.slice(0, 100),
      platform: Capacitor.getPlatform(),
      version: String(APP_VERSION).slice(0, 40),
      at: serverTimestamp(),
    }).catch(() => {});
  } catch { /* raporlama asla uygulamayı bozmasın */ }
}

export function installErrorReporting() {
  window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message, 'window'));
  window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason, 'promise'));
}
