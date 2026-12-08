import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultPair, pairSummary, photoDue, sortPhotos, type ProgressPhoto } from '../src/utils/progressPhotos.ts';

const DAY = 86_400_000;
const p = (id: string, t: number, weight?: number): ProgressPhoto => ({ id, uid: 'u', takenAt: t, dataUrl: '', weight });

test('sıralama ve varsayılan çift: ilk ve son', () => {
  const list = [p('c', 3 * DAY), p('a', 1 * DAY), p('b', 2 * DAY)];
  assert.deepEqual(sortPhotos(list).map((x) => x.id), ['a', 'b', 'c']);
  assert.deepEqual(defaultPair(list)!.map((x) => x.id), ['a', 'c']);
  assert.equal(defaultPair([p('a', 1)]), null);
});

test('özet: süre ve kilo farkı, sıra fark etmez', () => {
  assert.equal(pairSummary(p('a', 0, 80), p('b', 28 * DAY, 77.5)), '4 hafta arayla · kilo -2,5 kg');
  assert.equal(pairSummary(p('b', 28 * DAY, 77.5), p('a', 0, 80)), '4 hafta arayla · kilo -2,5 kg');
  assert.equal(pairSummary(p('a', 0, 70), p('b', 5 * DAY, 71)), '5 gün arayla · kilo +1 kg');
  assert.equal(pairSummary(p('a', 0), p('b', 10 * DAY)), '10 gün arayla');
});

test('haftalık fotoğraf önerisi', () => {
  const now = 100 * DAY;
  assert.equal(photoDue([], now), true);
  assert.equal(photoDue([p('a', now - 3 * DAY)], now), false);
  assert.equal(photoDue([p('a', now - 8 * DAY)], now), true);
});
