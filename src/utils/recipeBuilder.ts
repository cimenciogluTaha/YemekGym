// Kendi tarifini oluştur: katalog (USDA) malzemelerinden toplam ve porsiyon başına besin değeri.
// Saf fonksiyonlar (tests/recipeBuilder.test.ts); katalog tembel yüklenir (RecipeBuilder.tsx).
import type { CatalogFood, Micros } from '../../lib/nutrition/catalog';
import { MICRO_KEYS, MICRO_META } from './micros';

export interface Ingredient { food: CatalogFood; grams: number }
export interface RecipeTotals { calories: number; protein: number; carbs: number; fat: number; grams: number; micros?: Micros }

const lower = (s: string) => s.toLocaleLowerCase('tr-TR');

/** Ad ve eş anlamlılarda arar; adla başlayanlar önce. */
export function searchFoods(catalog: CatalogFood[], q: string, limit = 8): CatalogFood[] {
  const t = lower(q.trim());
  if (t.length < 2) return [];
  const scored: [number, CatalogFood][] = [];
  for (const f of catalog) {
    const names = [f.n, ...f.a].map(lower);
    const s = names.some((n) => n.startsWith(t)) ? 0 : names.some((n) => n.includes(t)) ? 1 : -1;
    if (s >= 0) scored.push([s, f]);
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1].n.length - b[1].n.length).slice(0, limit).map((x) => x[1]);
}

/**
 * Linkten aktarılan tarifin malzemeleri ({ key, grams }) → katalog malzemeleri. Katalogda olmayan anahtar
 * ve geçersiz miktar atlanır; aynı malzeme iki kez gelirse miktarlar toplanır (en fazla 5000 g).
 */
export function importedIngredients(catalog: CatalogFood[], raw: unknown): Ingredient[] {
  const byKey = new Map(catalog.map((f) => [f.k, f]));
  const out: Ingredient[] = [];
  for (const it of Array.isArray(raw) ? raw.slice(0, 40) : []) {
    const food = byKey.get(String((it as any)?.key ?? ''));
    const grams = Math.round(Number((it as any)?.grams));
    if (!food || !Number.isFinite(grams) || grams <= 0 || grams > 5000) continue;
    const prev = out.find((x) => x.food.k === food.k);
    if (prev) prev.grams = Math.min(5000, prev.grams + grams);
    else out.push({ food, grams });
  }
  return out;
}

/**
 * Porsiyon başına değerler. Bir mikro besin ancak tüm malzemelerde biliniyorsa toplanır
 * (bilinmeyeni 0 saymak düşük gösterir; tuz/şeker gibi az malzemeli besinlerde de tutarlı).
 */
export function recipePerPortion(items: Ingredient[], portions: number): RecipeTotals | null {
  const valid = items.filter((i) => i.grams > 0 && i.grams <= 5000);
  const n = Math.max(1, Math.min(50, Math.round(portions) || 1));
  if (!valid.length) return null;
  let kcal = 0, p = 0, c = 0, f = 0, g = 0;
  for (const { food, grams } of valid) {
    const s = grams / 100;
    kcal += food.kcal * s; p += food.p * s; c += food.c * s; f += food.f * s; g += grams;
  }
  const micros: Micros = {};
  for (const k of MICRO_KEYS) {
    if (!valid.every((i) => i.food.m?.[k] != null)) continue;
    const v = valid.reduce((a, i) => a + (i.food.m![k]! * i.grams) / 100, 0) / n;
    micros[k] = MICRO_META[k].unit === 'mg' ? Math.round(v) : Math.round(v * 10) / 10;
  }
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return {
    calories: Math.round(kcal / n), protein: r1(p / n), carbs: r1(c / n), fat: r1(f / n), grams: Math.round(g / n),
    ...(Object.keys(micros).length ? { micros } : {}),
  };
}
