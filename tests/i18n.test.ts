import test from 'node:test';
import assert from 'node:assert/strict';
import { extract } from '../scripts/i18n-extract';
import { EN, EN_SKIP, EN_TEMPLATES, EN_PATTERNS } from '../src/i18n/en';
import { installDictionary, translateString } from '../src/i18n';

test('kaynaktaki her Türkçe arayüz metninin İngilizcesi var', () => {
  const { statics, templates, where } = extract('src');
  const skip = new Set(EN_SKIP);
  const missing = statics.filter((s) => EN[s] === undefined && !skip.has(s));
  assert.deepEqual(missing.map((s) => `${where[s]}: ${s}`), [], 'en.ts içine ekle');
  const tpl = new Set(EN_TEMPLATES.map(([tr]) => tr));
  const missingTpl = templates.filter((s) => !tpl.has(s));
  assert.deepEqual(missingTpl.map((s) => `${where[s]}: ${s}`), [], 'EN_TEMPLATES içine ekle');
});

test('kalıplarda yer tutucu sayısı tutarlı', () => {
  for (const [tr, , out] of EN_TEMPLATES) {
    const n = (tr.match(/\{\d\}/g) || []).length;
    for (let i = 1; i <= n; i++) assert.ok(out.includes('$' + i), `${tr} → ${out}: $${i} yok`);
  }
});

test('çeviri: birebir, boşluk korunur, kalıp ve iç içe çeviri', () => {
  installDictionary(EN, EN_PATTERNS);
  assert.equal(translateString('Kaydet'), 'Save');
  assert.equal(translateString('  Kaydet '), '  Save ');
  assert.equal(translateString('Hesap ve\n   gizlilik'), 'Account and privacy');
  assert.equal(translateString("Ramazan'a 12 gün var"), '12 days until Ramadan');
  assert.equal(translateString('Hazır bölgeler: Göğüs.'), 'Ready areas: Chest.');
  assert.equal(translateString('Bilinmeyen metin'), null);
  assert.equal(translateString('42'), null);
});
