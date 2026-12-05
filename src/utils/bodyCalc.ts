/** Profil hesapları (ProfileTab ile aynı formüller): VKİ, Mifflin-St Jeor BMR, TDEE, makrolar. */
export const ACTIVITY_LEVELS = [
  { id: 'Düşük', label: 'Hareketsiz', desc: 'Masa başı, egzersiz yok', mult: 1.2 },
  { id: 'Az', label: 'Az hareketli', desc: 'Haftada 1-3 gün hafif spor', mult: 1.375 },
  { id: 'Orta', label: 'Orta', desc: 'Haftada 3-5 gün spor', mult: 1.55 },
  { id: 'Yüksek', label: 'Çok hareketli', desc: 'Haftada 6-7 gün spor', mult: 1.725 },
  { id: 'Sporcu', label: 'Sporcu', desc: 'Günde 2 antrenman / ağır iş', mult: 1.9 },
] as const;

export interface BodyInput { age: number; gender: string; height: number; weight: number; targetWeight: number; activityLevel: string }

export function computeTargets(p: BodyInput) {
  const hM = p.height / 100;
  const bmi = Number((p.weight / (hM * hM)).toFixed(1));
  let bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.gender === 'Erkek' ? 5 : -161);
  const mult = ACTIVITY_LEVELS.find((a) => a.id === p.activityLevel)?.mult ?? 1.55;
  const tdee = Math.round(bmr * mult);
  let calGoal = tdee, protein = Math.round(p.weight * 1.6), fat = Math.round((tdee * 0.25) / 9), fiber = 30;
  if (p.targetWeight < p.weight) {
    calGoal = Math.max(tdee - 500, 1200);
    protein = Math.round(p.weight * 2.0);
    fat = Math.round((calGoal * 0.25) / 9);
    fiber = 28;
  } else if (p.targetWeight > p.weight) {
    calGoal = tdee + 400;
    protein = Math.round(p.weight * 1.8);
    fat = Math.round((calGoal * 0.28) / 9);
    fiber = 35;
  }
  const carbs = Math.round(Math.max(calGoal - (protein * 4 + fat * 9), 400) / 4);
  return {
    bmi, tdee, calGoal,
    macros: { protein, carbs, fat, fiber },
    idealWeight: Number((21.7 * hM * hM).toFixed(1)),
    idealMin: Number((18.5 * hM * hM).toFixed(1)),
    idealMax: Number((24.9 * hM * hM).toFixed(1)),
  };
}
