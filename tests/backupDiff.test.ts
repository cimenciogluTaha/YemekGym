import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedKeys, approxSize } from '../src/utils/backupDiff.ts';

test('yalnızca yeni ve değişen anahtarlar gönderilir', () => {
  const cloud = { a: '1', b: '2', silinmis: 'x' };
  assert.deepEqual(changedKeys(cloud, { a: '1', b: '3', c: '4' }), ['b', 'c']);
  assert.deepEqual(changedKeys(cloud, { a: '1', b: '2' }), []);
});

test('boyut tahmini', () => {
  assert.equal(approxSize({ ab: 'xyz' }), 9);
});
