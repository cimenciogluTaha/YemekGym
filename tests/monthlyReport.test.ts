import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, hasReportData, reportDates, sleepDay, type ReportInput } from '../src/utils/monthlyReport';
import { buildPdf, toBase64 } from '../src/utils/pdf';

const now = new Date(2026, 11, 11, 15);
const dates = reportDates('last30', now);
const base: ReportInput = { dates, logs: {}, steps: {}, weights: [], sleepLogs: [], watchSleep: {}, now };
const food = (name: string, calories: number, time = '08:00', extra = {}) => ({ id: name + time, name, calories, protein: 20, carbs: 30, fat: 10, time, ...extra });
const log = (date: string, foodLogs: any[], goal = 2000) => ({ date, waterLimit: 2500, waterConsumed: 0, calorieGoal: goal, stepsGoal: 8000, stepsCount: 0, foodLogs, exerciseLogs: [] });

test('tarih aralığı: 30 tam gün, bugün yok; geçen ay takvim ayı', () => {
  assert.deepEqual([dates.length, dates[0], dates[29]], [30, '2026-11-11', '2026-12-10']);
  const m = reportDates('month', new Date(2027, 0, 31));
  assert.deepEqual([m.length, m[0], m[30]], [31, '2026-12-01', '2026-12-31']);
  assert.equal(reportDates('month', new Date(2028, 2, 31)).length, 29);
});

test('kayıt yoksa hiçbir değer uydurulmaz', () => {
  const r = buildReport(base);
  assert.equal(hasReportData(r), false);
  for (const k of ['kcal', 'goal', 'water', 'steps', 'sleepH', 'weightChange', 'weeklyTrend', 'firstMeal', 'weekday', 'weekend'] as const) assert.equal(r[k], null, k);
  assert.deepEqual([r.macro.protein, r.macroPct.fat, r.micros.length, r.topFoods.length], [null, null, 0, 0]);
  assert.ok(r.days.every((d) => d.kcal === null && d.weight === null));
});

test('ortalamalar yalnızca kayıt tutulan günlerden', () => {
  const logs = { '2026-12-01': log('2026-12-01', [food('Yulaf', 1000), food('Pilav', 1000, '20:00')]), '2026-12-02': log('2026-12-02', [food('yulaf ', 3000)]) };
  const r = buildReport({ ...base, logs, steps: { '2026-12-01': 6000 } });
  assert.deepEqual([r.loggedDays, r.kcal, r.goal, r.onGoal, r.above, r.below], [2, 2500, 2000, 1, 1, 0]);
  assert.deepEqual([r.steps, r.stepsDays, r.water], [6000, 1, null]);
  assert.deepEqual([r.firstMeal, r.lastMeal], [480, 1200]);
  assert.deepEqual(r.topFoods[0], { name: 'Yulaf', count: 2, kcal: 2000 });
  assert.equal(r.macroPct.protein! + r.macroPct.carbs! + r.macroPct.fat!, 100);
});

test('genel 2500 kcal değeri kişinin hedefi gibi yazılmaz', () => {
  const logs = { '2026-12-01': log('2026-12-01', [food('A', 500)], 2500) };
  assert.equal(buildReport({ ...base, logs }).goal, null);
  assert.equal(buildReport({ ...base, logs, ownGoal: 1900 }).goal, null);
  assert.equal(buildReport({ ...base, logs, ownGoal: 2500 }).goal, 2500);
});

test('tartı: aralık dışı sayılmaz, yılsız eski kayıt çözülür, tek tartıda değişim yok', () => {
  const r = buildReport({ ...base, weights: [{ date: '', iso: '2026-10-01', weight: 90 }, { date: '20 Kas', weight: 82 }, { date: '', iso: '2026-12-08', weight: 80.5 }] });
  assert.deepEqual(r.weights.map((w) => w.kg), [82, 80.5]);
  assert.equal(r.weightChange, -1.5);
  assert.ok(r.weeklyTrend! < 0);
  assert.equal(buildReport({ ...base, weights: [{ date: '', iso: '2026-12-08', weight: 80 }] }).weightChange, null);
});

test('uyku: gün kimlikten çözülür, saat verisi öncelikli, anlamsız süre atlanır', () => {
  assert.equal(sleepDay({ id: 'watch-2026-12-03', duration: 7 }), '2026-12-03');
  assert.equal(sleepDay({ id: '1', duration: 7 }), null);
  const ms = String(new Date(2026, 11, 5, 8).getTime());
  const r = buildReport({ ...base, sleepLogs: [{ id: ms, duration: 6 }, { id: 'watch-2026-12-03', duration: 23 }], watchSleep: { '2026-12-04': 480 } });
  assert.deepEqual([r.sleepDays, r.sleepH], [2, 7]);
});

test('mikro besin: kapsam ayrı, bilinmeyen kayıt toplama girmez', () => {
  const r = buildReport({ ...base, logs: { '2026-12-01': log('2026-12-01', [food('A', 500, '08:00', { micros: { fiber: 10 } }), food('B', 500, '12:00')]) } });
  assert.deepEqual(r.micros.map((m) => [m.key, m.perDay, m.coverage]), [['fiber', 10, 0.5]]);
});

test('PDF: imza, sayfa sayısı ve nesne adresleri doğru', () => {
  const jpeg = new Uint8Array(70_000).map((_, i) => (i * 31) % 256);
  const pdf = buildPdf([{ jpeg, width: 10, height: 14 }, { jpeg, width: 10, height: 14 }]);
  const s = Buffer.from(pdf).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4') && s.endsWith('%%EOF\n') && s.includes('/Count 2'));
  const xref = Number(/startxref\n(\d+)/.exec(s)![1]);
  assert.equal(s.slice(xref, xref + 4), 'xref');
  const rows = [...s.slice(xref).matchAll(/(\d{10}) 00000 n \n/g)];
  assert.equal(rows.length, 8);
  rows.forEach((m, i) => assert.ok(s.startsWith(`${i + 1} 0 obj`, Number(m[1])), `nesne ${i + 1}`));
  assert.equal(toBase64(pdf), Buffer.from(pdf).toString('base64'));
});
