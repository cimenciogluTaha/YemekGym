import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES, equipmentAllows } from '../lib/training/catalog';
import { equipmentOf, exercisesIn, matchExercise, namesFor } from '../lib/training/names';
import * as fallbacks from '../lib/ai/fallbacks';
import { sexOf } from '../src/utils/figureSex';

test('her kütüphane adı kendisiyle eşleşir (set yazılmış haliyle de)', () => {
  for (const e of EXERCISES) {
    assert.equal(matchExercise(e.name)?.name, e.name);
    assert.equal(matchExercise(`${e.name} 3x12`)?.name, e.name);
  }
});

test('yapay zekânın farklı yazdığı adlar tanınır', () => {
  for (const [raw, want] of [['Push-Up (Şınav)', 'Şınav'], ['Squat (Çömelme)', 'Squat'], ['Yarım Mekik (Ab Crunch)', 'Crunch'], ['Glute Bridge', 'Glute Köprü'],
    ['BENCH PRESS 4x8', 'Bench Press'], ['Vücut Ağırlığı Squat', 'Squat (Vücut ağırlığı)'], ['Superman Egzersizi', 'Superman'], ['Dumbbell Row (Su Şişesi İle)', 'Tek Kol Dumbbell Row'], ['Plank 3x45 sn', 'Plank']])
    assert.equal(matchExercise(raw)?.name, want, raw);
});

test('farklı hareket benzeriyle karıştırılmaz', () => {
  for (const raw of ['Incline Bench Press', 'Bulgarian Split Squat', 'Mountain Climbers', 'Front Squat', 'Sumo Deadlift', '30 dk yürüyüş', '', null, 'constructor'])
    assert.equal(matchExercise(raw), null, String(raw));
});

test('koçun cümlesindeki hareketler bulunur, uzun ad kısasından önce gelir', () => {
  assert.deepEqual(exercisesIn('Önce Goblet Squat, sonra Romanian Deadlift yap.').map((e) => e.name), ['Goblet Squat', 'Romanian Deadlift']);
  assert.deepEqual(exercisesIn('Bugün bol su iç ve dinlen.'), []);
});

test('ekipman metni doğru okunur, liste ekipmana uyar', () => {
  assert.equal(equipmentOf('Ekipmansız (Kendi Ağırlığınla)'), 'vucut');
  assert.equal(equipmentOf('Kapsamlı Spor Salonu Üyeliği'), 'salon');
  assert.equal(equipmentOf('Temel Direnç Lastiği & Dumbbell'), 'dumbbell');
  assert.equal(equipmentOf('Evde dambıl'), 'dumbbell');
  for (const eq of ['vucut', 'dumbbell', 'salon'] as const) for (const n of namesFor(eq)) assert.ok(equipmentAllows(eq, matchExercise(n)!.equipment), n);
});

test('yedek programlardaki her hareketi figür gösterebilir ve ekipmana uyar', () => {
  for (const w of Object.values(fallbacks.FALLBACK_WORKOUTS)) for (const e of w.exercises) assert.equal(matchExercise(e.name)?.name, e.name);
  for (const eq of ['Ekipmansız', 'Dumbbell', 'Spor salonu']) for (const e of fallbacks.FALLBACK_FITNESS_PLAN('', '', eq).exercises)
    assert.ok(equipmentAllows(equipmentOf(eq), matchExercise(e.name)!.equipment), e.name);
  for (const d of fallbacks.FALLBACK_WEEKLY_PLAN(null, 4).days) if (d.focus !== 'Dinlenme') for (const x of d.workout.exercises) if (!/yürüyüş/.test(x)) assert.ok(matchExercise(x), x);
});

test('figür kayıttaki cinsiyete göre gelir', () => {
  assert.equal(sexOf('Kadın'), 'woman'); assert.equal(sexOf('Erkek'), 'man'); assert.equal(sexOf(undefined), 'man');
});
