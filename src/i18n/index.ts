// Dil: yalnızca Türkçe ve İngilizce. Profil'den ya da giriş ekranından seçilir; seçilmemişse Türkçe.
// Seçim yalnızca bu cihazda tutulur (bulut yedeğine girmez).
//
// Çeviri iki yoldan yapılır:
//  1) Ekrandaki metinler: İngilizce modda domTranslate.ts, DOM'daki metin düğümlerini yerinde çevirir
//     (bileşenlere dokunmadan). Türkçe modda hiç yüklenmez.
//  2) Ekrana hiç yazılmayan metinler (bildirim, sesli koç, paylaşım, widget): t() ile açıkça çevrilir.
// Sözlük Türkçe metni anahtar olarak kullanır; çevirisi olmayan metin Türkçe kalır.

/** Eskiden ülke kodu tutuyordu: 'TR' Türkçe, başka her kayıtlı değer İngilizce */
export const LANG_KEY = 'yemekgym_country';
/** Dil değişti: bildirimler açılışta yeniden kurulmalı (reminders.ts) */
export const RESCHEDULE_KEY = 'yemekgym_resched_lang';

export type Lang = 'tr' | 'en';

function readLang(): Lang {
  try {
    return (localStorage.getItem(LANG_KEY) ?? 'TR') === 'TR' ? 'tr' : 'en';
  } catch {
    return 'tr';
  }
}

/** Uygulama açılışında sabitlenir; dil değişince sayfa yeniden yüklenir. */
export const LANG: Lang = readLang();
/** Tarih/sayı biçimi ve ses dili. İngilizcede telefon ABD İngilizcesiyse en-US, değilse gün-ay sırasıyla en-GB */
export const LOCALE = LANG === 'tr' ? 'tr-TR' : globalThis.navigator?.language === 'en-US' ? 'en-US' : 'en-GB';
/** Ses tanıma ve okuma dili */
export const SPEECH_LANG = LOCALE;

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
const part = (s: string): string => translateString(s) ?? s.split(', ').map((x) => x.split(' + ').map((y) => (s === y ? null : translateString(y)) ?? y).join(' + ')).join(', ');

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
  // Başında simge olan bildirimler: "🎙️ Mikrofon izni verilmedi…"
  const icon = /^(\p{Extended_Pictographic}\uFE0F? )(.+)$/u.exec(core);
  if (icon) { const rest = translateString(icon[2]); if (rest) return m[1] + icon[1] + rest + m[3]; }
  // Adın yanında ayrıntı: "Göğüs Antrenmanı (Göğüs, Omuz)", "Omuz (4 set)"; yalnızca iki parça da biliniyorsa
  for (const re of [/^(.+) \(([^()]+)\)$/, /^([^()]+(?:\([^()]+\)[^()]+)?) \((.+)\)$/]) {
    const d = re.exec(core);
    if (!d) continue;
    const name = translateString(d[1]);
    const inner = /^\d+ (g|ml)$/.test(d[2]) ? d[2] : /^\d+ set$/.test(d[2]) ? d[2].replace('set', d[2] === '1 set' ? 'set' : 'sets') : name && translateString(d[2]);
    if (name && inner) return `${m[1]}${name} (${inner})${m[3]}`;
  }
  // Hareket adı ve set sayısı tek metinde: "Squat (Vücut ağırlığı) 3x15"
  const sets = /^(.+) (\d+x\d+(?:-\d+)?)$/.exec(core);
  const move = sets && translateString(sets[1]);
  if (sets && move) return `${m[1]}${move} ${sets[2]}${m[3]}`;
  // "Göğüs, Sırt (kanat), Ön bacak" gibi listeler: yalnızca bütün parçalar sözlükteyse
  if (core.includes(', ')) {
    const list = core.split(', ').map((x) => dict[x]);
    if (list.every((x) => x !== undefined)) return m[1] + list.join(', ') + m[3];
  }
  return null;
}

/** Dili değiştir: dile bağlı önbellekler temizlenir ve uygulama yeniden yüklenir. */
export function setLang(lang: Lang) {
  if (lang === LANG) return;
  localStorage.setItem(LANG_KEY, lang.toUpperCase());
  // Yapay zekâ metinleri eski dilde kalmasın
  ['vitacore_trend_analysis', 'vitacore_weekly_report', 'vitacore_ai_health_report', 'yemekgym_list_analysis', 'yemekgym_list_menu', 'yemekgym_parse_cache']
    .forEach((k) => localStorage.removeItem(k));
  // Bildirimler yeni dilde yeniden kurulsun
  localStorage.setItem(RESCHEDULE_KEY, '1');
  location.reload();
}
