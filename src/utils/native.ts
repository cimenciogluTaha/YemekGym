/**
 * Telefona özgü küçük yardımcılar: dokunuş titreşimi ve uygulama kısayolları/derin bağlantılar.
 * Web'de sessizce hiçbir şey yapmaz (ya da varsa tarayıcının titreşimini kullanır).
 */
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { App } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { registerReminderActions, skipMeal, MEAL_SKIP_ACTION, WATER_ADD_ACTION } from './reminders';

export const isNativeApp = () => Capacitor.isNativePlatform();

export type TapKind = 'light' | 'medium' | 'success' | 'warning';

export function tap(kind: TapKind = 'light') {
  try {
    if (isNativeApp()) {
      if (kind === 'success') Haptics.notification({ type: NotificationType.Success });
      else if (kind === 'warning') Haptics.notification({ type: NotificationType.Warning });
      else Haptics.impact({ style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches) {
      navigator.vibrate(kind === 'success' ? [12, 40, 12] : 10);
    }
  } catch { /* titreşim yoksa önemli değil */ }
}

/**
 * Kısayol/derin bağlantı eylemleri: yemekgym://action/water, /log, /coach, /photo
 * Uygulama ikonuna basılı tutunca çıkan kısayollar ve ana ekran widget'ı bunları açar.
 */
export type ShortcutAction = 'water' | 'log' | 'coach' | 'photo' | 'dashboard' | 'cook';

function parseAction(url: string): ShortcutAction | null {
  const m = url.match(/^yemekgym:\/\/action\/([a-z]+)/i);
  const a = m?.[1]?.toLowerCase();
  return a === 'water' || a === 'log' || a === 'coach' || a === 'photo' || a === 'dashboard' || a === 'cook' ? a : null;
}

/** source: 'link' = bağlantı/kısayol/?action= (dışarıdan tetiklenebilir), 'notification' = bizim bildirimimizin düğmesi */
export type ActionSource = 'link' | 'notification';

export function listenShortcuts(onAction: (a: ShortcutAction, source: ActionSource) => void): () => void {
  if (!isNativeApp()) {
    // Web/PWA: ?action=water gibi
    const a = new URLSearchParams(location.search).get('action');
    const parsed = a ? parseAction(`yemekgym://action/${a}`) : null;
    if (parsed) {
      onAction(parsed, 'link');
      history.replaceState(null, '', location.pathname);
    }
    return () => {};
  }
  let handle: { remove: () => void } | null = null;
  let notifHandle: { remove: () => void } | null = null;
  registerReminderActions();
  // Bildirime dokunma: ilgili ekranı aç; "+250 ml içtim" düğmesi: su ekle
  LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
    if (e.actionId === WATER_ADD_ACTION) { onAction('water', 'notification'); return; }
    if (e.actionId === MEAL_SKIP_ACTION) { skipMeal(Number(e.notification?.id), e.notification?.extra?.day); return; }
    const a = parseAction(`yemekgym://action/${e.notification?.extra?.action ?? 'dashboard'}`);
    onAction(a ?? 'dashboard', 'notification');
  }).then((h) => { notifHandle = h; }).catch(() => {});
  App.getLaunchUrl().then((r) => { const a = r?.url && parseAction(r.url); if (a) onAction(a, 'link'); }).catch(() => {});
  App.addListener('appUrlOpen', (e) => { const a = parseAction(e.url); if (a) onAction(a, 'link'); }).then((h) => { handle = h; });
  return () => { handle?.remove(); notifHandle?.remove(); };
}

// ─── Android ana ekran widget'ı ──────────────────────────────────
import { WidgetBridge } from './widgetBridge';
import { LANG } from '../i18n';

export interface WidgetData {
  date: string; kcalEaten: number; kcalGoal: number; water: number; waterGoal: number;
  steps: number; stepsGoal: number; protein: number; proteinGoal: number;
  /** Kayıt serisi (gün); eski APK alanı yok sayar */
  streak?: number;
  /** Filiz'in evresi 1–5 (widget resmi) */
  stage?: number;
  /** Widget etiketlerinin dili; eski APK yok sayar */
  lang?: string;
}

/** Telefonun saat/pil çubuğunu ve alt gezinme çubuğunu temaya uydurur. */
export function setSystemBars(color: string, light: boolean) {
  if (!isNativeApp()) return;
  if (Capacitor.getPlatform() === 'ios') {
    // Saat ve pil yazısı telefonun değil uygulamanın temasına uysun (açık temada koyu yazı)
    SystemBars.setStyle({ style: light ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {});
    return;
  }
  if (Capacitor.getPlatform() !== 'android') return;
  WidgetBridge.setSystemBars({ color, light }).catch(() => { /* eski APK: yöntem yok */ });
}

/** Widget'tan uygulama kapalıyken eklenen suyu alır (alınan miktar sıfırlanır). */
export async function takeWidgetWater(): Promise<{ date: string; ml: number }[]> {
  if (!isNativeApp() || Capacitor.getPlatform() !== 'android') return [];
  try {
    const r = await WidgetBridge.takePendingWater();
    const out: { date: string; ml: number }[] = [];
    if (r.oldMl > 0 && r.oldDate) out.push({ date: r.oldDate, ml: r.oldMl });
    if (r.ml > 0 && r.date) out.push({ date: r.date, ml: r.ml });
    return out;
  } catch { return []; } // eski APK: yöntem yok
}

let lastWidget = '';
export function updateWidget(d: WidgetData) {
  if (!isNativeApp() || Capacitor.getPlatform() !== 'android') return;
  const key = JSON.stringify(d);
  if (key === lastWidget) return;
  lastWidget = key;
  WidgetBridge.update({ ...d, lang: LANG }).catch(() => { lastWidget = ''; });
}
