// Kas bölgelerine göre hareket kütüphanesi: 3D haritadan antrenman oluşturma ve "bu kası ne çalıştırır" listesi için.
// İlk bölge ana hedeftir; diğerleri yardımcı kaslardır (haftalık hacimde yarım sayılır).
import type { RegionId } from '../../src/utils/bodyRegions.js';

export type Equipment = 'vucut' | 'dumbbell' | 'salon';

export interface ExerciseDef {
  name: string;
  regions: RegionId[];
  equipment: Equipment;
  /** Ağırlıkla mı yapılır (set kaydında kg alanı gösterilir) */
  weighted: boolean;
  setsReps: string;
  tip: string;
}

export const EQUIPMENT_LABEL: Record<Equipment, string> = { vucut: 'Vücut ağırlığı', dumbbell: 'Dumbbell', salon: 'Salon' };

export const EXERCISES: ExerciseDef[] = [
  // Göğüs
  { name: 'Şınav', regions: ['gogus', 'triceps', 'omuz'], equipment: 'vucut', weighted: false, setsReps: '3x12', tip: 'Gövde düz bir çizgi; göğüs yere yaklaşana kadar in, dirsekler gövdeye 45°.' },
  { name: 'Dumbbell Bench Press', regions: ['gogus', 'triceps', 'omuz'], equipment: 'dumbbell', weighted: true, setsReps: '3x10', tip: 'Kürek kemiklerini sıkıştır, dumbbellları göğüs hizasına kontrollü indir.' },
  { name: 'Bench Press', regions: ['gogus', 'triceps', 'omuz'], equipment: 'salon', weighted: true, setsReps: '4x8', tip: 'Ayaklar yerde, bar göğsün ortasına iner; kalçayı sehpadan kaldırma.' },
  { name: 'Dumbbell Fly', regions: ['gogus'], equipment: 'dumbbell', weighted: true, setsReps: '3x12', tip: 'Dirsekler hafif bükük kalsın; göğüste gerilmeyi hissedince yukarı topla.' },
  { name: 'Dips', regions: ['gogus', 'triceps'], equipment: 'salon', weighted: false, setsReps: '3x10', tip: 'Hafif öne eğil; omuz ağrısı olursa daha az in.' },
  // Omuz
  { name: 'Pike Şınav', regions: ['omuz', 'triceps'], equipment: 'vucut', weighted: false, setsReps: '3x10', tip: 'Kalçayı yukarı kaldır, başı ellerin arasına doğru indir.' },
  { name: 'Dumbbell Overhead Press', regions: ['omuz', 'triceps', 'trapez'], equipment: 'dumbbell', weighted: true, setsReps: '3x10', tip: 'Karnı sık, belini kavisleme; dumbbellları başın üstünde birleştir.' },
  { name: 'Lateral Raise', regions: ['omuz'], equipment: 'dumbbell', weighted: true, setsReps: '3x15', tip: 'Omuz hizasına kadar yandan kaldır; sallanmadan, hafif ağırlıkla.' },
  { name: 'Overhead Press', regions: ['omuz', 'triceps', 'trapez'], equipment: 'salon', weighted: true, setsReps: '4x8', tip: 'Bar yüzüne yakın yükselsin, kilitlenince başını öne al.' },
  { name: 'Face Pull', regions: ['omuz', 'sirt_ust', 'trapez'], equipment: 'salon', weighted: true, setsReps: '3x15', tip: 'İpi yüzüne doğru çek, dirsekler yüksekte; arka omuzu sık.' },
  // Trapez
  { name: 'Dumbbell Shrug', regions: ['trapez'], equipment: 'dumbbell', weighted: true, setsReps: '3x15', tip: 'Omuzları kulaklara doğru kaldır, 1 sn tut; döndürme yapma.' },
  // Sırt
  { name: 'Barfiks', regions: ['sirt_ust', 'biceps', 'onkol'], equipment: 'vucut', weighted: false, setsReps: '3x6', tip: 'Çeneyi barın üstüne çıkar; inerken kolları tam aç.' },
  { name: 'Ters Kürek (Masa altı)', regions: ['sirt_ust', 'biceps'], equipment: 'vucut', weighted: false, setsReps: '3x10', tip: 'Sağlam bir masanın altında gövde düz, göğsü kenara çek.' },
  { name: 'Tek Kol Dumbbell Row', regions: ['sirt_ust', 'biceps', 'onkol'], equipment: 'dumbbell', weighted: true, setsReps: '3x10', tip: 'Dirseği kalçaya doğru çek; gövdeyi döndürme.' },
  { name: 'Lat Pulldown', regions: ['sirt_ust', 'biceps'], equipment: 'salon', weighted: true, setsReps: '3x10', tip: 'Barı göğsün üstüne çek, kürek kemiklerini aşağı indir.' },
  { name: 'Barbell Row', regions: ['sirt_ust', 'biceps', 'bel'], equipment: 'salon', weighted: true, setsReps: '4x8', tip: 'Gövde 45° öne, sırt düz; barı göbeğe çek.' },
  // Bel
  { name: 'Superman', regions: ['bel', 'kalca'], equipment: 'vucut', weighted: false, setsReps: '3x12', tip: 'Yüzüstü kol ve bacakları aynı anda kaldır, 2 sn tut.' },
  { name: 'Back Extension', regions: ['bel', 'kalca', 'arka_bacak'], equipment: 'salon', weighted: false, setsReps: '3x12', tip: 'Kalçadan bükül, yukarıda sırtı aşırı kavisleme.' },
  { name: 'Deadlift', regions: ['arka_bacak', 'kalca', 'bel', 'sirt_ust', 'trapez', 'onkol'], equipment: 'salon', weighted: true, setsReps: '3x5', tip: 'Bar bacaklara yakın, sırt nötr; yerden bacaklarla it.' },
  // Kol
  { name: 'Dumbbell Biceps Curl', regions: ['biceps', 'onkol'], equipment: 'dumbbell', weighted: true, setsReps: '3x12', tip: 'Dirsekler gövdeye sabit; indirirken yavaş ol.' },
  { name: 'Hammer Curl', regions: ['biceps', 'onkol'], equipment: 'dumbbell', weighted: true, setsReps: '3x12', tip: 'Avuçlar birbirine bakar; ön kol ve biceps birlikte çalışır.' },
  { name: 'Barbell Curl', regions: ['biceps', 'onkol'], equipment: 'salon', weighted: true, setsReps: '3x10', tip: 'Gövdeyi sallamadan barı göğse kaldır.' },
  { name: 'Sandalye Dips', regions: ['triceps', 'gogus'], equipment: 'vucut', weighted: false, setsReps: '3x12', tip: 'Ellerin sandalyede, dirsekleri geriye bükerek in.' },
  { name: 'Dumbbell Triceps Extension', regions: ['triceps'], equipment: 'dumbbell', weighted: true, setsReps: '3x12', tip: 'Dumbbell başın arkasına iner; dirsekler tavana bakar.' },
  { name: 'Triceps Pushdown', regions: ['triceps'], equipment: 'salon', weighted: true, setsReps: '3x12', tip: 'Dirsekler sabit, kolu tam aç ve sık.' },
  { name: 'Bilek Curl', regions: ['onkol'], equipment: 'dumbbell', weighted: true, setsReps: '3x15', tip: 'Ön kol dizde, yalnızca bileği bük.' },
  // Karın
  { name: 'Plank', regions: ['karin', 'yan_karin'], equipment: 'vucut', weighted: false, setsReps: '3x40 sn', tip: 'Kalça ne düşük ne yüksek; karnı ve kalçayı sık.' },
  { name: 'Crunch', regions: ['karin'], equipment: 'vucut', weighted: false, setsReps: '3x15', tip: 'Boynu çekme; kürek kemiklerini yerden kaldır, karnı sık.' },
  { name: 'Leg Raise', regions: ['karin'], equipment: 'vucut', weighted: false, setsReps: '3x12', tip: 'Bel yere bastırılı; bacakları kontrollü indir.' },
  { name: 'Russian Twist', regions: ['yan_karin', 'karin'], equipment: 'vucut', weighted: false, setsReps: '3x20', tip: 'Gövdeyi geriye yasla, omuzlarla birlikte dön.' },
  { name: 'Side Plank', regions: ['yan_karin', 'karin'], equipment: 'vucut', weighted: false, setsReps: '3x30 sn', tip: 'Dirsek omzun altında, kalça yukarıda; iki taraf da.' },
  { name: 'Cable Woodchop', regions: ['yan_karin', 'karin'], equipment: 'salon', weighted: true, setsReps: '3x12', tip: 'Kalçadan dön, kollar düz; iki taraf da.' },
  // Bacak
  { name: 'Squat (Vücut ağırlığı)', regions: ['on_bacak', 'kalca', 'arka_bacak'], equipment: 'vucut', weighted: false, setsReps: '3x15', tip: 'Topuklar yerde, dizler ayak ucu yönünde; kalçayı geriye it.' },
  { name: 'Lunge', regions: ['on_bacak', 'kalca'], equipment: 'vucut', weighted: false, setsReps: '3x10', tip: 'Ön diz ayak bileğinin üstünde; arka diz yere yaklaşsın.' },
  { name: 'Goblet Squat', regions: ['on_bacak', 'kalca'], equipment: 'dumbbell', weighted: true, setsReps: '3x12', tip: 'Dumbbell göğüste, dirsekler dizlerin içinden geçsin.' },
  { name: 'Romanian Deadlift', regions: ['arka_bacak', 'kalca', 'bel'], equipment: 'dumbbell', weighted: true, setsReps: '3x10', tip: 'Dizler hafif bükük, kalçayı geriye it; arka bacakta gerilme.' },
  { name: 'Squat', regions: ['on_bacak', 'kalca', 'arka_bacak'], equipment: 'salon', weighted: true, setsReps: '4x8', tip: 'Bar üst sırtta, kalça diz hizasına kadar in.' },
  { name: 'Leg Press', regions: ['on_bacak', 'kalca'], equipment: 'salon', weighted: true, setsReps: '3x10', tip: 'Belini sırtlıktan kaldırma, dizleri kilitleme.' },
  { name: 'Leg Curl', regions: ['arka_bacak'], equipment: 'salon', weighted: true, setsReps: '3x12', tip: 'Kontrollü bük, yavaş aç.' },
  { name: 'Leg Extension', regions: ['on_bacak'], equipment: 'salon', weighted: true, setsReps: '3x12', tip: 'Tepede 1 sn sık; ağırlığı düşürme.' },
  // Kalça
  { name: 'Glute Köprü', regions: ['kalca', 'arka_bacak'], equipment: 'vucut', weighted: false, setsReps: '3x15', tip: 'Topuklardan it, tepede kalçayı sık.' },
  { name: 'Hip Thrust', regions: ['kalca', 'arka_bacak'], equipment: 'salon', weighted: true, setsReps: '3x10', tip: 'Sırt sehpada, çene içeride; tepede kalça kilitlenir.' },
  // Baldır
  { name: 'Calf Raise', regions: ['baldir'], equipment: 'vucut', weighted: false, setsReps: '3x20', tip: 'Basamak kenarında tam aşağı in, parmak ucunda yüksel.' },
  { name: 'Dumbbell Calf Raise', regions: ['baldir'], equipment: 'dumbbell', weighted: true, setsReps: '3x15', tip: 'Elde dumbbell, tepede 1 sn bekle.' },
];

/** Ekipman erişimi kapsar: salon her şeyi, dumbbell vücut ağırlığını da içerir. */
export const equipmentAllows = (have: Equipment, need: Equipment) =>
  have === 'salon' || need === 'vucut' || (have === 'dumbbell' && need === 'dumbbell');
