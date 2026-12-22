// Anahtar yokken veya sağlayıcılar hata verdiğinde kullanılan yerel yedek veriler.

import { equipmentOf, matchExercise } from "../training/names.js";
import { EXERCISES, equipmentAllows, type Equipment } from "../training/catalog.js";
import { TRAINING_DAYS } from "./planCheck.js";

/** Yedek programlar da yalnızca kütüphanedeki (3B figürün gösterebildiği) hareketlerden kurulur */
const moves = (list: [name: string, setsReps: string][]) =>
  list.map(([name, setsReps]) => ({ name, setsReps, instructions: matchExercise(name)!.tip }));

export const FALLBACK_WORKOUTS: Record<string, any> = {
  karin: {
    workoutName: "Karın Kasları Güçlendirme (Abs Core)", totalDuration: 15, targetRegion: "Karın Bölgesi", difficulty: "Başlangıç/Orta", caloriesBurned: 120,
    exercises: moves([["Crunch", "3 set x 15 tekrar"], ["Plank", "3 set x 45 saniye"], ["Leg Raise", "3 set x 12 tekrar"]]),
  },
  bacak: {
    workoutName: "Evde Alt Vücut ve Bacak Sıkılaştırma", totalDuration: 20, targetRegion: "Bacak ve Kalça", difficulty: "Orta", caloriesBurned: 180,
    exercises: moves([["Squat (Vücut ağırlığı)", "4 set x 15 tekrar"], ["Lunge", "3 set x 12 tekrar (bacak başına)"], ["Glute Köprü", "4 set x 20 tekrar"]]),
  },
  gogus: {
    workoutName: "Göğüs ve İtiş Gücü Geliştirme", totalDuration: 15, targetRegion: "Göğüs ve Arka Kol", difficulty: "Orta", caloriesBurned: 140,
    exercises: moves([["Şınav", "4 set x 10 tekrar"], ["Sandalye Dips", "3 set x 12 tekrar"], ["Pike Şınav", "3 set x 8 tekrar"]]),
  },
  sirt: {
    workoutName: "Sırt Kasları ve Postür Egzersizleri", totalDuration: 18, targetRegion: "Sırt ve Kanat", difficulty: "Başlangıç", caloriesBurned: 110,
    exercises: moves([["Superman", "3 set x 15 tekrar"], ["Ters Kürek (Masa altı)", "3 set x 12 tekrar"], ["Tek Kol Dumbbell Row", "4 set x 15 tekrar"]]),
  },
  omuz: {
    workoutName: "Omuz ve Kol Şekillendirme", totalDuration: 15, targetRegion: "Omuz ve Kollar", difficulty: "Başlangıç/Orta", caloriesBurned: 120,
    exercises: moves([["Pike Şınav", "3 set x 8 tekrar"], ["Lateral Raise", "3 set x 15 tekrar"], ["Dumbbell Biceps Curl", "3 set x 12 tekrar"]]),
  },
};

const PLAN_MOVES: Record<Equipment, [string, string][]> = {
  vucut: [["Squat (Vücut ağırlığı)", "3 Set x 15 Tekrar"], ["Şınav", "3 Set x 10-12 Tekrar"], ["Glute Köprü", "3 Set x 20 Tekrar"], ["Plank", "3 Set x 30 Saniye"]],
  dumbbell: [["Goblet Squat", "3 Set x 10-12 Tekrar"], ["Dumbbell Bench Press", "3 Set x 10-12 Tekrar"], ["Tek Kol Dumbbell Row", "3 Set x 10-12 Tekrar"], ["Plank", "3 Set x 30 Saniye"]],
  salon: [["Squat", "3 Set x 10-12 Tekrar"], ["Bench Press", "3 Set x 10-12 Tekrar"], ["Lat Pulldown", "3 Set x 10-12 Tekrar"], ["Plank", "3 Set x 30 Saniye"]],
};
export const FALLBACK_FITNESS_PLAN = (level?: string, goal?: string, equipment?: string) => ({
  workoutName: `${goal || "Fit"} - ${level || "Başlangıç"} Rutini (${equipment || "Ekipmansız"})`,
  difficulty: level || "Başlangıç",
  targetRegion: goal || "Tüm Vücut",
  caloriesBurned: 240,
  exercises: moves(PLAN_MOVES[equipmentOf(equipment)]),
});

