// Toparlanma skoru ve antrenman yoğunluğu önerisi. Saf fonksiyonlar (tests/recovery.test.ts).
// Tıbbi ölçüm değildir: uyku süresi, kişinin kendi dinlenik nabız ortalamasına göre sapması
// ve 3B vücuttaki kas yorgunluğundan kaba bir gösterge üretir.

export const RHR_HISTORY_KEY = 'yemekgym_rhr_history';
const KEEP_DAYS = 30;

export type RhrHistory = Record<string, number>; // YYYY-MM-DD → bpm

/** Günün dinlenik nabzını geçmişe yazar; 30 günden eskisini siler. */
export function addRhr(hist: RhrHistory, date: string, bpm: number): RhrHistory {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(bpm >= 30 && bpm <= 120)) return hist;
  const next: RhrHistory = { ...hist, [date]: Math.round(bpm) };
  const keys = Object.keys(next).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete next[k];
  return next;
}

/** Bugün hariç son 14 günün medyanı. En az 5 gün yoksa null (mutlak eşiklere dönülür). */
export function rhrBaseline(hist: RhrHistory, today: string): number | null {
  const vals = Object.keys(hist).filter((d) => d < today).sort().slice(-14).map((d) => hist[d]);
  if (vals.length < 5) return null;
  const s = [...vals].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * 0-100. Uyku (7,5 saat tam puan) %60, dinlenik nabız %40.
 * Kişisel ortalama varsa: ortalamanın altı/eşit tam puan, +8 bpm ve üstü sıfır (hastalık, stres, yetersiz toparlanma işareti).
 * Ortalama yoksa mutlak eşik: ≤55 tam, ≥80 sıfır.
 */
export function recoveryScore(sleepMinutes: number | null, rhr: number | null, baseline: number | null = null): number | null {
  if (!sleepMinutes) return null;
  const sleepPart = Math.min(1, sleepMinutes / 450);
  let rhrPart = sleepPart;
  if (rhr) rhrPart = baseline ? clamp01(1 - (rhr - baseline) / 8) : clamp01((80 - rhr) / 25);
  return Math.round((sleepPart * 0.6 + rhrPart * 0.4) * 100);
}

export type Intensity = 'push' | 'normal' | 'light' | 'rest';

export interface TrainingAdvice { intensity: Intensity; title: string; text: string }

/**
 * Toparlanma skoru (yoksa null) ve tüm vücut kas yorgunluğu (0..1) birlikte değerlendirilir.
 * readyGroups: tamamen toparlanmış kas gruplarının adları (öneride kullanılır).
 */
export function trainingAdvice(score: number | null, fatigue: number, readyGroups: string[]): TrainingAdvice {
  const ready = readyGroups.length ? readyGroups.slice(0, 3).join(', ') : null;
  const s = score ?? 70; // saat yoksa yalnızca kas yorgunluğuna bakılır
  if (s < 45 || (s < 60 && fatigue >= 0.6)) {
    return { intensity: 'rest', title: 'Dinlenme günü', text: 'Vücudun toparlanmaya ihtiyaç duyuyor. Hafif yürüyüş, esneme ve erken uyku en iyisi.' };
  }
  if (s < 60 || fatigue >= 0.6) {
    return {
      intensity: 'light',
      title: 'Hafif antrenman',
      text: `Yoğunluğu düşük tut (RPE 6 civarı, tükenişe gitme).${ready ? ` Çalışacaksan toparlanmış bölgeleri seç: ${ready}.` : ''}`,
    };
  }
  if (s >= 80 && fatigue < 0.3) {
    return {
      intensity: 'push',
      title: 'Yüklenmeye uygun',
      text: `İyi toparlanmışsın; ağırlık artırmak ya da rekor denemek için iyi bir gün.${ready ? ` Hazır bölgeler: ${ready}.` : ''}`,
    };
  }
  return {
    intensity: 'normal',
    title: 'Planlandığı gibi',
    text: `Antrenmanını planladığın gibi yap.${ready ? ` En dinç bölgeler: ${ready}.` : ''}`,
  };
}

function clamp01(n: number) { return Math.max(0, Math.min(1, n)); }
