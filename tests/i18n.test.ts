import test from 'node:test';
import assert from 'node:assert/strict';
import { extract } from '../scripts/i18n-extract';
import { EN, EN_SKIP, EN_TEMPLATES, EN_PATTERNS } from '../src/i18n/en';
import { installDictionary, translateString } from '../src/i18n';
import { readFileSync } from 'node:fs';
import * as fallbacks from '../lib/ai/fallbacks';
import { CATALOG } from '../lib/nutrition/catalog';
import { catalogEn, enName, parseWithCatalogEn } from '../lib/nutrition/en';
import { currentLang, langOf, looksTurkish, withLang } from '../lib/ai/lang';
import { shelfLifeDays } from '../src/utils/pantry';
import { parseSetsReps } from '../src/utils/training';

test('kaynaktaki her Türkçe arayüz metninin İngilizcesi var', () => {
  const ui = extract('src'), moves = extract('lib/training'); // hareket adları ve ipuçları sunucuyla ortak klasörde
  const where = { ...moves.where, ...ui.where }, statics = [...ui.statics, ...moves.statics.filter((x) => !moves.where[x].endsWith('names.ts'))], templates = [...ui.templates, ...moves.templates];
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

const TR = /[çğıöşüÇĞİÖŞÜ]/;
test('sunucunun yedek içerikleri ve hata iletileri çevrilir', () => {
  installDictionary(EN, EN_PATTERNS);
  const out: string[] = [];
  const collect = (v: unknown) => {
    if (typeof v === 'string') { if (TR.test(v) && translateString(v) === null) out.push(v); }
    else if (Array.isArray(v)) v.forEach(collect);
    else if (v && typeof v === 'object') Object.values(v).forEach(collect);
  };
  collect([fallbacks.FALLBACK_WORKOUTS, fallbacks.FALLBACK_FITNESS_PLAN(), fallbacks.OFFLINE_COACH_REPLY, fallbacks.FALLBACK_WEEKLY_PLAN(null, 4)]);
  for (const f of ['lib/ai/gateway.ts', 'lib/ai/handlers.ts', 'lib/prices/community.ts', 'lib/push/notify.ts'])
    for (const m of readFileSync(f, 'utf8').matchAll(/(?:error: |bad\(|push\(|summaryText: |headline: |recommendations: )"([^"]+)"/g)) collect(m[1]);
  assert.deepEqual(out, []);
});

test('tarihler ve günler çevrilir', () => {
  installDictionary(EN, EN_PATTERNS);
  assert.equal(translateString('30 Kas'), '30 Nov');
  assert.equal(translateString('22 Ara'), '22 Dec'); // "Ara" düğmesi "Search" olsa da
  assert.equal(translateString('22 Ara 2026'), '22 Dec 2026');
  assert.equal(translateString('Ara'), 'Search');
  assert.equal(translateString('16.12: Uyku yok'), '16.12: Sleep, no data');
  assert.equal(translateString('Eggs 14 adet'), 'Eggs ×14');
  assert.equal(translateString('Göğüs + Omuz antrenmanı (Göğüs, Omuz)'), 'Chest + Shoulders workout (Chest, Shoulders)');
  assert.equal(translateString('6 Aralık 2026'), '6 December 2026');
  assert.equal(translateString('Pzt'), 'Mon');
});

test('katalogdaki her besinin İngilizce adı var', () => {
  assert.deepEqual(CATALOG.filter((f) => TR.test(enName(f))).map((f) => f.k), []);
  assert.equal(catalogEn().length, CATALOG.length);
});

test('İngilizce öğün metni tablodan çözülür', () => {
  const r = parseWithCatalogEn('I had 2 boiled eggs and a slice of whole wheat bread');
  assert.equal(r.foods.length, 2);
  assert.ok(r.confident);
  assert.equal(parseWithCatalogEn('150 g chicken breast').foods[0].calories, 248);
  assert.equal(parseWithCatalogEn('meatballs').foods.length, 1); // "bal" (honey) değil
  assert.equal(parseWithCatalogEn('chicken curry').confident, false);
  assert.deepEqual(parseWithCatalogEn('pizza').unmatched, ['pizza']);
});

test('istek dili istekler arasında karışmaz', async () => {
  assert.equal(langOf({ lang: 'en' }), 'en');
  assert.equal(langOf({ lang: 'xx' }), 'tr');
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const got = await Promise.all([
    withLang('en', async () => { await wait(10); return currentLang(); }),
    withLang('tr', async () => { await wait(5); return currentLang(); }),
  ]);
  assert.deepEqual(got, ['en', 'tr']);
  assert.equal(currentLang(), 'tr');
});

test('İngilizce raf ömrü ve set metni', () => {
  assert.equal(shelfLifeDays('Peanut butter', true), 180);
  assert.equal(shelfLifeDays('Chicken breasts', true), 2);
  assert.equal(shelfLifeDays('Almond milk', true), 6);
  assert.deepEqual(parseSetsReps('3 sets x 12 reps'), { sets: 3, reps: 12, timed: false });
  assert.equal(parseSetsReps('3 sets x 45 seconds').timed, true);
});

test('Türkçe gelen yapay zekâ cevabı tanınır, kod alanları sayılmaz', () => {
  assert.equal(looksTurkish({ summary: 'Haftalık menü eşit dağıtıldı', days: [{ day: 'Salı', meals: [{ type: 'Öğle', name: 'ızgara tavuk' }] }] }), true);
  assert.equal(looksTurkish({ summary: 'A weekly menu', days: [{ day: 'Salı', focus: 'Dinlenme', meals: [{ type: 'Öğle', name: 'Grilled chicken' }] }] }), false);
  assert.equal(looksTurkish({ reply: 'Try jalapeño, crème fraîche and börek once.' }), false);
});

test('bildirim ve antrenman metinlerinde Türkçe parça kalmaz', () => {
  installDictionary(EN, EN_PATTERNS);
  const cases: [string, string][] = [
    ['Göğüs ve İtiş Gücü Antrenmanı (Göğüs ve Ön Omuzlar)', 'Chest and Pushing Strength Workout (Chest and front shoulders)'],
    ['Bu hafta az çalışan: Omuz (4 set), Sırt (kanat) (0 set).', 'Under-trained this week: Shoulders (4 sets), Back (lats) (0 sets).'],
    ['Göğüs + Sırt (kanat) antrenmanı (Göğüs, Sırt (kanat))', 'Chest + Back (lats) workout (Chest, Back (lats))'],
    ['🍳 Banana günlüğe eklendi (105 kcal)', '🍳 Banana added to log (105 kcal)'],
    ['🎙️ Mikrofon izni verilmedi. Ayarlar > Uygulamalar > YemekGym > İzinler bölümünden açabilirsin.', '🎙️ Microphone permission not granted. You can enable it in Settings > Apps > YemekGym > Permissions.'],
    ['+250 ml içtim', 'I drank 250 ml'],
    ['Sıradaki set: Bench Press', 'Next set: Bench Press'],
    ['Milk, Eggs yarın bozulabilir. Bugün kullanalım mı?', 'These may go off tomorrow: Milk, Eggs. Shall we use them today?'],
  ];
  for (const [tr, en] of cases) assert.equal(translateString(tr), en);
});
