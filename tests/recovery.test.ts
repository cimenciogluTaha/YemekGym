import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addRhr, rhrBaseline, recoveryScore, trainingAdvice } from '../src/utils/recovery.ts';

test('addRhr: geçersizi atar, 30 günü aşanı siler', () => {
  let h = {};
  assert.equal(addRhr(h, '2026-12-01', 200), h);
  for (let i = 0; i < 35; i++) h = addRhr(h, new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), 60);
  assert.equal(Object.keys(h).length, 30);
  assert.ok(!('2026-11-01' in h) && '2026-12-05' in h);
});

test('rhrBaseline: bugün hariç medyan, en az 5 gün', () => {
  const h = { '2026-12-01': 60, '2026-12-02': 62, '2026-12-03': 58, '2026-12-04': 61 };
  assert.equal(rhrBaseline(h, '2026-12-09'), null);
  const h2 = { ...h, '2026-12-05': 59, '2026-12-09': 90 };
  assert.equal(rhrBaseline(h2, '2026-12-09'), 60);
});

test('recoveryScore: kişisel ortalamadan yükselen nabız puanı düşürür', () => {
  const good = recoveryScore(450, 60, 60)!;
  const high = recoveryScore(450, 68, 60)!;
  assert.equal(good, 100);
  assert.equal(high, 60);
  assert.equal(recoveryScore(null, 60, 60), null);
  // ortalama yoksa mutlak eşik: 55 bpm tam puan
  assert.equal(recoveryScore(450, 55), 100);
});

test('trainingAdvice: skor ve kas yorgunluğu birlikte', () => {
  assert.equal(trainingAdvice(90, 0.1, ['Göğüs']).intensity, 'push');
  assert.equal(trainingAdvice(90, 0.7, []).intensity, 'light');
  assert.equal(trainingAdvice(40, 0, []).intensity, 'rest');
  assert.equal(trainingAdvice(55, 0.7, []).intensity, 'rest');
  assert.equal(trainingAdvice(null, 0.2, ['Sırt']).intensity, 'normal');
  assert.match(trainingAdvice(70, 0.2, ['Sırt', 'Bacak']).text, /Sırt, Bacak/);
});
