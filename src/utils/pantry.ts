// Alışveriş → kiler → menü döngüsünün saf (Firebase'siz, test edilebilir) mantığı.
//  • Liste analizi: listedeki gıdaların toplam kalori/makrosu, günlük hedefe göre kaç gün yettiği
//  • Kiler: alınan ürünler, tahmini son kullanma tarihi, kullanıldı / çöpe gitti kaydı ve israf özeti
//  • Fiyatlar (Premium): kullanıcının kendi fişlerinden market bazında fiyat geçmişi, ucuz market, TL başına protein
// Fiyat verisi yalnızca kullanıcının taradığı fişlerden gelir (market sitelerinden veri çekilmez).

import { LANG } from '../i18n';

export const SHOPPING_KEY = 'vitacore_shopping_list';
export const PANTRY_KEY = 'yemekgym_pantry';
export const PRICES_KEY = 'yemekgym_prices';
export const LIST_ANALYSIS_KEY = 'yemekgym_list_analysis';
export const LIST_MENU_KEY = 'yemekgym_list_menu';
export const MAX_PANTRY = 300;
export const MAX_PRICES = 1000;
const DAY = 86_400_000;

export interface ShoppingItem {
  id: string;
  recipeName: string;
  name: string;
  completed: boolean;
}

export interface Macros { calories: number; protein: number; carbs: number; fat: number }

/** Sunucunun liste analizinden dönen gıda satırı */
export interface ListFood extends Macros {
  name: string;
  grams: number;
  key?: string;
  source?: string;
}

export interface PantryItem extends Macros {
  id: string;
  name: string;
  key?: string;
  grams: number;
  addedAt: number;
  expiresAt: number;
  /** Kullanıldı / çöpe gitti zamanı; null: kilerde duruyor */
  closedAt?: number;
  wasted?: boolean;
  /** Fişten geldiyse ödenen tutar (TL) */
  price?: number;
  store?: string;
}

export interface PriceEntry {
  /** Eşleştirme anahtarı: katalog anahtarı ya da sadeleştirilmiş ad */
  match: string;
  name: string;
  store: string;
  price: number;
  grams: number;
  /** 100 g başına protein / kalori (katalogdan; bilinmiyorsa yok) */
  p100?: number;
  kcal100?: number;
  date: number;
}

// ─── Ad sadeleştirme ──────────────────────────────────────────────
const lower = (s: string) => s.toLocaleLowerCase('tr-TR');
const UNIT_WORDS = /(?<![\p{L}\p{N}])(\d+([.,]\d+)?|kg|g|gr|gram|lt|l|ml|cl|adet|tane|paket|kutu|şişe|demet|li|lı|lu|lü|x|pack|packs|bottle|bottles|pcs)(?![\p{L}\p{N}])/gu;

