import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
const m = await import('../src/utils/blockList');

test('engelle, aynı kişiyi çoğaltma, engeli kaldır', () => {
  m.blockUser('a', 'Ayşe'); m.blockUser('b', 'B'); m.blockUser('a', 'Ayşe 2');
  assert.deepEqual(m.readBlocked(), [{ uid: 'a', name: 'Ayşe 2' }, { uid: 'b', name: 'B' }]);
  assert.deepEqual(m.unblockUser('a'), [{ uid: 'b', name: 'B' }]);
});

test('bozuk kayıt ekranı çökertmez', () => {
  for (const bad of ['{', '{}', '[1,null,{"uid":5}]']) {
    store.set(m.BLOCKED_KEY, bad); store.set(m.HIDDEN_KEY, bad);
    assert.deepEqual(m.readBlocked(), []); assert.deepEqual(m.readHidden(), []);
  }
  assert.deepEqual(m.hideContent('r1'), ['r1']);
});
