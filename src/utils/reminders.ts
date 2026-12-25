// Akıllı hatırlatmalar: su, protein açığı, hareketsizlik.
// Mobil uygulamada telefonun yerel bildirimleri (uygulama kapalıyken de gelir),
// web'de tarayıcı bildirimleri (yalnızca sayfa açıkken) kullanılır.
import { Capacitor } from '@capacitor/core';
import { getRamadanSettings, isFastingAt, ramadanPlan, ramadanWindowActive, ramadanFastPlanActive, ID_RAMADAN_BASE, ID_RAMADAN_END } from './ramadan';
import { LocalNotifications, type ScheduleOptions } from '@capacitor/local-notifications';
import { cookReminderPlan } from './pantry';
import { mealReminderAt } from './mealTiming';
import { spaceOut, parseTimes, isQuiet, mealSilenced, type ReminderTimes } from './reminderPlan';
import { WidgetBridge as Bridge } from './widgetBridge';
import { LOCALE, RESCHEDULE_KEY, t } from '../i18n';

export interface ReminderSettings {
  water: boolean;
  protein: boolean;
  move: boolean;
  weekly: boolean;
  meals: boolean;
  streak: boolean;
}

const SETTINGS_KEY = 'vitacore_reminders';
const FIRED_KEY = 'vitacore_reminders_fired'; // web: aynı gün tekrar göstermemek için

const RAMADAN_WATER_HOURS = [10, 12, 14, 16, 18, 20]; // oruç dışındakiler kullanılır
// Filiz günün saatine göre başka bir şey söyler
const waterText = (h: number) => (h >= 5 && h < 11 ? 'Günaydın! Güne bir bardak suyla başlayalım mı?'
  : h >= 11 && h < 14 ? 'Yapraklarım kurudu, ben içiyorum. Sen de bir bardak iç!'
  : h >= 14 && h < 17 ? 'Öğleden sonra ağırlığı mı çöktü? Bir bardak su iç.'
  : h >= 17 && h < 20 ? 'Akşam yemeğinden önce bir bardak su nasıl olur?'
  : 'Bir bardak su molası. İçince bana da yaz.');

const TIMES_KEY = 'yemekgym_reminder_times';
export const getReminderTimes = (): ReminderTimes => parseTimes(localStorage.getItem(TIMES_KEY));
export async function saveReminderTimes(t: ReminderTimes) {
  localStorage.setItem(TIMES_KEY, JSON.stringify(t));
  await syncQuietHours();
  await saveReminderSettings(getReminderSettings());
}

// Android: geç kalan bir hatırlatma sessiz saate denk gelirse yerel kod da (ReminderGuard) göstermez
const isAndroid = () => Capacitor.getPlatform() === 'android';
async function syncQuietHours() {
  if (!isAndroid()) return;
  const { quietFrom, quietTo } = getReminderTimes();
  await Bridge.setQuietHours({ from: quietFrom, to: quietTo }).catch(() => { /* eski APK */ });
}
const ID_WATER = 1000; // 1000-1005 (eski sürüm 6 tane kuruyordu, hepsi iptal edilir)
const WATER_IDS = Array.from({ length: 6 }, (_, i) => ({ id: ID_WATER + i }));
const ID_PROTEIN = 2001;
const ID_MOVE = 2002;
const ID_WEEKLY = 3001;
const ID_STREAK = 2201;
const STREAK_AT: [number, number] = [21, 30];
const PROTEIN_HOUR = 19;
const MOVE_HOUR = 16;
const MOVE_MIN_STEPS = 4000;
// Öğün hatırlatması: o öğünün saat aralığında hiç kayıt yoksa
const MEALS = [
  { id: 2101, key: 'lunch', at: [13, 30], from: 11, to: 16, title: 'Öğle yemeği 🍽️', body: 'Öğlen ne yedin, merak ettim. Yaz ya da söyle, ben kaydedeyim.' },
  { id: 2102, key: 'dinner', at: [20, 30], from: 17, to: 23, title: 'Akşam yemeği 🍲', body: 'Akşam yemeğini bana anlatmadın. Bir cümle yeter, günün eksik kalmasın.' },
] as const;

