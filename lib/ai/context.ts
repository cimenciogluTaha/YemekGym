// Kullanıcı bağlamı: profil + bugünkü kayıtlar + akıllı saat verisi.
// İstemciden gelir; burada temizlenir, hedefler kodla hesaplanır ve prompt'a eklenir.

export interface UserProfile {
  age?: number;
  gender?: string;
  height?: number; // cm
  weight?: number; // kg
  targetWeight?: number; // kg
  activityLevel?: string; // Düşük | Az | Orta | Yüksek | Sporcu
}

export interface TodaySummary {
  date?: string;
  calorieGoal?: number;
  caloriesEaten?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  waterConsumed?: number;
  waterLimit?: number;
  steps?: number;
  stepsGoal?: number;
  exerciseMinutes?: number;
  caloriesBurned?: number;
  foods?: string[];
}

export interface WearableData {
  steps?: number;
  calories?: number; // aktif yakılan kcal
  heartRate?: number; // son ölçülen nabız
  distance?: number; // km
  restingHeartRate?: number;
  sleepMinutes?: number; // dün gece
  weight?: number; // kg, saat/terazi son ölçüm
  workouts?: string; // "running 30 dk 250 kcal, ..."
  syncedAt?: string;
}

export interface UserContext {
  profile?: UserProfile;
  today?: TodaySummary;
  wearable?: WearableData;
  /** Koçun kullanıcı hakkında kalıcı olarak hatırladıkları (hedef, sakatlık, alerji, tercih...) */
  memory?: string[];
}

export interface Targets {
  bmr: number;
  tdee: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  goal: "kilo verme" | "kilo alma / kas kazanımı" | "kilo koruma";
}

// ─── Temizleme ────────────────────────────────────────────────────
function num(v: unknown, min: number, max: number): number | undefined {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) return undefined;
  return Math.min(max, Math.max(min, n));
}

function str(v: unknown, max = 80): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.replace(/[\r\n]+/g, " ").trim().slice(0, max);
  return s || undefined;
}

export function sanitizeContext(raw: unknown): UserContext {
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, any>;
  const p = r.profile ?? {};
  const t = r.today ?? {};
  const w = r.wearable ?? {};

  return {
    profile: {
      age: num(p.age, 10, 100),
      gender: str(p.gender, 10),
      height: num(p.height, 100, 250),
      weight: num(p.weight, 25, 350),
      targetWeight: num(p.targetWeight, 25, 350),
      activityLevel: str(p.activityLevel, 15),
    },
    today: {
      date: str(t.date, 10),
      calorieGoal: num(t.calorieGoal, 0, 10000),
      caloriesEaten: num(t.caloriesEaten, 0, 20000),
      protein: num(t.protein, 0, 1000),
      carbs: num(t.carbs, 0, 2000),
      fat: num(t.fat, 0, 1000),
      waterConsumed: num(t.waterConsumed, 0, 20000),
      waterLimit: num(t.waterLimit, 0, 20000),
      steps: num(t.steps, 0, 200000),
      stepsGoal: num(t.stepsGoal, 0, 200000),
      exerciseMinutes: num(t.exerciseMinutes, 0, 1440),
      caloriesBurned: num(t.caloriesBurned, 0, 20000),
      foods: Array.isArray(t.foods)
        ? t.foods.map((f: unknown) => str(f, 60)).filter(Boolean).slice(0, 25) as string[]
        : undefined,
    },
    wearable: {
      steps: num(w.steps, 0, 200000),
      calories: num(w.calories, 0, 20000),
      heartRate: num(w.heartRate, 20, 250),
      distance: num(w.distance, 0, 500),
      restingHeartRate: num(w.restingHeartRate, 20, 200),
      sleepMinutes: num(w.sleepMinutes, 0, 1440),
      weight: num(w.weight, 25, 350),
      workouts: str(w.workouts, 400),
      syncedAt: str(w.syncedAt, 40),
    },
    memory: Array.isArray(r.memory)
      ? r.memory.map((m: unknown) => str(m, 200)).filter((m: string | undefined): m is string => !!m).slice(0, 30)
      : undefined,
  };
}

// ─── Hedef hesaplama (ProfileTab ile aynı formüller) ──────────────
const ACTIVITY_MULTIPLIER: Record<string, number> = {
  Düşük: 1.2,
  Az: 1.375,
  Orta: 1.55,
  Yüksek: 1.725,
  Sporcu: 1.9,
};

