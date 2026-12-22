import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateKcal, kindOf, weekDates, workoutDay } from '../src/utils/workoutWeek';

test('hafta pazartesi başlar; pazar günü ve yıl sonu doğru', () => {
  assert.deepEqual([weekDates(0, new Date(2026, 11, 22))[0], weekDates(0, new Date(2026, 11, 27, 23, 59))[0]], ['2026-12-21', '2026-12-21']);
  assert.equal(weekDates(0, new Date(2026, 11, 28))[0], '2026-12-28');
  assert.equal(weekDates(0, new Date(2026, 11, 28))[6], '2027-01-03');
  assert.equal(weekDates(-1, new Date(2027, 0, 2))[0], '2026-12-21');
});

test('gün özeti gerçek kayıtlardan; süresiz kayıt da sayılır', () => {
  const it = (name: string, duration: number, caloriesBurned = 0) => ({ id: name, name, duration, caloriesBurned, time: '10:00' });
  assert.deepEqual([workoutDay('d').minutes, workoutDay('d').kind], [0, null]);
  const d = workoutDay('d', [it('Koşu', 40, 300), it('Bench Press', 20, 90.4)]);
  assert.deepEqual([d.minutes, d.kcal, d.kind], [60, 390, 'cardio']);
  assert.equal(workoutDay('d', [it('Yoga/Esneme', 0)]).kind, 'flex');
  assert.equal(kindOf('Göğüs + Sırt antrenmanı'), 'strength');
  assert.equal(kindOf('Barbell Row'), 'strength');
});

test('kalori tahmini yalnızca kilo biliniyorsa', () => {
  assert.equal(estimateKcal('cardio', 30, 80), 280);
  assert.equal(estimateKcal('strength', 30, null), null);
});
