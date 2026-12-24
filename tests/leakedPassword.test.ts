import test from 'node:test';
import assert from 'node:assert/strict';
import { isLeakedPassword } from '../src/utils/leakedPassword';

// SHA-1("password") = 5BAA6 1E4C9B93F3F0682250B6CF8331B7EE68FD8
const SUFFIX = '1E4C9B93F3F0682250B6CF8331B7EE68FD8';
const reply = (body: string, status = 200) => {
  const urls: string[] = [];
  const f = (async (url: string) => { urls.push(String(url)); return new Response(body, { status }); }) as unknown as typeof fetch;
  return { f, urls };
};

test('sızmış şifre bulunur ve yalnızca 5 karakterlik özet başı gönderilir', async () => {
  const { f, urls } = reply(`0018A45C4D1DEF81644B54AB7F969B88D65:3\r\n${SUFFIX}:52372427\r\n`);
  assert.equal(await isLeakedPassword('password', f), true);
  assert.deepEqual(urls, ['https://api.pwnedpasswords.com/range/5BAA6']);
});

test('dolgu satırı (0) ve listede olmayan şifre sızmış sayılmaz', async () => {
  assert.equal(await isLeakedPassword('password', reply(`${SUFFIX}:0`).f), false);
  assert.equal(await isLeakedPassword('password', reply('0018A45C4D1DEF81644B54AB7F969B88D65:3').f), false);
});

test('servis hata verirse ya da ulaşılamazsa kayıt engellenmez', async () => {
  assert.equal(await isLeakedPassword('password', reply(`${SUFFIX}:5`, 503).f), false);
  assert.equal(await isLeakedPassword('password', (async () => { throw new Error('ağ yok'); }) as unknown as typeof fetch), false);
});
