// Ramazan modu: imsak/iftar vakitleri cihazda hesaplanır (internet ve konum izni gerekmez).
//
// Yöntem, Diyanet'in yayımladığı vakitlerle karşılaştırılarak doğrulandı (Ankara, Edirne, İstanbul;
// Aralık, Şubat, Mart ve Haziran tarihleri): imsak = Güneş ufkun 18° altındayken (temkin yok),
// akşam = gün batımı (−0,833°) + 7 dk temkin, dakikaya yuvarlama. Sapma en fazla 1 dk ve hep
// güvenli yönde (imsak erken, iftar geç) çıktı. Yine de arayüzde resmî takvimin esas olduğu yazılır.
// İl merkezi koordinatları: gist.github.com/mebaysan (iller.json).

const RAD = Math.PI / 180;
export const IMSAK_ANGLE = -18;
export const SUNSET_ALT = -0.833;
export const AKSAM_TEMKIN_MIN = 7;

export interface City { plate: number; name: string; lat: number; lon: number }

// prettier-ignore
const RAW = 'Adana|37.0000|35.3213;Adıyaman|37.7642|38.2762;Afyonkarahisar|38.7638|30.5403;Ağrı|39.7217|43.0567;Amasya|40.6500|35.8333;Ankara|39.9208|32.8541;Antalya|36.8841|30.7056;Artvin|41.1833|41.8167;Aydın|37.8444|27.8458;Balıkesir|39.6484|27.8826;Bilecik|40.1501|29.9831;Bingöl|38.8853|40.4983;Bitlis|38.4000|42.1167;Bolu|40.7395|31.6116;Burdur|37.7269|30.2889;Bursa|40.1826|29.0669;Çanakkale|40.1553|26.4142;Çankırı|40.6000|33.6167;Çorum|40.5506|34.9556;Denizli|37.7765|29.0864;Diyarbakır|37.9144|40.2306;Edirne|41.6667|26.5667;Elazığ|38.6810|39.2264;Erzincan|39.7500|39.5000;Erzurum|39.9043|41.2679;Eskişehir|39.7843|30.5192;Gaziantep|37.0662|37.3833;Giresun|40.9128|38.3895;Gümüşhane|40.4603|39.4814;Hakkari|37.5833|43.7333;Hatay|36.4018|36.3498;Isparta|37.7667|30.5500;Mersin|36.8000|34.6333;İstanbul|41.0053|28.9770;İzmir|38.4189|27.1287;Kars|40.5927|43.0778;Kastamonu|41.3887|33.7827;Kayseri|38.7333|35.4833;Kırklareli|41.7333|27.2167;Kırşehir|39.1500|34.1667;Kocaeli|40.8533|29.8815;Konya|37.8667|32.4833;Kütahya|39.4167|29.9833;Malatya|38.3552|38.3095;Manisa|38.6191|27.4289;Kahramanmaraş|37.5833|36.9333;Mardin|37.3122|40.7351;Muğla|37.2153|28.3636;Muş|38.7433|41.5065;Nevşehir|38.6244|34.7240;Niğde|37.9667|34.6833;Ordu|40.9833|37.8833;Rize|41.0201|40.5234;Sakarya|40.7569|30.3781;Samsun|41.2928|36.3313;Siirt|37.9443|41.9329;Sinop|42.0264|35.1551;Sivas|39.7477|37.0179;Tekirdağ|40.9833|27.5167;Tokat|40.3167|36.5500;Trabzon|41.0000|39.7333;Tunceli|39.1080|39.5402;Şanlıurfa|37.1500|38.8000;Uşak|38.6823|29.4082;Van|38.4942|43.3800;Yozgat|39.8200|34.8044;Zonguldak|41.4564|31.7987;Aksaray|38.3687|34.0370;Bayburt|40.2552|40.2249;Karaman|37.1759|33.2287;Kırıkkale|39.8468|33.5153;Batman|37.8812|41.1351;Şırnak|37.5164|42.4611;Bartın|41.6344|32.3375;Ardahan|41.1105|42.7022;Iğdır|39.9167|44.0333;Yalova|40.6500|29.2667;Karabük|41.2000|32.6333;Kilis|36.7184|37.1212;Osmaniye|37.0681|36.2616;Düzce|40.8438|31.1565';

