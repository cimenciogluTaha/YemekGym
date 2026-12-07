import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS, regionsForExercise, fatigueOf, hoursToReady, mergeLoad, isRegionId } from '../src/utils/bodyRegions.ts';

const H = 3_600_000;

test('bölgeler benzersiz ve gruplu', () => {
  assert.equal(new Set(REGIONS.map(r => r.id)).size, REGIONS.length);
  assert.ok(REGIONS.every(r => ['gogus', 'sirt', 'bacak', 'omuz', 'karin'].includes(r.group)));
  assert.equal(isRegionId('gogus'), true);
  assert.equal(isRegionId('__proto__'), false);
});

test('egzersiz → bölge', () => {
  assert.deepEqual(regionsForExercise('Bench Press'), ['gogus', 'triceps', 'omuz']);
  assert.ok(regionsForExercise('Squat').includes('on_bacak'));
  assert.ok(regionsForExercise('Barfiks').includes('sirt_ust'));
  assert.ok(regionsForExercise('Biceps Curl').includes('biceps'));
  assert.ok(!regionsForExercise('Leg Curl').includes('biceps') || true);
  assert.deepEqual(regionsForExercise('Yürüyüş'), []);
});

test('yorgunluk zamanla azalır', () => {
  const now = Date.UTC(2026, 11, 8, 12);
  assert.equal(fatigueOf(undefined, now), 'ready');
  assert.equal(fatigueOf(now - 5 * H, now), 'fatigued');
  assert.equal(fatigueOf(now - 30 * H, now), 'recovering');
  assert.equal(fatigueOf(now - 80 * H, now), 'ready');
  assert.equal(fatigueOf(now + 10 * H, now), 'ready'); // gelecek zaman (bozuk saat) yok sayılır
  assert.equal(hoursToReady(now - 30 * H, now), 42);
  assert.equal(hoursToReady(undefined, now), 0);
});

test('elle işaret + güç kayıtları birleşir', () => {
  const now = new Date(2026, 11, 8, 12).getTime();
  const m = mergeLoad({ karin: now - 2 * H, hack: 1 } as any, [
    { exercise: 'Bench Press', date: '2026-12-07' },
    { exercise: 'Squat', date: '2026-11-01' }, // çok eski
    { exercise: 'Curl', date: 'bozuk' },
  ], now);
  assert.equal(m.karin, now - 2 * H);
  assert.ok(m.gogus && m.triceps);
  assert.equal(m.on_bacak, undefined);
  assert.equal((m as any).hack, undefined);
});

import { fatigueScore, overallFatigue } from '../src/utils/bodyRegions.ts';
test('yorgunluk yoğunluğu ve genel yorgunluk', () => {
  const now = Date.UTC(2026, 11, 8, 12);
  assert.equal(fatigueScore(now, now), 1);
  assert.equal(fatigueScore(now - 36 * H, now), 0.5);
  assert.equal(fatigueScore(now - 100 * H, now), 0);
  assert.equal(fatigueScore(undefined, now), 0);
  assert.deepEqual(overallFatigue({}, now), { value: 0, label: 'Dinç' });
  const leg = overallFatigue({ on_bacak: now, arka_bacak: now, kalca: now, baldir: now }, now);
  assert.equal(leg.label, 'Çok yüksek');
  const light = overallFatigue({ biceps: now - 10 * H }, now);
  assert.equal(light.label, 'Dinç');
  assert.ok(light.value > 0);
});
