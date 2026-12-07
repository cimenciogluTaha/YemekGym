import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../lib/nutrition/catalog.ts';
import { BY_KEY } from '../lib/nutrition/index.ts';
import { searchFoods, recipePerPortion } from '../src/utils/recipeBuilder.ts';

test('katalog araması: adla başlayan önce, kısa sorgu boş', () => {
  assert.deepEqual(searchFoods(CATALOG, 'y'), []);
  const r = searchFoods(CATALOG, 'yumurta');
  assert.ok(r.length > 0 && r.length <= 8);
  assert.ok(r[0].n.toLocaleLowerCase('tr-TR').startsWith('yumurta') || r[0].a.some(a => a.startsWith('yumurta')));
  assert.ok(searchFoods(CATALOG, 'YUMURTA').length > 0); // büyük/küçük harf
});

test('porsiyon başına değerler', () => {
  const egg = BY_KEY['yumurta_haslanmis'];
  const one = recipePerPortion([{ food: egg, grams: 100 }], 1)!;
  assert.equal(one.calories, Math.round(egg.kcal));
  const two = recipePerPortion([{ food: egg, grams: 200 }], 2)!;
  assert.equal(two.calories, one.calories);
  assert.equal(two.grams, 100);
  assert.equal(recipePerPortion([], 2), null);
  assert.equal(recipePerPortion([{ food: egg, grams: 0 }], 1), null);
  // Mikro besin: yalnızca tüm malzemelerde biliniyorsa
  const fake = { ...egg, k: 'x', m: undefined };
  const mix = recipePerPortion([{ food: egg, grams: 100 }, { food: fake, grams: 100 }], 1)!;
  assert.equal(mix.micros, undefined);
});
