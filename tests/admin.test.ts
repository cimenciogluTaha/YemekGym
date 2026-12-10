// Yönetici yardımcıları: davet kodu üretimi ve hak durumunun okunması.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genInviteCode, describeEntitlement, premiumDaysAfter } from '../src/utils/entitlement.ts';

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
  assert.equal(describeEntitlement({ plan: 'trial', startedAt: now - 20 * DAY, days: 14 }, now).label, 'Deneme (kaldırıldı)');
  assert.equal(describeEntitlement({ plan: 'trial', startedAt: now, days: 14 }, now).active, false);
  assert.equal(describeEntitlement({ plan: 'premium', startedAt: now, days: 0 }, now).label, 'Premium (geri alındı)');
  assert.equal(describeEntitlement({ plan: 'invite', startedAt: now, days: 30 }, now).active, true);
});

test('premium ekleme: kalan süre korunur, 400 gün sınırı, 0 geri alır', () => {
  const now = Date.UTC(2026, 11, 6);
  assert.equal(premiumDaysAfter(null, 30, now), 30);
  assert.equal(premiumDaysAfter({ plan: 'premium', startedAt: now - 10 * DAY, days: 210 }, 30, now), 230);
  assert.equal(premiumDaysAfter({ plan: 'trial', startedAt: now - 4 * DAY, days: 14 }, 30, now), 30);
  assert.equal(premiumDaysAfter({ plan: 'premium', startedAt: now, days: 390 }, 365, now), 400);
  assert.equal(premiumDaysAfter({ plan: 'trial', startedAt: now - 40 * DAY, days: 14 }, 90, now), 90);
  assert.equal(premiumDaysAfter({ plan: 'premium', startedAt: now, days: 100 }, 0, now), 0);
});
