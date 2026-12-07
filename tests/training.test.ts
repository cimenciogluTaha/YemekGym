import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSetsReps, prefillSet, recordSession, weeklySets, volumeLevel, buildWorkout, exercisesFor, regionsFor, type Lift,
} from '../src/utils/training.ts';
import { EXERCISES, equipmentAllows } from '../src/data/exercises.ts';
import { isRegionId } from '../src/utils/bodyRegions.ts';

const H = 3_600_000, DAY = 24 * H;
const now = Date.UTC(2026, 11, 8, 12);

test('set/tekrar metni ayrıştırma', () => {
  assert.deepEqual(parseSetsReps('3x12'), { sets: 3, reps: 12, timed: false });
  assert.deepEqual(parseSetsReps('4 x 8-10'), { sets: 4, reps: 10, timed: false });
  assert.deepEqual(parseSetsReps('3 Set x 15 Tekrar'), { sets: 3, reps: 15, timed: false });
  assert.deepEqual(parseSetsReps('3x40 sn'), { sets: 3, reps: null, timed: true });
  assert.deepEqual(parseSetsReps('Sonuna kadar'), { sets: 3, reps: null, timed: false });
  assert.equal(parseSetsReps('99x5').sets, 8);
});

test('kütüphane tutarlı: bölgeler geçerli, isimler tekil', () => {
  const names = new Set<string>();
  for (const e of EXERCISES) {
    assert.ok(e.regions.length > 0 && e.regions.every(isRegionId), e.name);
    assert.ok(!names.has(e.name), e.name);
    names.add(e.name);
    assert.ok(parseSetsReps(e.setsReps).sets >= 1);
  }
  assert.ok(equipmentAllows('salon', 'dumbbell') && equipmentAllows('dumbbell', 'vucut') && !equipmentAllows('vucut', 'dumbbell'));
});

test('set ön doldurma kademeli yüklenmeyi kullanır', () => {
  const lifts: Lift[] = [{ id: '1', exercise: 'Bench Press', kg: 60, reps: 10, date: '2026-12-01' }];
  const p = prefillSet('bench press', lifts, 8);
  assert.equal(p.kg, 62.5);
  assert.equal(p.reps, 6);
  assert.match(p.note!, /60 kg × 10/);
  assert.deepEqual(prefillSet('Squat', lifts, 8), { kg: null, reps: 8, note: null });
});

test('seans kaydı: en iyi set güç kaydına, rekor ve kaslar', () => {
  const prev: Lift[] = [{ id: '1', exercise: 'Bench Press', kg: 60, reps: 8, date: '2026-12-01' }];
  const r = recordSession([
    { t: now, exercise: 'Bench Press', kg: 60, reps: 10 },
    { t: now, exercise: 'Bench Press', kg: 62.5, reps: 6 },
    { t: now, exercise: 'Şınav', kg: 0, reps: 15 },
    { t: now, exercise: 'Plank', kg: 0, reps: 0 },
  ], prev, [], now);
  assert.equal(r.lifts.length, 2);
  assert.equal(r.lifts[0].kg, 60);
  assert.equal(r.lifts[0].reps, 10);
  assert.equal(r.lifts[0].date, '2026-12-08');
  assert.deepEqual(r.prs.map((p) => p.exercise), ['Bench Press']);
  assert.equal(r.setLog.length, 3);
  assert.ok(r.regions.includes('gogus') && r.regions.includes('triceps'));
  // ilk kez yapılan hareket rekor sayılmaz
  assert.equal(recordSession([{ t: now, exercise: 'Squat', kg: 80, reps: 5 }], [], [], now).prs.length, 0);
});

test('haftalık hacim: ana kas 1, yardımcı 0.5, 7 günden eskisi sayılmaz', () => {
  const log = [
    { t: now - DAY, exercise: 'Bench Press', kg: 60, reps: 8 },
    { t: now - DAY, exercise: 'Bench Press', kg: 60, reps: 8 },
    { t: now - 9 * DAY, exercise: 'Bench Press', kg: 60, reps: 8 },
  ];
  const w = weeklySets(log, now);
  assert.equal(w.gogus, 2);
  assert.equal(w.triceps, 1);
  assert.equal(volumeLevel(0), 'none');
  assert.equal(volumeLevel(6), 'low');
  assert.equal(volumeLevel(14), 'ideal');
  assert.equal(volumeLevel(25), 'high');
  assert.deepEqual(regionsFor('Barfiks'), ['sirt_ust', 'biceps', 'onkol']);
});

test('haritadan antrenman: ekipmana uygun, seçili kaslara yönelik', () => {
  const w = buildWorkout(['gogus'], {}, 'vucut', now)!;
  assert.ok(w.exercises.length >= 1 && w.exercises.length <= 6);
  for (const ex of w.exercises) {
    const def = EXERCISES.find((e) => e.name === ex.name)!;
    assert.equal(def.equipment, 'vucut');
    assert.equal(def.regions[0], 'gogus');
  }
  const multi = buildWorkout(['gogus', 'sirt_ust', 'on_bacak'], {}, 'salon', now)!;
  assert.ok(multi.exercises.length <= 6 && multi.exercises.length >= 3);
  // seçim yoksa dinlenmiş büyük kaslar
  const auto = buildWorkout([], { gogus: now - H }, 'dumbbell', now)!;
  assert.ok(!auto.targetRegion.includes('Göğüs'));
  assert.ok(exercisesFor(['baldir'], 'vucut').every((e) => e.equipment === 'vucut'));
});
