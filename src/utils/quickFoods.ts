// Son eklenen ve favori besinler: tek dokunuşla tekrar eklemek için (cihazda saklanır, yapay zekâ çağrısı yok)
export interface QuickFood {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  source?: 'usda' | 'recipe' | 'ai' | 'label';
  grams?: number;
  micros?: Micros;
  fav?: boolean;
  count: number;
  last: number;
}

const KEY = 'yemekgym_quick_foods';
const MAX_RECENT = 20;

function load(): QuickFood[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter((f) => f && typeof f.name === 'string') : [];
  } catch {
    return [];
  }
}

function save(list: QuickFood[]) {
  const favs = list.filter((f) => f.fav);
  const rest = list.filter((f) => !f.fav).sort((a, b) => b.last - a.last).slice(0, MAX_RECENT);
  localStorage.setItem(KEY, JSON.stringify([...favs, ...rest]));
  window.dispatchEvent(new Event('yemekgym-quick-foods'));
}

const norm = (s: string) => s.trim().toLocaleLowerCase('tr-TR');

export function getQuickFoods(): QuickFood[] {
  // Favoriler önce, sonra en son eklenenler
  return load().sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || b.last - a.last);
}

export function rememberFoods(foods: Omit<QuickFood, 'count' | 'last' | 'fav'>[]) {
  const list = load();
  const now = Date.now();
  for (const f of foods) {
    if (!f.name || !(f.calories >= 0)) continue;
    const hit = list.find((x) => norm(x.name) === norm(f.name));
    if (hit) Object.assign(hit, { ...f, fav: hit.fav, count: hit.count + 1, last: now });
    else list.push({ ...f, count: 1, last: now });
  }
  save(list);
}

export function toggleFavorite(name: string) {
  const list = load();
  const hit = list.find((x) => norm(x.name) === norm(name));
  if (hit) { hit.fav = !hit.fav; save(list); }
}

export function forgetFood(name: string) {
  save(load().filter((x) => norm(x.name) !== norm(name)));
}
import type { Micros } from './micros';