/** Son 14 günün kayıt saatleri (bugün hariç): öğün hatırlatmasının saati bunlardan bulunur */
function recentMealTimes(): string[][] {
  const out: string[][] = [];
  for (let i = 1; i <= 14; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    try {
      const log = JSON.parse(localStorage.getItem(`vitacore_log_${key}`) || 'null');
      out.push(Array.isArray(log?.foodLogs) ? log.foodLogs.map((f: any) => String(f?.time ?? '')) : []);
    } catch { out.push([]); }
  }
  return out;
}

/** Öğün hatırlatmasının saati: alışkanlık varsa ona göre, yoksa sabit saat */
const mealAt = (m: (typeof MEALS)[number], days: string[][]) => mealReminderAt(days, { from: m.from, to: m.to, fallback: [m.at[0], m.at[1]] });

export function getReminderSettings(): ReminderSettings {
  try {
    return { water: false, protein: false, move: false, weekly: false, meals: false, streak: false, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { water: false, protein: false, move: false, weekly: false, meals: false, streak: false };
  }
}

const isNative = () => Capacitor.isNativePlatform();

// Eklenti Proxy'si Promise'ten döndürülmemeli (bkz. health.ts notu)
function plugin() {
  return LocalNotifications;
}

/** Bütün hatırlatmaları koç maskotu Filiz gönderir: adı başlıkta, yüzü (Android) bildirimin yanında durur. */
const fromFiliz = (title: string) => `Filiz: ${t(title)}`;
const FILIZ_ICON = 'filiz';
/** iPhone'da hareketli Filiz: bildirime basılı tutunca oynar (public/filiz/*.gif) */
const iosScene = (id: number) => ((id >= ID_WATER && id <= 1005) || (id >= 2500 && id <= 2599) ? 'su' : id === 2101 || id === 2102 || id === 2402 ? 'ogun'
  : id === ID_PROTEIN || id === 2301 ? 'kaldir' : id === ID_MOVE ? 'kos' : id === ID_STREAK ? 'seri' : 'selam');

/** İlk üç ürün adı, seçili dilde: "Süt, Yumurta, Peynir ve diğerleri" */
const nameList = (names: string[]) => names.slice(0, 3).map((n) => t(n)).join(', ') + (names.length > 3 ? ` ${t('ve diğerleri')}` : '');

/** Bildirimleri kurar; başlık ve gövde seçili dile çevrilir (Türkçede aynen kalır). */
const scheduleNotes = async (o: ScheduleOptions) => {
  const notifications = o.notifications.map((n) => ({ ...n, title: fromFiliz(n.title), body: t(n.body), largeIcon: FILIZ_ICON }));
  if (Capacitor.getPlatform() !== 'ios') return LocalNotifications.schedule({ ...o, notifications });
  try {
    return await LocalNotifications.schedule({ ...o, notifications: notifications.map((n) => ({ ...n, attachments: [{ id: 'filiz', url: `res:///filiz/${iosScene(n.id)}.gif` }] })) });
  } catch { return LocalNotifications.schedule({ ...o, notifications }); } // resim eklenemezse hatırlatma resimsiz kurulur
};

// Kalıcı bildirimlerin metni değişince artırılır: önceden kurulanlar bir kez yeni metinle yeniden kurulur
const NOTES_VERSION = '4';
const NOTES_VERSION_KEY = 'yemekgym_notes_version';

/** Dil ya da metin sürümü değiştikten sonraki ilk açılışta kalıcı (tekrarlı) bildirimler yeniden kurulur. */
export async function rescheduleAfterLanguageChange() {
  try {
    if (localStorage.getItem(RESCHEDULE_KEY) !== '1' && localStorage.getItem(NOTES_VERSION_KEY) === NOTES_VERSION) return;
    await saveReminderSettings(getReminderSettings());
    localStorage.removeItem(RESCHEDULE_KEY);
    localStorage.setItem(NOTES_VERSION_KEY, NOTES_VERSION);
  } catch { /* sonraki açılışta yeniden denenir */ }
}

/** Su bildirimindeki "+250 ml içtim" düğmesi (native.ts dinler). */
export const WATER_ACTION_TYPE = 'WATER';
export const WATER_ADD_ACTION = 'add250';
/** Öğün bildirimindeki "Yemedim" düğmesi: Android'de uygulama açılmadan işlenir (MealSkipReceiver). */
export const MEAL_ACTION_TYPE = 'MEAL';
export const MEAL_SKIP_ACTION = 'skip';
const SKIPS_KEY = 'yemekgym_meal_skips';
const readSkips = (): Record<string, string[]> => { try { const v = JSON.parse(localStorage.getItem(SKIPS_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
export function skipMeal(id: number, date = dayKeyOf()) {
  if (!MEALS.some((m) => m.id === id) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const all = readSkips(), old = Array.isArray(all[id]) ? all[id] : [];
  localStorage.setItem(SKIPS_KEY, JSON.stringify({ ...all, [id]: [...new Set([...old, date])].sort().slice(-14) }));
}
/** Uygulama kapalıyken basılan "Yemedim"leri alır: "2102:2026-12-23,..." */
async function takeSkips() {
  if (!isAndroid()) return;
  const r = await Bridge.takeMealSkips().catch(() => null);
  for (const x of (r?.skips ?? '').split(',')) { const [id, d] = x.split(':'); if (d) skipMeal(Number(id), d); }
}
function dayKeyOf(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
let actionsRegistered = false;
export async function registerReminderActions() {
  if (!isNative() || actionsRegistered) return;
  actionsRegistered = true;
  await plugin().registerActionTypes({
    types: [{ id: WATER_ACTION_TYPE, actions: [{ id: WATER_ADD_ACTION, title: t('+250 ml içtim') }] }, { id: MEAL_ACTION_TYPE, actions: [{ id: MEAL_SKIP_ACTION, title: t('Yemedim') }] }],
  }).catch(() => { actionsRegistered = false; });
}

/** Bildirim izni ister. Verildiyse true. */
export async function requestReminderPermission(): Promise<boolean> {
  if (isNative()) {
    const LN = plugin();
    const r = await LN.requestPermissions();
    return r.display === 'granted';
  }
  if (!('Notification' in window)) return false;
  return (await Notification.requestPermission()) === 'granted';
}

/** Hatırlatma ayarı başka bir ekrandan değişince yayımlanır */
export const REMINDERS_EVENT = 'yemekgym:reminders';

export async function saveReminderSettings(s: ReminderSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  window.dispatchEvent(new Event(REMINDERS_EVENT));
  if (isNative()) {
    await registerReminderActions();
    await syncQuietHours();
    await scheduleWater(s.water);
    await scheduleWeekly(s.weekly);
    await scheduleRamadan();
  }
}

/**
 * Ramazan modu: Ramazan'a 40 gün kala kalan bütün günlerin sahur/iftar bildirimlerini, 7 gün kala
 * su hatırlatmalarını tek seferlik olarak planlar (oruç saatine su hatırlatması düşmez). Mod kapalıysa
 * ya da Ramazan uzaktaysa planı temizleyip her günkü su hatırlatmalarını geri yükler.
 * Uygulama her açıldığında ve ayar değiştiğinde çağrılır.
 */
export async function scheduleRamadan(now = new Date()) {
  if (!isNative()) return;
  const LN = plugin();
  const settings = getReminderSettings();
  const rs = getRamadanSettings();
  await LN.cancel({ notifications: Array.from({ length: ID_RAMADAN_END - ID_RAMADAN_BASE }, (_, i) => ({ id: ID_RAMADAN_BASE + i })) }).catch(() => {});
  if (!ramadanWindowActive(now, rs)) {
    await scheduleWater(settings.water);
    if (!ramadanFastPlanActive(now, rs)) return;
  } else {
    // Her günkü (tekrarlı) su bildirimleri oruç saatine düşeceği için kaldırılır; plan devralır
    await LN.cancel({ notifications: WATER_IDS }).catch(() => {});
  }
  const plan = ramadanPlan(now, rs, settings.water, RAMADAN_WATER_HOURS.filter((h) => !isQuiet(getReminderTimes(), h)));
  if (!plan.length) return;
  await scheduleNotes({
    notifications: plan.map((p) => ({
      id: p.id, title: p.title, body: p.body,
      ...(p.kind === 'water' ? { actionTypeId: WATER_ACTION_TYPE } : {}),
      extra: { action: 'dashboard' },
      schedule: { at: p.at, allowWhileIdle: true }, isExactNotification: false,
    })),
  }).catch((e) => console.warn('[ramazan bildirimi]', e));
}

/** Her pazartesi 09:00: haftalık rapor hazır bildirimi. */
async function scheduleWeekly(enabled: boolean) {
  const LN = plugin();
  await LN.cancel({ notifications: [{ id: ID_WEEKLY }] }).catch(() => {});
  if (!enabled || isQuiet(getReminderTimes(), 9)) return;
  await scheduleNotes({
    notifications: [{
      id: ID_WEEKLY,
      title: 'Haftalık raporun hazır 📊',
      body: 'Geçen haftana baktım, bu hafta için bir önerim var. Gel birlikte bakalım.',
      extra: { action: 'dashboard' },
      schedule: { on: { weekday: 2, hour: 9, minute: 0 }, allowWhileIdle: true }, isExactNotification: false,
    }],
  });
}

async function scheduleWater(enabled: boolean) {
  const LN = plugin();
  await LN.cancel({ notifications: WATER_IDS }).catch(() => {});
  if (!enabled) return;
  if (ramadanWindowActive(new Date(), getRamadanSettings())) return; // Ramazan planı su hatırlatmalarını yönetir
  const times = getReminderTimes();
  const hours = times.water.filter((h) => !isQuiet(times, h));
  if (!hours.length) return;
  await scheduleNotes({
    notifications: hours.map((hour, i) => ({
      id: ID_WATER + i,
      title: 'Su zamanı 💧',
      body: waterText(hour),
      actionTypeId: WATER_ACTION_TYPE, extra: { action: 'dashboard' },
      schedule: { on: { hour, minute: 0 }, allowWhileIdle: true }, isExactNotification: false,
    })),
  });
}

/** Bugünün belirli saatine ait Date; geçtiyse null. */
function todayAt(hour: number, minute = 0): Date | null {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.getTime() > Date.now() + 60_000 ? d : null;
}

export interface DayState {
  protein: number;
  proteinGoal: number;
  steps: number;
  /** Bugünkü yemek kayıtlarının saatleri ("13:05") */
  mealTimes?: string[];
  /** Dünle biten kayıt serisi (gün) ve bugün kayıt yapıldı mı */
  streakDays?: number;
  loggedToday?: boolean;
}

const nowMin = () => new Date().getHours() * 60 + new Date().getMinutes();
const hourOf = (t: string) => { const m = /^(\d{1,2})[:.](\d{2})/.exec(t || ''); return m ? Number(m[1]) + Number(m[2]) / 60 : NaN; };

/**
 * Günlük durum değiştikçe çağrılır. Mobilde akşam bildirimlerini güncel rakamlarla yeniden planlar
 * (hedef tutturulduysa iptal eder); web'de saati geldiyse bir kez gösterir.
 */
export async function updateSmartReminders(state: DayState) {
  const s = getReminderSettings();
  const proteinGap = Math.round(state.proteinGoal - state.protein);
  const proteinMsg = s.protein && state.proteinGoal > 0 && proteinGap >= 30
    ? `Protein hedefine ${proteinGap} g kaldı. Akşama yumurta, tavuk, yoğurt ya da lor ekleyelim mi?`
    : null;
  const moveMsg = s.move && state.steps < MOVE_MIN_STEPS
    ? `Bugün ${state.steps.toLocaleString(LOCALE)} adımdasın. 15 dakika yürüyelim mi?`
    : null;
  const streakMsg = s.streak && !state.loggedToday && (state.streakDays || 0) >= 2
    ? `${state.streakDays} günlük alevimiz bu gece sönebilir! Tek bir öğün yaz, yanmaya devam etsin.`
    : null;
  // Öğün aralığında (örn. 11:00 sonrası) kayıt varsa o hatırlatma gerekmez
  await takeSkips();
  const skips = readSkips(), times = getReminderTimes();
  const missingMeals = s.meals ? MEALS.filter((m) => !mealSilenced(skips[m.id] ?? [], dayKeyOf()) && !(state.mealTimes || []).some((t) => hourOf(t) >= m.from)) : [];

  if (isNative()) {
    const LN = plugin();
    await LN.cancel({ notifications: [{ id: ID_PROTEIN }, { id: ID_MOVE }, { id: ID_STREAK }, ...MEALS.map((m) => ({ id: m.id }))] }).catch(() => {});
    const list: any[] = [];
    const past = recentMealTimes();
    for (const m of missingMeals) {
      const [h, min] = mealAt(m, past);
      const at = todayAt(h, min);
      if (at) list.push({ rank: 1, id: m.id, title: m.title, body: m.body, actionTypeId: MEAL_ACTION_TYPE, extra: { action: 'log', day: dayKeyOf(at) }, schedule: { at, allowWhileIdle: true }, isExactNotification: false });
    }
    const pAt = todayAt(PROTEIN_HOUR);
    if (proteinMsg && pAt) list.push({ rank: 2, id: ID_PROTEIN, title: 'Protein açığı 🥚', body: proteinMsg, extra: { action: 'log' }, schedule: { at: pAt, allowWhileIdle: true }, isExactNotification: false });
    const mAt = todayAt(MOVE_HOUR);
    if (moveMsg && mAt) list.push({ rank: 3, id: ID_MOVE, title: 'Biraz hareket 🚶', body: moveMsg, extra: { action: 'dashboard' }, schedule: { at: mAt, allowWhileIdle: true }, isExactNotification: false });
    const sAt = todayAt(STREAK_AT[0], STREAK_AT[1]);
    if (streakMsg && sAt) list.push({ rank: 0, id: ID_STREAK, title: 'Serin tehlikede 🔥', body: streakMsg, extra: { action: 'log' }, schedule: { at: sAt, allowWhileIdle: true }, isExactNotification: false });
    // Ramazan modunda oruç saatine denk gelen hatırlatmalar gönderilmez
    const rs = getRamadanSettings();
    // Üst üste gelmesin: birbirine yakın olanlardan yalnızca en önemlisi kurulur
    const allowed = spaceOut(list.filter((n) => !isFastingAt(n.schedule.at, rs) && !isQuiet(times, n.schedule.at.getHours())).map((n) => ({ ...n, at: n.schedule.at as Date })))
      .map(({ rank: _r, at: _a, ...n }) => n as any);
    if (allowed.length) await scheduleNotes({ notifications: allowed }).catch((e) => console.warn('[bildirim]', e));
    return;
  }

  // Web: saati geçtiyse ve bugün gösterilmediyse göster
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const today = new Date().toDateString();
  let fired: Record<string, string> = {};
  try { fired = JSON.parse(localStorage.getItem(FIRED_KEY) || '{}'); } catch { /* yok say */ }
  const hour = new Date().getHours();
  const fasting = isFastingAt(new Date()) || isQuiet(times, hour);
  const show = (key: string, title: string, body: string) => {
    if (fasting || fired[key] === today) return;
    fired[key] = today;
    localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
    new Notification(fromFiliz(title), { body: t(body), icon: '/filiz.png' });
  };
  if (proteinMsg && hour >= PROTEIN_HOUR) show('protein', 'Protein açığı 🥚', proteinMsg);
  if (streakMsg && nowMin() >= STREAK_AT[0] * 60 + STREAK_AT[1]) show('streak', 'Serin tehlikede 🔥', streakMsg);
  if (moveMsg && hour >= MOVE_HOUR) show('move', 'Biraz hareket 🚶', moveMsg);
  const nowH = new Date().getHours() + new Date().getMinutes() / 60;
  const pastWeb = missingMeals.length ? recentMealTimes() : [];
  for (const m of missingMeals) { const [h, min] = mealAt(m, pastWeb); if (nowH >= h + min / 60 && nowH < h + 2) show(m.key, m.title, m.body); }
  if (s.water && times.water.includes(hour)) show(`water${hour}`, 'Su zamanı 💧', waterText(hour));
}

export const remindersSupportBackground = () => isNative();

// ─── Set arası dinlenme: uygulama arka plandayken/ekran kapalıyken de süre bitince haber ver ──
const ID_REST = 2301;
/** Dinlenme bitişine bildirim kurar (yalnız telefonda; izin yoksa sessizce geçer). */
export async function scheduleRestEnd(at: number, next?: string) {
  if (!isNative()) return;
  const LN = plugin();
  await LN.cancel({ notifications: [{ id: ID_REST }] }).catch(() => {});
  // Tam zamanlı alarm izni yoksa eklenti "Alarmlar ve hatırlatıcılar" ayarını açar: antrenman ortasında
  // kullanıcıyı ayara atmamak için izin yalnızca zaten verilmişse tam zamanlı kur.
  const exact = Capacitor.getPlatform() === 'android' && await LN.checkExactNotificationSetting().then((r: any) => r?.exact_alarm === 'granted').catch(() => false);
  await scheduleNotes({
    notifications: [{
      id: ID_REST,
      title: 'Dinlenme bitti 💪',
      body: next ? `Sıradaki set: ${next}` : 'Ben hazırım, sen? Sıradaki sete geçelim.',
      schedule: { at: new Date(at), allowWhileIdle: true }, isExactNotification: exact,
    }],
  }).catch(() => {});
}
export async function cancelRestEnd() {
  if (!isNative()) return;
  await plugin().cancel({ notifications: [{ id: ID_REST }] }).catch(() => {});
}

// ─── Kiler: son kullanma tarihi yaklaşan ürünler ──────────────────
const ID_EXPIRY = 2401;
/**
 * Kilerdeki en yakın son kullanma tarihinden bir gün önce sabah 10'da tek bildirim kurar (yalnız telefonda).
 * Her kiler değişikliğinde yeniden çağrılır; önceki bildirim iptal edilir.
 */
export async function scheduleExpiryReminder(items: { name: string; expiresAt: number; closedAt?: number }[], now = Date.now()) {
  if (!isNative()) return;
  const LN = plugin();
  await LN.cancel({ notifications: [{ id: ID_EXPIRY }] }).catch(() => {});
  const open = items.filter((i) => i.closedAt == null && i.expiresAt > now).sort((a, b) => a.expiresAt - b.expiresAt);
  if (!open.length) return;
  const at = new Date(open[0].expiresAt - 86_400_000);
  at.setHours(10, 0, 0, 0);
  if (at.getTime() <= now + 60_000 || isQuiet(getReminderTimes(), 10)) return; // zaten yakın: uygulama içindeki uyarı yeterli
  const sameDay = open.filter((i) => i.expiresAt - open[0].expiresAt < 86_400_000).map((i) => i.name);
  await scheduleNotes({
    notifications: [{
      id: ID_EXPIRY,
      title: 'Kilerde bozulmak üzere olanlar 🥬',
      body: `${nameList(sameDay)} yarın bozulabilir. Bugün kullanalım mı?`,
      schedule: { at, allowWhileIdle: true }, isExactNotification: false,
      extra: { action: 'cook' },
    }],
  }).catch(() => {});
}

// ─── Akşam: "Bugün ne pişirsem?" ──────────────────────────────────
const ID_COOK = 2402;
/**
 * Bozulmak üzere olan ürün varsa akşam 17:30'da kilerden menü önerisine davet eder (yalnız telefonda).
 * Kiler değiştiğinde ve uygulama açıldığında yeniden kurulur; dokununca Menü ekranı açılır.
 */
export async function scheduleCookReminder(items: { name: string; expiresAt: number; closedAt?: number }[], now = Date.now()) {
  if (!isNative()) return;
  const LN = plugin();
  await LN.cancel({ notifications: [{ id: ID_COOK }] }).catch(() => {});
  const plan = cookReminderPlan(items, now);
  if (!plan || isQuiet(getReminderTimes(), new Date(plan.at).getHours())) return;
  const names = plan.names;
  await scheduleNotes({
    notifications: [{
      id: ID_COOK,
      title: 'Bugün ne pişirsem? 🍳',
      body: `${nameList(names)} bozulmadan bir şey pişirelim: kilerine göre menü önerim hazır.`,
      schedule: { at: new Date(plan.at), allowWhileIdle: true }, isExactNotification: false,
      extra: { action: 'cook' },
    }],
  }).catch(() => {});
}