export const CITIES: City[] = RAW.split(';').map((s, i) => {
  const [name, lat, lon] = s.split('|');
  return { plate: i + 1, name, lat: Number(lat), lon: Number(lon) };
});
export const cityByPlate = (plate: number) => CITIES.find((c) => c.plate === plate) ?? CITIES[33];
export const CITIES_SORTED = [...CITIES].sort((a, b) => a.name.localeCompare(b.name, 'tr'));

function julianDay(y: number, m: number, d: number): number {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

function sunPosition(jd: number) {
  const d = jd - 2451545.0;
  const g = (357.529 + 0.98560028 * d) % 360;
  const q = (280.459 + 0.98564736 * d) % 360;
  const L = (q + 1.915 * Math.sin(g * RAD) + 0.020 * Math.sin(2 * g * RAD)) % 360;
  const e = 23.439 - 0.00000036 * d;
  const ra = Math.atan2(Math.cos(e * RAD) * Math.sin(L * RAD), Math.cos(L * RAD)) / RAD / 15;
  const decl = Math.asin(Math.sin(e * RAD) * Math.sin(L * RAD)) / RAD;
  let eqt = q / 15 - (((ra % 24) + 24) % 24);
  eqt = ((((eqt + 12) % 24) + 24) % 24) - 12;
  return { decl, eqt };
}

/** Güneşin verilen yüksekliğe indiği/çıktığı an, yerel saat (Türkiye UTC+3), ondalık saat. */
function sunAt(y: number, m: number, d: number, lat: number, lon: number, alt: number, dir: -1 | 1, tz = 3): number {
  const jd = julianDay(y, m, d) - lon / 360;
  let T = 12;
  for (let k = 0; k < 3; k++) {
    const { decl, eqt } = sunPosition(jd + T / 24);
    const c = (Math.sin(alt * RAD) - Math.sin(lat * RAD) * Math.sin(decl * RAD)) / (Math.cos(lat * RAD) * Math.cos(decl * RAD));
    const H = Math.acos(Math.max(-1, Math.min(1, c))) / RAD / 15;
    T = 12 - eqt + dir * H;
  }
  return T + tz - lon / 15;
}

export interface DayTimes { imsak: string; iftar: string; imsakMin: number; iftarMin: number }

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Bir il ve takvim günü için imsak ve iftar (akşam) vakti. */
export function dayTimes(date: { y: number; m: number; d: number }, city: City): DayTimes {
  const imsakMin = Math.round(sunAt(date.y, date.m, date.d, city.lat, city.lon, IMSAK_ANGLE, -1) * 60);
  const iftarMin = Math.round(sunAt(date.y, date.m, date.d, city.lat, city.lon, SUNSET_ALT, 1) * 60 + AKSAM_TEMKIN_MIN);
  return { imsak: hhmm(imsakMin), iftar: hhmm(iftarMin), imsakMin, iftarMin };
}

export const ymd = (dt: Date) => ({ y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() });

/** Hicri ay/gün (Ümmü'l-Kurâ takvimi). Tarayıcı desteklemiyorsa null. dayShift: Diyanet ile ±1 gün fark için. */
export function hijri(dt: Date, dayShift = 0): { month: number; day: number } | null {
  try {
    const t = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - dayShift, 12);
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric' }).formatToParts(t);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    return month >= 1 && month <= 12 && day >= 1 ? { month, day } : null;
  } catch {
    return null;
  }
}

/** Bu gün Ramazan'ın kaçıncı günü (değilse null). */
export function ramadanDay(dt: Date, dayShift = 0): number | null {
  const h = hijri(dt, dayShift);
  return h && h.month === 9 ? h.day : null;
}