/** "1 kg Tavuk Göğsü" → "tavuk göğsü": miktar ve birimsiz, küçük harf */
export function simplifyName(name: string): string {
  return lower(name)
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(UNIT_WORDS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const matchKey = (name: string, key?: string) => (key && key.trim()) || simplifyName(name);

/** Market adını tek biçime getirir ("MİGROS TİCARET A.Ş." → "Migros") */
export function normalizeStore(raw: string): string {
  const s = lower(raw || '');
  const known: [RegExp, string][] = [
    [/migros|macrocenter/, 'Migros'], [/a\s?101/, 'A101'], [/şok|sok market/, 'ŞOK'], [/(^|[^\p{L}])bim([^\p{L}]|$)/u, 'BİM'],
    [/carrefour/, 'CarrefourSA'], [/(^|[^\p{L}])file([^\p{L}]|$)/u, 'File'], [/hakmar/, 'Hakmar'], [/metro/, 'Metro'],
    [/tarım kredi/, 'Tarım Kredi'], [/onur market/, 'Onur Market'], [/happy center/, 'Happy Center'],
  ];
  for (const [re, name] of known) if (re.test(s)) return name;
  const t = (raw || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  return t ? t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1).toLocaleLowerCase('tr-TR') : 'Bilinmeyen market';
}

// ─── Liste analizi ───────────────────────────────────────────────
export function sumMacros(items: Macros[]): Macros {
  const t = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const i of items) {
    t.calories += Number(i.calories) || 0;
    t.protein += Number(i.protein) || 0;
    t.carbs += Number(i.carbs) || 0;
    t.fat += Number(i.fat) || 0;
  }
  return { calories: Math.round(t.calories), protein: Math.round(t.protein), carbs: Math.round(t.carbs), fat: Math.round(t.fat) };
}

export interface Coverage {
  total: Macros;
  /** Listenin kalori hedefini kaç gün karşıladığı */
  calorieDays: number;
  /** Protein hedefini kaç gün karşıladığı */
  proteinDays: number;
  /** Hedefe göre en zayıf kalan besin ögesi */
  weakest: 'protein' | 'calories' | null;
}

export function coverage(foods: Macros[], calorieGoal: number, proteinGoal: number): Coverage {
  const total = sumMacros(foods);
  const calorieDays = calorieGoal > 0 ? total.calories / calorieGoal : 0;
  const proteinDays = proteinGoal > 0 ? total.protein / proteinGoal : 0;
  const round1 = (n: number) => Math.round(n * 10) / 10;
  let weakest: Coverage['weakest'] = null;
  if (calorieDays > 0 || proteinDays > 0) weakest = proteinDays < calorieDays * 0.85 ? 'protein' : proteinDays > calorieDays * 1.15 ? 'calories' : null;
  return { total, calorieDays: round1(calorieDays), proteinDays: round1(proteinDays), weakest };
}

/** Kilogram başına protein hedefi verilmediyse: kalori hedefinin %25'i proteinden */
export const defaultProteinGoal = (calorieGoal: number) => Math.round((calorieGoal * 0.25) / 4);

// ─── Kiler: tahmini raf ömrü (gün, buzdolabında) ──────────────────
// Kelime başında eşleşir (Türkçe ekler serbest: "tavuğu", "yumurtası"); sıra önemli, ilk eşleşen kazanır
const atWordStart = (alts: string) => new RegExp(`(^|[^\\p{L}])(${alts})`, 'u');
const SHELF: [RegExp, number][] = [
  [atWordStart('konserve|ton balığı|salça|turşu|zeytin|reçel|pekmez|tahin'), 180],
  [atWordStart('tereyağ|margarin'), 45],
  [atWordStart('balık|somon|levrek|çipura|hamsi|karides|midye'), 2],
  [atWordStart('kıyma|tavuk|tavuğ|hindi|ciğer|köfte'), 2],
  [atWordStart('dana|kuzu|et|biftek|bonfile|antrikot|kuşbaşı'), 3],
  [atWordStart('çilek|ahududu|böğürtlen|marul|roka|maydanoz|dereotu|ıspanak|mantar|tere|semizotu'), 4],
  [atWordStart('ekmek|ekmeğ|lavaş|pide|simit|tortilla'), 4],
  [atWordStart('süt|ayran|kefir'), 6],
  [atWordStart('muz|şeftali|kayısı|erik|üzüm|kiraz|avokado|domates|salatalık|biber|kabak|patlıcan|brokoli|karnabahar'), 6],
  [atWordStart('yoğurt|lor|cottage|labne|krem peynir|ricotta|mozzarella'), 10],
  [atWordStart('sosis|salam|jambon|füme'), 12],
  [atWordStart('beyaz peynir|kaşar|cheddar|gouda|parmesan|tulum|peynir'), 21],
  [atWordStart('yumurta'), 25],
  [atWordStart('elma|armut|portakal|mandalina|limon|greyfurt|nar|havuç|lahana|pancar'), 21],
  [atWordStart('patates|soğan|sarımsak|kereviz'), 30],
  [atWordStart('pirinç|bulgur|makarna|erişte|un|yulaf|mercimek|nohut|fasulye|barbunya|kinoa|şehriye|irmik|şeker|tuz|yağ|zeytinyağ|ayçiçek|ceviz|badem|fındık|fıstık|kuru|baharat|kahve|çay|bal|protein tozu'), 180],
];

// İngilizce ürün adları (uygulama İngilizceyken): tam sözcük, çoğul eki serbest
const enWord = (alts: string) => new RegExp(`\\b(${alts})(s|es)?\\b`);
const SHELF_EN: [RegExp, number][] = [
  [enWord('canned|tinned|tuna|tomato paste|pickle|olive|olive oil|jam|molasses|tahini|honey'), 180],
  [enWord('peanut butter|almond butter'), 180],
  [enWord('butter|margarine'), 45],
  [enWord('fish|salmon|sea bass|cod|trout|mackerel|anchovy|anchovies|shrimp|prawn|mussel'), 2],
  [enWord('mince|minced|ground beef|ground turkey|chicken|turkey|liver|meatball'), 2],
  [enWord('beef|lamb|pork|steak|meat'), 3],
  [enWord('strawberry|strawberries|raspberry|raspberries|blackberry|blackberries|blueberry|blueberries|lettuce|rocket|arugula|parsley|dill|spinach|mushroom'), 4],
  [enWord('bread|flatbread|pita|bagel|tortilla'), 4],
  [enWord('almond milk|oat milk|soy milk|milk|ayran|kefir|cream'), 6],
  [enWord('cream cheese|cottage cheese|yogurt|yoghurt|curd|ricotta|mozzarella'), 10],
  [enWord('banana|peach|apricot|plum|grape|cherry|cherries|avocado|tomato|cucumber|pepper|courgette|zucchini|aubergine|eggplant|broccoli|cauliflower'), 6],
  [enWord('sausage|salami|ham|bacon|smoked'), 12],
  [enWord('cheese|cheddar|gouda|parmesan|feta'), 21],
  [enWord('egg'), 25],
  [enWord('apple|pear|orange|tangerine|mandarin|lemon|grapefruit|pomegranate|carrot|cabbage|beetroot|beet'), 21],
  [enWord('potato|onion|garlic|celeriac'), 30],
  [enWord('rice|bulgur|pasta|noodle|flour|oat|lentil|chickpea|bean|quinoa|couscous|semolina|sugar|salt|oil|walnut|almond|hazelnut|peanut|cashew|nut|dried|spice|coffee|tea|protein powder|granola|cereal'), 180],
];

export function shelfLifeDays(name: string, en = LANG === 'en'): number {
  if (en) {
    const e = name.toLowerCase();
    for (const [re, days] of SHELF_EN) if (re.test(e)) return days;
  }
  const s = lower(name);
  for (const [re, days] of SHELF) if (re.test(s)) return days;
  return 7;
}

let seq = 0;
const newId = (now: number) => `p${now.toString(36)}${(seq++).toString(36)}`;

/** Listeden alınan ürünleri kilere çevirir: analizdeki makrolar ada göre eşleşirse kullanılır */
export function toPantry(names: string[], analysis: ListFood[], now = Date.now()): PantryItem[] {
  const byName = new Map(analysis.map((f) => [simplifyName(f.name), f]));
  return names.map((name) => {
    const simple = simplifyName(name);
    let f = byName.get(simple);
    if (!f) for (const [k, v] of byName) if (k && simple && (k.includes(simple) || simple.includes(k))) { f = v; break; }
    return {
      id: newId(now), name, key: f?.key, grams: Math.round(f?.grams ?? 0), addedAt: now,
      expiresAt: now + shelfLifeDays(name) * DAY,
      calories: Math.round(f?.calories ?? 0), protein: Math.round(f?.protein ?? 0),
      carbs: Math.round(f?.carbs ?? 0), fat: Math.round(f?.fat ?? 0),
    };
  });
}

/** Ambalaj miktarı: "500 g", "1 kg", "1,5 L", "4 x 125 g" → gram/ml; bilinmiyorsa 0 */
export function parseQuantity(q: unknown): number {
  const s = String(q ?? '').toLocaleLowerCase('tr-TR').replace(',', '.');
  const m = /(?:(\d+)\s*[x×*]\s*)?(\d+(?:\.\d+)?)\s*(kg|gr|g|lt|l|ml|cl)(?![a-zçğıöşü])/.exec(s);
  if (!m) return 0;
  const n = (m[1] ? Number(m[1]) : 1) * Number(m[2]);
  const mult = { kg: 1000, g: 1, gr: 1, l: 1000, lt: 1000, ml: 1, cl: 10 }[m[3] as 'kg'];
  const v = Math.round(n * mult);
  return v > 0 && v < 50_000 ? v : 0;
}

/** Barkodla bulunan paketli ürünü kilere çevirir (100 g değerleri × paket miktarı). */
export function barcodeToPantry(
  p: { name: string; brand?: string; kcal: number; p: number; c: number; f: number; packageGrams?: number },
  now = Date.now(),
): PantryItem {
  const g = p.packageGrams || 0;
  const k = g / 100;
  const name = p.brand && !p.name.toLocaleLowerCase('tr-TR').includes(p.brand.toLocaleLowerCase('tr-TR')) ? `${p.brand} ${p.name}` : p.name;
  return {
    id: newId(now), name: name.slice(0, 80), grams: g, addedAt: now,
    expiresAt: now + shelfLifeDays(p.name) * DAY,
    calories: Math.round(p.kcal * k), protein: Math.round(p.p * k), carbs: Math.round(p.c * k), fat: Math.round(p.f * k),
  };
}

/** Okunan/girilen SKT geçerli mi: geçmişte en fazla 30 gün, ileride en fazla 5 yıl. Geçerliyse gün sonu zamanı. */
export function expiryFromISO(iso: string, now = Date.now()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(y, m - 1, d, 23, 59).getTime();
  if (new Date(t).getDate() !== d) return null; // 31 Şubat gibi
  return t >= now - 30 * DAY && t <= now + 5 * 365 * DAY ? t : null;
}

export function setExpiry(items: PantryItem[], id: string, expiresAt: number): PantryItem[] {
  return items.map((i) => (i.id === id ? { ...i, expiresAt } : i));
}

/**
 * Akşam pişirme hatırlatması: bugün 17:30 (geçtiyse yarın 17:30), o andan itibaren 2 gün içinde
 * bozulacak ve henüz bozulmamış ürünler varsa. Yoksa null.
 */
export function cookReminderPlan(
  items: { name: string; expiresAt: number; closedAt?: number }[],
  now = Date.now(),
): { at: number; names: string[] } | null {
  const at = new Date(now);
  at.setHours(17, 30, 0, 0);
  if (at.getTime() <= now + 5 * 60_000) at.setDate(at.getDate() + 1);
  const t = at.getTime();
  const names = items
    .filter((i) => i.closedAt == null && i.expiresAt > t && i.expiresAt - t <= 2 * DAY)
    .sort((a, b) => a.expiresAt - b.expiresAt)
    .map((i) => i.name);
  return names.length ? { at: t, names } : null;
}

export const openPantry = (items: PantryItem[]) => items.filter((i) => i.closedAt == null);

/** Kilerde süresi `withinDays` gün içinde dolan (ya da dolmuş) ürünler, en yakın önce */
export function expiringSoon(items: PantryItem[], now = Date.now(), withinDays = 2): PantryItem[] {
  return openPantry(items)
    .filter((i) => i.expiresAt - now <= withinDays * DAY)
    .sort((a, b) => a.expiresAt - b.expiresAt);
}

/** Takvim günü farkı: 0 = bugün son gün, negatif = süresi doldu */
export const daysLeft = (i: Pick<PantryItem, 'expiresAt'>, now = Date.now()) =>
  i.expiresAt <= now ? -1 : Math.round((new Date(i.expiresAt).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / DAY);

/** Ürünü kapatır: kullanıldı ya da çöpe gitti */
export function closeItem(items: PantryItem[], id: string, wasted: boolean, now = Date.now()): PantryItem[] {
  return items.map((i) => (i.id === id ? { ...i, closedAt: now, wasted } : i));
}

/** Kileri sınırda tutar: önce en eski kapanmış kayıtlar atılır */
export function capPantry(items: PantryItem[], max = MAX_PANTRY): PantryItem[] {
  if (items.length <= max) return items;
  const open = openPantry(items);
  const closed = items.filter((i) => i.closedAt != null).sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0));
  return [...open.slice(-max), ...closed].slice(0, max);
}

