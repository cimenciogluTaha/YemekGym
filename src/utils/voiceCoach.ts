// Sesli antrenman koçu: seans sırasında söylenecek kısa cümleler. Saf fonksiyonlar (tests/voiceCoach.test.ts).
// Seslendirme tts.ts speak() ile yapılır; buradaki metinler telefondaki Türkçe ses motoru için yazılmıştır
// (kısaltma ve simge yok: "kg" yerine "kilo").

export const VOICE_COACH_KEY = 'yemekgym_voice_coach';

const kgText = (kg: number | null | undefined) => {
  if (!(kg != null && kg > 0)) return '';
  const v = Math.round(kg * 10) / 10;
  return `${String(v).replace('.', ' virgül ')} kilo`;
};

/** Hareket başlarken: "Sıradaki hareket: Squat. 4 set, 8 tekrar, 60 kilo." */
export function exerciseIntro(name: string, sets: number, reps: number | null, kg: number | null, timed = false, first = false): string {
  const parts = [`${first ? 'İlk' : 'Sıradaki'} hareket: ${name.trim()}.`];
  const detail = [`${sets} set`];
  if (reps && !timed) detail.push(`${reps} tekrar`);
  const k = kgText(kg);
  if (k) detail.push(k);
  parts.push(detail.join(', ') + '.');
  return parts.join(' ');
}

/** Set bitince: "Set tamam. 90 saniye dinlen." / son sette hareketi kapatır. */
export function setDone(restSec: number | null, lastOfExercise: boolean, lastOfWorkout: boolean): string {
  if (lastOfWorkout) return 'Son set de bitti. Harika iş! Seansı bitirebilirsin.';
  if (lastOfExercise) return 'Bu hareket tamam.';
  if (!restSec) return 'Set tamam.';
  return `Set tamam. ${restSec >= 120 && restSec % 60 === 0 ? `${restSec / 60} dakika` : `${restSec} saniye`} dinlen.`;
}

/** Dinlenme biterken: sıradaki setin numarası ve hedefi. */
export function restOver(name: string, setNo: number, reps: number | null, kg: number | null): string {
  const bits = [`${setNo}. set`];
  if (reps) bits.push(`${reps} tekrar`);
  const k = kgText(kg);
  if (k) bits.push(k);
  return `Dinlenme bitti. ${name.trim()}, ${bits.join(', ')}. Hadi!`;
}

export const REST_WARN_SEC = 10;
export const restWarning = () => '10 saniye kaldı.';
