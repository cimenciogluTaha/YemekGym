import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRID, MOON, PARTICLES, SUN, particleAt } from '../src/utils/pixelIcons.ts';

const at = (t: number) => new Set(PARTICLES.map((p) => { const q = particleAt(p, t); return `${Math.round(q.x * 100) / 100},${Math.round(q.y * 100) / 100}`; }));
const set = (l: { x: number; y: number }[]) => new Set(l.map((p) => `${p.x},${p.y}`));

test('uçlarda simgeler eksiksiz: 0 güneş, 1 ay', () => {
  assert.deepEqual([...at(0)].sort(), [...set(SUN)].sort());
  assert.deepEqual([...at(1)].sort(), [...set(MOON)].sort());
});

test('yay taşması (0 altı, 1 üstü) simgeyi bozmaz', () => {
  assert.deepEqual(at(-0.05), at(0));
  assert.deepEqual(at(1.05), at(1));
});

test('yolda dağılır ama topuzun dışına taşmaz', () => {
  for (const t of [0.25, 0.5, 0.75]) {
    assert.ok(at(t).size > PARTICLES.length * 0.9);
    for (const p of PARTICLES) { const q = particleAt(p, t); assert.ok(q.x > -5 && q.x < GRID + 5 && q.y > -5 && q.y < GRID + 5); }
  }
});