export interface WasteSummary { used: number; wasted: number; wastedCalories: number; wastedMoney: number; rate: number; topWasted: string[] }

/** Son `days` gündeki israf özeti */
export function wasteSummary(items: PantryItem[], now = Date.now(), days = 30): WasteSummary {
  const since = now - days * DAY;
  const closed = items.filter((i) => i.closedAt != null && i.closedAt >= since);
  const wasted = closed.filter((i) => i.wasted);
  const counts = new Map<string, number>();
  for (const w of wasted) {
    const k = simplifyName(w.name);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return {
    used: closed.length - wasted.length,
    wasted: wasted.length,
    wastedCalories: Math.round(wasted.reduce((t, i) => t + (i.calories || 0), 0)),
    wastedMoney: Math.round(wasted.reduce((t, i) => t + (i.price || 0), 0) * 100) / 100,
    rate: closed.length ? Math.round((wasted.length / closed.length) * 100) : 0,
    topWasted: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k),
  };
}

// ─── Fiyatlar (Premium) ───────────────────────────────────────────
/** 1 kg (ya da birim) başına fiyat; gram bilinmiyorsa paket fiyatı */
export const unitPrice = (e: PriceEntry) => (e.grams > 0 ? (e.price / e.grams) * 1000 : e.price);

export function addPrices(log: PriceEntry[], entries: PriceEntry[], max = MAX_PRICES): PriceEntry[] {
  const valid = entries.filter((e) => e.price > 0 && e.price < 100_000 && e.match);
  return [...log, ...valid].sort((a, b) => a.date - b.date).slice(-max);
}

