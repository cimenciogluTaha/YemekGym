import test from 'node:test';
import assert from 'node:assert/strict';
import { LEAD_SEC, REP_SEC, holdSeconds, paceAt, perSide } from '../src/utils/setPace';
import { phase } from '../src/components/body3d/moves';

test('geri sayım 3-2-1, sonra tekrarlar', () => {
  assert.deepEqual([0, 1, 2.9].map((s) => paceAt(s, 8, false)), [3, 2, 1].map((left) => ({ stage: 'lead', left })));
  assert.deepEqual(paceAt(LEAD_SEC, 8, false), { stage: 'go', n: 0 });
  for (let n = 1; n < 8; n++) assert.deepEqual(paceAt(LEAD_SEC + n * REP_SEC, 8, false), { stage: 'go', n });
  assert.deepEqual(paceAt(LEAD_SEC + 8 * REP_SEC, 8, false), { stage: 'done', n: 8 });
  assert.deepEqual(paceAt(9999, 8, false), { stage: 'done', n: 8 }); // arka planda kalınca hedefi aşmaz
});

test('sayı, figür başlangıç duruşuna dönünce artar', () => {
  for (let n = 1; n <= 20; n++) assert.ok(phase(n * REP_SEC) < 0.01 || phase(n * REP_SEC - 1e-6) < 0.01);
  assert.ok(phase(REP_SEC / 2) > 0.99);
});

test('hedefsiz set durmadan sayar; süreli set saniye sayar', () => {
  assert.deepEqual(paceAt(LEAD_SEC + 100 * REP_SEC, null, false), { stage: 'go', n: 100 });
  assert.deepEqual(paceAt(LEAD_SEC + 12.4, 45, true), { stage: 'go', n: 12 });
  assert.deepEqual(paceAt(LEAD_SEC + 45, 45, true), { stage: 'done', n: 45 });
});

test('süre ve iki taraf metinden okunur', () => {
  assert.equal(holdSeconds('3 Set x 30-45 Saniye'), 45);
  assert.equal(holdSeconds('3x30 sn'), 30);
  assert.equal(holdSeconds('3x30s/yan'), 30);
  assert.equal(holdSeconds('2 Sets x 1 min'), 60);
  assert.equal(holdSeconds('2 x 1 dk'), 60);
  assert.equal(holdSeconds('3 Set x 12 Tekrar'), null);
  assert.equal(holdSeconds('3 Sets x 12 Reps'), null);
  assert.ok(perSide('3 Set x 12 Tekrar (her bacak)') && perSide('3 x 10 reps per side') && perSide('3x30s/yan') && !perSide('4x8'));
});
