import test from 'node:test';
import assert from 'node:assert/strict';
import { spaceOut } from '../src/utils/reminderPlan';

const n = (id: string, h: number, m: number, rank: number) => ({ id, at: new Date(2026, 11, 23, h, m), rank });
const ids = (l: { id: string }[]) => l.map((x) => x.id);

test('hiç kayıt yoksa akşam yalnızca seri uyarısı gelir', () => {
  assert.deepEqual(ids(spaceOut([n('öğle', 13, 30, 1), n('akşam', 20, 30, 1), n('protein', 19, 0, 2), n('seri', 21, 30, 0)])), ['öğle', 'seri']);
});
test('akşam yemeği eksikse protein uyarısı ayrıca gelmez', () => {
  assert.deepEqual(ids(spaceOut([n('hareket', 16, 0, 3), n('protein', 19, 0, 2), n('akşam', 20, 30, 1)])), ['hareket', 'akşam']);
});
test('yakın olanlardan önemsizi elenir, uzak olan kalır, boş liste boş döner', () => {
  assert.deepEqual(ids(spaceOut([n('öğle', 13, 30, 1), n('hareket', 16, 0, 3), n('protein', 19, 0, 2)])), ['öğle', 'protein']);
  assert.deepEqual(spaceOut([]), []);
});
