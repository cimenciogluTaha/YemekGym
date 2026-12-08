import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITIES, cityByPlate, dayTimes, ramadanDay, daysUntilRamadan, isFastingAt, ramadanPlan, ramadanWindowActive, splitCalories, DEFAULT_RAMADAN, ID_RAMADAN_BASE, ID_RAMADAN_END, ID_RAMADAN_FAST_BASE } from '../src/utils/ramadan.ts';

const m = (s: string) => { const [a, b] = s.split(':').map(Number); return a * 60 + b; };

test('81 il, plaka sırası doğru', () => {
  assert.equal(CITIES.length, 81);
  assert.equal(cityByPlate(6).name, 'Ankara');
  assert.equal(cityByPlate(34).name, 'İstanbul');
  assert.equal(cityByPlate(65).name, 'Van');
  assert.equal(cityByPlate(81).name, 'Düzce');
  assert.equal(cityByPlate(999).name, 'İstanbul');
});

// Diyanet'in yayımladığı vakitler (namazvakitleri.diyanet.gov.tr; İstanbul 2027 için Diyanet kaynaklı imsakiye)
const REF: [number, string, string, string][] = [
  [6, '2026-12-09', '06:21', '17:30'],
  [6, '2026-12-21', '06:29', '17:33'],
  [6, '2026-06-15', '03:17', '20:26'],
  [22, '2026-12-09', '06:49', '17:50'],
  [22, '2026-12-21', '06:57', '17:53'],
  [22, '2026-06-15', '03:28', '20:57'],
  [34, '2027-02-08', '06:35', '18:36'],
  [34, '2027-03-08', '05:57', '19:09'],
];

test('vakitler Diyanet ile en fazla 1 dk ve güvenli yönde farklı', () => {
  for (const [plate, date, imsak, aksam] of REF) {
    const [y, mo, d] = date.split('-').map(Number);
    const t = dayTimes({ y, m: mo, d }, cityByPlate(plate));
    const di = t.imsakMin - m(imsak);
    const da = t.iftarMin - m(aksam);
    assert.ok(di <= 0 && di >= -1, `${plate} ${date} imsak ${t.imsak} / ${imsak}`);
    assert.ok(da >= 0 && da <= 1, `${plate} ${date} iftar ${t.iftar} / ${aksam}`);
  }
});

test('Ramazan 2027: 8 Şubat–8 Mart (Diyanet ile aynı)', () => {
  assert.equal(ramadanDay(new Date(2027, 1, 7, 12)), null);
  assert.equal(ramadanDay(new Date(2027, 1, 8, 12)), 1);
  assert.equal(ramadanDay(new Date(2027, 2, 8, 12)), 29);
  assert.equal(ramadanDay(new Date(2027, 2, 9, 12)), null);
  assert.equal(daysUntilRamadan(new Date(2027, 1, 1, 12)), 7);
  assert.equal(daysUntilRamadan(new Date(2026, 11, 9, 12)), null); // 60 günden uzak
  // ±1 gün düzeltme
  assert.equal(ramadanDay(new Date(2027, 1, 8, 12), 1), null);
  assert.equal(ramadanDay(new Date(2027, 1, 9, 12), 1), 1);
});

test('oruç saati: yalnızca mod açıkken, Ramazan gününde, imsak–iftar arası', () => {
  const on = { ...DEFAULT_RAMADAN, enabled: true, plate: 34 };
  assert.equal(isFastingAt(new Date(2027, 1, 10, 13, 0), on), true);
  assert.equal(isFastingAt(new Date(2027, 1, 10, 21, 0), on), false);
  assert.equal(isFastingAt(new Date(2027, 1, 10, 4, 0), on), false);
  assert.equal(isFastingAt(new Date(2027, 1, 10, 13, 0), DEFAULT_RAMADAN), false); // kapalı
  assert.equal(isFastingAt(new Date(2027, 3, 10, 13, 0), on), false); // Ramazan değil
});

test('bildirim planı: oruç saatine su yok, sahur imsaktan önce, kimlikler aralıkta', () => {
  const on = { ...DEFAULT_RAMADAN, enabled: true, plate: 34, sahurLeadMin: 45 };
  const now = new Date(2027, 1, 6, 9, 0); // Ramazan'dan 2 gün önce
  assert.equal(ramadanWindowActive(now, on), true);
  assert.equal(ramadanWindowActive(new Date(2027, 0, 1, 9), on), false);
  assert.deepEqual(ramadanPlan(now, DEFAULT_RAMADAN, true, [10, 12]), []);
  const plan = ramadanPlan(now, on, true, [10, 12, 14]);
  assert.ok(plan.length > 0);
  for (const p of plan) {
    assert.ok(p.id >= ID_RAMADAN_BASE && p.id < ID_RAMADAN_END);
    assert.equal(p.kind === 'water', p.id < ID_RAMADAN_FAST_BASE);
    assert.ok(p.at.getTime() > now.getTime());
    if (p.kind === 'water') assert.equal(isFastingAt(p.at, on), false, `oruçta su: ${p.at}`);
  }
  const sahur8 = plan.find((p) => p.kind === 'sahur' && p.at.getDate() === 8)!;
  assert.equal(sahur8.at.getHours() * 60 + sahur8.at.getMinutes(), m('06:34') - 45);
  // Ramazan öncesi günlerde su normal saatlerde
  assert.ok(plan.some((p) => p.kind === 'water' && p.at.getDate() === 7 && p.at.getHours() === 10));
  // su kapalıysa su yok
  assert.ok(ramadanPlan(now, on, false, [10]).every((p) => p.kind !== 'water'));
  assert.equal(new Set(plan.map((p) => p.id)).size, plan.length);
});

test('kalori bölme', () => {
  assert.deepEqual(splitCalories(2000), { sahur: 800, iftar: 1200 });
  const s = splitCalories(2345);
  assert.equal(s.sahur + s.iftar, 2350);
});

test('sahur/iftar Ramazan\'ın tamamı için önceden kurulur (uygulama açılmasa da)', () => {
  const on = { ...DEFAULT_RAMADAN, enabled: true, plate: 34, sahurLeadMin: 45 };
  // 38 gün önce açıldı: su penceresi yok, ama 29 günün sahur+iftarı hazır
  const plan = ramadanPlan(new Date(2027, 0, 1, 9), on, true, [10, 12]);
  const sahur = plan.filter((p) => p.kind === 'sahur');
  const iftar = plan.filter((p) => p.kind === 'iftar');
  assert.equal(sahur.length, 29);
  assert.equal(iftar.length, 29);
  assert.equal(plan.filter((p) => p.kind === 'water').length, 0);
  assert.equal(sahur[0].at.getMonth(), 1);
  assert.equal(sahur[0].at.getDate(), 8);
  assert.equal(sahur[28].at.getMonth(), 2);
  assert.equal(sahur[28].at.getDate(), 8);
  assert.ok(plan.every((p) => p.id >= ID_RAMADAN_FAST_BASE && p.id < ID_RAMADAN_END));
  // 61 gün önce: henüz hiçbir şey kurulmaz
  assert.deepEqual(ramadanPlan(new Date(2026, 11, 9, 9), on, true, [10]), []);
  // Ramazan'ın ortası: kalan günler + 7 günlük su
  const mid = ramadanPlan(new Date(2027, 1, 20, 9), on, true, [10, 12]);
  assert.equal(mid.filter((p) => p.kind === 'sahur').length, 16); // 21 Şubat–8 Mart
  assert.ok(mid.some((p) => p.kind === 'water'));
});
