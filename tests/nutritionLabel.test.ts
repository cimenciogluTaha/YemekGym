import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLabel } from '../lib/nutrition/label.ts';

const base = { readable: 'evet', name: 'Süzme Yoğurt', basis: '100g', servingSize: 0, kcal: 97, kj: 406, protein: 9, carbs: 4, fat: 5, fiber: -1, sugar: 4, satFat: 3.2, salt: 0.1 };

test('etiket: 100 g sütunu olduğu gibi okunur, tabloda olmayan eklenmez', () => {
  const l = normalizeLabel(base)!;
  assert.equal(l.kcal, 97);
  assert.deepEqual([l.p, l.c, l.f], [9, 4, 5]);
  assert.equal(l.perMl, false);
  assert.equal(l.m?.fiber, undefined);
  assert.equal(l.m?.sugar, 4);
  assert.equal(l.m?.sodium, 40); // 0,1 g tuz = 40 mg sodyum
  assert.equal(l.name, 'Süzme Yoğurt');
});

test('etiket: yalnızca porsiyon sütunu varsa porsiyon ağırlığıyla 100 g\'a çevrilir', () => {
  const l = normalizeLabel({ ...base, basis: 'porsiyon', servingSize: 30, kcal: 120, protein: 3, carbs: 18, fat: 4, sugar: 6, satFat: 1, salt: 0.3 })!;
  assert.equal(l.kcal, 400);
  assert.deepEqual([l.p, l.c, l.f], [10, 60, 13.3]);
  assert.equal(l.servingGrams, 30);
  assert.equal(normalizeLabel({ ...base, basis: 'porsiyon', servingSize: 0 }), null);
});

test('etiket: yalnızca kJ yazıyorsa kcal\'e çevrilir; ml ürün', () => {
  const l = normalizeLabel({ ...base, basis: '100ml', kcal: -1, kj: 180, protein: 0, carbs: 10.6, fat: 0, sugar: 10.6, satFat: 0, salt: 0 })!;
  assert.equal(l.kcal, 43);
  assert.equal(l.perMl, true);
});

test('etiket: okunamayan, eksik ya da tutarsız tablo reddedilir', () => {
  assert.equal(normalizeLabel({ ...base, readable: 'hayır' }), null);
  assert.equal(normalizeLabel({ ...base, protein: -1 }), null);
  assert.equal(normalizeLabel({ ...base, carbs: 140 }), null);
  assert.equal(normalizeLabel({ ...base, kcal: 406 }), null); // kJ değeri kcal sanılmış: makrolarla çelişir
  assert.equal(normalizeLabel(null), null);
});

test('etiket: virgüllü sayı okunur; şeker karbonhidratı aşamaz', () => {
  const l = normalizeLabel({ ...base, protein: '9,5', sugar: 30 })!;
  assert.equal(l.p, 9.5);
  assert.equal(l.m?.sugar, undefined);
});
