import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkUrl, decodeEntities, extractRecipeLd, fetchRecipePage, htmlToText, isPrivateAddress, parseYield } from '../lib/recipes/importUrl.ts';
import { CATALOG } from '../lib/nutrition/catalog.ts';
import { importedIngredients } from '../src/utils/recipeBuilder.ts';

test('özel ve yerel adresler engellenir, genel adresler geçer', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.10', '169.254.169.254', '100.64.0.1', '0.0.0.0',
    '::1', '::', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:a9fe:a9fe', '2002:7f00:1::1', 'localhost']) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700::1111']) assert.equal(isPrivateAddress(ip), false, ip);
});

test('bağlantı denetimi: yalnızca genel http(s) adresleri', () => {
  assert.equal(checkUrl('https://www.nefisyemektarifleri.com/mercimek-corbasi/').hostname, 'www.nefisyemektarifleri.com');
  for (const bad of ['ftp://example.com/a', 'file:///etc/passwd', 'http://localhost/', 'http://127.0.0.1/', 'http://2130706433/',
    'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://169.254.169.254/latest/meta-data/', 'https://user:pw@example.com/',
    'https://example.com:8080/', 'http://router.local/', 'http://intranet/', 'bağlantı değil',
    'http://localhost.localdomain/', 'http://foo.test/', 'http://x.internal/', 'http://localhost.evil.com/', 'http://db.lan/']) {
    assert.throws(() => checkUrl(bad), undefined, bad);
  }
});

test('ağa çıkmadan özel adres reddedilir', async () => {
  await assert.rejects(fetchRecipePage('http://127.0.0.1/'), /aktarılamaz/);
  await assert.rejects(fetchRecipePage('http://[::ffff:7f00:1]/'), /aktarılamaz/);
});

const LD = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[
  {"@type":"WebPage","name":"x"},
  {"@type":["Recipe"],"name":"Mercimek &amp; Çorbası","recipeYield":["4","4 kişilik"],
   "recipeIngredient":["1 su bardağı kırmızı mercimek","1 adet <b>soğan</b>","2 yemek kaşığı zeytinyağı",""]}]}</script>
  <script type="application/ld+json">{ bozuk json</script></head><body>…</body></html>`;

test('JSON-LD tarifi @graph içinden okunur; etiket ve HTML varlıkları temizlenir', () => {
  const r = extractRecipeLd(LD)!;
  assert.equal(r.name, 'Mercimek & Çorbası');
  assert.equal(r.servings, 4);
  assert.deepEqual(r.ingredients, ['1 su bardağı kırmızı mercimek', '1 adet soğan', '2 yemek kaşığı zeytinyağı']);
  assert.equal(extractRecipeLd('<html><body>tarif yok</body></html>'), null);
});

test('JSON-LD yoksa microdata (itemprop) okunur', () => {
  const html = `<html><head><script type="application/ld+json">{"@type":"WebSite","name":"Site"}</script></head><body>
    <h1 class="t">Mercimek Çorbası</h1><span itemprop="recipeYield">4 Kişilik</span>
    <ul><li itemprop="recipeIngredient" itemprop="recipeIngredient">1 bardak kırmızı mercimek</li>
    <li itemprop="recipeIngredient">1 patates</li><li itemprop="recipeIngredient">1 patates</li>
    <meta itemprop="recipeIngredient" content="1 tatlı kaşığı tuz"></ul></body></html>`;
  const r = extractRecipeLd(html)!;
  assert.equal(r.name, 'Mercimek Çorbası');
  assert.equal(r.servings, 4);
  assert.deepEqual(r.ingredients, ['1 bardak kırmızı mercimek', '1 patates', '1 tatlı kaşığı tuz']);
});

test('porsiyon ve metin yardımcıları', () => {
  assert.equal(parseYield('6 servings'), 6);
  assert.equal(parseYield(['', '8 porsiyon']), 8);
  assert.equal(parseYield('çok'), null);
  assert.equal(parseYield(500), null);
  assert.equal(decodeEntities('&#351;&#x131;k &frac12;'), 'şık ½');
  const t = htmlToText('<title>Kek</title><script>alert(1)</script><nav>menü</nav><p>2 yumurta</p><p>1 su bardağı un</p>');
  assert.ok(t.startsWith('Başlık: Kek'));
  assert.ok(t.includes('2 yumurta\n1 su bardağı un'));
  assert.ok(!t.includes('alert') && !t.includes('menü'));
});

test('aktarılan malzemeler katalogla eşlenir; geçersizler atlanır, tekrarlar toplanır', () => {
  const k = CATALOG[0].k;
  const list = importedIngredients(CATALOG, [
    { key: k, grams: 100 }, { key: k, grams: 50 }, { key: 'olmayan_anahtar', grams: 100 },
    { key: CATALOG[1].k, grams: 0 }, { key: CATALOG[2].k, grams: 9000 }, null,
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].food.k, k);
  assert.equal(list[0].grams, 150);
  assert.deepEqual(importedIngredients(CATALOG, 'dizi değil'), []);
});

test('yapay zekânın boş bıraktığı satır tablodan eşlenir', async () => {
  const { matchLine, parseWithCatalog } = await import('../lib/nutrition/index.ts');
  const { parseWithCatalogEn } = await import('../lib/nutrition/en.ts');
  assert.deepEqual(matchLine('100g plain flour', parseWithCatalogEn), { key: 'un', grams: 100 });
  assert.deepEqual(matchLine('2 su bardağı un', parseWithCatalog), { key: 'un', grams: 220 });
  assert.equal(matchLine('lemon wedges to serve (optional)', parseWithCatalogEn), null);
  assert.deepEqual(matchLine('1 tbsp sunflower or vegetable oil plus a little extra for frying', parseWithCatalogEn, 'aycicek_yagi'), { key: 'aycicek_yagi', grams: 13.6 });
  assert.equal(matchLine('2 kinds of vegetable oil', parseWithCatalogEn), null); // miktar uydurulmaz
  for (const l of ['100 g coconut flour', '200 ml coconut milk', '100 g keçiboynuzu unu', '100 g hindistan cevizi unu']) {
    assert.equal(matchLine(l, parseWithCatalog), null, l); assert.equal(matchLine(l, parseWithCatalogEn), null, l); // başka besin sanılmaz
  }
  assert.equal(matchLine('100 g coconut flour', parseWithCatalogEn, 'sut_tam'), null);
  assert.equal(matchLine('1 çay kaşığı tuz', parseWithCatalog), null); // çay değil, ölçü
  assert.equal(parseWithCatalog('1 bardak çay').foods[0]?.key, 'cay');
});
