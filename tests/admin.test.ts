// Yönetici yardımcıları: davet kodu üretimi ve hak durumunun okunması.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genInviteCode, describeEntitlement } from '../src/utils/entitlement.ts';

const DAY = 86_400_000;

test('davet kodu: 12 karakter, karışabilen harf yok, kurallardaki kimlik desenine uyar', () => {
  for (let i = 0; i < 200; i++) {
    const c = genInviteCode();
    assert.equal(c.length, 12);
    assert.match(c, /^[A-HJ-NP-Z2-9]+$/);
    assert.doesNotMatch(c, /[01OIL]/);
  }
  assert.equal(new Set(Array.from({ length: 500 }, () => genInviteCode())).size, 500);
});

test('davet kodu: sapma eşiğinin üstündeki rastgele değerler atlanır', () => {
  let n = 0;
  const rand = (a: Uint32Array) => { a.fill(n++ === 0 ? 0xFFFFFFFF : 0); return a; };
  assert.equal(genInviteCode(4, rand), 'AAAA');
});

test('hak durumu', () => {
  const now = Date.UTC(2026, 11, 6);
  assert.deepEqual(describeEntitlement(null, now), { label: 'Yok', active: false, daysLeft: 0 });
  assert.equal(describeEntitlement({ plan: 'premium', startedAt: now - DAY, days: 30 }, now).label, 'Premium · 29 gün');
  assert.equal(describeEntitlement({ plan: 'trial', startedAt: now - 20 * DAY, days: 14 }, now).label, 'Deneme (bitti)');
  assert.equal(describeEntitlement({ plan: 'premium', startedAt: now, days: 0 }, now).label, 'Premium (geri alındı)');
  assert.equal(describeEntitlement({ plan: 'invite', startedAt: now, days: 30 }, now).active, true);
});
