// Yapay zekânın haftalık programını denetler: istenen antrenman günü sayısı ve öğün kalorisi/makro tutarlılığı.
import { parseWithCatalog, type ResolvedFood } from "../nutrition/index.js";
import { parseWithCatalogEn } from "../nutrition/en.js";
import { exercisesIn, matchExercise } from "../training/names.js";

export const TRAINING_DAYS: Record<number, number[]> = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };

const moveOf = (x: unknown) => (typeof x === "string" ? matchExercise(x) ?? exercisesIn(x, 1)[0] ?? null : null);
/** En az üç gerçek hareket varsa antrenman günüdür ("30 dk yürüyüş" dinlenme sayılır) */
export const isTraining = (d: any): boolean => Array.isArray(d?.workout?.exercises) && d.workout.exercises.filter(moveOf).length >= 3;

/** Kalori, makrolardan (4/4/9) %10'dan çok sapıyorsa makrolardan hesaplanır: yazan sayılar birbirini tutsun */
export function honestCalories(calories: unknown, p: unknown, c: unknown, f: unknown): number {
  const n = (v: unknown) => Math.max(0, Number(v) || 0), k = Math.round(n(calories)), m = Math.round(4 * n(p) + 4 * n(c) + 9 * n(f));
  return m > 0 && Math.abs(m - k) > 0.1 * m ? m : k;
}

/**
 * Öğün adındaki porsiyonların ("150 g ızgara tavuk, 80 g bulgur") hepsi besin tablosunda bulunuyor ve miktarları
 * yazılıysa değerler tablodan hesaplanır; biri bile belirsizse null (yapay zekânın tahmini kalır).
 */
export function mealFromTable(name: unknown): { calories: number; protein: number; carbs: number; fat: number } | null {
  if (typeof name !== "string" || !/\d/.test(name)) return null;
  // Kalori değiştirmeyen pişirme sözcükleri atılır; "yağsız", "zeytinyağlı" gibi sözcükler atılmaz, o öğün tablodan hesaplanmaz
  const parts = name.replace(/\(\s*\d+\s*(?:g|gr|ml)\s*\)/gi, "").split(/[,;+()]|\s(?:ve|ile|and|with)\s/i).map((x) => x.trim()).filter(Boolean);
  const plain = (x: string) => x.replace(/(^|\s)(?:ızgara|fırında|buharda|taze|grilled|baked|steamed|fresh)(?=\s)/gi, " ").replace(/\s+/g, " ").trim();
  const sum = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const part of parts) {
    const hit = [part, plain(part)].flatMap((x) => [parseWithCatalog(x), parseWithCatalogEn(x)]).find((r) => r.confident && r.foods.length === 1);
    if (!hit) return null;
    for (const k of ["calories", "protein", "carbs", "fat"] as const) sum[k] += (hit.foods[0] as ResolvedFood)[k];
  }
  return parts.length ? { calories: Math.round(sum.calories), protein: Math.round(sum.protein), carbs: Math.round(sum.carbs), fat: Math.round(sum.fat) } : null;
}

/**
 * Günün gerçek toplamı hedeften %5'ten çok saparsa, değeri tablodan bilinen öğünlerin gramları orantılı değiştirilir
 * (0,6-1,5 kat). Hedefe yine ulaşılamazsa sayı düzeltilmez: ekranda gerçek toplam görünür.
 */
export function fitDay<M extends { name?: any; calories?: any }>(meals: M[], target: number): M[] {
  let out = meals;
  for (let turn = 0; turn < 3 && target > 0; turn++) {
    const total = out.reduce((a, m) => a + (Number(m.calories) || 0), 0);
    if (!total || Math.abs(total - target) <= 0.05 * target) break;
    const known = out.map((m) => !!mealFromTable(m.name) && /\d+\s*(?:g|ml)\b/.test(String(m.name)));
    const sum = out.reduce((a, m, i) => a + (known[i] ? Number(m.calories) || 0 : 0), 0);
    if (!sum) break;
    const k = Math.min(1.5, Math.max(0.6, (target - (total - sum)) / sum));
    out = out.map((m, i) => {
      if (!known[i]) return m;
      const orig = String(meals[i].name), now = String(m.name).match(/\d+(?=\s*(?:g|ml)\b)/g) ?? [];
      let n = 0;
      // Sınır ilk porsiyona göre uygulanır ki turlar üst üste binip porsiyonu uçurmasın
      const name = orig.replace(/(\d+)(\s*(?:g|ml)\b)/g, (_, g, u) => {
        const v = Math.min(1.5 * g, Math.max(0.6 * g, Number(now[n++] ?? g) * k));
        return (v >= 30 ? Math.round(v / 5) * 5 : Math.max(1, Math.round(v))) + u;
      });
      const v = mealFromTable(name);
      return v ? { ...m, name, ...v } : m;
    });
  }
  return out;
}

/**
 * Eksik antrenman günü, programın KENDİ antrenmanlarından biri tekrarlanarak tamamlanır (yeni hareket eklenmez:
 * yapay zekâ sakatlık notlarını hesaba katmış olabilir). Fazla gün dinlenmeye çevrilmez, olduğu gibi kalır.
 */
export function fixPlan<T>(plan: T, daysPerWeek: number, target = 0): T {
  const days: any[] = (plan as any)?.days;
  if (!Array.isArray(days) || !days.length) return plan;
  const out = days.map((d) => ({
    ...d,
    focus: d?.focus || d?.workout?.title || "",
    tip: d?.tip || "",
    meals: Array.isArray(d?.meals) ? fitDay(d.meals.map((m: any) => ({ ...m, ...(mealFromTable(m?.name) ?? { calories: honestCalories(m?.calories, m?.protein, m?.carbs, m?.fat) }) })), target) : [],
  }));
  const sources = out.filter(isTraining);
  if (sources.length && out.length === 7) {
    const want = TRAINING_DAYS[daysPerWeek] ?? [];
    let missing = daysPerWeek - sources.length, k = 0;
    // Önce antrenman planlanan boş günler, sonra kalanlar
    for (const i of [...want, ...[0, 1, 2, 3, 4, 5, 6].filter((d) => !want.includes(d))]) {
      if (missing <= 0) break;
      if (isTraining(out[i])) continue;
      // Yan günlerde aynı antrenman olmasın
      const near = [out[i - 1], out[i + 1]].map((d) => d?.workout?.title);
      const src = [0, 1, 2, 3, 4, 5, 6].map((j) => sources[(k + j) % sources.length]).find((s) => !near.includes(s.workout.title)) ?? sources[k % sources.length];
      out[i] = { ...out[i], focus: src.focus, workout: { ...src.workout, exercises: [...src.workout.exercises] }, tip: src.tip };
      k++; missing--;
    }
  }
  return { ...plan, days: out };
}
