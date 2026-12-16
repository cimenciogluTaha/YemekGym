import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scrub } from '../src/utils/scrub.ts';

test('hata raporu: kimlik, e-posta, yol ve jeton maskelenir', () => {
  const uid = 'aZ3kPq9XbC2mNf8dLw1QeR5tYu0';
  const err = `{"error":"denied","authInfo":{"userId":"${uid}","email":"taha@gmail.com","tenantId":"${uid}"},"path":"/users/${uid}"}`;
  const out = scrub(err);
  assert.ok(!out.includes(uid), 'uid sızmamalı');
  assert.ok(!out.includes('taha@gmail.com'), 'e-posta sızmamalı');
  assert.ok(out.includes('<gizli>') && out.includes('/users/<id>'));
});

test('hata raporu: yol ve jetonlar maskelenir', () => {
  assert.equal(scrub('permission at /publicProfiles/Xy12Ab34Cd56Ef78Gh90Ij12'), 'permission at /publicProfiles/<id>');
  assert.equal(scrub('token=eyJhbGciOiJSUzI1NiJ9abcdef1234567890'), 'token=<kimlik>');
  assert.equal(scrub('ara 05551234567 numara'), 'ara <sayı> numara');
});

test('hata raporu: normal metin değişmez', () => {
  for (const s of ['Oturum kapatılamadı', 'Hesap güncellenemedi lütfen tekrar deneyin', 'Beklenmeyen bir hata oluştu']) {
    assert.equal(scrub(s), s);
  }
});
