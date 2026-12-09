import test from 'node:test';
import assert from 'node:assert/strict';
import { LiquidSim } from '../src/utils/liquidSim';
import { PRINTS, TRAIL, trailState } from '../src/utils/stepTrail';

const y = (l: number) => 184 - l * 146;
const settle = (s: LiquidSim) => { let n = 0; while (!s.still && n < 1200) { s.step(); n++; } return n; };

test('su eklenince doluluk tam hedef değere gelir ve hareket durur', () => {
  const s = new LiquidSim(0.1, 136, y);
  s.pour(0.3, 500);
  const n = settle(s);
  assert.ok(n < 480, `en fazla 8 sn sürmeli, ${n} adım`);
  assert.ok(Math.abs(s.level - 0.3) < 0.002);
});

test('art arda hızlı eklemeler birikir, yuvarlama kaymaz', () => {
  const s = new LiquidSim(0, 136, y);
  for (let i = 1; i <= 8; i++) { s.pour(i / 12, 250); for (let k = 0; k < 4; k++) s.step(); }
  settle(s);
  assert.ok(Math.abs(s.level - 8 / 12) < 0.002);
});

test('damlalar düşerken azaltma, kalan damlaları iptal eder', () => {
  const s = new LiquidSim(0.5, 136, y);
  s.pour(0.6, 500); s.step(); s.drain(0.5);
  settle(s);
  assert.ok(Math.abs(s.level - 0.5) < 0.002);
});

test('yüzey dalgası patlamaz', () => {
  const s = new LiquidSim(0.5, 136, y);
  for (let i = 0; i < 300; i++) { if (i % 5 === 0) s.touch((i * 37) % 136, 5); s.step(); }
  assert.ok(Math.max(...s.h.map(Math.abs)) < 60);
  settle(s);
  assert.ok(s.still);
});

test('boş bardakta damla tabanın altına geçmez', () => {
  const s = new LiquidSim(0, 136, y);
  s.pour(0.17, 500);
  let low = 0;
  while (!s.still) { s.step(); for (const d of s.drops) low = Math.max(low, d.y); }
  assert.ok(low <= y(0), `en alçak damla ${low}`);
});

test('küçük kapta (makro) da doluluk tam değere gelir', () => {
  const s = new LiquidSim(0, 92, (l) => 87 - l * 77, 0.62);
  s.pour(0.45, 26 * 14);
  assert.ok(settle(s) < 480);
  assert.ok(Math.abs(s.level - 0.45) < 0.002);
});

test('adım patikası: iz sayısı hedefle orantılı, hedefi aşınca taşmaz', () => {
  assert.deepEqual(trailState(0, 10000), { full: 0, part: 0 });
  assert.equal(trailState(500, 10000).full, 1);
  assert.equal(trailState(700, 10000).full, 1);
  assert.ok(Math.abs(trailState(750, 10000).part - 0.5) < 1e-6);
  assert.deepEqual(trailState(25000, 10000), { full: PRINTS, part: 0 });
  assert.deepEqual(trailState(100, 0), { full: 0, part: 0 });
  assert.equal(TRAIL.length, PRINTS);
});