const STOCK_IMAGES = [
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80", // salata
  "https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=600&auto=format&fit=crop&q=80", // kase
  "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=600&auto=format&fit=crop&q=80", // yeşil
  "https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=600&auto=format&fit=crop&q=80", // yulaf
  "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=600&auto=format&fit=crop&q=80"  // balık/et
];

export function pickStockImage(name: string): string {
  const key = name.toLocaleLowerCase("tr-TR");
  if (key.includes("salata") || key.includes("sebze")) return STOCK_IMAGES[0];
  if (key.includes("kase") || key.includes("tabak") || key.includes("makarna")) return STOCK_IMAGES[1];
  if (key.includes("çorba") || key.includes("yeşil")) return STOCK_IMAGES[2];
  if (key.includes("yulaf") || key.includes("kahvaltı") || key.includes("tatlı")) return STOCK_IMAGES[3];
  if (key.includes("balık") || key.includes("tavuk") || key.includes(" et")) return STOCK_IMAGES[4];
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return STOCK_IMAGES[h % STOCK_IMAGES.length];
}

export const OFFLINE_COACH_REPLY =
  "Şu an çevrimdışıyım. Kısa hatırlatma: kalori dengesi yağ kaybını, yeterli protein ve progressive overload kas kazanımını belirler. Devam!";

// ─── Haftalık program yedeği (yapay zekâ yanıt vermezse) ─────────
const DAY_NAMES = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

const MEAL_TEMPLATES = {
  breakfast: [
    ["Yulaf ezmesi, süt, muz ve ceviz", 0.25, 0.18, 0.6, 0.22],
    ["3 yumurtalı menemen, tam buğday ekmeği, peynir", 0.25, 0.27, 0.35, 0.38],
    ["Süzme yoğurt, granola, meyve", 0.25, 0.25, 0.55, 0.2],
  ],
  lunch: [
    ["Izgara tavuk, bulgur pilavı, salata", 0.32, 0.35, 0.45, 0.2],
    ["Kırmızı mercimek çorbası, ton balıklı salata, ekmek", 0.32, 0.3, 0.45, 0.25],
    ["Etli kuru fasulye, pirinç pilavı, cacık", 0.32, 0.28, 0.5, 0.22],
  ],
  dinner: [
    ["Fırında somon, haşlanmış patates, brokoli", 0.3, 0.32, 0.35, 0.33],
    ["Hindi köfte, sebze sote, yoğurt", 0.3, 0.36, 0.3, 0.34],
    ["Zeytinyağlı sebze, ızgara köfte, ayran", 0.3, 0.3, 0.35, 0.35],
  ],
  snack: [
    ["Lor peyniri, elma ve badem", 0.13, 0.3, 0.4, 0.3],
    ["Protein shake ve muz", 0.13, 0.45, 0.45, 0.1],
  ],
} as const;

const WORKOUT_SPLIT = [
  { focus: "Üst vücut (itiş)", exercises: ["Bench Press 4x8", "Overhead Press 3x10", "Dumbbell Fly 3x12", "Dips 3x10", "Triceps Pushdown 3x12"] },
  { focus: "Alt vücut", exercises: ["Squat 4x8", "Romanian Deadlift 3x10", "Lunge 3x10", "Leg Curl 3x12", "Calf Raise 4x15"] },
  { focus: "Üst vücut (çekiş)", exercises: ["Lat Pulldown 4x8", "Barbell Row 3x10", "Face Pull 3x12", "Dumbbell Biceps Curl 3x12", "Plank 3x45 sn"] },
  { focus: "Tüm vücut + kardiyo", exercises: ["Deadlift 3x6", "Goblet Squat 3x12", "Şınav 3x12", "Hip Thrust 3x12", "20 dk tempolu yürüyüş"] },
];

