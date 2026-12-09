// Dil ve ülke. Kullanıcı Profil'den ülkesini seçer: Türkiye → Türkçe, diğerleri → İngilizce.
// Seçilmemişse Türkiye: mevcut kullanıcılar için hiçbir şey değişmez.
// Ülke yalnızca bu cihazda tutulur (bulut yedeğine girmez).
//
// Çeviri iki yoldan yapılır:
//  1) Ekrandaki metinler: İngilizce modda domTranslate.ts, DOM'daki metin düğümlerini yerinde çevirir
//     (bileşenlere dokunmadan). Türkçe modda hiç yüklenmez.
//  2) Ekrana hiç yazılmayan metinler (bildirim, sesli koç, paylaşım, widget): t() ile açıkça çevrilir.
// Sözlük Türkçe metni anahtar olarak kullanır; çevirisi olmayan metin Türkçe kalır.

export const COUNTRY_KEY = 'yemekgym_country';
/** Dil değişti: bildirimler açılışta yeniden kurulmalı (reminders.ts) */
export const RESCHEDULE_KEY = 'yemekgym_resched_lang';

export interface Country { code: string; name: string; nameEn: string }

// Sık kullanılanlar başta; liste kısa tutuldu, "Diğer" her yeri kapsar
export const COUNTRIES: Country[] = [
  { code: 'TR', name: 'Türkiye', nameEn: 'Türkiye' },
  { code: 'DE', name: 'Almanya', nameEn: 'Germany' },
  { code: 'NL', name: 'Hollanda', nameEn: 'Netherlands' },
  { code: 'GB', name: 'Birleşik Krallık', nameEn: 'United Kingdom' },
  { code: 'US', name: 'ABD', nameEn: 'United States' },
  { code: 'FR', name: 'Fransa', nameEn: 'France' },
  { code: 'AT', name: 'Avusturya', nameEn: 'Austria' },
  { code: 'BE', name: 'Belçika', nameEn: 'Belgium' },
  { code: 'CH', name: 'İsviçre', nameEn: 'Switzerland' },
  { code: 'SE', name: 'İsveç', nameEn: 'Sweden' },
  { code: 'AZ', name: 'Azerbaycan', nameEn: 'Azerbaijan' },
  { code: 'CY', name: 'Kıbrıs', nameEn: 'Cyprus' },
  { code: 'AE', name: 'Birleşik Arap Emirlikleri', nameEn: 'United Arab Emirates' },
  { code: 'CA', name: 'Kanada', nameEn: 'Canada' },
  { code: 'AU', name: 'Avustralya', nameEn: 'Australia' },
  { code: 'OTHER', name: 'Diğer', nameEn: 'Other' },
];

export type Lang = 'tr' | 'en';

function readCountry(): string {
  try {
    const c = localStorage.getItem(COUNTRY_KEY);
    return c && COUNTRIES.some((x) => x.code === c) ? c : 'TR';
  } catch {
    return 'TR';
  }
}

/** Uygulama açılışında sabitlenir; ülke değişince sayfa yeniden yüklenir. */
export const COUNTRY = readCountry();
export const LANG: Lang = COUNTRY === 'TR' ? 'tr' : 'en';
export const isTurkey = () => COUNTRY === 'TR';
/** Tarih/sayı biçimi: tr-TR, ABD için en-US, diğerleri gün-ay sırasıyla en-GB */
export const LOCALE = LANG === 'tr' ? 'tr-TR' : COUNTRY === 'US' ? 'en-US' : 'en-GB';
/** Ses tanıma ve okuma dili */
export const SPEECH_LANG = LANG === 'tr' ? 'tr-TR' : COUNTRY === 'US' ? 'en-US' : 'en-GB';

const EMPTY: Record<string, string> = {};
let dict: Record<string, string> = EMPTY;
let patterns: [RegExp, string][] = [];

/** İngilizce sözlüğü yükler (yalnızca İngilizce modda, açılışta bir kez). */
export async function loadLanguage(): Promise<void> {
  if (LANG !== 'en') return;
  const m = await import('./en');
  installDictionary(m.EN, m.EN_PATTERNS);
  document.documentElement.lang = 'en';
}

/** Sözlüğü yerleştirir (testler de doğrudan çağırır). */
export function installDictionary(d: Record<string, string>, p: [string, string][]) {
  dict = d;
  patterns = p.map(([re, out]) => [new RegExp(`^${re}$`, 'u'), out]);
}

export const dictionary = () => dict;
export const patternList = () => patterns;

/** Türkçe metnin bu dildeki karşılığı ({ad} yer tutucuları params ile doldurulur). */
export function t(tr: string, params?: Record<string, string | number>): string {
  let s = LANG === 'en' || dict !== EMPTY ? translateString(tr) ?? tr : tr;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Yüzde: Türkçede %50, İngilizcede 50% */
export const pct = (n: number | string) => (LANG === 'tr' ? `%${n}` : `${n}%`);

/** Kalıbın içine giren parça: kendisi ya da virgüllü listeyse öğeleri çevrilir */
const part = (s: string) => translateString(s) ?? s.split(', ').map((x) => dict[x] ?? x).join(', ');

/** Sözlükte birebir ya da kalıpla bulunan çeviri; yoksa null. Baştaki/sondaki boşluk korunur. */
export function translateString(src: string): string | null {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(src)!;
  const core = m[2].replace(/\s+/g, ' ');
  if (!core) return null;
  const hit = dict[core];
  // Araya bağlantı giren cümlelerde kalan parça yalnızca noktayla başlayabilir: "consent ." olmasın
  if (hit !== undefined) return (/^([.,;:!?]|-[a-z])/.test(hit) && !/^[.,;:!?]/.test(core) ? '' : m[1]) + hit + m[3];
  for (const [re, out] of patterns) {
    const r = re.exec(core);
    if (r) return m[1] + out.replace(/\$(\d)/g, (_, i) => part(r[Number(i)] ?? '')) + m[3];
  }
  // "Göğüs, Sırt (kanat), Ön bacak" gibi listeler: yalnızca bütün parçalar sözlükteyse
  if (core.includes(', ')) {
    const list = core.split(', ').map((x) => dict[x]);
    if (list.every((x) => x !== undefined)) return m[1] + list.join(', ') + m[3];
  }
  return null;
}

/** Ülkeyi değiştir: dile bağlı önbellekler temizlenir ve uygulama yeniden yüklenir. */
export function setCountry(code: string) {
  if (!COUNTRIES.some((c) => c.code === code) || code === COUNTRY) return;
  const langChanges = (code === 'TR') !== (COUNTRY === 'TR');
  localStorage.setItem(COUNTRY_KEY, code);
  if (langChanges) {
    // Yapay zekâ metinleri eski dilde kalmasın
    ['vitacore_trend_analysis', 'vitacore_weekly_report', 'vitacore_ai_health_report', 'yemekgym_list_analysis', 'yemekgym_list_menu', 'yemekgym_parse_cache']
      .forEach((k) => localStorage.removeItem(k));
    // Bildirimler yeni dilde yeniden kurulsun
    localStorage.setItem(RESCHEDULE_KEY, '1');
  }
  location.reload();
}
