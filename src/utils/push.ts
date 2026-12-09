// Anlık bildirimler (FCM): arkadaşlık isteği, kabul ve düello daveti.
// Cihaz belirteci pushTokens/{uid} belgesinde tutulur (yalnızca sahibi okur/yazar; sunucu servis hesabıyla okur).
// Gönderim sunucudan yapılır (lib/push/notify.ts); istemci yalnızca "şu olay oldu" der.
import { Capacitor } from '@capacitor/core';
import { PushNotifications as P } from '@capacitor/push-notifications';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { API_BASE } from './aiClient';
import { LANG, t } from '../i18n';

export type PushEvent = 'friendRequest' | 'friendAccepted' | 'duel';

const isAndroid = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
const SAVED_KEY = (uid: string) => `yemekgym_push_token_${uid}`;
let listenersReady = false;
let currentUid: string | null = null;

// Not: eklenti vekili (proxy) bir async fonksiyondan döndürülmemeli; Capacitor ".then() is not implemented" hatası verir.

async function saveToken(uid: string, token: string) {
  const mark = LANG === 'tr' ? token : `${LANG}:${token}`;
  if (localStorage.getItem(SAVED_KEY(uid)) === mark) return;
  const ref = doc(db, 'pushTokens', uid);
  const base = { token, platform: 'android', updatedAt: serverTimestamp() };
  // Dil alanı yalnızca Türkçe dışında yazılır; eski kurallar reddederse bildirim yine Türkçe çalışır
  if (LANG === 'tr') await setDoc(ref, base);
  else await setDoc(ref, { ...base, lang: LANG }).catch(() => setDoc(ref, base));
  localStorage.setItem(SAVED_KEY(uid), mark);
}

async function ensureListeners(onOpen: (tab: string) => void, onForeground: (title: string, body: string) => void) {
  if (listenersReady) return;
  listenersReady = true;
  await P.createChannel({ id: 'social', name: t('Arkadaşlar ve düellolar'), description: t('Arkadaşlık istekleri ve düello davetleri'), importance: 4 }).catch(() => {});
  await P.addListener('registration', ({ value }) => {
    if (currentUid) saveToken(currentUid, value).catch(() => {});
  });
  await P.addListener('registrationError', (e) => console.warn('push registration', e?.error));
  await P.addListener('pushNotificationActionPerformed', ({ notification }) => {
    onOpen(String(notification?.data?.tab || 'social'));
  });
  // Uygulama açıkken sistem bildirimi gösterilmez: uygulama içi uyarıyla göster
  await P.addListener('pushNotificationReceived', (n) => onForeground(n.title || 'YemekGym', n.body || ''));
}

/**
 * Oturum açıldığında çağrılır. İzin zaten verilmişse (örn. hatırlatıcılar için) sessizce kaydolur;
 * izin istemez. İzni sosyal bir eylem anında requestPushPermission() ister.
 */
export async function initPush(uid: string, onOpen: (tab: string) => void, onForeground: (title: string, body: string) => void) {
  if (!isAndroid()) return;
  currentUid = uid;
  try {
    await ensureListeners(onOpen, onForeground);
    const { receive } = await P.checkPermissions();
    if (receive === 'granted') await P.register();
  } catch (e) {
    console.warn('push init', e);
  }
}

/** Arkadaş ekleme / düello gibi anlamlı bir anda izin ister (Android 13+). */
export async function requestPushPermission() {
  if (!isAndroid() || !currentUid) return;
  try {
    let { receive } = await P.checkPermissions();
    if (receive === 'prompt' || receive === 'prompt-with-rationale') receive = (await P.requestPermissions()).receive;
    if (receive === 'granted') await P.register();
  } catch { /* yok say */ }
}

/** Çıkışta: bu cihaz artık bu hesabın bildirimlerini almasın. */
export async function clearPushToken(uid: string | undefined | null) {
  if (!uid || !isAndroid()) return;
  localStorage.removeItem(SAVED_KEY(uid));
  currentUid = null;
  await deleteDoc(doc(db, 'pushTokens', uid)).catch(() => {});
  try { await P.unregister(); } catch { /* yok say */ }
}

/** Sunucuya "olay oldu" bildirir; hata kullanıcıyı etkilemez. */
export async function notifyEvent(event: PushEvent, id: string) {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch(`${API_BASE}/api/gemini/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ event, id }),
    });
  } catch { /* çevrimdışı vb. — bildirim isteğe bağlı */ }
}
