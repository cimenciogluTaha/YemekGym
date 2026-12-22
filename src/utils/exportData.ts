// Tüm kayıtların tablo dosyası (KVKK veri taşınabilirliği). Telefonda hazırlanır, sunucuya gitmez.
// Excel'in Türkçe ayarında açılsın diye ayraç ";" ve dosya başında UTF-8 işareti var.
import type { DailyLog } from '../types';

// Metin = + - @ ile başlıyorsa tablo programı onu formül olarak çalıştırmasın diye başına ' eklenir
const cell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const num = (v: unknown) => (Number.isFinite(Number(v)) && v !== '' && v != null ? String(Number(v)) : '');

export const CSV_HEADER = ['Tarih', 'Saat', 'Tür', 'Ad', 'kcal', 'Protein (g)', 'Karbonhidrat (g)', 'Yağ (g)', 'Süre (dk)', 'Su (ml)', 'Adım', 'Kilo (kg)'];

export function buildCsv(logs: { date: string; log: DailyLog }[], weights: { iso: string; kg: number }[], header = CSV_HEADER, kinds = { food: 'Öğün', exercise: 'Egzersiz', day: 'Gün', weight: 'Tartı' }, measures: { iso: string; text: string }[] = [], measureKind = 'Ölçü'): string {
  const rows: string[][] = [];
  for (const { date, log } of [...logs].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const f of log.foodLogs ?? []) rows.push([date, f.time, kinds.food, f.name, num(f.calories), num(f.protein), num(f.carbs), num(f.fat), '', '', '', '']);
    for (const e of log.exerciseLogs ?? []) rows.push([date, e.time, kinds.exercise, e.name, num(e.caloriesBurned), '', '', '', num(e.duration), '', '', '']);
    const water = Number(log.waterConsumed) || 0, steps = Number(log.stepsCount) || 0;
    if (water || steps) rows.push([date, '', kinds.day, '', '', '', '', '', '', water ? String(water) : '', steps ? String(steps) : '', '']);
  }
  for (const w of [...weights].sort((a, b) => a.iso.localeCompare(b.iso))) rows.push([w.iso, '', kinds.weight, '', '', '', '', '', '', '', '', String(w.kg)]);
  for (const m of measures) rows.push([m.iso, '', measureKind, m.text, '', '', '', '', '', '', '', '']);
  return '\uFEFF' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}

/** Cihazdaki tüm günlük kayıtlar */
export function allLogs(): { date: string; log: DailyLog }[] {
  const out: { date: string; log: DailyLog }[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    const m = /^vitacore_log_(\d{4}-\d{2}-\d{2})$/.exec(k);
    if (!m) continue;
    try { const log = JSON.parse(localStorage.getItem(k) || 'null'); if (log && typeof log === 'object') out.push({ date: m[1], log }); } catch { /* bozuk kayıt atlanır */ }
  }
  return out;
}
