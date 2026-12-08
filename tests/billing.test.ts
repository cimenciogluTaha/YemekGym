import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEvent, entitlementFor, authorized, handleBillingWebhook } from '../lib/billing/revenuecat.ts';

const DAY = 86_400_000;
const ev = (o: Record<string, unknown>) => ({ event: { type: 'INITIAL_PURCHASE', app_user_id: 'abcUID_123', purchased_at_ms: 1_700_000_000_000, expiration_at_ms: 1_700_000_000_000 + 30 * DAY, product_id: 'yemekgym_premium_monthly', environment: 'PRODUCTION', ...o } });

test('parseEvent: geçerli satın alma', () => {
  const e = parseEvent(ev({}))!;
  assert.equal(e.uid, 'abcUID_123');
  assert.equal(e.sandbox, false);
  assert.equal(e.expiresAt, 1_700_000_000_000 + 30 * DAY);
});

test('parseEvent: anonim kullanıcı, tanınmayan olay ve bozuk gövde yok sayılır', () => {
  assert.equal(parseEvent(ev({ app_user_id: '$RCAnonymousID:x1' })), null);
  assert.equal(parseEvent(ev({ type: 'BILLING_ISSUE' })), null);
  assert.equal(parseEvent(ev({ type: 'CANCELLATION' })), null); // iptal dönem sonuna kadar sürer
  assert.equal(parseEvent(ev({ purchased_at_ms: 'x' })), null);
  assert.equal(parseEvent(null), null);
  assert.equal(parseEvent({ event: 'x' }), null);
});

test('entitlementFor: abonelik süresi, süresiz alım, bitiş', () => {
  assert.deepEqual(entitlementFor(parseEvent(ev({}))!), { startedAt: 1_700_000_000_000, days: 30 });
  assert.equal(entitlementFor(parseEvent(ev({ type: 'NON_RENEWING_PURCHASE', expiration_at_ms: null }))!).days, 36_500);
  const now = 1_700_000_000_000 + 40 * DAY;
  const exp = entitlementFor(parseEvent(ev({ type: 'EXPIRATION' }))!, now);
  assert.ok(exp.startedAt + exp.days * DAY <= now); // hak bitmiş sayılır
});

test('authorized: sabit zamanlı, Bearer önekli ya da yalın', () => {
  assert.equal(authorized('Bearer gizli-deger', 'gizli-deger'), true);
  assert.equal(authorized('gizli-deger', 'gizli-deger'), true);
  assert.equal(authorized('Bearer yanlis', 'gizli-deger'), false);
  assert.equal(authorized(undefined, 'gizli-deger'), false);
  assert.equal(authorized('x', ''), false);
});

test('handleBillingWebhook: gizli anahtar yokken kapalı', async () => {
  const old = process.env.REVENUECAT_WEBHOOK_SECRET;
  delete process.env.REVENUECAT_WEBHOOK_SECRET;
  const r = await handleBillingWebhook(ev({}), 'Bearer x');
  assert.equal(r.status, 503);
  if (old !== undefined) process.env.REVENUECAT_WEBHOOK_SECRET = old;
});
