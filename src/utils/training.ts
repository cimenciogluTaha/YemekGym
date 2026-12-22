// Antrenman seansı ↔ güç kaydı ↔ kas haritası bağlantısı; haftalık hacim; haritadan antrenman oluşturma.
// Arayüzden bağımsız, test edilebilir.
import { estimate1RM, suggestNextSet, trainingBlock, deloadTarget, type BlockState } from './progress';
import { REGIONS, regionsForExercise, fatigueScore, type RegionId, type LoadMap } from './bodyRegions';
import { EXERCISES, equipmentAllows, type Equipment, type ExerciseDef } from '../data/exercises';
import type { Workout } from '../types';
import { t } from '../i18n';

export const STRENGTH_KEY = 'vitacore_strength_log';
export const SET_LOG_KEY = 'yemekgym_set_log';
const MAX_LIFTS = 300;
const MAX_SETS = 800; // ~60 günlük; bulut yedeği sınırının (800 KB) çok altında
const DAY = 86_400_000;

export interface Lift { id: string; exercise: string; kg: number; reps: number; date: string }
/** Seansta yapılan tek set (vücut ağırlığıyla yapılanlarda kg = 0). t: zaman (ms) */
export interface SetEntry { t: number; exercise: string; kg: number; reps: number }

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
const dayStr = (t: number) => {
  const d = new Date(t), p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

function readArr<T>(key: string, ok: (x: any) => boolean): T[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(v) ? v.filter(ok) : [];
  } catch { return []; }
}
export const readLifts = () => readArr<Lift>(STRENGTH_KEY, (l) => l && typeof l.exercise === 'string' && l.kg > 0 && l.reps > 0);
export const readSetLog = () => readArr<SetEntry>(SET_LOG_KEY, (s) => s && typeof s.exercise === 'string' && Number.isFinite(s.t) && s.reps > 0);

/** "3x12", "4 x 8-10", "3 Set x 12 Tekrar", "3x40 sn" → set sayısı, tekrar (aralıkta üst değer) ve süreli mi */
export function parseSetsReps(s: string): { sets: number; reps: number | null; timed: boolean } {
  const txt = (s || '').toLocaleLowerCase('tr-TR');
  const timed = /\b(sn|saniye|secs?|seconds?|s|mins?|minutes?)\b|dk|dakika/.test(txt);
  const m = txt.match(/(\d+)\s*(?:sets?|seri)?\s*[x×*]\s*(\d+)(?:\s*[-–]\s*(\d+))?/);
  if (m) {
    const sets = Math.min(8, Math.max(1, +m[1]));
    return { sets, reps: timed ? null : +(m[3] || m[2]), timed };
  }
  const setOnly = txt.match(/(\d+)\s*(?:sets?|seri)/);
  return { sets: setOnly ? Math.min(8, Math.max(1, +setOnly[1])) : 3, reps: null, timed };
}

/** Bir hareketin geçmiş setleri (en yeniden eskiye); öneri için seans başına en iyi set */
export function lastSetsFor(exercise: string, lifts: Lift[]): { kg: number; reps: number }[] {
  const k = norm(exercise);
  return lifts.filter((l) => norm(l.exercise) === k).sort((a, b) => b.date.localeCompare(a.date) || +b.id - +a.id);
}

/** Set satırını önceden doldurur: kademeli yüklenme önerisi, yoksa son set, yoksa hareketin hedef tekrarı */
export function prefillSet(exercise: string, lifts: Lift[], targetReps: number | null, deload = false): { kg: number | null; reps: number | null; note: string | null } {
  const sets = lastSetsFor(exercise, lifts);
  if (deload && sets.length) {
    const d = deloadTarget(sets[0].kg, sets[0].reps, 1);
    return { kg: d.kg, reps: d.reps, note: `Deload haftası: geçen sefer ${sets[0].kg} kg × ${sets[0].reps}; bu hafta ${d.kg} kg ile, tükenişe gitmeden.` };
  }
  const next = suggestNextSet(exercise, sets);
  if (next) return { kg: next.kg, reps: next.reps, note: `Geçen sefer ${sets[0].kg} kg × ${sets[0].reps}. ${next.note}` };
  return { kg: null, reps: targetReps, note: null };
}

/** Elle yeniden başlatılan bloğun tarihi (ms) */
export const BLOCK_RESTART_KEY = 'yemekgym_block_restart';

/** Güç kayıtları ve set günlüğündeki antrenman günlerinden şu anki yüklenme bloğu. */
export function currentBlock(now = Date.now(), lifts = readLifts(), log = readSetLog()): BlockState | null {
  const days = [
    ...log.map((s) => s.t),
    ...lifts.map((l) => (/^\d{4}-\d{2}-\d{2}$/.test(l.date) ? new Date(`${l.date}T12:00`).getTime() : NaN)),
  ].filter(Number.isFinite);
  const restart = Number(localStorage.getItem(BLOCK_RESTART_KEY)) || null;
  return trainingBlock(days, now, restart);
}

export interface SessionResult { prs: { exercise: string; kg: number; reps: number }[]; regions: RegionId[]; lifts: Lift[]; setLog: SetEntry[] }

/**
 * Seansı kaydeder: ağırlıklı setler güç kaydına (her hareketin en iyi seti), tüm setler set günlüğüne yazılır;
 * çalışılan kaslar döner. Yeni tahmini 1RM rekorları listelenir.
 */