/** Elde olmayan ekipmanı isteyen hareketi, aynı ana kası çalıştıran uygun bir hareketle değiştirir */
function forEquipment(list: readonly string[], eq: Equipment): string[] {
  const used = new Set<string>();
  return list.flatMap((x) => {
    const m = /^(.*?) (\d+x.*)$/.exec(x), def = m && matchExercise(m[1]);
    if (!def) return [x];
    const pool = [def, ...EXERCISES.filter((e) => e.regions[0] === def.regions[0]), ...EXERCISES.filter((e) => e.regions.includes(def.regions[0]))];
    const hit = pool.find((e) => equipmentAllows(eq, e.equipment) && !used.has(e.name));
    if (!hit) return [];
    used.add(hit.name);
    return [`${hit.name} ${hit === def ? m![2] : hit.setsReps}`];
  });
}

export function FALLBACK_WEEKLY_PLAN(
  targets: { calories: number; protein: number; carbs: number; fat: number } | null,
  trainingDays: number,
  equipment: Equipment = "salon"
) {
  const t = targets ?? { calories: 2000, protein: 120, carbs: 230, fat: 65 };
  // Antrenman günlerini haftaya yay (örn. 4 gün → Pzt, Sal, Per, Cum)
  const trainingSet = new Set(TRAINING_DAYS[trainingDays] ?? TRAINING_DAYS[4]);
  const meal = (type: string, tpl: readonly (string | number)[]) => {
    const [name, share, p, c, f] = tpl as [string, number, number, number, number];
    const kcal = Math.round(t.calories * share);
    return {
      type, name, calories: kcal,
      protein: Math.round((kcal * p) / 4), carbs: Math.round((kcal * c) / 4), fat: Math.round((kcal * f) / 9),
    };
  };
  let w = 0;
  const days = DAY_NAMES.map((day, i) => {
    const training = trainingSet.has(i);
    const split = WORKOUT_SPLIT[w % WORKOUT_SPLIT.length];
    if (training) w++;
    return {
      day,
      focus: training ? split.focus : "Dinlenme",
      meals: [
        meal("Kahvaltı", MEAL_TEMPLATES.breakfast[i % 3]),
        meal("Öğle", MEAL_TEMPLATES.lunch[i % 3]),
        meal("Akşam", MEAL_TEMPLATES.dinner[i % 3]),
        meal("Ara öğün", MEAL_TEMPLATES.snack[i % 2]),
      ],
      workout: training
        ? { title: split.focus, durationMin: 55, exercises: forEquipment(split.exercises, equipment) }
        : { title: "Aktif dinlenme", durationMin: 30, exercises: ["30 dk yürüyüş", "10 dk esneme"] },
      tip: training ? "Antrenmandan sonraki 2 saat içinde proteinli bir öğün ye." : "Bugün adım hedefini tamamla ve erken uyu.",
    };
  });
  return {
    summary: "Yapay zekâ şu an yanıt veremediği için kalori hedefine göre hazırlanmış standart bir program gösteriliyor.",
    dailyCalories: t.calories, protein: t.protein, carbs: t.carbs, fat: t.fat,
    days,
    shoppingList: ["Yulaf ezmesi", "Yumurta (30'lu)", "Süzme yoğurt", "Tavuk göğsü (1,5 kg)", "Somon / ton balığı", "Hindi kıyma", "Bulgur", "Pirinç", "Kırmızı mercimek", "Kuru fasulye", "Patates", "Brokoli", "Mevsim sebzeleri", "Muz ve elma", "Ceviz ve badem", "Lor peyniri", "Tam buğday ekmeği", "Zeytinyağı"],
  };
}
