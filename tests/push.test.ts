// Anlık bildirim yetki kontrolü: yalnızca gerçek ve yeni olaylar, yalnızca gönderen taraf tetikleyebilir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFor } from '../lib/push/notify.ts';

const NOW = Date.parse('2026-12-06T12:00:00Z');
const ts = (ms: number) => ({ timestampValue: new Date(ms).toISOString() });
const s = (v: string) => ({ stringValue: v });

function mockFirestore(docs: Record<string, Record<string, any>>) {
  globalThis.fetch = (async (url: string) => {
    const path = decodeURIComponent(String(url)).split('/documents/')[1];
    const d = docs[path];
    return d
      ? new Response(JSON.stringify({ fields: d }), { status: 200 })
      : new Response('{}', { status: 404 });
  }) as any;
}

const fr = (status: string, createdAt = NOW - 60_000) => ({
  'friendRequests/r1': { senderId: s('alice'), receiverId: s('bob'), status: s(status), createdAt: ts(createdAt) },
  'publicProfiles/alice': { displayName: s('Alice') },
  'publicProfiles/bob': { displayName: s('Bob') },
});

test('arkadaşlık isteği: gönderen tetikler, alıcıya gider', async () => {
  mockFirestore(fr('pending'));
  const p = await planFor('friendRequest', 'r1', 'alice', 't', NOW);
  assert.equal(p?.to, 'bob');
  assert.match(p!.body, /Alice/);
  assert.equal(p?.dedupe, 'fr_alice_bob_2026-12-06');
});

test('arkadaşlık isteği: başkası tetikleyemez, eski istek bildirilmez', async () => {
  mockFirestore(fr('pending'));
  assert.equal(await planFor('friendRequest', 'r1', 'mallory', 't', NOW), null);
  assert.equal(await planFor('friendRequest', 'r1', 'bob', 't', NOW), null);
  mockFirestore(fr('pending', NOW - 3_600_000));
  assert.equal(await planFor('friendRequest', 'r1', 'alice', 't', NOW), null);
  mockFirestore({});
  assert.equal(await planFor('friendRequest', 'yok', 'alice', 't', NOW), null);
});

test('kabul: yalnızca alıcı tetikler, gönderene gider', async () => {
  mockFirestore(fr('accepted'));
  assert.equal((await planFor('friendAccepted', 'r1', 'bob', 't', NOW))?.to, 'alice');
  assert.equal(await planFor('friendAccepted', 'r1', 'alice', 't', NOW), null);
  mockFirestore(fr('pending'));
  assert.equal(await planFor('friendAccepted', 'r1', 'bob', 't', NOW), null);
});

test('düello: meydan okuyan tetikler, isim kırpılır', async () => {
  mockFirestore({
    'duels/d1': { challengerId: s('alice'), challengerName: s('A'.repeat(200)), challengedId: s('bob'), status: s('active'), createdAt: ts(NOW - 1000) },
  });
  const p = await planFor('duel', 'd1', 'alice', 't', NOW);
  assert.equal(p?.to, 'bob');
  assert.ok(p!.body.length < 80);
  assert.equal(await planFor('duel', 'd1', 'bob', 't', NOW), null);
});

import { dayKey, usageDocId } from '../lib/ai/quota.ts';
test('günlük kota anahtarı Türkiye saatine göre', () => {
  // 2026-12-06 22:30 UTC = 7 Aralık 01:30 İstanbul
  assert.equal(dayKey(new Date(Date.UTC(2026, 11, 6, 22, 30))), '2026-12-07');
  assert.equal(dayKey(new Date(Date.UTC(2026, 11, 6, 20, 0))), '2026-12-06');
  assert.equal(usageDocId('abc', new Date(Date.UTC(2026, 11, 6, 12))), 'abc_2026-12-06');
});
