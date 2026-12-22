// Serbest yazılmış hareket adı → kütüphanedeki hareket. 3B figür yalnızca kütüphanedekileri gösterebilir.
// Bilerek katı: "Incline Bench Press" gibi farklı bir hareket "Bench Press" sayılmaz, yanlış gösterim yapılmaz.
import { EXERCISES, equipmentAllows, type Equipment, type ExerciseDef } from "./catalog.js";

const ALIASES: Record<string, string> = {
  "Şınav": "push up|pushup|klasik şınav|standart şınav",
  "Dumbbell Bench Press": "dumbbell press|dumbbell chest press|dumbbell göğüs press|db bench press|dambıl bench press|dambıl göğüs press",
  "Bench Press": "barbell bench press|flat bench press|göğüs press|barbell göğüs press",
  "Dumbbell Fly": "dumbbell flye|dumbbell flyes|dumbbell flys|dumbbell chest fly|dambıl fly|göğüs açış",
  "Dips": "parallel bar dips|paralel bar dips|chest dips",
  "Pike Şınav": "pike push up|pike pushup|omuz şınavı",
  "Dumbbell Overhead Press": "dumbbell shoulder press|dumbbell omuz press|db shoulder press|dambıl omuz press|dumbbell military press",
  "Lateral Raise": "dumbbell lateral raise|side lateral raise|dumbbell side raise|yan omuz açış|yana açış|lateral raises",
  "Overhead Press": "barbell overhead press|military press|barbell shoulder press|omuz press|shoulder press|ohp",
  "Face Pull": "cable face pull|face pulls",
  "Dumbbell Shrug": "shrug|dumbbell shrugs|shrugs|omuz silkme",
  "Barfiks": "pull up|pullup|pull ups|barfiks çekme",
  "Ters Kürek (Masa altı)": "ters kürek|inverted row|bodyweight row|masa altı kürek|table row|inverted row under table",
  "Tek Kol Dumbbell Row": "one arm dumbbell row|single arm dumbbell row|one arm row|dumbbell row|dumbbell rows|tek kol row|dambıl row",
  "Lat Pulldown": "lat pull down|wide grip lat pulldown|lat pulldowns",
  "Barbell Row": "bent over row|bent over barbell row|barbell bent over row|barbell kürek",
  "Superman": "superman hold|supermans",
  "Back Extension": "hyperextension|back extensions|sırt ekstansiyonu",
  "Deadlift": "barbell deadlift|conventional deadlift|klasik deadlift",
  "Dumbbell Biceps Curl": "biceps curl|bicep curl|dumbbell curl|dumbbell bicep curl|dambıl curl|pazı bükme|dumbbell biceps curls",
  "Hammer Curl": "dumbbell hammer curl|hammer curls|çekiç curl",
  "Barbell Curl": "barbell biceps curl|barbell bicep curl|ez bar curl",
  "Sandalye Dips": "chair dips|bench dips|chair dip|bench dip|triceps dips|sandalyede dips|sandalye dip|sandalye kenarı dips",
  "Dumbbell Triceps Extension": "overhead triceps extension|dumbbell overhead triceps extension|overhead tricep extension|dumbbell tricep extension|baş üstü triceps extension",
  "Triceps Pushdown": "tricep pushdown|cable triceps pushdown|cable pushdown|triceps push down",
  "Bilek Curl": "wrist curl|dumbbell wrist curl|wrist curls",
  "Plank": "ön plank|front plank|forearm plank|tam statik plank|plank duruşu|plank hold",
  "Crunch": "yarım mekik|ab crunch|crunches|mekik",
  "Leg Raise": "lying leg raise|lying leg raises|leg raises|bacak kaldırma|yatarak bacak kaldırma",
  "Russian Twist": "rus dönüşü|russian twists",
  "Side Plank": "yan plank|side plank hold",
  "Cable Woodchop": "woodchop|woodchopper|cable wood chop|cable woodchopper",
  "Squat (Vücut ağırlığı)": "bodyweight squat|vücut ağırlığı squat|vücut ağırlığıyla squat|air squat|çömelme|bodyweight squats|vücut ağırlığı ile squat",
  "Lunge": "lunges|forward lunge|bodyweight lunge|hamle|adımlama|öne lunge",
  "Goblet Squat": "dumbbell goblet squat|goblet squats",
  "Romanian Deadlift": "dumbbell romanian deadlift|rdl|dumbbell rdl|romen deadlift|rumen deadlift",
  "Squat": "barbell squat|back squat|barbell back squat|squats",
  "Leg Press": "bacak press|leg press machine",
  "Leg Curl": "lying leg curl|hamstring curl|leg curls",
  "Leg Extension": "leg extensions",
  "Glute Köprü": "glute bridge|glute bridges|kalça köprüsü|köprü|hip bridge|kalça kaldırma",
  "Hip Thrust": "barbell hip thrust|hip thrusts",
  "Calf Raise": "calf raises|standing calf raise|bodyweight calf raise|kalf yükselişi|baldır yükseltme|topuk kaldırma",
  "Dumbbell Calf Raise": "dumbbell calf raises|dumbbell standing calf raise",
};

