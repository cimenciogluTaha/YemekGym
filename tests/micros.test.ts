// Mikro besinler: katalog değerleri, porsiyon hesabı, ambalaj (Open Food Facts) dönüşümü, günlük toplam.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../lib/nutrition/catalog.ts';
import { BY_KEY, microsFor, resolve } from '../lib/nutrition/index.ts';
import { cleanMicros, scaleMicros, sumMicrosStrict, microsFromOFF, dayMicros, MICRO_KEYS } from '../src/utils/micros.ts';

test('katalog: mikro besin değerleri mantıklı aralıkta (100 g başına)', () => {
  const LIMIT = { fiber: 60, sugar: 100, satFat: 100, sodium: 40000, potassium: 5000, calcium: 2000, iron: 40, vitC: 300, vitD: 30 } as const;
  let withMicros = 0;
  for (const f of CATALOG) {
    if (f.m && Object.keys(f.m).length) withMicros++;
    for (const [k, v] of Object.entries(f.m ?? {})) {
      assert.ok(v >= 0 && v <= (LIMIT as any)[k], `${f.k} ${k}=${v}`);
    }
    // Lif ve şeker karbonhidratın parçasıdır (yuvarlama payı)
    if (f.m?.sugar != null) assert.ok(f.m.sugar <= f.c + 1, `${f.k} şeker ${f.m.sugar} > karb ${f.c}`);
    if (f.m?.satFat != null) assert.ok(f.m.satFat <= f.f + 0.5, `${f.k} doymuş yağ ${f.m.satFat} > yağ ${f.f}`);
  }
  assert.ok(withMicros >= CATALOG.length * 0.95, `mikro besinli kayıt ${withMicros}/${CATALOG.length}`);
});

test('porsiyon: beyaz peynir 30 g ≈ 342 mg sodyum, 148 mg kalsiyum', () => {
  const m = microsFor(BY_KEY['beyaz_peynir'], 30)!;
  assert.equal(m.sodium, Math.round(1139 * 0.3));
  assert.equal(m.calcium, Math.round(493 * 0.3));
  assert.equal(resolve(BY_KEY['beyaz_peynir'], 30, 'peynir').micros?.sodium, m.sodium);
});

test('tarifler: ev tuzu dahil, bir kase mercimek çorbası 400–800 mg sodyum; sütlaçta tuz yok', () => {
  const corba = microsFor(BY_KEY['mercimek_corbasi'], 250)!;
  assert.ok(corba.sodium! >= 400 && corba.sodium! <= 800, `çorba sodyum ${corba.sodium}`);
  assert.ok(microsFor(BY_KEY['sutlac'], 200)!.sodium! < 150);
});

test('temizleme: bilinmeyen anahtar, negatif ve sayı olmayan değer atılır', () => {
  assert.deepEqual(cleanMicros({ fiber: 3.14, sodium: 120.4, hack: 5, iron: -1, vitC: 'x' }), { fiber: 3.1, sodium: 120 });
  assert.equal(cleanMicros({}), undefined);
  assert.equal(cleanMicros(null), undefined);
});

test('ölçekleme ve katı toplam', () => {
  assert.deepEqual(scaleMicros({ fiber: 10, sodium: 500 }, 50), { fiber: 5, sodium: 250 });
  assert.equal(scaleMicros({ fiber: 10 }, 0), undefined);
  // Bir yiyecekte sodyum bilinmiyorsa toplam sodyum yazılmaz (0 sayılıp düşük gösterilmez)
  assert.deepEqual(sumMicrosStrict([{ fiber: 2, sodium: 100 }, { fiber: 3 }]), { fiber: 5 });
  assert.equal(sumMicrosStrict([{ fiber: 2 }, undefined]), undefined);
});

test('Open Food Facts: gram → mg/µg, tuzdan sodyum', () => {
  assert.deepEqual(microsFromOFF({ fiber_100g: 6, sugars_100g: '20', 'saturated-fat_100g': 1.5, sodium_100g: 0.4, calcium_100g: 0.12, 'vitamin-d_100g': 0.0000025 }),
    { fiber: 6, sugar: 20, satFat: 1.5, sodium: 400, calcium: 120, vitD: 2.5 });
  assert.deepEqual(microsFromOFF({ salt_100g: 1 }), { sodium: 400 });
  assert.equal(microsFromOFF({ energy_100g: 100 }), undefined);
});

test('günlük toplam ve kalori bazlı kapsam', () => {
  const d = dayMicros([
    { calories: 300, micros: { fiber: 5, sodium: 400 } },
    { calories: 100, micros: { fiber: 1 } },
    { calories: 600 },
  ]);
  assert.deepEqual(d.totals, { fiber: 6, sodium: 400 });
  assert.equal(d.coverage.fiber, 0.4);
  assert.equal(d.coverage.sodium, 0.3);
  assert.equal(d.anyCoverage, 0.4);
  assert.equal(MICRO_KEYS.length, 9);
});

import { microTips } from '../src/utils/micros.ts';
test('mikro besin önerileri', () => {
  const cov = Object.fromEntries(MICRO_KEYS.map(k => [k, 1])) as any;
  const tips = microTips({ fiber: 5, calcium: 900, sodium: 3000, vitC: 20 }, { ...cov, vitC: 0.2 }, 'Erkek', 2000);
  assert.deepEqual(tips.map(t => t.key), ['sodium', 'fiber']); // C vitamini az veri → atlanır, kalsiyum %90 → gerek yok
  assert.equal(tips[1].pct, 20);
  assert.match(tips[0].text, /^Azalt: /);
});
