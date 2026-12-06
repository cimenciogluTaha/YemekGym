// Besin hesaplarının regresyon testleri: USDA kataloğu + Türkçe metin ayrıştırma.
// Çalıştır: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BY_KEY, macrosFor, parseWithCatalog, reconcileEstimate, toGrams } from '../lib/nutrition/index.ts';
import { CATALOG } from '../lib/nutrition/catalog.ts';

const near = (a: number, b: number, tol: number, msg: string) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} ≠ ${b} (±${tol})`);

test('katalog: anahtarlar benzersiz, değerler mantıklı', () => {
  const keys = new Set<string>();
  for (const f of CATALOG) {
    assert.ok(!keys.has(f.k), `yinelenen anahtar ${f.k}`);
    keys.add(f.k);
    assert.ok(f.kcal >= 0 && f.kcal <= 900, `${f.k} kcal ${f.kcal}`);
    if (/^(sarap|bira|raki|viski|votka)/.test(f.k)) continue; // kalorinin çoğu alkolden (7 kcal/g), makrolarda yok
    // Atwater kontrolü: kcal ≈ 4P + 4K + 9Y (alkol/lif/şeker alkolü sapmaları için geniş tolerans)
    const est = 4 * f.p + 4 * f.c + 9 * f.f;
    assert.ok(Math.abs(est - f.kcal) <= Math.max(40, f.kcal * 0.25), `${f.k}: ${f.kcal} kcal ama makrolardan ${est.toFixed(0)}`);
  }
  assert.ok(CATALOG.length >= 200);
});

test('USDA referans değerleri', () => {
  const egg = BY_KEY['yumurta_haslanmis'];
  near(macrosFor(egg, 100).calories, 155, 1, 'haşlanmış yumurta 100 g');
  const olive = BY_KEY['zeytin_siyah'] ?? CATALOG.find((f) => f.n === 'Siyah zeytin')!;
  near(macrosFor(olive, 50).calories, 58, 2, 'siyah zeytin 50 g (eski hata: 115)');
});

test('ev ölçüleri → gram', () => {
  assert.equal(toGrams(BY_KEY['yumurta_haslanmis'], 2, 'adet'), 100);
  near(toGrams(CATALOG.find((f) => f.n === 'Bal')!, 1, 'yemek kaşığı')!, 21, 1, 'bal 1 yk');
  near(toGrams(CATALOG.find((f) => f.n === 'Süt (tam yağlı)')!, 1, 'su bardağı')!, 206, 1, 'süt 1 sb');
});

const cases: [string, number, number][] = [
  ['2 adet haşlanmış yumurta, 50 gram beyaz peynir, 30 gram siyah zeytin ve 2 dilim tam buğday ekmeği', 464, 10],
  ['10 tane siyah zeytin', 51, 3],
  ['150 gram tavada pişmiş dana kıyma', 408, 5],
  ['bir kase mercimek çorbası', 186, 5],
  ['yarım simit ve 1 bardak çay', 176, 5],
  ['2,5 ölçek whey', 264, 5],
  ['2 lahmacun ve 1 ayran', 616, 15],
];
for (const [text, kcal, tol] of cases) {
  test(`ayrıştırma: ${text}`, () => {
    const r = parseWithCatalog(text);
    assert.equal(r.unmatched.length, 0, `bulunamadı: ${r.unmatched}`);
    near(r.foods.reduce((t, f) => t + f.calories, 0), kcal, tol, text);
  });
}

test('miktar yanlış yiyeceğe bağlanmaz: "3 yumurtalı menemen"', () => {
  const r = parseWithCatalog('3 yumurtalı menemen');
  assert.equal(r.foods[0].key, 'menemen');
  assert.equal(r.confident, false, 'belirsiz cümle yapay zekâya gitmeli');
});

test('emin olunan cümleler tablodan, belirsizler yapay zekâya', () => {
  assert.equal(parseWithCatalog('2 haşlanmış yumurta, 30 gram siyah zeytin').confident, true);
  assert.equal(parseWithCatalog('pilavın yarısını yedim').confident, false);
  assert.equal(parseWithCatalog('az şekerli 1 kahve').confident, false);
  assert.equal(parseWithCatalog('biraz peynir').confident, false);
});

test('yapay zekâ tahmini makrolarla tutarsızsa düzeltilir', () => {
  const r = reconcileEstimate({ calories: 900, protein: 10, carbs: 20, fat: 5 });
  near(r.calories, 4 * 10 + 4 * 20 + 9 * 5, 1, 'kcal makrolardan');
});
