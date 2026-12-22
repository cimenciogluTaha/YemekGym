// Vücut ölçüleri (cm). Telefonda ve kişinin kendi bulut yedeğinde durur; sunucuya ya da yapay zekâya gönderilmez.
export const MEASURE_KEY = 'yemekgym_measurements';
export const PARTS = [
  { id: 'bel', name: 'Bel' }, { id: 'kalca', name: 'Kalça' }, { id: 'gogus', name: 'Göğüs' }, { id: 'kol', name: 'Kol' }, { id: 'bacak', name: 'Bacak' },
] as const;
export type Part = (typeof PARTS)[number]['id'];
export type Values = Partial<Record<Part, number>>;
export interface Measure { iso: string; v: Values }
const MAX = 200;

/** Virgüllü ya da noktalı sayı; 10–250 cm dışı null */
export function parseCm(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d+)?$/.test(t)) return null;
  const n = Math.round(Number(t) * 10) / 10;
  return n >= 10 && n <= 250 ? n : null;
}

export function readMeasures(raw = localStorage.getItem(MEASURE_KEY)): Measure[] {
  try {
    const a = JSON.parse(raw || '[]');
    if (!Array.isArray(a)) return [];
    return a.filter((m) => /^\d{4}-\d{2}-\d{2}$/.test(m?.iso) && m.v && typeof m.v === 'object')
      .map((m) => ({ iso: m.iso, v: Object.fromEntries(PARTS.flatMap((p) => (typeof m.v[p.id] === 'number' && m.v[p.id] > 0 ? [[p.id, m.v[p.id]]] : []))) as Values }))
      .filter((m) => Object.keys(m.v).length).sort((x, y) => x.iso.localeCompare(y.iso));
  } catch { return []; }
}

/** Aynı gün ikinci kez girilirse yalnızca girilen bölgeler güncellenir */
export function addMeasure(list: Measure[], iso: string, v: Values): Measure[] {
  const same = list.find((m) => m.iso === iso);
  const next = same ? list.map((m) => (m === same ? { iso, v: { ...m.v, ...v } } : m)) : [...list, { iso, v }];
  return next.sort((a, b) => a.iso.localeCompare(b.iso)).slice(-MAX);
}

/** Bir bölgenin geçmişi ve ilk kayda göre değişimi (tek kayıtla değişim yok) */
export function partSeries(list: Measure[], p: Part) {
  const pts = list.flatMap((m) => (m.v[p] != null ? [{ iso: m.iso, cm: m.v[p]! }] : []));
  return { pts, last: pts.at(-1) ?? null, diff: pts.length > 1 ? Math.round((pts.at(-1)!.cm - pts[0].cm) * 10) / 10 : null };
}
