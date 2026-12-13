// Uydurma veri gösterilmez: kayıt yoksa puan, tahmin ya da sağlık ifadesi de yok.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cycleState } from '../src/utils/cycle';
import { honestScores } from '../lib/ai/reportScores';

const now = new Date(2026, 11, 11, 15);

test('regl takvimi: tarih yoksa ya da gelecekteyse tahmin yok', () => {
  assert.equal(cycleState('', 28, 5, now).status, 'unset');
  assert.equal(cycleState('2026-12-20', 28, 5, now).status, 'unset');
  assert.equal(cycleState('2026-12-01', 0, 5, now).status, 'unset');
});

test('regl takvimi: beklenen gün geçince evre uydurulmaz', () => {
  const s = cycleState('2026-05-10', 28, 5, now);
  assert.equal(s.status, 'late');
  assert.ok(s.status === 'late' && s.daysLate > 180);
});

test('regl takvimi: evreler ve sonraki tarih', () => {
  const phase = (d: string) => { const s = cycleState(d, 28, 5, now); return s.status === 'ok' ? s.phase : s.status; };
  assert.equal(phase('2026-12-11'), 'menstrual');
  assert.equal(phase('2026-12-03'), 'follicular');
  assert.equal(phase('2026-11-27'), 'ovulation');
  assert.equal(phase('2026-11-18'), 'luteal');
  const s = cycleState('2026-12-01', 30, 5, now);
  assert.ok(s.status === 'ok' && s.day === 11 && s.next.getDate() === 31 && s.next.getMonth() === 11);
});

test('karne: kaydı olmayan alana puan verilmez, genel puan yalnızca olanlardan', () => {
  const r = honestScores({ overallScore: 80, metabolismScore: 70, sleepScore: 50, activityScore: 90 }, { food: true, sleep: false, activity: true });
  assert.deepEqual([r.metabolismScore, r.sleepScore, r.activityScore, r.overallScore], [70, null, 90, 80]);
  const none = honestScores({ overallScore: 80, metabolismScore: 70, sleepScore: 50, activityScore: 90 }, { food: false, sleep: false, activity: false });
  assert.deepEqual([none.metabolismScore, none.sleepScore, none.activityScore, none.overallScore], [null, null, null, null]);
  assert.equal(honestScores({ metabolismScore: 400 }, { food: true, sleep: true, activity: false }).metabolismScore, 100);
  assert.equal(honestScores({ metabolismScore: 'x' }, { food: true, sleep: true, activity: false }).metabolismScore, null);
});

test('kaldırılan uydurma içerikler geri gelmesin', () => {
  const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.doesNotMatch(read('src/components/ReportGenerator.tsx'), /sağlıklı aralıkta görünmektedir|Aktif Analiz/);
  assert.doesNotMatch(read('src/components/PeriodCycleTracker.tsx'), /Düşük Risk|2026-05-10/);
  assert.doesNotMatch(read('src/components/MainLayout.tsx'), /72\.5|Fotoğraftan Sote/);
  assert.doesNotMatch(read('lib/ai/fallbacks.ts'), /Fotoğrafta görülen/);
});

test('eski formun hazır değerleri tanınır, gerçek profil karışmaz', async () => {
  const { looksLikeOldDefaults } = await import('../src/utils/profileDefaults');
  assert.equal(looksLikeOldDefaults({ age: 25, gender: 'Erkek', height: 175, weight: 75, targetWeight: 70 }), true);
  assert.equal(looksLikeOldDefaults({ age: 25, gender: 'Erkek', height: 175, weight: 76, targetWeight: 70 }), false);
  assert.equal(looksLikeOldDefaults(null), false);
});

test('öğün hatırlatması alışkanlığa göre, kayıt azsa sabit saat', async () => {
  const { mealReminderAt } = await import('../src/utils/mealTiming');
  const lunch = { from: 11, to: 16, fallback: [13, 30] as [number, number] };
  assert.deepEqual(mealReminderAt([['12:10'], ['12:20'], ['08:00']], lunch), [13, 30]);
  assert.deepEqual(mealReminderAt([['08:00', '12:00'], ['12:10'], ['12:20', '19:00'], ['12:40'], []], lunch), [13, 0]);
  assert.deepEqual(mealReminderAt([['15:40'], ['15:50'], ['15:45'], ['15:30']], lunch), [15, 45]);
  assert.deepEqual(mealReminderAt([['11:00'], ['11:05'], ['11:00'], ['11:10']], lunch), [12, 0]);
});
