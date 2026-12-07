// Mikro besinler: lif, şeker, doymuş yağ, sodyum, potasyum, kalsiyum, demir, C ve D vitamini.
// Kaynaklar: USDA kataloğu (lib/nutrition), Open Food Facts (barkod), yapay zekâ fotoğraf analizi (yalnızca lif).
// Bir kayıtta değeri bilinmeyen besin hiç yazılmaz; 0 ile karıştırılmaz.
import type { MicroKey, Micros } from '../../lib/nutrition/catalog';
export type { MicroKey, Micros };

export type Sex = 'Erkek' | 'Kadın' | string;

interface Meta {
  label: string;
  unit: 'g' | 'mg' | 'µg';
  /** 'min': en az bu kadar alınmalı; 'max': bunu aşmamalı */
  kind: 'min' | 'max';
  ref: (sex: Sex, calorieGoal: number) => number;
  note?: string;
}

// Yetişkin günlük referansları: DSÖ ve EFSA/NIH önerileri (yuvarlanmış).
export const MICRO_META: Record<MicroKey, Meta> = {
  fiber: { label: 'Lif', unit: 'g', kind: 'min', ref: () => 25 },
  sugar: { label: 'Şeker', unit: 'g', kind: 'max', ref: () => 50, note: 'Meyve ve sütteki doğal şekerler de dahil' },
  satFat: { label: 'Doymuş yağ', unit: 'g', kind: 'max', ref: (_s, kcal) => Math.round(((kcal || 2000) * 0.1) / 9) },
  sodium: { label: 'Sodyum', unit: 'mg', kind: 'max', ref: () => 2000, note: '2000 mg sodyum ≈ 5 g tuz. Ev yemeklerinde ortalama tuz varsayılır' },
  potassium: { label: 'Potasyum', unit: 'mg', kind: 'min', ref: () => 3500 },
  calcium: { label: 'Kalsiyum', unit: 'mg', kind: 'min', ref: () => 1000 },
  iron: { label: 'Demir', unit: 'mg', kind: 'min', ref: (s) => (s === 'Kadın' ? 18 : 8) },
  vitC: { label: 'C vitamini', unit: 'mg', kind: 'min', ref: (s) => (s === 'Kadın' ? 75 : 90) },
  vitD: { label: 'D vitamini', unit: 'µg', kind: 'min', ref: () => 15, note: 'Asıl kaynağı güneş ışığı; yiyecekle karşılanması zordur' },
};
export const MICRO_KEYS = Object.keys(MICRO_META) as MicroKey[];

const round = (k: MicroKey, v: number) => (MICRO_META[k].unit === 'mg' ? Math.round(v) : Math.round(v * 10) / 10);

/** Dışarıdan gelen (sunucu, eski kayıt, yedek) değeri temizler: yalnızca bilinen anahtarlar, sonlu ve ≥ 0. */
export function cleanMicros(x: unknown): Micros | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const out: Micros = {};
  for (const k of MICRO_KEYS) {
    const v = (x as any)[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e6) out[k] = round(k, v);
  }
  return Object.keys(out).length ? out : undefined;
}

/** 100 g değerlerini porsiyona ölçekler. */
export function scaleMicros(per100: Micros | undefined, grams: number): Micros | undefined {
  if (!per100 || !(grams > 0)) return undefined;
  const out: Micros = {};
  for (const k of MICRO_KEYS) if (per100[k] != null) out[k] = round(k, (per100[k]! * grams) / 100);
  return Object.keys(out).length ? out : undefined;
}

/**
 * Birden çok yiyeceği tek öğüne toplarken: bir besin ancak hepsinde biliniyorsa toplanır
 * (bilinmeyeni 0 saymak düşük gösterir).
 */
export function sumMicrosStrict(list: (Micros | undefined)[]): Micros | undefined {
  if (!list.length || list.some(m => !m)) return undefined;
  const out: Micros = {};
  for (const k of MICRO_KEYS) {
    if (list.every(m => m![k] != null)) out[k] = round(k, list.reduce((a, m) => a + m![k]!, 0));
  }
  return Object.keys(out).length ? out : undefined;
}