/** Ramazan'a kaç gün var (bugün Ramazan'sa 0; 60 günden uzaksa null). */
export function daysUntilRamadan(dt: Date, dayShift = 0): number | null {
  for (let i = 0; i <= 60; i++) {
    const t = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + i, 12);
    if (ramadanDay(t, dayShift) !== null) return i;
  }
  return null;
}

// ─── Ayarlar ───────────────────────────────────────────────────────
export const RAMADAN_KEY = 'yemekgym_ramadan';
export const RAMADAN_EVENT = 'yemekgym-ramadan';

export interface RamadanSettings {
  enabled: boolean;
  plate: number;
  /** Sahur hatırlatması imsaktan kaç dk önce (0: kapalı) */
  sahurLeadMin: number;
  /** Diyanet takvimiyle fark (gün): −1, 0, +1 */
  dayShift: number;
}

export const DEFAULT_RAMADAN: RamadanSettings = { enabled: false, plate: 34, sahurLeadMin: 45, dayShift: 0 };

export function getRamadanSettings(): RamadanSettings {
  try {
    const s = JSON.parse(localStorage.getItem(RAMADAN_KEY) || 'null');
    if (!s || typeof s !== 'object') return { ...DEFAULT_RAMADAN };
    return {
      enabled: !!s.enabled,
      plate: Number(s.plate) >= 1 && Number(s.plate) <= 81 ? Number(s.plate) : 34,
      sahurLeadMin: [0, 30, 45, 60, 90].includes(Number(s.sahurLeadMin)) ? Number(s.sahurLeadMin) : 45,
      dayShift: [-1, 0, 1].includes(Number(s.dayShift)) ? Number(s.dayShift) : 0,
    };
  } catch {
    return { ...DEFAULT_RAMADAN };
  }
}

export function saveRamadanSettings(s: RamadanSettings) {
  localStorage.setItem(RAMADAN_KEY, JSON.stringify(s));
  window.dispatchEvent(new Event(RAMADAN_EVENT));
}

/**
 * Verilen an oruç saatine (imsak–iftar) denk geliyor mu? Mod kapalıysa ya da gün Ramazan değilse false.
 * Hatırlatmaları susturmak için kullanılır.
 */
export function isFastingAt(at: Date, s: RamadanSettings = getRamadanSettings()): boolean {
  if (!s.enabled || ramadanDay(at, s.dayShift) === null) return false;
  const t = dayTimes(ymd(at), cityByPlate(s.plate));
  const min = at.getHours() * 60 + at.getMinutes();
  return min >= t.imsakMin && min < t.iftarMin;
}

/** Ramazan günlerinde iftar–sahur arası su hatırlatma saatleri (dakika): iftardan 1 ve 2,5 saat sonra, sahurda. */
export function nightWaterMinutes(t: DayTimes): number[] {
  const list = [t.iftarMin + 60, t.iftarMin + 150].filter((m) => m < 24 * 60 - 15);
  return list;
}

/** Kalori hedefini sahur/iftar arasında böl (sahur %40, iftar ve sonrası %60). */
export function splitCalories(goal: number): { sahur: number; iftar: number } {
  const sahur = Math.round((goal * 0.4) / 10) * 10;
  return { sahur, iftar: Math.max(0, Math.round(goal / 10) * 10 - sahur) };
}

// ─── Bildirim planı ─────────────────────────────────────────────────
// Su hatırlatmaları: 2500–2599 (7 günlük pencere). Sahur/iftar: 2600–2699 (Ramazan'ın kalan tüm günleri).
// Diğer bildirimlerle çakışmaz (2401 son kullanma, 2402 pişirme, 3001 haftalık).
export const ID_RAMADAN_BASE = 2500;
export const ID_RAMADAN_FAST_BASE = 2600;
export const ID_RAMADAN_END = 2700;
export const PLAN_DAYS = 7;
/** Sahur/iftar bildirimleri Ramazan'a bu kadar gün kala bütün ay için önceden kurulur. */
export const FAST_PLAN_LEAD_DAYS = 40;

