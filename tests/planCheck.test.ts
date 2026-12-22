import test from 'node:test';
import assert from 'node:assert/strict';
import { fixPlan, honestCalories, isTraining } from '../lib/ai/planCheck';
import { FALLBACK_WEEKLY_PLAN } from '../lib/ai/fallbacks';
import { equipmentAllows } from '../lib/training/catalog';
import { matchExercise } from '../lib/training/names';

const rest = { focus: 'Dinlenme', workout: { title: 'Dinlenme', exercises: ['30 dk yürüyüş'] }, meals: [], tip: '' };
const day = (title: string, exercises: string[]) => ({ focus: title, workout: { title, exercises }, meals: [], tip: title });
const A = day('A', ['Dumbbell Bench Press 4x10', 'Dumbbell Fly 3x12', 'Plank 3x45s']), B = day('B', ['Goblet Squat 4x10', 'Lunge 3x12/yan', 'Calf Raise 3x20']);

test('eksik antrenman günü programın kendi antrenmanıyla tamamlanır', () => {
  const p = fixPlan({ days: [A, rest, B, rest, A, rest, rest] }, 4);
  assert.equal(p.days.filter(isTraining).length, 4);
  assert.ok(["A", "B"].includes(p.days[1].workout.title));
  for (const d of p.days.filter(isTraining)) assert.ok(['A', 'B'].includes(d.workout.title));
  assert.equal(fixPlan({ days: Array(7).fill(rest) }, 4).days.filter(isTraining).length, 0); // uydurma antrenman eklenmez
  assert.equal(fixPlan(null, 4), null);
});

test('kalori makrolarla tutmuyorsa makrolardan hesaplanır', () => {
  assert.equal(honestCalories(490, 28, 94, 9), 569);
  assert.equal(honestCalories(400, 25, 45, 12), 400);
  assert.equal(honestCalories(300, 0, 0, 0), 300);
});

test('yedek program eldeki ekipmana uyar', () => {
  for (const eq of ['vucut', 'dumbbell', 'salon'] as const) for (const n of [2, 4, 6]) {
    const p = FALLBACK_WEEKLY_PLAN(null, n, eq), t = p.days.filter(isTraining);
    assert.equal(t.length, n, `${eq} ${n}`);
    for (const d of t) for (const x of d.workout.exercises) {
      const m = matchExercise(x.replace(/ \d+x.*$/, ''));
      if (m) assert.ok(equipmentAllows(eq, m.equipment), `${eq}: ${x}`);
    }
  }
});

test('eksik ipucu ve odak planı bozmaz', () => {
  const p = fixPlan({ days: [{ ...A, tip: undefined, focus: undefined }] }, 4) as any;
  assert.equal(p.days[0].tip, ''); assert.equal(p.days[0].focus, 'A');
});

test('öğün değeri porsiyonlardan, tablodan hesaplanır', async () => {
  const { mealFromTable } = await import('../lib/ai/planCheck.ts');
  const m = mealFromTable('150 g somon, 150 g brokoli, 1 tatlı kaşığı tereyağı')!;
  assert.ok(m.fat > 15 && m.calories > 350); // model "0 g yağ, 248 kcal" yazmıştı
  assert.equal(mealFromTable('Menemen ve bilinmeyen şey'), null);
  assert.equal(mealFromTable('Menemen'), null);
  for (const n of ['150 g yağsız dana kıyma', '200 g zeytinyağlı kabak yemeği', '100 g coconut flour', '1 porsiyon yoğurtlu semizotu salatası']) assert.equal(mealFromTable(n), null, n);
  assert.ok(mealFromTable('120 g ızgara tavuk göğsü, 100 g haşlanmış pirinç'));
});

test('gün toplamı hedefe porsiyonla yaklaştırılır, sayı uydurulmaz', async () => {
  const { fitDay, mealFromTable } = await import('../lib/ai/planCheck.ts');
  const day = ['200 g yulaf, 200 g yoğurt', '300 g ızgara tavuk göğsü, 200 g pirinç pilavı'].map((name) => ({ name, ...mealFromTable(name)! }));
  const before = day.reduce((a, m) => a + m.calories, 0);
  const out = fitDay(day, Math.round(before * 0.75)), sum = out.reduce((a, m) => a + m.calories, 0);
  assert.ok(Math.abs(sum - before * 0.75) < before * 0.06);
  for (const m of out) assert.equal(m.calories, mealFromTable(m.name)!.calories);
  assert.match(fitDay(day, 100)[0].name, /^120 g/); // en az 0,6 kat
});
