import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../src/utils/sessionSummary';
import type { Workout } from '../src/types';

const w = { workoutName: 'Deneme', totalDuration: 30, targetRegion: '', difficulty: '', caloriesBurned: 0, exercises: [
  { name: 'Bench Press', setsReps: '3 x 10' }, { name: 'Plank', setsReps: '3 x 45 sn' }] } as unknown as Workout;

test('seans özeti: hacim, süreli hareket sayılmaz, en çok çalışan kas önce', () => {
  const s = summarize(w, 12, [
    { t: 1, exercise: 'Bench Press', kg: 60, reps: 10 }, { t: 2, exercise: 'Bench Press', kg: 62.5, reps: 8 },
    { t: 3, exercise: 'Plank', kg: 10, reps: 1 }], []);
  assert.equal(s.volume, 1100);
  assert.equal(s.sets, 3);
  assert.equal(s.regions[0], 'gogus');
  assert.ok(s.regions.includes('karin'));
});
test('ağırlıksız seansta hacim 0', () => {
  assert.equal(summarize(w, 5, [{ t: 1, exercise: 'Plank', kg: 0, reps: 1 }], []).volume, 0);
});
