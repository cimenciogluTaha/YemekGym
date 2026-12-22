import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { EXERCISES } from '../src/data/exercises';
import { MOVE_OF, idle, moveFor, phase } from '../src/components/body3d/moves';
import { solve, type Rest, type V3 } from '../src/components/body3d/rig';

const buf = readFileSync(new URL('../src/components/body3d/human.bin', import.meta.url));
const len = buf.readUInt32LE(0);
const meta = JSON.parse(buf.subarray(4, 4 + len).toString());
const body: Rest = { rest: Object.fromEntries(meta.bones.map((b: [string, number, ...V3]) => [b[0], new Vector3(b[2], b[3], b[4])])), across: meta.across };

test('her egzersizin hareketi var ve ad listeyle birebir aynı', () => {
  const names = EXERCISES.map((e) => e.name).sort();
  assert.deepEqual(Object.keys(MOVE_OF).sort(), names);
  assert.equal(moveFor('Olmayan Hareket'), null);
  assert.equal(moveFor('constructor'), null);
});

test('bütün pozlar çözülür, kemikler yere batmaz', () => {
  for (const name of Object.keys(MOVE_OF)) for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const s = solve(body, moveFor(name)!.pose(t));
    for (const [b, q] of Object.entries(s.q)) assert.ok(Number.isFinite(q.x + q.y + q.z + q.w) && Math.abs(q.length() - 1) < 1e-3, `${name} ${b} ${t}`);
    for (const [b, p] of Object.entries(s.world)) assert.ok(p.y > -0.01, `${name} ${t}: ${b} yerin altında (${p.y.toFixed(3)})`);
  }
});

test('ayakta yapılan hareketlerde ayaklar yerinde kalır', () => {
  for (const name of ['Squat', 'Goblet Squat', 'Deadlift', 'Romanian Deadlift', 'Barbell Curl', 'Overhead Press']) for (const t of [0, 0.5, 1]) {
    const sp = moveFor(name)!.pose(t), s = solve(body, sp);
    const a = (body.rest.footL.clone().sub(body.rest.shinL).length());
    assert.ok(s.world.shinL.distanceTo(sp.legL.ankle) < a + 0.02, `${name} ${t}`);
  }
});

test('bekleme ve tekrar evresi sınırlar içinde', () => {
  for (let s = 0; s < 8; s += 0.1) { const p = phase(s); assert.ok(p >= 0 && p <= 1); solve(body, idle(s)); }
});

test('tutan eller hedefine ulaşır (bar elden kopmaz)', () => {
  const bad: string[] = [];
  for (const name of Object.keys(MOVE_OF)) for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const sp = moveFor(name)!.pose(t), s = solve(body, sp);
    for (const side of ['L', 'R'] as const) {
      const arm = sp[side];
      if ((arm.curl ?? 0) <= 0.5 || typeof arm.at === 'function') continue;
      const d = s.grip[side].distanceTo(arm.at);
      if (d > 0.02) bad.push(`${name} ${side} ${t}: ${(d * 100).toFixed(1)} cm`);
    }
  }
  assert.deepEqual(bad, []);
});
