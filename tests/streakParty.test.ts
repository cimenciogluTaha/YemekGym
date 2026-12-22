import test from 'node:test';
import assert from 'node:assert/strict';
import { partyStep } from '../src/utils/streakParty';

test('Filiz 7. günü bir kez kutlar', () => {
  assert.deepEqual(partyStep(0, 6, true), { party: null, last: 0 });
  assert.deepEqual(partyStep(0, 7, true), { party: 7, last: 7 });
  assert.deepEqual(partyStep(7, 7, true), { party: null, last: 7 });
  assert.deepEqual(partyStep(7, 7, false), { party: null, last: 7 }); // ertesi sabah
  assert.deepEqual(partyStep(7, 6, false), { party: null, last: 7 }); // kayıt silindi
  assert.deepEqual(partyStep(7, 14, true), { party: 14, last: 14 });
});

test('bugün kayıt yoksa ya da gün tam denk gelmiyorsa kutlama yok; seri bozulunca baştan başlar', () => {
  assert.equal(partyStep(0, 7, false).party, null);
  assert.equal(partyStep(0, 20, true).party, null); // yeni telefon: eski seri geri yüklendi
  assert.deepEqual(partyStep(7, 1, true), { party: null, last: 0 });
  assert.equal(partyStep(0, 7, true).party, 7);
});