export interface PlannedNote { id: number; at: Date; kind: 'sahur' | 'iftar' | 'water'; title: string; body: string }

/** Su hatırlatmalarını devralma penceresi: önümüzdeki PLAN_DAYS gün içinde Ramazan günü var. */
export function ramadanWindowActive(now: Date, s: RamadanSettings): boolean {
  if (!s.enabled) return false;
  const until = daysUntilRamadan(now, s.dayShift);
  return until !== null && until < PLAN_DAYS;
}

/** Sahur/iftar planı aktif mi: mod açık ve Ramazan'a FAST_PLAN_LEAD_DAYS günden az var (ya da içindeyiz). */
export function ramadanFastPlanActive(now: Date, s: RamadanSettings): boolean {
  if (!s.enabled) return false;
  const until = daysUntilRamadan(now, s.dayShift);
  return until !== null && until <= FAST_PLAN_LEAD_DAYS;
}

/**
 * Tek seferlik bildirim planı.
 * - Sahur ve iftar: Ramazan'ın kalan BÜTÜN günleri için (uygulama hiç açılmasa da ilk sahur kaçmasın)
 * - Su: yalnızca önümüzdeki 7 gün; Ramazan günlerinde gece, diğer günlerde normal saatlerde
 * Telefon pil tasarrufu bildirimi birkaç dakika geciktirebileceği için metinler vakti açıkça yazar.
 */
export function ramadanPlan(now: Date, s: RamadanSettings, waterOn: boolean, waterHours: number[]): PlannedNote[] {
  const fastOn = ramadanFastPlanActive(now, s);
  const waterWindow = ramadanWindowActive(now, s);
  if (!fastOn && !waterWindow) return [];
  const city = cityByPlate(s.plate);
  const out: PlannedNote[] = [];
  let waterId = ID_RAMADAN_BASE;
  let fastId = ID_RAMADAN_FAST_BASE;
  const at = (day: Date, min: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(min / 60), min % 60, 0, 0);
  const future = (d: Date) => d.getTime() > now.getTime() + 60_000;
  const pushFast = (d: Date, kind: 'sahur' | 'iftar', title: string, body: string) => {
    if (future(d) && fastId < ID_RAMADAN_END) out.push({ id: fastId++, at: d, kind, title, body });
  };
  const pushWater = (d: Date, body: string) => {
    if (future(d) && waterId < ID_RAMADAN_FAST_BASE) out.push({ id: waterId++, at: d, kind: 'water', title: 'Su zamanı 💧', body });
  };
  const horizon = FAST_PLAN_LEAD_DAYS + 31;
  for (let i = 0; i < horizon; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12);
    const rd = ramadanDay(day, s.dayShift);
    const inWaterWindow = waterWindow && i < PLAN_DAYS;
    if (rd !== null) {
      const t = dayTimes(ymd(day), city);
      if (fastOn) {
        if (s.sahurLeadMin > 0) pushFast(at(day, t.imsakMin - s.sahurLeadMin), 'sahur', 'Sahur vakti 🌙', `${city.name} için imsak ${t.imsak}. Sahurda protein ve lifli besin, bol su.`);
        pushFast(at(day, t.iftarMin - 15), 'iftar', 'İftara az kaldı 🌇', `${city.name} için iftar ${t.iftar}. Su ve hafif bir başlangıçla aç; yavaş ye.`);
      }
      if (inWaterWindow && waterOn) for (const m of nightWaterMinutes(t)) pushWater(at(day, m), 'İftarla sahur arasında suyu parça parça iç; bir bardak şimdi iyi gelir.');
    } else {
      if (inWaterWindow && waterOn) for (const h of waterHours) pushWater(at(day, h * 60), 'Bir bardak su molası. İçince bana da yaz.');
      // Ramazan bittiyse (ve içindeydik) ilerisi gereksiz
      if (i > 0 && ramadanDay(new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1, 12), s.dayShift) !== null) break;
    }
  }
  return out;
}
