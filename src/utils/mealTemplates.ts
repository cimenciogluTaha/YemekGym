// Öğün şablonları: sık yenen bir öğünü (örn. "Kahvaltım") tek dokunuşla tekrar eklemek için.
// Cihazda saklanır ve bulut yedeğine dahildir (cloudBackup.ts).
import type { FoodLogItem } from '../types';
import { cleanMicros } from './micros';

export const TEMPLATES_KEY = 'yemekgym_meal_templates';
export const MAX_TEMPLATES = 12;
const MAX_ITEMS = 20;

export type TemplateItem = Pick<FoodLogItem, 'name' | 'calories' | 'protein' | 'carbs' | 'fat' | 'micros'>;
export interface MealTemplate { id: string; name: string; items: TemplateItem[] }

const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v) * 10) / 10 : 0);

function cleanItem(x: any): TemplateItem | null {
  if (!x || typeof x.name !== 'string' || !x.name.trim()) return null;
  const micros = cleanMicros(x.micros);
  return { name: x.name.trim().slice(0, 80), calories: Math.round(num(x.calories)), protein: num(x.protein), carbs: num(x.carbs), fat: num(x.fat), ...(micros ? { micros } : {}) };
}

export function getTemplates(): MealTemplate[] {
  try {
    const v = JSON.parse(localStorage.getItem(TEMPLATES_KEY) || '[]');
    if (!Array.isArray(v)) return [];
    return v
      .map((t: any) => ({ id: String(t?.id || ''), name: String(t?.name || '').slice(0, 30), items: (Array.isArray(t?.items) ? t.items : []).map(cleanItem).filter(Boolean) as TemplateItem[] }))
      .filter((t) => t.id && t.name && t.items.length)
      .slice(0, MAX_TEMPLATES);
  } catch { return []; }
}

const store = (list: MealTemplate[]) => localStorage.setItem(TEMPLATES_KEY, JSON.stringify(list));

/** Aynı adlı şablon varsa üzerine yazar; yeni şablon en başa eklenir. */
export function saveTemplate(name: string, foods: TemplateItem[]): MealTemplate | null {
  const n = name.trim().replace(/\s+/g, ' ').slice(0, 30);
  const items = foods.map(cleanItem).filter(Boolean).slice(0, MAX_ITEMS) as TemplateItem[];
  if (!n || !items.length) return null;
  const key = n.toLocaleLowerCase('tr-TR');
  const t: MealTemplate = { id: `t_${Date.now().toString(36)}`, name: n, items };
  store([t, ...getTemplates().filter((x) => x.name.toLocaleLowerCase('tr-TR') !== key)].slice(0, MAX_TEMPLATES));
  return t;
}

export function deleteTemplate(id: string) {
  store(getTemplates().filter((t) => t.id !== id));
}

export const templateKcal = (t: MealTemplate) => t.items.reduce((a, i) => a + i.calories, 0);
