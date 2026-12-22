import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  simplifyName, normalizeStore, coverage, shelfLifeDays, toPantry, expiringSoon, closeItem, wasteSummary,
  compareStores, proteinPerTL, addPrices, addToList, capPantry, type PriceEntry, type PantryItem,
} from '../src/utils/pantry.ts';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-08T10:00:00Z');

test('ad sadeleştirme miktar ve birimi atar', () => {
  assert.equal(simplifyName('1 kg Tavuk Göğsü'), 'tavuk göğsü');
  assert.equal(simplifyName('30 adet Yumurta (L boy)'), 'yumurta');
  assert.equal(simplifyName('2 şişe Süt 1,5 lt'), 'süt');
});

test('market adları tek biçim', () => {
  assert.equal(normalizeStore('MİGROS TİCARET A.Ş.'), 'Migros');
  assert.equal(normalizeStore('A 101 YENİ MAĞAZACILIK'), 'A101');
  assert.equal(normalizeStore('BİM BİRLEŞİK MAĞAZALAR'), 'BİM');
  assert.equal(normalizeStore('ŞOK MARKETLER'), 'ŞOK');
  assert.equal(normalizeStore('ibim kırtasiye'), 'İbim kırtasiye');
});

test('liste kaç gün yeter, eksik protein', () => {
  const c = coverage([{ calories: 7000, protein: 150, carbs: 900, fat: 250 }], 2000, 120);
  assert.equal(c.calorieDays, 3.5);
  assert.equal(c.proteinDays, 1.3);
  assert.equal(c.weakest, 'protein');
  assert.equal(coverage([], 2000, 120).weakest, null);
});

test('raf ömrü: Türkçe ekler ve sıra', () => {
  assert.equal(shelfLifeDays('1 kg tavuk göğsü'), 2);
  assert.equal(shelfLifeDays('Tereyağı 250 g'), 45);
  assert.equal(shelfLifeDays('Ayçiçek yağı 5 lt'), 180);
  assert.equal(shelfLifeDays('Ton balığı konserve'), 180);
  assert.equal(shelfLifeDays('Somon fileto'), 2);
  assert.equal(shelfLifeDays('Süzme yoğurt'), 10);
  assert.equal(shelfLifeDays('Çam balı'), 180);
  assert.equal(shelfLifeDays('Bilinmeyen ürün'), 7);
});

test('alınanlar kilere: analiz makroları eşleşir, son kullanma hesaplanır', () => {
  const items = toPantry(['1 kg Tavuk Göğsü', 'Ekmek'], [
    { name: '1 kg tavuk göğsü (≈1000 g)', grams: 1000, calories: 1650, protein: 310, carbs: 0, fat: 36, key: 'tavuk_gogsu' },
  ], NOW);
  assert.equal(items[0].protein, 310);
  assert.equal(items[0].key, 'tavuk_gogsu');
  assert.equal(items[0].expiresAt, NOW + 2 * DAY);
  assert.equal(items[1].calories, 0);
  assert.notEqual(items[0].id, items[1].id);
});

test('yaklaşan son kullanma ve israf özeti', () => {
  let items: PantryItem[] = toPantry(['tavuk', 'pirinç', 'marul'], [], NOW);
  items = items.map((i) => (i.name === 'marul' ? { ...i, price: 25, calories: 40 } : i));
  assert.deepEqual(expiringSoon(items, NOW).map((i) => i.name), ['tavuk']);
  items = closeItem(items, items[2].id, true, NOW + DAY);
  items = closeItem(items, items[0].id, false, NOW + DAY);
  const w = wasteSummary(items, NOW + 2 * DAY);
  assert.equal(w.wasted, 1);
  assert.equal(w.used, 1);
  assert.equal(w.rate, 50);
  assert.equal(w.wastedMoney, 25);
  assert.deepEqual(w.topWasted, ['marul']);
  assert.equal(expiringSoon(items, NOW).length, 0);
});

test('kiler sınırı açık ürünleri korur', () => {
  const open = toPantry(Array.from({ length: 5 }, (_, i) => `ürün ${i}`), [], NOW);
  const closed = toPantry(Array.from({ length: 5 }, (_, i) => `eski ${i}`), [], NOW).map((i) => ({ ...i, closedAt: NOW }));
  const capped = capPantry([...closed, ...open], 6);
  assert.equal(capped.length, 6);
  assert.equal(capped.filter((i) => i.closedAt == null).length, 5);
});

const entry = (name: string, store: string, price: number, grams: number, date: number, p100?: number): PriceEntry =>
  ({ match: simplifyName(name), name, store, price, grams, date, p100 });

test('market karşılaştırma: en son fiyat, birim fiyat, bilinmeyenler', () => {
  const log = addPrices([], [
    entry('Tavuk göğsü', 'Migros', 300, 1000, NOW - 10 * DAY),
    entry('Tavuk göğsü', 'Migros', 280, 1000, NOW - DAY),
    entry('Tavuk göğsü', 'A101', 250, 1000, NOW - 2 * DAY),
    entry('Yumurta', 'A101', 120, 1500, NOW - DAY),
    entry('Yumurta', 'ŞOK', 110, 1500, NOW - DAY),
    entry('hatalı', 'ŞOK', 0, 100, NOW),
  ]);
  assert.equal(log.length, 5);
  const c = compareStores(log, [{ name: '1 kg tavuk göğsü' }, { name: '30 yumurta' }, { name: 'Muz' }]);
  assert.deepEqual(c.unknown, ['Muz']);
  const tavuk = c.best.find((b) => b.name.includes('tavuk'))!;
  assert.equal(tavuk.store, 'A101');
  assert.equal(tavuk.savings, 30);
  const a101 = c.stores.find((s) => s.store === 'A101')!;
  assert.equal(a101.covered, 2);
  assert.equal(a101.total, 370);
  assert.equal(c.stores[0].store, 'A101');
});

