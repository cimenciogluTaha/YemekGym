import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chain } from '../src/utils/streakCore';
import { caffeineOf, drinksToday, isAlcohol } from '../src/utils/drinks';
import { buildCsv } from '../src/utils/exportData';

const days = (s: string) => (i: number) => s[i] === '1';

test('seri koruması: tek kaçırma köprü olur, ikinci ya da art arda kaçırma bitirir', () => {
  assert.deepEqual(chain(days('1111'), 0, 4, true), { count: 4, protected: 0 });
  assert.deepEqual(chain(days('11011'), 0, 5, true), { count: 4, protected: 1 });
  assert.deepEqual(chain(days('11011'), 0, 5, false), { count: 2, protected: 0 });
  assert.deepEqual(chain(days('1100111'), 0, 7, true), { count: 2, protected: 0 });
  assert.deepEqual(chain(days('1101101'), 0, 7, true), { count: 4, protected: 1 });
  assert.deepEqual(chain(days('10111111101'), 0, 11, true), { count: 9, protected: 2 });
  assert.deepEqual(chain(days('0111'), 1, 4, true), { count: 3, protected: 0 });
  assert.deepEqual(chain(days('001'), 1, 3, true), { count: 0, protected: 0 });
});

test('kafein ve alkol adlardan tahmin edilir', () => {
  assert.equal(caffeineOf('Türk kahvesi'), 60);
  assert.equal(caffeineOf('2 bardak çay'), 70);
  assert.equal(caffeineOf('Kafeinsiz latte'), 0);
  assert.equal(caffeineOf('Çaydanlık kebabı'), 0);
  assert.equal(caffeineOf('Yeşil çay'), 30);
  assert.equal(caffeineOf('Tavuk'), 0);
  assert.equal(isAlcohol('Bira (33 cl)'), true);
  assert.equal(isAlcohol('Biranın yanında cips'), false);
  assert.equal(caffeineOf('Çikolata'), 0);
  assert.equal(caffeineOf('Chocolate cake'), 0);
  assert.equal(caffeineOf('Kahverengi pirinç'), 0);
  assert.equal(caffeineOf('Kahveli kek'), 0);
  assert.equal(caffeineOf('Filtre kahve'), 90);
  assert.equal(isAlcohol('Cin tonik'), true);
  assert.equal(isAlcohol('Cinnamon roll'), false);
  assert.equal(isAlcohol('Ayran'), false);
  const d = drinksToday([{ id: '1', name: 'Latte', calories: 150, protein: 6, carbs: 12, fat: 6, time: '09:00' }, { id: '2', name: 'Şarap', calories: 120, protein: 0, carbs: 4, fat: 0, time: '20:00' }, { id: '3', name: 'Çay', calories: 2, protein: 0, carbs: 0, fat: 0, time: '17:30' }]);
  assert.deepEqual(d, { caffeine: 125, caffeineItems: 2, lastCaffeine: '17:30', alcoholItems: 1, alcoholKcal: 120 });
});

test('tablo dosyası: başlık, ayraç, tırnak ve sıralama', () => {
  const csv = buildCsv([
    { date: '2026-12-02', log: { date: '2026-12-02', waterLimit: 2500, waterConsumed: 750, calorieGoal: 2000, stepsGoal: 8000, stepsCount: 0, foodLogs: [{ id: 'a', name: 'Yulaf; muz', calories: 400, protein: 10, carbs: 60, fat: 8, time: '08:00' }], exerciseLogs: [] } },
    { date: '2026-12-01', log: { date: '2026-12-01', waterLimit: 2500, waterConsumed: 0, calorieGoal: 2000, stepsGoal: 8000, stepsCount: 0, foodLogs: [], exerciseLogs: [{ id: 'e', name: 'Koşu', duration: 30, caloriesBurned: 280, time: '18:00' }] } },
  ], [{ iso: '2026-12-01', kg: 80.5 }]);
  const lines = csv.slice(1).trim().split('\r\n');
  assert.ok(csv.startsWith('\uFEFFTarih;Saat;'));
  assert.equal(lines[1], '2026-12-01;18:00;Egzersiz;Koşu;280;;;;30;;;');
  assert.equal(lines[2], '2026-12-02;08:00;Öğün;"Yulaf; muz";400;10;60;8;;;;');
  assert.equal(lines[3], '2026-12-02;;Gün;;;;;;;750;;');
  assert.equal(lines[4], '2026-12-01;;Tartı;;;;;;;;;80.5');
  // Formül olarak açılmasın
  const bad = buildCsv([{ date: '2026-12-03', log: { date: '2026-12-03', waterLimit: 0, waterConsumed: 0, calorieGoal: 0, stepsGoal: 0, stepsCount: 0, foodLogs: [{ id: 'x', name: '=HYPERLINK("http://x")', calories: 1, protein: 0, carbs: 0, fat: 0, time: '-1' }], exerciseLogs: [] } }], []);
  assert.match(bad, /;"'=HYPERLINK\(""http:\/\/x""\)";/);
  assert.match(bad, /^\uFEFF[^\n]*\r\n2026-12-03;'-1;/);
});

import { compareWeeks } from '../src/utils/streakCore';
test('haftalık karşılaştırma yalnızca gerçek kayıtlardan', () => {
  const d = (logged: boolean, kcal = 0) => ({ logged, kcal });
  const a = compareWeeks([d(true, 2000), d(true, 1800), d(false), d(true, 2200), d(false), d(true, 2000), d(true, 2000), d(true, 1500), d(false), d(true, 2500), d(false), d(false), d(false), d(false)]);
  assert.deepEqual(a, { now: { days: 5, avgKcal: 2000 }, prev: { days: 2, avgKcal: 2000 }, diffDays: 3 });
  const b = compareWeeks([d(true, 1000), ...Array(13).fill(d(false))]);
  assert.deepEqual(b, { now: { days: 1, avgKcal: 1000 }, prev: null, diffDays: null });
});
