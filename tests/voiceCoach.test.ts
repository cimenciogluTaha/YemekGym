import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exerciseIntro, setDone, restOver } from '../src/utils/voiceCoach.ts';

test('exerciseIntro: kilo ondalığı okunur, süreli harekette tekrar yok', () => {
  assert.equal(exerciseIntro('Squat ', 4, 8, 62.5, false, true), 'İlk hareket: Squat. 4 set, 8 tekrar, 62 virgül 5 kilo.');
  assert.equal(exerciseIntro('Plank', 3, 45, null, true), 'Sıradaki hareket: Plank. 3 set.');
  assert.equal(exerciseIntro('Şınav', 3, 12, 0), 'Sıradaki hareket: Şınav. 3 set, 12 tekrar.');
});

test('setDone: dinlenme süresi dakikaya çevrilir, son sette tebrik', () => {
  assert.equal(setDone(90, false, false), 'Set tamam. 90 saniye dinlen.');
  assert.equal(setDone(180, false, false), 'Set tamam. 3 dakika dinlen.');
  assert.equal(setDone(null, true, false), 'Bu hareket tamam.');
  assert.match(setDone(null, true, true), /Harika iş/);
});

test('restOver: sıradaki set bilgisi', () => {
  assert.equal(restOver('Bench Press', 2, 10, 40), 'Dinlenme bitti. Bench Press, 2. set, 10 tekrar, 40 kilo. Hadi!');
});
