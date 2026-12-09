import test from 'node:test';
import assert from 'node:assert/strict';
import { WaterSim } from '../src/utils/waterSim';

const y = (l: number) => 184 - l * 146;
const settle = (s: WaterSim) => { let n = 0; while (!s.still && n < 1200) { s.step(); n++; } return n; };

test('su eklenince doluluk tam hedef değere gelir ve hareket durur', () => {
  const s = new WaterSim(0.1, 136, y);
  s.pour(0.3, 500);
  const n = settle(s);
  assert.ok(n < 480, `en fazla 8 sn sürmeli, ${n} adım`);
  assert.ok(Math.abs(s.level - 0.3) < 0.002);
});

test('art arda hızlı eklemeler birikir, yuvarlama kaymaz', () => {
  const s = new WaterSim(0, 136, y);
  for (let i = 1; i <= 8; i++) { s.pour(i / 12, 250); for (let k = 0; k < 4; k++) s.step(); }
  settle(s);
  assert.ok(Math.abs(s.level - 8 / 12) < 0.002);
});

test('damlalar düşerken azaltma, kalan damlaları iptal eder', () => {
  const s = new WaterSim(0.5, 136, y);
  s.pour(0.6, 500); s.step(); s.drain(0.5);
  settle(s);
  assert.ok(Math.abs(s.level - 0.5) < 0.002);
});

test('yüzey dalgası patlamaz', () => {
  const s = new WaterSim(0.5, 136, y);
  for (let i = 0; i < 300; i++) { if (i % 5 === 0) s.touch((i * 37) % 136, 5); s.step(); }
  assert.ok(Math.max(...s.h.map(Math.abs)) < 60);
  settle(s);
  assert.ok(s.still);
});

test('boş bardakta damla tabanın altına geçmez', () => {
  const s = new WaterSim(0, 136, y);
  s.pour(0.17, 500);
  let low = 0;
  while (!s.still) { s.step(); for (const d of s.drops) low = Math.max(low, d.y); }
  assert.ok(low <= y(0), `en alçak damla ${low}`);
});
