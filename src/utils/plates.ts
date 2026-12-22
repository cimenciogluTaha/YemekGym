// Halter hesapları: bara hangi plakalar takılır, çalışma ağırlığına göre ısınma setleri.
// Yalnızca hesap yapar; hiçbir veri saklamaz ya da göndermez (bar ağırlığı tercihi cihazda kalır).

/** Salonlarda yaygın plakalar (kg, tek taraf) */
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;
export const BAR_OPTIONS = [20, 15, 10] as const;
export type BarKg = (typeof BAR_OPTIONS)[number];
const BAR_KEY = 'yemekgym_bar_kg';

/** Kayıtlı bar ağırlığı; bilinmeyen/bozuk değer 20 kg'a döner */
export function readBar(): BarKg {
  try {
    const v = Number(localStorage.getItem(BAR_KEY));
    return (BAR_OPTIONS as readonly number[]).includes(v) ? (v as BarKg) : 20;
  } catch { return 20; }
}
export function saveBar(v: BarKg) {
  if (!(BAR_OPTIONS as readonly number[]).includes(v)) return;
  try { localStorage.setItem(BAR_KEY, String(v)); } catch { /* yer yoksa önemli değil */ }
}

/** Halterle yapılan (plakalı) hareketler. Dumbbell/makine/kablo/Smith dahil değil. */
const BARBELL_NAMES = new Set(['bench press', 'overhead press', 'barbell row', 'deadlift', 'barbell curl', 'squat', 'hip thrust']);
export function isBarbell(name: string): boolean {
  const n = name.trim().toLocaleLowerCase('tr-TR');
  if (/dumbbell|dambıl|kettlebell|makine|machine|cable|kablo|smith|goblet|leg press/.test(n)) return false;
  return BARBELL_NAMES.has(n) || /barbell|halter/.test(n);
}

const EPS = 1e-6;

/**
 * Toplam ağırlık için tek tarafa takılacak plakalar (büyükten küçüğe).
 * rest: plakalarla tam tutturulamayan toplam fark (kg). Toplam bardan hafifse ya da sayı geçersizse null.
 */
export function platesPerSide(total: number, bar: number = 20): { plates: number[]; rest: number } | null {
  if (!Number.isFinite(total) || !Number.isFinite(bar) || total < bar - EPS || total > 500) return null;
  let side = (total - bar) / 2;
  const plates: number[] = [];
  for (const p of PLATES) {
    while (side >= p - EPS && plates.length < 20) { plates.push(p); side -= p; }
  }
  return { plates, rest: Math.round(side * 2 * 100) / 100 };
}

/** Plakalarla yüklenebilen en yakın ağırlık (2,5 kg adım), bardan az olamaz */
export function roundLoadable(kg: number, bar: number = 20): number {
  return Math.max(bar, Math.round(kg / 2.5) * 2.5);
}

/**
 * Çalışma ağırlığına göre ısınma setleri: boş bar ×10, %50 ×5, %70 ×3, %85 ×2.
 * Çalışma ağırlığına eşit ya da üstü ve tekrarlanan basamaklar atlanır. 40 kg altında (hafif) ısınma önerilmez.
 */
export function warmupSets(work: number, bar: number = 20): { kg: number; reps: number }[] {
  if (!Number.isFinite(work) || work < bar + 20 || work > 500) return [];
  const steps: [number, number][] = [[0, 10], [0.5, 5], [0.7, 3], [0.85, 2]];
  const out: { kg: number; reps: number }[] = [];
  for (const [pct, reps] of steps) {
    const kg = pct === 0 ? bar : roundLoadable(work * pct, bar);
    if (kg >= work - EPS) continue;
    if (out.length && kg <= out[out.length - 1].kg + EPS) continue;
    out.push({ kg, reps });
  }
  return out;
}

/** Ekranda: 2.5 → "2,5" (Türkçe), "2.5" (İngilizce) */
export const fmtKg = (kg: number, locale: string) => kg.toLocaleString(locale, { maximumFractionDigits: 2 });
