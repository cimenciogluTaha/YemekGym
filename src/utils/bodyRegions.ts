// 3D kas haritası: bölgeler, egzersiz → bölge eşlemesi ve zamanla azalan yorgunluk.
// Saf fonksiyonlar (tests/bodyRegions.test.ts). Görsel taraf: components/Body3D.tsx.

export type RegionId =
  | 'trapez' | 'omuz' | 'gogus' | 'biceps' | 'triceps' | 'onkol'
  | 'karin' | 'yan_karin' | 'sirt_ust' | 'bel'
  | 'kalca' | 'on_bacak' | 'arka_bacak' | 'baldir';

/** Antrenman listesindeki filtre kimlikleri (MainLayout). */
export type FilterGroup = 'gogus' | 'sirt' | 'bacak' | 'omuz' | 'karin';

export interface RegionDef { id: RegionId; label: string; group: FilterGroup; side: 'front' | 'back' | 'both' }

export const REGIONS: RegionDef[] = [
  { id: 'trapez', label: 'Trapez', group: 'sirt', side: 'back' },
  { id: 'omuz', label: 'Omuz', group: 'omuz', side: 'both' },
  { id: 'gogus', label: 'Göğüs', group: 'gogus', side: 'front' },
  { id: 'biceps', label: 'Biceps', group: 'omuz', side: 'front' },
  { id: 'triceps', label: 'Triceps', group: 'omuz', side: 'back' },
  { id: 'onkol', label: 'Ön kol', group: 'omuz', side: 'both' },
  { id: 'karin', label: 'Karın', group: 'karin', side: 'front' },
  { id: 'yan_karin', label: 'Yan karın', group: 'karin', side: 'both' },
  { id: 'sirt_ust', label: 'Sırt (kanat)', group: 'sirt', side: 'back' },
  { id: 'bel', label: 'Bel', group: 'sirt', side: 'back' },
  { id: 'kalca', label: 'Kalça', group: 'bacak', side: 'back' },
  { id: 'on_bacak', label: 'Ön bacak', group: 'bacak', side: 'front' },
  { id: 'arka_bacak', label: 'Arka bacak', group: 'bacak', side: 'back' },
  { id: 'baldir', label: 'Baldır', group: 'bacak', side: 'back' },
];
export const REGION_BY_ID = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<RegionId, RegionDef>;
export const isRegionId = (x: unknown): x is RegionId => typeof x === 'string' && Object.hasOwn(REGION_BY_ID, x);

// ─── Egzersiz adı → çalışan bölgeler (ana + yardımcı) ──────────────
const EXERCISE_RULES: [RegExp, RegionId[]][] = [
  [/bench|göğüs pres|gogus pres|şınav|sinav|push.?up|dips|fly|pec/i, ['gogus', 'triceps', 'omuz']],
  [/overhead|omuz pres|military|shoulder|lateral|yan açış|arnold/i, ['omuz', 'triceps', 'trapez']],
  [/deadlift|ölü/i, ['arka_bacak', 'kalca', 'bel', 'sirt_ust', 'trapez', 'onkol']],
  [/squat|çömel|leg press|lunge|hamle/i, ['on_bacak', 'kalca', 'arka_bacak']],
  [/hip thrust|glute|köprü|kopru/i, ['kalca', 'arka_bacak']],
  [/leg curl|romanian|rdl/i, ['arka_bacak', 'kalca']],
  [/leg extension/i, ['on_bacak']],
  [/calf|baldır|baldir/i, ['baldir']],
  [/row|kürek|kurek|lat|pulldown|barfiks|pull.?up|chin/i, ['sirt_ust', 'biceps', 'onkol']],
  [/shrug/i, ['trapez']],
  [/curl/i, ['biceps', 'onkol']],
  [/tricep|pushdown|skull|french/i, ['triceps']],
  [/plank|crunch|mekik|sit.?up|leg raise|ab /i, ['karin', 'yan_karin']],
  [/russian|oblique|woodchop|side plank/i, ['yan_karin', 'karin']],
  [/hyperextension|back extension|superman/i, ['bel', 'kalca']],
];

export function regionsForExercise(name: string): RegionId[] {
  const out = new Set<RegionId>();
  for (const [re, ids] of EXERCISE_RULES) if (re.test(name)) ids.forEach((i) => out.add(i));
  return [...out];
}

// ─── Yorgunluk: son çalışma zamanından toparlanma ─────────────────
export type Fatigue = 'fatigued' | 'recovering' | 'ready';
const H = 3_600_000;
export const FATIGUED_H = 24;
export const RECOVERY_H = 72;

export function fatigueOf(lastWorked: number | undefined, now = Date.now()): Fatigue {
  if (!lastWorked || !(lastWorked <= now + H)) return 'ready';
  const h = (now - lastWorked) / H;
  return h < FATIGUED_H ? 'fatigued' : h < RECOVERY_H ? 'recovering' : 'ready';
}

/** Toparlanmaya kalan saat (hazırsa 0). */
export const hoursToReady = (lastWorked: number | undefined, now = Date.now()) =>
  !lastWorked ? 0 : Math.max(0, Math.ceil(RECOVERY_H - (now - lastWorked) / H));

export const LOAD_KEY = 'yemekgym_muscle_load';
export type LoadMap = Partial<Record<RegionId, number>>;

/** Elle işaretlenen çalışmalar + son 3 günün güç kayıtları (en yeni zaman kazanır). */
export function mergeLoad(manual: LoadMap, lifts: { exercise: string; date: string }[], now = Date.now()): LoadMap {
  const out: LoadMap = {};
  for (const [k, v] of Object.entries(manual)) if (isRegionId(k) && Number.isFinite(v) && (v as number) <= now + H) out[k] = v as number;
  for (const l of lifts) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.date || '')) continue;
    const [y, m, d] = l.date.split('-').map(Number);
    const t = new Date(y, m - 1, d, 18).getTime(); // saat bilinmiyor: akşam varsayılır
    if (now - t > RECOVERY_H * H || t > now + H) continue;
    for (const r of regionsForExercise(l.exercise)) if (!out[r] || out[r]! < t) out[r] = Math.min(t, now);
  }
  return out;
}

export function readLoad(): LoadMap {
  try {
    const v = JSON.parse(localStorage.getItem(LOAD_KEY) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

export function markWorked(ids: RegionId[], now = Date.now()): LoadMap {
  const next = { ...readLoad() };
  for (const id of ids) if (isRegionId(id)) next[id] = now;
  localStorage.setItem(LOAD_KEY, JSON.stringify(next));
  return next;
}

export function clearWorked(ids: RegionId[]): LoadMap {
  const next = { ...readLoad() };
  for (const id of ids) delete next[id];
  localStorage.setItem(LOAD_KEY, JSON.stringify(next));
  return next;
}