const norm = (s: string) => s.toLocaleLowerCase("tr-TR").replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, " ").trim();
const INDEX = new Map<string, ExerciseDef>();
for (const e of EXERCISES) for (const a of [e.name, ...(ALIASES[e.name] ?? "").split("|")]) if (a) INDEX.set(norm(a), e);

const strip = (s: string) => norm(s).replace(/ \d.*$/, "").replace(/ (egzersizi|hareketi|exercise)$/, "").trim();

/** Kütüphanedeki hareket; emin olunamazsa null. "Squat 4x10", "Squat (Çömelme)", "Push-Up" tanınır. */
export function matchExercise(raw: unknown): ExerciseDef | null {
  if (typeof raw !== "string" || raw.length > 120) return null;
  const inside = /\(([^)]*)\)/.exec(raw)?.[1], outside = raw.replace(/\([^)]*\)/g, " ");
  for (const c of [raw, outside, ...(inside ? [inside] : [])]) {
    const hit = INDEX.get(norm(c)) ?? INDEX.get(strip(c));
    if (hit) return hit;
  }
  return null;
}

const PHRASES = [...INDEX.keys()].filter((k) => k !== "kopru" && k !== "hamle").sort((a, b) => b.length - a.length);
/** Bir metinde (koçun cevabında) adı geçen hareketler, geçtiği sırayla. Uzun ad önce aranır. */
export function exercisesIn(text: string, max = 3): ExerciseDef[] {
  let s = ` ${norm(text.slice(0, 2000))} `;
  const hits: [number, ExerciseDef][] = [];
  for (const p of PHRASES) {
    const i = s.indexOf(` ${p} `);
    if (i < 0) continue;
    s = s.slice(0, i + 1) + "#".repeat(p.length) + s.slice(i + 1 + p.length);
    const e = INDEX.get(p)!;
    if (!hits.some((h) => h[1] === e)) hits.push([i, e]);
  }
  return hits.sort((a, b) => a[0] - b[0]).slice(0, max).map((h) => h[1]);
}

/** Ekipman metni ("Evde dambıl", "Kapsamlı Spor Salonu Üyeliği", "vucut") → kütüphane ekipmanı */
export function equipmentOf(raw: unknown, fallback: Equipment = "vucut"): Equipment {
  const s = typeof raw === "string" ? norm(raw) : "";
  if (!s) return fallback;
  return /ekipmansiz|vucut/.test(s) ? "vucut" : /salon|gym/.test(s) ? "salon" : /dumbbell|dambil|lasti/.test(s) ? "dumbbell" : fallback;
}

/** Yapay zekâya verilen seçim listesi */
export const namesFor = (eq: Equipment): string[] => EXERCISES.filter((e) => equipmentAllows(eq, e.equipment)).map((e) => e.name);
