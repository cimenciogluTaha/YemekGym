import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appCsp } from '../tools/csp';

test('uygulamanın CSP kuralı yabancı ve satır içi betiği kapatır, kendi sunucusuna izin verir', () => {
  const csp = appCsp(readFileSync('vercel.json', 'utf8'));
  const d = Object.fromEntries(csp.split('; ').map((x) => [x.split(' ')[0], x]));
  assert.ok(!/unsafe-inline|unsafe-eval|https:(\s|$)|\*/.test(d['script-src']));
  assert.match(d['object-src'], /'none'/);
  assert.match(d['connect-src'], /https:\/\/yemek-gym\.vercel\.app/);
  assert.match(d['connect-src'], /https:\/\/api\.pwnedpasswords\.com/);
  assert.ok(!('frame-ancestors' in d));
  assert.ok(!csp.includes('"'));
});
