// Premium ilerleme hesapları: kilo eğilimi, hedef tarihi, tahmini 1RM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entryTime, weightTrend, projectGoal, estimate1RM, SAFE_RATE_PER_DAY } from '../src/utils/progress.ts';

const NOW = new Date(2026, 11, 6); // 6 Aralık 2026

test('tarih: iso ve eski "5 Ara" biçimi', () => {
  assert.equal(entryTime({ date: 'x', weight: 80, iso: '2026-12-01' }, NOW), new Date(2026, 11, 1).getTime());
  assert.equal(entryTime({ date: '5 Ara', weight: 80 }, NOW), new Date(2026, 11, 5).getTime());
  assert.equal(entryTime({ date: '3 Şub', weight: 80 }, NOW), new Date(2026, 1, 3).getTime());
  // gelecekte kalıyorsa geçen yıl
  assert.equal(entryTime({ date: '20 Ara', weight: 80 }, NOW), new Date(2025, 11, 20).getTime());
  assert.equal(entryTime({ date: 'bozuk', weight: 80 }, NOW), null);
});

test('eğilim: az kayıt veya kısa aralıkta yok', () => {
  assert.equal(weightTrend([{ date: '1 Ara', weight: 80 }], NOW), null);
  assert.equal(weightTrend([{ date: '1 Ara', weight: 80 }, { date: '4 Ara', weight: 79 }], NOW), null);
});

test('eğilim: haftada 0,5 kg düşüş', () => {
  const h = [0, 7, 14, 21].map((d, i) => ({ date: '', weight: 80 - i * 0.5, iso: `2026-11-${String(1 + d).padStart(2, '0')}` }));
  const t = weightTrend(h, NOW)!;
  assert.ok(Math.abs(t.perDay * 7 + 0.5) < 1e-9);
  assert.equal(t.spanDays, 21);
});

test('hedef: eğilime göre tarih', () => {
  const p = projectGoal(78, 75, { perDay: -0.5 / 7 }, NOW);
  assert.equal(p.status, 'eta');
  if (p.status === 'eta') { assert.equal(p.days, 42); assert.equal(p.basis, 'trend'); assert.equal(p.perWeek, -0.5); }
});

test('hedef: ters yön, yatay, ulaşıldı, güvenli hız', () => {
  assert.equal(projectGoal(78, 75, { perDay: 0.05 }, NOW).status, 'wrongWay');
  assert.equal(projectGoal(78, 75, { perDay: -0.001 }, NOW).status, 'flat');
  assert.equal(projectGoal(75.1, 75, null, NOW).status, 'reached');
  const s = projectGoal(70, 72, null, NOW);
  assert.equal(s.status, 'eta');
  if (s.status === 'eta') { assert.equal(s.basis, 'safe'); assert.equal(s.days, Math.ceil(2 / SAFE_RATE_PER_DAY)); }
});

test('1RM: Epley, 1 tekrar = ağırlık, 12 tekrarda kesilir', () => {
  assert.equal(estimate1RM(100, 1), 100);
  assert.equal(estimate1RM(100, 5), 116.7);
  assert.equal(estimate1RM(50, 20), estimate1RM(50, 12));
  assert.equal(estimate1RM(0, 5), 0);
  assert.equal(estimate1RM(60, 0), 0);
});

import { adaptiveTarget } from '../src/utils/progress.ts';
test('uyarlanan hedef: eğilimden gerçek harcama', () => {
  // 2200 kcal yiyip haftada 0,5 kg veriyor → harcama ≈ 2200 + 550 = 2750
  const r = adaptiveTarget(Array(14).fill(2200), { perDay: -0.5 / 7, spanDays: 21 }, -1)!;
  assert.equal(r.tdee, 2750);
  assert.equal(r.target, 2250); // 2750 − 500
  assert.equal(adaptiveTarget(Array(14).fill(2200), { perDay: 0, spanDays: 21 }, 0)!.target, 2200);
  assert.equal(adaptiveTarget(Array(14).fill(2200), { perDay: 0, spanDays: 21 }, 1)!.target, 2500);
});
test('uyarlanan hedef: yetersiz veri ya da eksik günler', () => {
  assert.equal(adaptiveTarget(Array(9).fill(2000), { perDay: 0, spanDays: 21 }, 0), null);
  assert.equal(adaptiveTarget(Array(14).fill(2000), { perDay: 0, spanDays: 10 }, 0), null);
  assert.equal(adaptiveTarget([...Array(10).fill(2000), 300, 400], { perDay: 0, spanDays: 21 }, 0)!.days, 10);
  assert.equal(adaptiveTarget(Array(14).fill(900), { perDay: 0, spanDays: 21 }, 0), null);
});