test('TL başına protein sıralaması', () => {
  const v = proteinPerTL([
    entry('Tavuk göğsü', 'A101', 250, 1000, NOW, 31),
    entry('Mercimek', 'BİM', 60, 1000, NOW, 24),
    entry('Elma', 'BİM', 40, 1000, NOW, 0.3),
  ]);
  assert.deepEqual(v.map((x) => x.name), ['Mercimek', 'Tavuk göğsü']);
  assert.equal(v[0].proteinPerTL, 4);
});

test('listeye ekleme tekrarları atlar', () => {
  const l = addToList([{ id: '1', recipeName: 'x', name: '2 kg Pirinç', completed: false }], ['• Pirinç 1 kg', '- Yulaf 500 g', 'Yulaf'], 'Haftalık Program', NOW);
  assert.deepEqual(l.map((i) => i.name), ['2 kg Pirinç', 'Yulaf 500 g']);
});

import { parseQuantity, barcodeToPantry, expiryFromISO, setExpiry } from '../src/utils/pantry.ts';

test('parseQuantity: ambalaj miktarları', () => {
  assert.equal(parseQuantity('500 g'), 500);
  assert.equal(parseQuantity('1 kg'), 1000);
  assert.equal(parseQuantity('1,5 L'), 1500);
  assert.equal(parseQuantity('4 x 125 g'), 500);
  assert.equal(parseQuantity('33 cl'), 330);
  assert.equal(parseQuantity(''), 0);
  assert.equal(parseQuantity('bilinmiyor'), 0);
});

test('barcodeToPantry: 100 g değerleri paket miktarıyla çarpılır, marka eklenir', () => {
  const now = Date.UTC(2026, 11, 9);
  const it = barcodeToPantry({ name: 'Süzme Yoğurt', brand: 'Sütaş', kcal: 100, p: 8, c: 5, f: 5, packageGrams: 500 }, now);
  assert.equal(it.name, 'Sütaş Süzme Yoğurt');
  assert.equal(it.calories, 500);
  assert.equal(it.protein, 40);
  assert.ok(it.expiresAt > now);
  assert.equal(barcodeToPantry({ name: 'X', kcal: 100, p: 1, c: 1, f: 1 }, now).calories, 0);
});

test('expiryFromISO: geçersiz ve uçuk tarihleri reddeder', () => {
  const now = new Date(2026, 11, 9).getTime();
  assert.ok(expiryFromISO('2026-12-20', now));
  assert.equal(expiryFromISO('2026-02-31', now), null);
  assert.equal(expiryFromISO('2020-01-01', now), null);
  assert.equal(expiryFromISO('2040-01-01', now), null);
  assert.equal(expiryFromISO('20-12-2026', now), null);
  const t = expiryFromISO('2026-12-20', now)!;
  const items = [{ id: 'a', expiresAt: 1 }, { id: 'b', expiresAt: 2 }] as any;
  assert.deepEqual(setExpiry(items, 'b', t).map((i: any) => i.expiresAt), [1, t]);
});

import { cookReminderPlan } from '../src/utils/pantry.ts';

test('cookReminderPlan: 17:30, yalnızca 2 gün içinde bozulacaklar', () => {
  const morning = new Date(2026, 11, 9, 9, 0).getTime();
  const evening = new Date(2026, 11, 9, 17, 30).getTime();
  const items = [
    { name: 'Ispanak', expiresAt: evening + 86_400_000 },
    { name: 'Pirinç', expiresAt: evening + 200 * 86_400_000 },
    { name: 'Yoğurt', expiresAt: evening + 3_600_000 },
    { name: 'Süt', expiresAt: evening - 3_600_000 },
    { name: 'Peynir', expiresAt: evening + 3_600_000, closedAt: 1 },
  ];
  assert.deepEqual(cookReminderPlan(items, morning), { at: evening, names: ['Yoğurt', 'Ispanak'] });
  // 17:30 geçtiyse ertesi gün
  const late = new Date(2026, 11, 9, 20, 0).getTime();
  assert.equal(cookReminderPlan(items, late), null); // ıspanak yarın 17:30'da bitiyor: hatırlatma yok
  const later = [...items, { name: 'Tavuk', expiresAt: evening + 36 * 3_600_000 }];
  assert.deepEqual(cookReminderPlan(later, late), { at: new Date(2026, 11, 10, 17, 30).getTime(), names: ['Tavuk'] });
  assert.equal(cookReminderPlan([{ name: 'Pirinç', expiresAt: evening + 200 * 86_400_000 }], morning), null);
});

test('kalan gün takvime göre sayılır', async () => {
  const { daysLeft } = await import('../src/utils/pantry.ts');
  const now = new Date(2026, 11, 22, 15, 45).getTime();
  assert.equal(daysLeft({ expiresAt: expiryFromISO('2027-01-05', now)! }, now), 14);
  assert.equal(daysLeft({ expiresAt: new Date(2026, 11, 22, 23, 59).getTime() }, now), 0);
  assert.equal(daysLeft({ expiresAt: now - 1 }, now), -1);
});