export function recordSession(sets: SetEntry[], prevLifts: Lift[], prevLog: SetEntry[], now = Date.now()): SessionResult {
  const valid = sets.filter((s) => s.reps >= 1 && s.reps <= 100 && s.kg >= 0 && s.kg <= 500 && s.exercise.trim());
  const best = new Map<string, SetEntry>();
  for (const s of valid) {
    if (!(s.kg > 0)) continue;
    const k = norm(s.exercise);
    const b = best.get(k);
    if (!b || estimate1RM(s.kg, s.reps) > estimate1RM(b.kg, b.reps)) best.set(k, s);
  }
  const prs: SessionResult['prs'] = [];
  const added: Lift[] = [];
  let i = 0;
  for (const [k, s] of best) {
    const prevBest = Math.max(0, ...prevLifts.filter((l) => norm(l.exercise) === k).map((l) => estimate1RM(l.kg, l.reps)));
    if (prevBest > 0 && estimate1RM(s.kg, s.reps) > prevBest) prs.push({ exercise: s.exercise, kg: s.kg, reps: s.reps });
    const known = prevLifts.find((l) => norm(l.exercise) === k);
    added.push({ id: `${now + i++}`, exercise: known?.exercise ?? s.exercise.trim(), kg: s.kg, reps: s.reps, date: dayStr(now) });
  }
  const regions = new Set<RegionId>();
  for (const s of valid) regionsFor(s.exercise).forEach((r) => regions.add(r));
  return {
    prs,
    regions: [...regions],
    lifts: [...added, ...prevLifts].slice(0, MAX_LIFTS),
    setLog: [...valid.map((s) => ({ ...s, t: s.t || now })), ...prevLog].filter((s) => now - s.t < 60 * DAY).slice(0, MAX_SETS),
  };
}

/** Kütüphanedeki hareketin bölgeleri, yoksa isimden tahmin */
export function regionsFor(exercise: string): RegionId[] {
  const k = norm(exercise);
  const def = EXERCISES.find((e) => norm(e.name) === k);
  return def ? def.regions : regionsForExercise(exercise);
}

/** Son 7 günde kas başına set sayısı: ana kas 1, yardımcı kaslar 0.5 */
export function weeklySets(log: SetEntry[], now = Date.now()): Partial<Record<RegionId, number>> {
  const out: Partial<Record<RegionId, number>> = {};
  for (const s of log) {
    if (now - s.t > 7 * DAY || s.t > now + DAY) continue;
    regionsFor(s.exercise).forEach((r, i) => { out[r] = (out[r] ?? 0) + (i === 0 ? 1 : 0.5); });
  }
  return out;
}

export type VolumeLevel = 'none' | 'low' | 'ideal' | 'high';
/** Haftalık 10–20 set kas gelişimi için önerilen aralık */
export const volumeLevel = (sets = 0): VolumeLevel => (sets <= 0 ? 'none' : sets < 10 ? 'low' : sets <= 20 ? 'ideal' : 'high');

/** Seçilen bölgeler için ekipmana uygun hareketler (ana hedefi seçili bölge olanlar önce) */
export function exercisesFor(regions: RegionId[], equipment: Equipment): ExerciseDef[] {
  const sel = new Set(regions);
  return EXERCISES
    .filter((e) => equipmentAllows(equipment, e.equipment) && e.regions.some((r) => sel.has(r)))
    .map((e) => ({ e, score: (sel.has(e.regions[0]) ? 10 : 0) + e.regions.filter((r) => sel.has(r)).length + (e.equipment === equipment ? 2 : 0) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.e);
}

/**
 * Haritadan antrenman: seçilen her bölge için 1–2 hareket (toplam 4–6), yorgun kaslara yük bindiren
 * hareketler geri plana atılır. Seçim boşsa en dinlenmiş büyük kaslar seçilir.
 */
export function buildWorkout(selected: RegionId[], load: LoadMap, equipment: Equipment, now = Date.now()): Workout | null {
  let targets = selected;
  if (!targets.length) {
    const big: RegionId[] = ['gogus', 'sirt_ust', 'on_bacak', 'omuz', 'kalca', 'arka_bacak'];
    targets = big.filter((r) => fatigueScore(load[r], now) < 0.3).slice(0, 2);
    if (!targets.length) return null;
  }
  const fatigue = (e: ExerciseDef) => Math.max(...e.regions.slice(1).map((r) => fatigueScore(load[r], now)), 0);
  const per = targets.length >= 4 ? 1 : targets.length === 1 ? 4 : 2;
  const picked: ExerciseDef[] = [];
  for (const r of targets) {
    const opts = exercisesFor([r], equipment).filter((e) => e.regions[0] === r && !picked.includes(e)).sort((a, b) => fatigue(a) - fatigue(b));
    picked.push(...opts.slice(0, per));
  }
  const list = picked.slice(0, 6);
  if (!list.length) return null;
  const labels = targets.map((r) => t(REGIONS.find((x) => x.id === r)!.label));
  const minutes = list.reduce((m, e) => m + parseSetsReps(e.setsReps).sets * 2.5, 5);
  return {
    workoutName: `${labels.join(' + ')} antrenmanı`,
    totalDuration: Math.round(minutes),
    targetRegion: labels.join(', '),
    difficulty: 'Kişisel',
    caloriesBurned: Math.round(minutes * 6),
    exercises: list.map((e) => ({ name: e.name, setsReps: e.setsReps, instructions: e.tip })),
  };
}

/** Haftalık hacmi düşük kalan büyük kaslar için kısa uyarı */
export function volumeHint(weekly: Partial<Record<RegionId, number>>, log: SetEntry[]): string | null {
  if (!log.length) return null;
  const low = REGIONS.filter((r) => ['gogus', 'sirt_ust', 'on_bacak', 'arka_bacak', 'kalca', 'omuz'].includes(r.id) && (weekly[r.id] ?? 0) < 6);
  if (!low.length) return null;
  return `Bu hafta az çalışan: ${low.slice(0, 3).map((r) => `${r.label} (${Math.round(weekly[r.id] ?? 0)} set)`).join(', ')}.`;
}
