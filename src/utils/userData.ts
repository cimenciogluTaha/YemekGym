// Kullanıcıya özel kalıcı veriler: koç hafızası ve haftalık program.
// Kullanıcının kendi users/{uid} belgesinde alan olarak saklanır (Firestore kuralı: yalnızca sahibi okur/yazar).
// Çevrimdışı/ilk açılış için localStorage'da da tutulur.
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

export interface MemoryItem {
  text: string;
  createdAt: string;
}

export const MEMORY_KEY = 'vitacore_coach_memory';
export const PLAN_KEY = 'vitacore_weekly_plan';
const MAX_MEMORY = 30;

interface Stored<T> { uid: string | null; value: T }

function readLocal<T>(key: string): T | null {
  try {
    const s = JSON.parse(localStorage.getItem(key) || 'null') as Stored<T> | null;
    // Başka bir hesaba ait veriyi gösterme
    return s && s.uid === (auth.currentUser?.uid ?? null) ? s.value : null;
  } catch {
    return null;
  }
}

function writeLocal<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify({ uid: auth.currentUser?.uid ?? null, value }));
}

async function saveField(field: string, value: unknown) {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await setDoc(
      doc(db, 'users', user.uid),
      { uid: user.uid, email: user.email || '', [field]: value, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch (e) {
    console.warn(`[userData] ${field} buluta kaydedilemedi:`, (e as any)?.message);
  }
}

async function loadField<T>(field: string): Promise<T | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    return (snap.exists() ? (snap.data()[field] as T) : null) ?? null;
  } catch {
    return null;
  }
}

// ─── Koç hafızası ─────────────────────────────────────────────────
export function getMemoryLocal(): MemoryItem[] {
  return readLocal<MemoryItem[]>(MEMORY_KEY) ?? [];
}

/** Buluttan çeker (başka cihazda eklenenler dahil) ve yerel kopyayı günceller. */
export async function syncMemory(): Promise<MemoryItem[]> {
  const remote = await loadField<MemoryItem[]>('coachMemory');
  if (Array.isArray(remote)) {
    writeLocal(MEMORY_KEY, remote);
    return remote;
  }
  return getMemoryLocal();
}

const norm = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N} ]/gu, '').trim();

export async function addMemories(texts: string[]): Promise<MemoryItem[]> {
  const current = getMemoryLocal();
  const seen = new Set(current.map((m) => norm(m.text)));
  const fresh = texts
    .map((t) => t.trim())
    .filter((t) => t && !seen.has(norm(t)))
    .map((text) => ({ text: text.slice(0, 200), createdAt: new Date().toISOString() }));
  if (!fresh.length) return current;
  const next = [...current, ...fresh].slice(-MAX_MEMORY);
  writeLocal(MEMORY_KEY, next);
  await saveField('coachMemory', next);
  return next;
}

export async function removeMemory(index: number): Promise<MemoryItem[]> {
  const next = getMemoryLocal().filter((_, i) => i !== index);
  writeLocal(MEMORY_KEY, next);
  await saveField('coachMemory', next);
  return next;
}

// ─── Haftalık program ─────────────────────────────────────────────
export interface PlanMeal { type: string; name: string; calories: number; protein: number; carbs: number; fat: number }
export interface PlanDay {
  day: string;
  focus: string;
  meals: PlanMeal[];
  workout: { title: string; durationMin: number; exercises: string[] };
  tip: string;
}
export interface WeeklyPlan {
  summary: string;
  dailyCalories: number;
  protein: number;
  carbs: number;
  fat: number;
  days: PlanDay[];
  shoppingList: string[];
}
export interface SavedPlan {
  plan: WeeklyPlan;
  createdAt: string;
  isAI: boolean;
  /** Metinlerin dili (eski kayıtlarda yok) */
  lang?: 'tr' | 'en';
  settings: Record<string, unknown>;
  /** Tartıya göre ayarlanan günlük kalori (yoksa programın kendi değeri geçerli) */
  calories?: number;
  /** Bugünkü kalori hedefinin başladığı an (ISO): tartılar buradan itibaren değerlendirilir */
  since?: string;
  /** Tamamlanan antrenman günleri (gün adı) */
  done?: string[];
}

/** Program kaydedilince yayılır (Özet kartı yenilensin) */
export const PLAN_EVENT = 'yemekgym:plan';

export function getPlanLocal(): SavedPlan | null {
  return readLocal<SavedPlan>(PLAN_KEY);
}

export async function syncPlan(): Promise<SavedPlan | null> {
  const remote = await loadField<SavedPlan>('weeklyPlan');
  if (remote && remote.plan) {
    writeLocal(PLAN_KEY, remote);
    return remote;
  }
  return getPlanLocal();
}

export async function savePlan(saved: SavedPlan) {
  writeLocal(PLAN_KEY, saved);
  window.dispatchEvent(new Event(PLAN_EVENT));
  await saveField('weeklyPlan', saved);
}
