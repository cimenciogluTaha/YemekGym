import { test } from 'node:test';
import assert from 'node:assert/strict';
import { raceProviders, NoProviderError, S } from '../lib/ai/providers.ts';

const req = { system: 's', prompt: 'p', schema: S.obj({ a: S.int() }) } as any;
const after = <T>(ms: number, v: T, fail = false) => () => new Promise<T>((res, rej) => setTimeout(() => (fail ? rej(new Error(String(v))) : res(v)), ms));

test('hızlı birinci sağlayıcı: ikinci hiç çağrılmaz', async () => {
  let called = false;
  const r = await raceProviders(req, [['gemini', after(10, { a: 1 })], ['groq', async () => { called = true; return { a: 2 }; }]], 100);
  assert.equal(r.provider, 'gemini');
  assert.equal(called, false);
});

test('birinci geç kalırsa yedek başlar ve önce gelen kazanır', async () => {
  const t0 = Date.now();
  const r = await raceProviders(req, [['gemini', after(500, { a: 1 })], ['groq', after(20, { a: 2 })]], 50);
  assert.equal(r.provider, 'groq');
  assert.ok(Date.now() - t0 < 300);
});

test('birinci hata verirse beklemeden ikinciye geçer', async () => {
  const r = await raceProviders(req, [['gemini', after(10, 'x', true)], ['groq', after(10, { a: 3 })]], 5000);
  assert.equal(r.provider, 'groq');
  assert.equal((r.data as any).a, 3);
});

test('anahtar yoksa NoProviderError, hepsi hata verirse son hata', async () => {
  await assert.rejects(raceProviders(req, [['gemini', async () => null], ['groq', async () => null]], 50), NoProviderError);
  await assert.rejects(raceProviders(req, [['gemini', after(5, 'g', true)], ['groq', after(5, 'q', true)]], 50), /q/);
});