/** Mifflin-St Jeor BMR → TDEE → hedefe göre kalori ve makrolar. Eksik veri varsa null. */
export function computeTargets(profile?: UserProfile): Targets | null {
  if (!profile?.age || !profile.height || !profile.weight) return null;
  const { age, height, weight } = profile;
  const targetWeight = profile.targetWeight ?? weight;

  const bmr = Math.round(10 * weight + 6.25 * height - 5 * age + (profile.gender === "Erkek" ? 5 : -161));
  const tdee = Math.round(bmr * (ACTIVITY_MULTIPLIER[profile.activityLevel ?? ""] ?? 1.375));

  let calories: number, protein: number, fat: number, goal: Targets["goal"];
  if (targetWeight < weight) {
    goal = "kilo verme";
    calories = Math.max(tdee - 500, 1200);
    protein = Math.round(weight * 2.0);
    fat = Math.round((calories * 0.25) / 9);
  } else if (targetWeight > weight) {
    goal = "kilo alma / kas kazanımı";
    calories = tdee + 400;
    protein = Math.round(weight * 1.8);
    fat = Math.round((calories * 0.28) / 9);
  } else {
    goal = "kilo koruma";
    calories = tdee;
    protein = Math.round(weight * 1.6);
    fat = Math.round((calories * 0.25) / 9);
  }
  const carbs = Math.round(Math.max(calories - (protein * 4 + fat * 9), 400) / 4);
  return { bmr, tdee, calories, protein, carbs, fat, goal };
}

// ─── Prompt bloğu ─────────────────────────────────────────────────
const line = (label: string, value: unknown, unit = "") =>
  value === undefined || value === null || value === "" ? null : `- ${label}: ${value}${unit}`;

/** Prompt'a eklenecek Türkçe bağlam metni. Bağlam boşsa boş string döner. */
export function contextBlock(ctx: UserContext): string {
  const sections: string[] = [];
  const p = ctx.profile ?? {};
  const targets = computeTargets(p);

  const profileLines = [
    line("Yaş", p.age),
    line("Cinsiyet", p.gender),
    line("Boy", p.height, " cm"),
    line("Kilo", p.weight, " kg"),
    line("Hedef kilo", p.targetWeight, " kg"),
    line("Aktivite seviyesi", p.activityLevel),
  ].filter(Boolean);
  if (profileLines.length) sections.push(`PROFİL:\n${profileLines.join("\n")}`);

  if (targets) {
    sections.push(
      `HESAPLANMIŞ HEDEFLER (formülle hesaplandı, bunları esas al):\n` +
        `- Amaç: ${targets.goal}\n- BMR: ${targets.bmr} kcal, TDEE: ${targets.tdee} kcal\n` +
        `- Günlük hedef: ${targets.calories} kcal | Protein ${targets.protein} g | Karbonhidrat ${targets.carbs} g | Yağ ${targets.fat} g`
    );
  }

  const t = ctx.today ?? {};
  const todayLines = [
    line("Alınan kalori", t.caloriesEaten !== undefined && t.calorieGoal ? `${t.caloriesEaten} / ${t.calorieGoal}` : t.caloriesEaten, " kcal"),
    line("Alınan makrolar", t.protein !== undefined ? `P ${t.protein} g, K ${t.carbs ?? 0} g, Y ${t.fat ?? 0} g` : undefined),
    line("Su", t.waterConsumed !== undefined ? `${t.waterConsumed} / ${t.waterLimit ?? "?"}` : undefined, " ml"),
    line("Egzersiz", t.exerciseMinutes ? `${t.exerciseMinutes} dk, ${t.caloriesBurned ?? 0} kcal` : undefined),
    line("Yenilenler", t.foods?.length ? t.foods.join(", ") : undefined),
  ].filter(Boolean);
  if (todayLines.length) sections.push(`BUGÜN (${t.date ?? "bugün"}):\n${todayLines.join("\n")}`);

  const w = ctx.wearable ?? {};
  const wearLines = [
    line("Adım", w.steps),
    line("Aktif yakılan", w.calories, " kcal"),
    line("Son nabız", w.heartRate, " bpm"),
    line("Mesafe", w.distance, " km"),
    line("Dinlenik nabız", w.restingHeartRate, " bpm"),
    line("Dün geceki uyku", w.sleepMinutes ? `${Math.floor(w.sleepMinutes / 60)} saat ${w.sleepMinutes % 60} dk` : undefined),
    line("Tartı (saat/terazi)", w.weight, " kg"),
    line("Bugünkü antrenmanlar", w.workouts),
    line("Senkron zamanı", w.syncedAt),
  ].filter(Boolean);
  if (wearLines.length) sections.push(`AKILLI SAAT VERİSİ:\n${wearLines.join("\n")}`);

  if (ctx.memory?.length) {
    sections.push(`KOÇUN KULLANICI HAKKINDA HATIRLADIKLARI (bunlara uy):\n${ctx.memory.map((m) => `- ${m}`).join("\n")}`);
  }

  if (!sections.length) return "";
  return `\n\n--- KULLANICI BAĞLAMI ---\n${sections.join("\n\n")}\n--- BAĞLAM SONU ---`;
}
