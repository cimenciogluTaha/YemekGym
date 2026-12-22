import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { EXERCISES } from '../src/data/exercises';
import { MOVE_OF, idle, moveFor, phase } from '../src/components/body3d/moves';
import { solve, type Rest, type V3 } from '../src/components/body3d/rig';

const load = (file: string): Rest => {
  const buf = readFileSync(new URL(`../src/components/body3d/${file}`, import.meta.url));
  const meta = JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0)).toString());
  return { rest: Object.fromEntries(meta.bones.map((b: [string, number, ...V3]) => [b[0], new Vector3(b[2], b[3], b[4])])), across: meta.across, thumb: meta.thumb };
};
const BODIES: [string, Rest][] = [['erkek', load('human.bin')], ['kadın', load('woman.bin')]];
const body = BODIES[0][1];
const TIMES = [0, 0.25, 0.5, 0.75, 1];

test('her egzersizin hareketi var ve ad listeyle birebir aynı', () => {
  const names = EXERCISES.map((e) => e.name).sort();
  assert.deepEqual(Object.keys(MOVE_OF).sort(), names);
  assert.equal(moveFor('Olmayan Hareket'), null);
  assert.equal(moveFor('constructor'), null);
});

test('bütün pozlar çözülür, kemikler yere batmaz', () => {
  for (const [who, body] of BODIES) for (const name of Object.keys(MOVE_OF)) for (const t of TIMES) {
    const s = solve(body, moveFor(name)!.pose(t));
    for (const [b, q] of Object.entries(s.q)) assert.ok(Number.isFinite(q.x + q.y + q.z + q.w) && Math.abs(q.length() - 1) < 1e-3, `${name} ${b} ${t}`);
    for (const [b, p] of Object.entries(s.world)) assert.ok(p.y > -0.01, `${who} ${name} ${t}: ${b} yerin altında (${p.y.toFixed(3)})`);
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

test('iki figürde de bütün eller ve ayaklar hedefinde (bar elden kopmaz, ayak kaymaz)', () => {
  const bad: string[] = [];
  for (const [who, body] of BODIES) for (const name of Object.keys(MOVE_OF)) for (const t of TIMES)
    for (const [b, d] of Object.entries(solve(body, moveFor(name)!.pose(t)).miss)) if (d > 0.02) bad.push(`${who} ${name} ${b} ${t}: ${(d * 100).toFixed(1)} cm`);
  assert.deepEqual(bad, []);
});

test('kadın figürün eklem yükseklikleri erkekle aynı (aynı pozlar ikisinde de yere basar)', () => {
  for (const b of ['hips', 'thighL', 'shinL', 'footL', 'armL']) assert.ok(Math.abs(BODIES[0][1].rest[b].y - BODIES[1][1].rest[b].y) < 0.002, b);
});
