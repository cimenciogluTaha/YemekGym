// Besin tablosunda olmayan malzemeler: kullanıcının ambalajdan girdiği 100 g değerleri. Yalnızca telefonda durur.
import type { CatalogFood } from '../../lib/nutrition/catalog';

const KEY = 'yemekgym_custom_foods';
const MAX = 100;
export interface CustomInput { name: string; kcal: string; protein: string; carbs: string; fat: string }

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

/** Eksik ya da imkânsız değerde hata metni döner; hiçbir alan kendiliğinden 0 sayılmaz. */
export function makeCustomFood(i: CustomInput): { food: CatalogFood } | { error: string } {
  const n = i.name.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (n.length < 2) return { error: 'Malzemenin adını yaz.' };
  const [kcal, p, c, f] = [i.kcal, i.protein, i.carbs, i.fat].map(num);
  if (![kcal, p, c, f].every((v) => Number.isFinite(v) && v >= 0)) return { error: 'Ambalajdaki dört değeri de gir (yoksa 0 yaz).' };
  if (kcal > 900 || p + c + f > 100.5) return { error: '100 g için bu değerler mümkün değil. Ambalajı kontrol et.' };
  const k = 'ozel_' + n.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, '_');
  return { food: { k, n, a: [], src: 'recipe', ref: 'Ambalajdan girildi', kcal, p, c, f, u: {}, d: 1 } };
}

export function loadCustomFoods(): CatalogFood[] {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(l) ? l.filter((x) => x?.k && x?.n && [x.kcal, x.p, x.c, x.f].every(Number.isFinite)).map((x) => ({ ...x, a: [], u: {} })) : [];
  } catch { return []; }
}

export function saveCustomFood(food: CatalogFood): void {
  try { localStorage.setItem(KEY, JSON.stringify([food, ...loadCustomFoods().filter((x) => x.k !== food.k)].slice(0, MAX))); } catch { /* yer yoksa yalnızca bu tarifte kullanılır */ }
}
