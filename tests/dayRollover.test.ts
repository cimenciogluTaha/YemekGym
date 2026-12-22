import test from 'node:test';
import assert from 'node:assert/strict';
import { dayString, emptyDay, msToNextDay } from '../src/utils/dayRollover';
import { daysToNextFlame, flameStage } from '../src/utils/flame';

test('yeni gün yalnızca hedefleri taşır', () => {
  const old: any = { date: '2026-12-22', waterLimit: 2800, waterConsumed: 1500, calorieGoal: 1850, stepsGoal: 8000, stepsCount: 4000, foodLogs: [{ id: 'a' }], exerciseLogs: [{ id: 'b' }] };
  assert.deepEqual(emptyDay('2026-12-23', old), { date: '2026-12-23', waterLimit: 2800, waterConsumed: 0, calorieGoal: 1850, stepsGoal: 8000, stepsCount: 0, foodLogs: [], exerciseLogs: [] });
  assert.equal(old.foodLogs.length, 1);
});

test('gece yarısına kalan süre yeni güne düşer (yıl sonu dahil)', () => {
  for (const d of [new Date(2026, 11, 31, 23, 59, 59), new Date(2026, 1, 28, 0, 0, 0), new Date(2026, 5, 15, 12, 30)]) {
    const next = new Date(d.getTime() + msToNextDay(d));
    assert.notEqual(dayString(next), dayString(d));
    assert.equal(next.getHours(), 0);
  }
  assert.equal(dayString(new Date(2026, 0, 5)), '2026-01-05');
});

test('alev evreleri seri uzadıkça büyür', () => {
  assert.deepEqual([0, 1, 2, 3, 6, 7, 14, 29, 30, 99, 100, 400].map(flameStage), [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6]);
  assert.deepEqual([0, 1, 6, 30, 100].map(daysToNextFlame), [1, 2, 1, 70, null]);
});
