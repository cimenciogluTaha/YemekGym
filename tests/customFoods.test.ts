import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCustomFood } from '../src/utils/customFoods.ts';
import { recipePerPortion } from '../src/utils/recipeBuilder.ts';

const v = { name: ' Keçiboynuzu  unu ', kcal: '222', protein: '4,6', carbs: '88,9', fat: '0,7' };

test('ambalajdan girilen malzeme tarife katılır', () => {
  const r = makeCustomFood(v) as any;
  assert.equal(r.food.n, 'Keçiboynuzu unu'); assert.equal(r.food.p, 4.6);
  assert.equal(recipePerPortion([{ food: r.food, grams: 50 }], 1)!.calories, 111);
});

test('boş ya da imkânsız değer kabul edilmez', () => {
  assert.ok('error' in makeCustomFood({ ...v, fat: '' }));
  assert.ok('error' in makeCustomFood({ ...v, kcal: '950' }));
  assert.ok('error' in makeCustomFood({ ...v, carbs: '99', protein: '20' }));
  assert.ok('error' in makeCustomFood({ ...v, name: ' ' }));
});
