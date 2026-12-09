import test from 'node:test';
import assert from 'node:assert/strict';
import { calorieFloor, evaluatePlan, macrosFor, scalePlan, type AdjustInput } from '../src/utils/planAdjust';
import { planInOtherLanguage } from '../src/utils/planLang';
import { parseWeight, upsertWeight } from '../src/utils/weightLog';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 20, 9).getTime();
const iso = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Başlangıç kilosundan haftalık hızla, belirtilen gün önceleri için tartılar */
const series = (start: number, perWeek: number, agos = [14, 11, 8, 4, 0]) =>
  agos.map((a) => ({ date: '', iso: iso(NOW - a * DAY), weight: Math.round((start + (perWeek / 7) * (agos[0] - a)) * 10) / 10 }));
const run = (p: Partial<AdjustInput>) => evaluatePlan({
  history: series(80, 0), body: { age: 30, gender: 'Erkek', height: 178, targetWeight: 74 },
  calorieGoal: 2280, since: NOW - 15 * DAY, intakes: [], now: NOW, ...p,
});

test('kilo verirken yerinde sayınca kalori en fazla 150 azalır', () => {
  const v = run({});
  assert.deepEqual(v.kind === 'change' && [v.from, v.to], [2280, 2130]);
});

test('program ile uygulama hedefi farklıyken azaltma programı büyütmez, artırma küçültmez', () => {
  const down = run({ calorieGoal: 2500, planCalories: 2300 });
  assert.deepEqual(down.kind === 'change' && [down.from, down.to], [2300, 2150]);
  const up = run({ history: series(80, -1.4), calorieGoal: 2500, planCalories: 2300 });
  assert.ok(up.kind === 'change' && up.from === 2500 && up.to > 2500);
});

test('uygun hızda program değişmez', () => {
  assert.equal(run({ history: series(80, -0.5) }).kind, 'keep');
});

test('çok hızlı kilo kaybında kalori artar', () => {
  const v = run({ history: series(80, -1.4) });
  assert.ok(v.kind === 'change' && v.to > v.from && v.to <= v.from + 150);
});

test('kilo alma hedefinde yerinde sayınca kalori artar, çok hızlıysa azalır', () => {
  const body = { age: 25, gender: 'Erkek', height: 180, targetWeight: 80 };
  const slow = run({ body, history: series(70, 0), calorieGoal: 2600 });
  assert.ok(slow.kind === 'change' && slow.to > 2600);
  const fast = run({ body, history: series(70, 1), calorieGoal: 3000 });
  assert.ok(fast.kind === 'change' && fast.to < 3000);
});

test('yetersiz, kısa süreli ya da eski tartıyla öneri yapılmaz', () => {
  assert.equal(run({ history: series(80, 0, [12, 0]) }).kind, 'needData');
  assert.equal(run({ history: series(80, 0, [5, 3, 0]) }).kind, 'needData');
  assert.equal(run({ history: series(80, 0, [26, 20, 12]), since: NOW - 40 * DAY }).kind, 'needData');
});

test('son değişiklikten önceki tartılar sayılmaz: üst üste kısmaz', () => {
  const v = run({ since: NOW - 6 * DAY });
  assert.ok(v.kind === 'needData' && v.have === 2);
});

test('kayıtlar hedefin üstündeyse kalori azaltmak yerine uyum önerilir', () => {
  const v = run({ intakes: Array(8).fill(2700) });
  assert.ok(v.kind === 'adherence' && v.over && v.avg === 2700);
  const fast = run({ history: series(80, -1.4), intakes: Array(8).fill(1700) });
  assert.ok(fast.kind === 'adherence' && !fast.over);
});

test('güvenli alt sınırın altına inilmez', () => {
  const body = { age: 30, gender: 'Kadın', height: 160, targetWeight: 55 };
  const floor = calorieFloor(65, body);
  assert.ok(floor >= 1200);
  assert.equal(run({ body, history: series(65, 0), calorieGoal: floor }).kind, 'floor');
  const v = run({ body, history: series(65, 0), calorieGoal: floor + 80 });
  assert.ok(v.kind === 'change' && v.to === floor);
});

test('zayıf, sağlıksız hedefli ya da 18 yaş altı kullanıcıda kalori azaltılmaz', () => {
  const why = (body: any, kg: number) => { const v = run({ body, history: series(kg, 0) }); return v.kind === 'unsafe' && v.why; };
  assert.equal(why({ age: 30, gender: 'Kadın', height: 170, targetWeight: 48 }, 52), 'underweight');
  assert.equal(why({ age: 30, gender: 'Kadın', height: 170, targetWeight: 50 }, 60), 'target');
  assert.equal(why({ age: 16, gender: 'Erkek', height: 178, targetWeight: 70 }, 80), 'minor');
});

test('hedef kilo yoksa öneri yok; eksik profil çökmez', () => {
  assert.equal(run({ body: {} }).kind, 'noTarget');
  assert.equal(run({ body: { targetWeight: 74 } }).kind, 'change');
});

test('makrolar: protein korunur, toplam yeni kaloriye denk gelir', () => {
  const m = macrosFor(2130, { protein: 160, carbs: 268, fat: 63, fiber: 28 });
  assert.equal(m.protein, 160);
  assert.equal(m.fiber, 28);
  assert.ok(Math.abs(m.protein * 4 + m.carbs * 4 + m.fat * 9 - 2130) <= 10);
});

test('program ölçeklenir, asıl kayıt değişmez', () => {
  const plan = { dailyCalories: 2000, protein: 150, carbs: 200, fat: 60, days: [{ meals: [{ calories: 500, protein: 40, carbs: 50, fat: 15 }] }] };
  const r = scalePlan(plan, 1800);
  assert.equal(r.factor, 0.9);
  assert.equal(r.plan.days[0].meals[0].calories, 450);
  assert.equal(plan.days[0].meals[0].calories, 500);
  assert.equal(scalePlan(plan, undefined).plan, plan);
});

test('tartı girişi: virgül kabul edilir, aynı gün güncellenir', () => {
  assert.equal(parseWeight(' 72,44 '), 72.4);
  assert.equal(parseWeight('7'), null);
  assert.equal(parseWeight('abc'), null);
  const now = new Date(NOW);
  const a = upsertWeight([], 80, now);
  const b = upsertWeight(a, 79.5, now);
  assert.equal(b.length, 1);
  assert.equal(b[0].weight, 79.5);
});

test('program dili: kayıtlı dil ya da metinlerden anlaşılır, standart şablon sayılmaz', () => {
  const mk = (name: string, x = {}) => ({ isAI: true, plan: { summary: name, days: [{ tip: name, meals: [{ name }] }] }, ...x });
  assert.equal(planInOtherLanguage(mk('Mercimek çorbası'), 'en'), true);
  assert.equal(planInOtherLanguage(mk('Mercimek çorbası'), 'tr'), false);
  assert.equal(planInOtherLanguage(mk('Lentil soup'), 'tr'), true);
  assert.equal(planInOtherLanguage(mk('Lentil soup'), 'en'), false);
  assert.equal(planInOtherLanguage(mk('Mercimek çorbası', { isAI: false }), 'en'), false);
  assert.equal(planInOtherLanguage(mk('Börek and salad', { lang: 'en' }), 'en'), false);
});
