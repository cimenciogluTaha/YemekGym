import test from 'node:test';
import assert from 'node:assert/strict';
import { platesPerSide, warmupSets, isBarbell, roundLoadable } from '../src/utils/plates';

test('plakalar: tek taraf, büyükten küçüğe', () => {
  assert.deepEqual(platesPerSide(100), { plates: [25, 15], rest: 0 });
  assert.deepEqual(platesPerSide(20), { plates: [], rest: 0 });
  assert.deepEqual(platesPerSide(62.5), { plates: [20, 1.25], rest: 0 });
  assert.deepEqual(platesPerSide(60, 15), { plates: [20, 2.5], rest: 0 });
  // Tutturulamayan fark söylenir (181 kg: tarafa 80 kg takılır, 1 kg eksik kalır)
  assert.deepEqual(platesPerSide(181), { plates: [25, 25, 25, 5], rest: 1 });
});

test('plakalar: geçersiz girdiler', () => {
  assert.equal(platesPerSide(10), null);
  assert.equal(platesPerSide(NaN), null);
  assert.equal(platesPerSide(Infinity), null);
  assert.equal(platesPerSide(501), null);
  assert.equal(platesPerSide(-5), null);
});

test('ısınma setleri', () => {
  assert.deepEqual(warmupSets(100), [{ kg: 20, reps: 10 }, { kg: 50, reps: 5 }, { kg: 70, reps: 3 }, { kg: 85, reps: 2 }]);
  assert.deepEqual(warmupSets(30), []);
  assert.deepEqual(warmupSets(NaN), []);
  // Basamaklar artan ve çalışma ağırlığının altında; her biri plakayla yüklenebilir
  for (const w of [40, 47.5, 60, 82.5, 140, 250]) {
    const s = warmupSets(w);
    s.forEach((x, i) => {
      assert.ok(x.kg < w);
      if (i) assert.ok(x.kg > s[i - 1].kg);
      assert.equal(platesPerSide(x.kg)!.rest, 0);
    });
  }
  assert.equal(roundLoadable(5), 20);
});

test('halter hareketi tanıma', () => {
  assert.ok(isBarbell('Bench Press'));
  assert.ok(isBarbell('squat'));
  assert.ok(isBarbell('Halter Kürek'));
  assert.ok(!isBarbell('Dumbbell Bench Press'));
  assert.ok(!isBarbell('Goblet Squat'));
  assert.ok(!isBarbell('Smith Machine Squat'));
  assert.ok(!isBarbell('Lat Pulldown'));
});
