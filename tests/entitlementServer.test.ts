import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expiresFromDoc, PREMIUM_ACTIONS, hasPremium } from '../lib/ai/entitlement.ts';
import { toEntitlement } from '../src/utils/entitlement.ts';

const DAY = 86_400_000;
const doc = (plan: string, startedIso: string, days: number) => ({
  fields: { plan: { stringValue: plan }, startedAt: { timestampValue: startedIso }, days: { integerValue: String(days) } },
});

test('sunucu hak hesabı uygulamayla aynı', () => {
  const iso = '2026-12-01T10:00:00Z';
  const t = Date.parse(iso);
  assert.equal(expiresFromDoc(doc('trial', iso, 14)), t + 14 * DAY);
  assert.equal(expiresFromDoc(doc('premium', iso, 30)), toEntitlement({ plan: 'premium', startedAt: t, days: 30 }).expiresAt);
  // geri alınmış (0 gün), bilinmeyen plan, boş belge: hak yok
  assert.equal(expiresFromDoc(doc('premium', iso, 0)), null);
  assert.equal(expiresFromDoc(doc('admin', iso, 30)), null);
  assert.equal(expiresFromDoc({}), null);
  for (const a of ['generate-health-report', 'scan-receipt', 'budget-list']) assert.ok(PREMIUM_ACTIONS.has(a), a);
  for (const a of ['analyze-shopping-list', 'pantry-menu']) assert.ok(!PREMIUM_ACTIONS.has(a), a);
  assert.ok(!PREMIUM_ACTIONS.has('voice-coach'));
});

test('geçersiz kullanıcı kimliği premium sayılmaz', async () => {
  const saved = process.env.FIREBASE_SERVICE_ACCOUNT;
  process.env.FIREBASE_SERVICE_ACCOUNT = '{}';
  try {
    assert.equal(await hasPremium('../users/x'), false);
  } finally {
    if (saved === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT; else process.env.FIREBASE_SERVICE_ACCOUNT = saved;
  }
});