/** Her market için ürünün en son kayıtlı fiyatı */
export function latestByStore(log: PriceEntry[], match: string): Map<string, PriceEntry> {
  const out = new Map<string, PriceEntry>();
  for (const e of log) if (e.match === match) {
    const cur = out.get(e.store);
    if (!cur || e.date >= cur.date) out.set(e.store, e);
  }
  return out;
}

/** Listedeki adı fiyat kaydıyla eşleştirir (tam eşleşme, sonra içerme) */
export function findMatch(log: PriceEntry[], name: string, key?: string): string | null {
  const m = matchKey(name, key);
  if (log.some((e) => e.match === m)) return m;
  const simple = simplifyName(name);
  if (!simple) return null;
  const hit = log.find((e) => {
    const n = simplifyName(e.name);
    return n && (n.includes(simple) || simple.includes(n));
  });
  return hit?.match ?? null;
}

export interface StoreRow { store: string; total: number; covered: number; cheapestCount: number }
export interface ItemBest { name: string; store: string; unitPrice: number; savings: number }
export interface Comparison { stores: StoreRow[]; best: ItemBest[]; unknown: string[]; itemCount: number }

/**
 * Listedeki ürünleri kendi fiyat geçmişine göre marketlerle karşılaştırır.
 * Market toplamı yalnızca o markette fiyatı bilinen ürünleri kapsar (covered).
 */
