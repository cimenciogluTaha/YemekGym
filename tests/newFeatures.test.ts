import test from 'node:test';
import assert from 'node:assert/strict';
import { aisleOf, byAisle } from '../src/utils/aisles';
import { decodeItems, decodeList, encodeItem, newItemId, MAX_SHARED_ITEMS } from '../src/utils/sharedListCore';
import { mergeBadges, mergeFiliz, nextStage, parseFiliz, stageOf } from '../src/utils/filizCore';
import { addMeasure, parseCm, partSeries, readMeasures } from '../src/utils/measurements';
import { DEFAULT_TIMES, isQuiet, mealSilenced, parseTimes } from '../src/utils/reminderPlan';

test('reyonlar: benzer kelimeler karışmaz', () => {
  const want: Record<string, string> = {
    '1 kg tavuk göğsü': 'Et, Tavuk & Balık', 'Piliç but': 'Et, Tavuk & Balık', 'Balık': 'Et, Tavuk & Balık', 'Ton balığı': 'Et, Tavuk & Balık', 'Sosis': 'Et, Tavuk & Balık',
    'Çam balı': 'Kahvaltılık', 'Bal': 'Kahvaltılık', 'Zeytin': 'Kahvaltılık', 'Zeytinyağı 1 lt': 'Yağ, Sos & Baharat', 'Domates salçası': 'Yağ, Sos & Baharat', 'Elma sirkesi': 'Yağ, Sos & Baharat',
    'Elma': 'Meyve & Sebze', 'Domates': 'Meyve & Sebze', 'Dondurulmuş bezelye': 'Donuk', '30 yumurta': 'Süt & Yumurta', 'Süt 1 lt': 'Süt & Yumurta', 'Şekersiz yoğurt': 'Süt & Yumurta',
    'Sütlü çikolata': 'Atıştırmalık', 'Buzdolabı poşeti': 'Temizlik & Ev', 'Kalem pil': 'Temizlik & Ev', 'Su 5 lt': 'İçecek', 'Portakal suyu': 'İçecek', 'Tam buğday unu': 'Bakliyat & Makarna',
    'Tam buğday ekmeği': 'Fırın', 'Kuru fasulye': 'Bakliyat & Makarna', 'Taze fasulye': 'Meyve & Sebze', 'Watermelon': 'Diğer', 'Eggplant': 'Meyve & Sebze', 'xyz': 'Diğer', '': 'Diğer',
  };
  for (const [n, a] of Object.entries(want)) assert.equal(aisleOf(n), a, n);
  assert.deepEqual(byAisle([{ name: 'Süt' }, { name: 'Elma' }, { name: 'xyz' }]).map((g) => g.aisle), ['Meyve & Sebze', 'Süt & Yumurta', 'Diğer']);
});

test('ortak liste: başka üyenin bozuk verisi temizlenir', () => {
  const items = decodeItems({ b2: '1Ekmek', a1: '0Süt', c3: 5, d4: { x: 1 }, e5: '2Yanlış', 'F.6': '0Kimlik', g7: '0', h8: '0' + 'x'.repeat(5000), i9: '0A\u202eB\n<b>C</b>' });
  assert.deepEqual(items.map((i) => [i.id, i.completed]), [['a1', false], ['b2', true], ['h8', false], ['i9', false]]);
  assert.equal(items[2].name.length, 70);
  assert.equal(items[3].name, 'A B <b>C</b>');
  for (const bad of [null, undefined, 'x', [], 5]) assert.deepEqual(decodeItems(bad), []);
  assert.deepEqual(decodeList('x', { members: ['a', 5, 'b/c'], invited: 'zz' }), { id: 'x', members: ['a'], invited: [], items: [] });
});
test('ortak liste: kodlama gidiş dönüş, kimlik kurallara uyar ve boyut sığar', () => {
  assert.equal(decodeItems({ a: encodeItem(' Süt  1 lt ', true) })[0].name, 'Süt 1 lt');
  const id = newItemId(149, Date.now(), 0.9999999);
  assert.match(id, /^[a-z0-9]+$/);
  assert.ok(id.length * MAX_SHARED_ITEMS <= 3000);
  assert.ok(encodeItem('x'.repeat(500), false).length * MAX_SHARED_ITEMS <= 12000);
  assert.ok(newItemId(0) < newItemId(1));
});

