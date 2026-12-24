import test from 'node:test';
import assert from 'node:assert/strict';
import { safeComment, safePost } from '../src/utils/communityPost';

test('bozuk tarif akışı çökertecek değer bırakmaz', () => {
  const p = safePost('r1', { tags: [{ a: 1 }, 'Yeni', 5], title: { x: 1 }, likes: 'çok', likedBy: null, commentsList: [null, { author: {}, text: 'x' }] });
  assert.deepEqual(p.tags, ['Yeni']);
  assert.equal(p.title, '');
  assert.equal(p.author, 'Kullanıcı');
  assert.equal(p.authorAvatar, 'K');
  assert.equal(p.likes, 0);
  assert.deepEqual(p.likedBy, []);
  assert.deepEqual(p.commentsList, []);
  assert.doesNotThrow(() => safePost('r2', undefined));
});

test('normal tarif ve yorum aynen kalır', () => {
  const p = safePost('r1', { author: 'Ada', authorAvatar: 'A', authorId: 'u', title: 'Menemen', description: 'd', likes: 2, likedBy: ['a', 'b'], comments: 1, tags: ['Yeni'], commentsList: [{ author: 'B', text: 't', authorId: 'b' }], createdAt: 1 });
  assert.equal(p.title, 'Menemen');
  assert.deepEqual(p.likedBy, ['a', 'b']);
  assert.deepEqual(p.commentsList, [{ author: 'B', text: 't', authorId: 'b' }]);
  assert.equal(safeComment('c', { author: 'B', text: 'merhaba', authorId: 'b', createdAt: 5 }).text, 'merhaba');
});