export function compareStores(log: PriceEntry[], items: { name: string; key?: string }[]): Comparison {
  const stores = new Map<string, StoreRow>();
  const best: ItemBest[] = [];
  const unknown: string[] = [];
  for (const it of items) {
    const m = findMatch(log, it.name, it.key);
    if (!m) { unknown.push(it.name); continue; }
    const byStore = [...latestByStore(log, m).values()];
    byStore.sort((a, b) => unitPrice(a) - unitPrice(b));
    for (const e of byStore) {
      const row = stores.get(e.store) ?? { store: e.store, total: 0, covered: 0, cheapestCount: 0 };
      row.total += e.price;
      row.covered += 1;
      stores.set(e.store, row);
    }
    const cheapest = byStore[0];
    stores.get(cheapest.store)!.cheapestCount += 1;
    const priciest = byStore[byStore.length - 1];
    best.push({
      name: it.name, store: cheapest.store, unitPrice: Math.round(unitPrice(cheapest) * 100) / 100,
      savings: byStore.length > 1 ? Math.round((unitPrice(priciest) - unitPrice(cheapest)) * 100) / 100 : 0,
    });
  }
  const rows = [...stores.values()]
    .map((r) => ({ ...r, total: Math.round(r.total * 100) / 100 }))
    .sort((a, b) => b.covered - a.covered || a.total - b.total);
  return { stores: rows, best, unknown, itemCount: items.length };
}

export interface ProteinValue { name: string; store: string; proteinPerTL: number; pricePerKg: number }

/** TL başına protein: her ürün için en ucuz son fiyat kullanılır (proteini bilinmeyenler atlanır) */
export function proteinPerTL(log: PriceEntry[], limit = 10): ProteinValue[] {
  const seen = new Map<string, ProteinValue>();
  for (const e of log) {
    if (!(e.p100 && e.p100 >= 3) || !(e.grams > 0)) continue;
    const perKg = unitPrice(e);
    const v = { name: e.name, store: e.store, proteinPerTL: Math.round(((e.p100 * 10) / perKg) * 10) / 10, pricePerKg: Math.round(perKg) };
    const cur = seen.get(e.match);
    if (!cur || v.proteinPerTL > cur.proteinPerTL) seen.set(e.match, v);
  }
  return [...seen.values()].sort((a, b) => b.proteinPerTL - a.proteinPerTL).slice(0, limit);
}

// ─── Depolama ─────────────────────────────────────────────────────
export function readJSON<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
export const writeJSON = (key: string, v: unknown) => localStorage.setItem(key, JSON.stringify(v));

/** Listeye satır ekler (aynı ad zaten alınmamış olarak varsa eklemez) */
export function addToList(list: ShoppingItem[], names: string[], group: string, now = Date.now()): ShoppingItem[] {
  const open = new Set(list.filter((i) => !i.completed).map((i) => simplifyName(i.name)));
  const added: ShoppingItem[] = [];
  names.forEach((raw, i) => {
    const name = raw.replace(/^[•\-*\s]+/, '').trim().slice(0, 120);
    const s = simplifyName(name);
    if (!name || open.has(s)) return;
    open.add(s);
    added.push({ id: `${now}-${i}`, recipeName: group, name, completed: false });
  });
  return [...list, ...added];
}