test('Filiz evreleri ve bozuk kayıt', () => {
  assert.deepEqual([0, 2, 3, 7, 29, 30, 99, 100, 500].map(stageOf), [1, 1, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(nextStage(7)?.from, 30);
  assert.equal(nextStage(100), null);
  for (const bad of [null, '', '{', '5', 'null', '{"best":-3,"wear":"x"}']) assert.deepEqual(parseFiliz(bad), { best: 0, wear: null });
  assert.deepEqual(parseFiliz('{"best":12,"wear":"tac"}'), { best: 12, wear: 'tac' });
});

test('yedek dönerken büyüme ve rozet azalmaz', () => {
  assert.deepEqual(parseFiliz(mergeFiliz('{"best":1,"wear":null}', '{"best":40,"wear":"tac"}')), { best: 40, wear: 'tac' });
  assert.equal(mergeFiliz('{"best":40,"wear":null}', '{"best":3,"wear":"tac"}'), '{"best":40,"wear":null}');
  assert.equal(mergeBadges('["a"]', '["a","b"]'), '["a","b"]');
  assert.equal(mergeBadges('["a"]', 'bozuk'), '["a"]');
});

test('ölçü girişi ve değişim', () => {
  assert.deepEqual(['82,5', '82.54', '9', '251', 'abc', '', '1e2', '-80'].map(parseCm), [82.5, 82.5, null, null, null, null, null, null]);
  let l = addMeasure([], '2026-12-20', { bel: 90 });
  assert.equal(partSeries(l, 'bel').diff, null);
  l = addMeasure(addMeasure(l, '2026-12-22', { bel: 88.5 }), '2026-12-22', { kol: 35 });
  assert.equal(l.length, 2);
  assert.equal(partSeries(l, 'bel').diff, -1.5);
  assert.deepEqual(readMeasures(JSON.stringify([{ iso: 'x', v: { bel: 1 } }, { iso: '2026-01-01', v: { bel: 'a' } }, null, ...l])), l);
});

test('sessiz saat gece yarısını aşar', () => {
  const q = { quietFrom: 23, quietTo: 7 };
  assert.deepEqual([22, 23, 0, 6, 7].map((h) => isQuiet(q, h)), [false, true, true, true, false]);
  assert.equal(isQuiet({ quietFrom: 13, quietTo: 15 }, 14), true);
  assert.equal(isQuiet({ quietFrom: 8, quietTo: 8 }, 8), false);
});
test('su saatleri: en çok 6, bozuk kayıtta varsayılan', () => {
  for (const bad of [null, '{', '5', '{"water":[]}', '{"water":["a",99]}']) assert.deepEqual(parseTimes(bad).water, DEFAULT_TIMES.water);
  assert.deepEqual(parseTimes('{"water":[20,8,8,9,10,11,12,13],"quietFrom":0,"quietTo":50}'), { water: [8, 9, 10, 11, 12, 13], quietFrom: 0, quietTo: 7 });
});
test('"Yemedim": o gün susar, 3 gün üst üste atlanınca bir hafta susar', () => {
  const T = '2026-12-23';
  assert.equal(mealSilenced([], T), false);
  assert.equal(mealSilenced([T], T), true);
  assert.equal(mealSilenced(['2026-12-22'], T), false);
  assert.equal(mealSilenced(['2026-12-20', '2026-12-21', '2026-12-22'], T), true);
  assert.equal(mealSilenced(['2026-12-18', '2026-12-20', '2026-12-22'], T), false);
  assert.equal(mealSilenced(['2026-12-13', '2026-12-14', '2026-12-15'], T), false);
});
