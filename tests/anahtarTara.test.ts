import test from 'node:test';
import assert from 'node:assert/strict';
import { scan } from '../tools/anahtar-tara.mjs';

// Örnekler parçalı kurulur: tarama kendi testini gerçek anahtar sanmasın
const g = 'AI' + 'za' + 'x'.repeat(35);
test('anahtar bulunur, satırı yazılır, anahtarın kendisi yazılmaz', () => {
  const r = scan('src/a.ts', `bir\nconst k="${g}"`);
  assert.deepEqual(r, ['src/a.ts:2 Google API anahtarı']);
  for (const k of ['gs' + 'k_' + 'a'.repeat(52), 's' + 'k-ant-' + 'b'.repeat(40), 'gh' + 'p_' + 'c'.repeat(36), 'AK' + 'IA' + 'D'.repeat(16)]) assert.equal(scan('x', k).length, 1);
});
test('herkese açık Firebase anahtarı ve sıradan kod takılmaz', () => {
  assert.deepEqual(scan('src/firebase.ts', g, new Set([g])), []);
  assert.deepEqual(scan('src/b.ts', 'className="task-list-with-very-long-name-that-goes-on-and-on"'), []);
});
test('gizli dosyalar adıyla durdurulur', () => {
  for (const f of ['.env', '.env.local', 'android/keystore.properties', '.claude/settings.local.json']) assert.equal(scan(f, '').length, 1);
  assert.deepEqual(scan('.env.example', ''), []);
});