/** Open Food Facts nutriments (100 g başına, gram cinsinden) → Micros (100 g başına). */
export function microsFromOFF(n: Record<string, unknown> | undefined): Micros | undefined {
  if (!n) return undefined;
  const g = (key: string) => {
    const v = n[key];
    const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    return Number.isFinite(x) && x >= 0 ? x : undefined;
  };
  const sodiumG = g('sodium_100g') ?? (g('salt_100g') != null ? g('salt_100g')! / 2.5 : undefined);
  const raw: Record<MicroKey, number | undefined> = {
    fiber: g('fiber_100g'),
    sugar: g('sugars_100g'),
    satFat: g('saturated-fat_100g'),
    sodium: sodiumG != null ? sodiumG * 1000 : undefined,
    potassium: g('potassium_100g') != null ? g('potassium_100g')! * 1000 : undefined,
    calcium: g('calcium_100g') != null ? g('calcium_100g')! * 1000 : undefined,
    iron: g('iron_100g') != null ? g('iron_100g')! * 1000 : undefined,
    vitC: g('vitamin-c_100g') != null ? g('vitamin-c_100g')! * 1000 : undefined,
    vitD: g('vitamin-d_100g') != null ? g('vitamin-d_100g')! * 1e6 : undefined,
  };
  return cleanMicros(raw);
}

export interface DayMicros {
  totals: Micros;
  /** Besin başına: o besinin bilindiği kayıtların kalori payı (0–1) */
  coverage: Record<MicroKey, number>;
  /** Herhangi bir mikro besini bilinen kayıtların kalori payı */
  anyCoverage: number;
}

/** Günlük toplam. Değeri bilinmeyen kayıtlar toplama girmez; kapsam ayrıca döner. */
export function dayMicros(logs: { calories: number; micros?: Micros; name?: string }[]): DayMicros {
  const totals: Micros = {};
  const coverage = Object.fromEntries(MICRO_KEYS.map(k => [k, 0])) as Record<MicroKey, number>;
  const kcalAll = logs.reduce((a, l) => a + Math.max(0, l.calories || 0), 0);
  let kcalAny = 0;
  for (const l of logs) {
    const m = cleanMicros(l.micros);
    const w = Math.max(0, l.calories || 0);
    if (m) kcalAny += w;
    for (const k of MICRO_KEYS) {
      if (m?.[k] == null) continue;
      totals[k] = (totals[k] ?? 0) + m[k]!;
      coverage[k] += w;
    }
  }
  for (const k of MICRO_KEYS) {
    if (totals[k] != null) totals[k] = round(k, totals[k]!);
    coverage[k] = kcalAll > 0 ? coverage[k] / kcalAll : 0;
  }
  return { totals, coverage, anyCoverage: kcalAll > 0 ? kcalAny / kcalAll : 0 };
}

// Türk mutfağında kolay bulunan kaynaklar (eksikse) ve azaltılacaklar (sınır aşılırsa).
const TIP_FOODS: Record<MicroKey, string> = {
  fiber: 'mercimek, nohut, bulgur, yulaf, kuru incir',
  potassium: 'kuru kayısı, fasulye, patates, ıspanak, muz',
  calcium: 'yoğurt, ayran, beyaz peynir, lor, tahin',
  iron: 'kırmızı et, mercimek, ıspanak, pekmez (yanında C vitaminiyle emilim artar)',
  vitC: 'kırmızı biber, maydanoz, roka, portakal, kivi',
  vitD: 'hamsi, sardalya, somon, yumurta sarısı; öğlen 15 dk güneş',
  sodium: 'turşu, salamura, hazır çorba, cips ve işlenmiş et',
  sugar: 'şekerli içecek, meyve suyu, şerbetli tatlı',
  satFat: 'tereyağı, kaşar, sucuk/salam, kızartma',
};

export interface MicroTip { key: MicroKey; label: string; pct: number; kind: 'min' | 'max'; text: string }

/**
 * En fazla 3 öneri: en eksik "en az" besinler (< %70) ve aşılan sınırlar. Veri kapsamı düşük (%50 altı)
 * besinler atlanır; eksiklik gerçek olmayabilir.
 */
export function microTips(totals: Micros, coverage: Record<MicroKey, number>, sex: Sex, calorieGoal: number): MicroTip[] {
  const tips: MicroTip[] = [];
  for (const k of MICRO_KEYS) {
    const meta = MICRO_META[k];
    if ((coverage[k] ?? 0) < 0.5 || totals[k] == null) continue;
    const pct = Math.round(((totals[k] as number) / meta.ref(sex, calorieGoal)) * 100);
    if (meta.kind === 'min' && pct < 70) tips.push({ key: k, label: meta.label, pct, kind: 'min', text: `Kaynaklar: ${TIP_FOODS[k]}` });
    if (meta.kind === 'max' && pct > 100) tips.push({ key: k, label: meta.label, pct, kind: 'max', text: `Azalt: ${TIP_FOODS[k]}` });
  }
  // Önce sınır aşımları, sonra en eksik olanlar
  return tips.sort((a, b) => (a.kind === b.kind ? (a.kind === 'max' ? b.pct - a.pct : a.pct - b.pct) : a.kind === 'max' ? -1 : 1)).slice(0, 3);
}
