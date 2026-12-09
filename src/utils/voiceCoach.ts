// Sesli antrenman koçu: seans sırasında söylenecek kısa cümleler. Saf fonksiyonlar (tests/voiceCoach.test.ts).
// Seslendirme tts.ts speak() ile yapılır; buradaki metinler telefondaki Türkçe ses motoru için yazılmıştır
// (kısaltma ve simge yok: "kg" yerine "kilo").

import { LANG, t } from '../i18n';

const EN = LANG === 'en';

export const VOICE_COACH_KEY = 'yemekgym_voice_coach';

const kgText = (kg: number | null | undefined) => {
  if (!(kg != null && kg > 0)) return '';
  const v = Math.round(kg * 10) / 10;
  if (EN) return `${v} ${v === 1 ? 'kilo' : 'kilos'}`;
  return `${String(v).replace('.', ' virgül ')} kilo`;
};

/** Hareket başlarken: "Sıradaki hareket: Squat. 4 set, 8 tekrar, 60 kilo." */
export function exerciseIntro(name: string, sets: number, reps: number | null, kg: number | null, timed = false, first = false): string {
  if (EN) {
    const d = [`${sets} ${sets === 1 ? 'set' : 'sets'}`];
    if (reps && !timed) d.push(`${reps} reps`);
    if (kgText(kg)) d.push(kgText(kg));
    return `${first ? 'First' : 'Next'} exercise: ${t(name.trim())}. ${d.join(', ')}.`;
  }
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
  if (EN) {
    if (lastOfWorkout) return 'That was the last set. Great work! You can finish the session.';
    if (lastOfExercise) return 'This exercise is done.';
    if (!restSec) return 'Set done.';
    return `Set done. Rest for ${restSec >= 120 && restSec % 60 === 0 ? `${restSec / 60} minutes` : `${restSec} seconds`}.`;
  }
  if (lastOfWorkout) return 'Son set de bitti. Harika iş! Seansı bitirebilirsin.';
  if (lastOfExercise) return 'Bu hareket tamam.';
  if (!restSec) return 'Set tamam.';
  return `Set tamam. ${restSec >= 120 && restSec % 60 === 0 ? `${restSec / 60} dakika` : `${restSec} saniye`} dinlen.`;
}

/** Dinlenme biterken: sıradaki setin numarası ve hedefi. */
export function restOver(name: string, setNo: number, reps: number | null, kg: number | null): string {
  if (EN) {
    const b = [`set ${setNo}`];
    if (reps) b.push(`${reps} reps`);
    if (kgText(kg)) b.push(kgText(kg));
    return `Rest is over. ${t(name.trim())}, ${b.join(', ')}. Let's go!`;
  }
  const bits = [`${setNo}. set`];
  if (reps) bits.push(`${reps} tekrar`);
  const k = kgText(kg);
  if (k) bits.push(k);
  return `Dinlenme bitti. ${name.trim()}, ${bits.join(', ')}. Hadi!`;
}

export const REST_WARN_SEC = 10;
export const restWarning = () => (EN ? '10 seconds left.' : '10 saniye kaldı.');
