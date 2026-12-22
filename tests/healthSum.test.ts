import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyTotals } from '../src/utils/healthSum';
const day = (s: string) => s.slice(0, 10);

test('telefon ve saatin aynı adımı iki kez sayılmaz', () => {
  const r = dailyTotals([
    { value: 3000, startDate: '2026-12-22T08:00', sourceName: 'Saat' }, { value: 1500, startDate: '2026-12-22T09:00', sourceName: 'Saat' },
    { value: 4000, startDate: '2026-12-22T08:00', sourceName: 'Telefon' }, { value: 900, startDate: '2026-12-21T08:00', sourceId: 'x' },
  ], day);
  assert.deepEqual(r.get('2026-12-22'), { total: 4500, source: 'Saat' });
  assert.equal(r.get('2026-12-21')?.total, 900);
});
test('kayıt yoksa gün hiç oluşmaz (0 uydurulmaz)', () => {
  assert.equal(dailyTotals([], day).size, 0);
  assert.equal(dailyTotals([{ value: NaN, startDate: '2026-12-22' }, { value: 0, startDate: '2026-12-22' }], day).size, 0);
});