import { suggestNextSet } from '../src/utils/progress.ts';
test('kademeli yüklenme önerisi', () => {
  assert.deepEqual(suggestNextSet('Bench Press', [{ kg: 60, reps: 8 }]), { kg: 60, reps: 9, kind: 'add-rep', note: '10 tekrara kadar aynı ağırlıkta tekrar artır.' });
  assert.equal(suggestNextSet('Bench Press', [{ kg: 60, reps: 10 }])!.kg, 62.5);
  assert.equal(suggestNextSet('Squat', [{ kg: 100, reps: 12 }])!.kg, 105);
  assert.equal(suggestNextSet('Squat', [{ kg: 40, reps: 10 }])!.kg, 42.5);
  const d = suggestNextSet('Bench Press', [{ kg: 50, reps: 5 }, { kg: 60, reps: 6 }, { kg: 60, reps: 8 }])!;
  assert.equal(d.kind, 'deload'); assert.equal(d.kg, 45);
  assert.equal(suggestNextSet('X', []), null);
});

import { smoothWeights } from '../src/utils/progress.ts';

test('smoothWeights: günlük oynamaları bastırır, eğilimi korur', () => {
  const s = smoothWeights([80, 81.5, 79.8, 80.6, 79.4, 79.9]);
  assert.equal(s[0], 80);
  // ham veri 2,1 kg aralıkta oynuyor; yumuşatılmış çizgi çok daha dar kalır
  assert.ok(Math.max(...s) - Math.min(...s) < 0.8);
  assert.equal(s.length, 6);
  // geçersiz kayıt öncekini taşır
  assert.deepEqual(smoothWeights([0, 70, NaN]), [0, 70, 70]);
});

import { trainingBlock, deloadTarget } from '../src/utils/progress.ts';

test('trainingBlock: 4 haftalık döngü, 4. hafta deload', () => {
  const d = (y: number, m: number, day: number) => new Date(y, m, day, 18).getTime();
  // 1 Kasım'dan beri haftada 3 gün
  const days: number[] = [];
  for (let i = 0; i < 40; i += 2) days.push(d(2026, 10, 1 + i));
  const w1 = trainingBlock(days, d(2026, 10, 3))!;
  assert.equal(w1.week, 1); assert.equal(w1.deload, false);
  const w4 = trainingBlock(days, d(2026, 10, 24))!;
  assert.equal(w4.week, 4); assert.equal(w4.deload, true);
  assert.equal(new Date(w4.deloadStartsAt).getDate(), 22);
  const next = trainingBlock(days, d(2026, 10, 30))!;
  assert.equal(next.week, 1); // yeni döngü
});

test('trainingBlock: 14 günden uzun ara bloğu sıfırlar; elle yeniden başlatma', () => {
  const d = (m: number, day: number) => new Date(2026, m, day, 18).getTime();
  const days = [d(9, 1), d(9, 3), d(9, 5), d(10, 1), d(10, 3)]; // Ekim ile Kasım arası 27 gün boşluk
  assert.equal(trainingBlock(days, d(10, 3))!.week, 1);
  assert.equal(trainingBlock(days, d(10, 20)), null); // 17 gün ara
  assert.equal(trainingBlock([], d(10, 3)), null);
  const ws = [d(10, 1), d(10, 8), d(10, 15), d(10, 22)];
  assert.equal(trainingBlock(ws, d(10, 23))!.week, 4);
  assert.equal(trainingBlock(ws, d(10, 23), d(10, 21))!.week, 1);
});

test('deloadTarget: %10 hafif, set yarıya', () => {
  assert.deepEqual(deloadTarget(100, 8, 4), { kg: 90, reps: 8, sets: 2 });
  assert.deepEqual(deloadTarget(22.5, 10, 3), { kg: 20, reps: 10, sets: 2 });
  assert.deepEqual(deloadTarget(0, 12, 1), { kg: 0, reps: 12, sets: 1 });
});
