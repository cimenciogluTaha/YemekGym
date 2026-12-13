// Öğün hatırlatmasını kişinin alışkanlığına göre ayarlar: o öğünü genelde ne zaman giriyorsa
// biraz sonrasına kurulur. Yeterli kayıt yoksa sabit saat kullanılır; hiçbir alışkanlık uydurulmaz.

export interface MealWindow { from: number; to: number; fallback: [number, number] }

const hourOf = (t: string) => { const m = /^(\d{1,2})[:.](\d{2})/.exec(t || ''); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] + +m[2] / 60 : NaN; };

/**
 * days: her gün için o günün kayıt saatleri ("13:05"). Pencere içindeki ilk kayıt o günün öğün saatidir.
 * En az 4 günde kayıt varsa ortanca + 45 dk, 15 dakikaya yuvarlanmış ve pencere içinde tutulmuş [saat, dakika].
 */
export function mealReminderAt(days: string[][], w: MealWindow, minDays = 4): [number, number] {
  const firsts = days
    .map((times) => times.map(hourOf).filter((h) => h >= w.from && h < w.to).sort((a, b) => a - b)[0])
    .filter((h): h is number => h !== undefined)
    .sort((a, b) => a - b);
  if (firsts.length < minDays) return w.fallback;
  const mid = firsts.length >> 1;
  const median = firsts.length % 2 ? firsts[mid] : (firsts[mid - 1] + firsts[mid]) / 2;
  const at = Math.min(w.to - 0.25, Math.max(w.from + 1, Math.round((median + 0.75) * 4) / 4));
  return [Math.floor(at), Math.round((at % 1) * 60)];
}
