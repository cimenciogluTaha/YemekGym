import { test } from 'node:test';
import assert from 'node:assert/strict';
import { niceMax, lineDomain, linePath, shortNum } from '../src/utils/chartScale.ts';

test('niceMax okunur üst sınır verir', () => {
  assert.equal(niceMax(0), 1);
  assert.equal(niceMax(-5), 1);
  assert.equal(niceMax(NaN), 1);
  assert.equal(niceMax(7), 10);
  assert.equal(niceMax(1850), 2000);
  assert.equal(niceMax(2300), 2500);
  assert.equal(niceMax(12000), 20000);
  assert.equal(niceMax(500), 500);
});

test('lineDomain pay bırakır, tek değerde çökmez', () => {
  assert.deepEqual(lineDomain([70, 72]), [68, 74]);
  assert.deepEqual(lineDomain([]), [0, 1]);
  const [lo, hi] = lineDomain([60], 0);
  assert.ok(hi > lo);
});

test('linePath boşlukları atlar ama bağlar, koordinatlar 0–100', () => {
  const { d, points } = linePath([10, null, 20, 30], [10, 30]);
  assert.equal(points.length, 3);
  assert.equal(points[0].y, 100);
  assert.equal(points[2].y, 0);
  assert.ok(d.startsWith('M') && (d.match(/L/g) || []).length === 2);
  for (const p of points) assert.ok(p.x > 0 && p.x < 100);
  assert.equal(linePath([null, null], [0, 1]).d, '');
});

test('shortNum kısa etiket', () => {
  assert.equal(shortNum(12500), '12,5k');
  assert.equal(shortNum(900), '900');
  assert.equal(shortNum(72.25), '72,3');
});
