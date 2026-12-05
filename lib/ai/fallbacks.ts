// Anahtar yokken veya sağlayıcılar hata verdiğinde kullanılan yerel yedek veriler.

export const FALLBACK_RECIPES = [
  {
    recipeName: "Fırında Sebzeli Tavuk Göğsü",
    prepTime: "30 dk",
    calories: 380, protein: 35, carbs: 15, fat: 12,
    ingredients: ["150g Tavuk Göğsü (Kuşbaşı)", "1 adet Küçük Boy Brokoli", "1 adet Havuç", "1 yemek kaşığı Zeytinyağı", "Kekik, Pulbiber, Tuz"],
    steps: ["Tavuk göğsünü ve sebzeleri fırın tepsisine dizin.", "Üzerine zeytinyağı ve baharatları ekleyip güzelce harmanlayın.", "Önceden ısıtılmış 200 derece fırında 25 dakika pişirin ve servis edin."],
    tips: "Tavuk göğsü kas gelişimine yardımcı yüksek kaliteli protein sağlar, brokoli ise vitamin deposudur."
  },
  {
    recipeName: "Yulaflı ve Muzlu Omlet",
    prepTime: "10 dk",
    calories: 290, protein: 18, carbs: 22, fat: 9,
    ingredients: ["2 adet Yumurta", "3 yemek kaşığı Yulaf Ezmesi", "Yarım Muz", "Yarım çay bardağı Yağsız Süt", "Tarçın"],
    steps: ["Yulaf, yumurta, süt ve muzu bir kapta çatal yardımıyla püre haline getirerek çırpın.", "Yapışmaz tavayı hafifçe yağlayıp karışımı dökün.", "Kısık ateşte arkalı önlü pişirin, üzerine tarçın serperek servis yapın."],
    tips: "Güne enerjik başlamak için lif, protein ve sağlıklı karbonhidrat kaynağı bir kahvaltı."
  },
  {
    recipeName: "Fesleğenli Yoğurtlu Makarna Salatası",
    prepTime: "15 dk",
    calories: 320, protein: 14, carbs: 45, fat: 6,
    ingredients: ["1 su bardağı Tam Buğday Makarna (Haşlanmış)", "4 yemek kaşığı Süzme Yoğurt", "1 tutam Taze Fesleğen", "Yarım salatalık", "1 diş Sarımsak"],
    steps: ["Makarnayı haşlayıp süzün ve soğumaya bırakın.", "Yoğurt, ezilmiş sarımsak ve ince kıyılmış fesleğeni karıştırın.", "Tüm malzemeleri makarna ile harmanlayıp salatalık dilimleriyle servis edin."],
    tips: "Antrenman sonrasında boşalan glikojen depolarını tam buğday karbonhidratıyla sağlıklıca doldurun."
  }
];

export const FALLBACK_WORKOUTS: Record<string, any> = {
  karin: {
    workoutName: "Karın Kasları Güçlendirme (Abs Core)", totalDuration: 15, targetRegion: "Karın Bölgesi", difficulty: "Başlangıç/Orta", caloriesBurned: 120,
    exercises: [
      { name: "Crunch (Yarım Mekik)", setsReps: "3 set x 15 tekrar", instructions: "Sırtüstü uzanın, dizlerinizi bükün ve karın kaslarınızı sıkarak kürek kemiklerinizi yerden kaldırın." },
      { name: "Plank", setsReps: "3 set x 45 saniye", instructions: "Dirsekleriniz ve ayak parmak uçlarınız üzerinde gövdenizi düz bir çizgi halinde tutarak karın bölgesini sıkı tutun." },
      { name: "Lying Leg Raise", setsReps: "3 set x 12 tekrar", instructions: "Sırtüstü uzanıp ellerinizi kalçanızın altına koyun, bacakları bükmeden yukarı kaldırıp yavaşça indirin." }
    ]
  },
  bacak: {
    workoutName: "Evde Alt Vücut ve Bacak Sıkılaştırma", totalDuration: 20, targetRegion: "Bacak ve Kalça", difficulty: "Orta", caloriesBurned: 180,
    exercises: [
      { name: "Squat (Çömelme)", setsReps: "4 set x 15 tekrar", instructions: "Ayaklar omuz genişliğinde açık, kalçayı geriye doğru vererek sandalyeye oturur gibi çömelin." },
      { name: "Lunges (Adımlama)", setsReps: "3 set x 12 tekrar (bacak başına)", instructions: "Bir adım öne atıp her iki dizinizi 90 derece bükerek çömelin, ardından başlangıç pozisyonuna dönün." },
      { name: "Glute Bridge (Kalça Kaldırma)", setsReps: "4 set x 20 tekrar", instructions: "Sırtüstü yatıp dizlerinizi bükün, ayak tabanları yerde olacak şekilde kalçanızı yukarı itip tepede sıkın." }
    ]
  },
  gogus: {
    workoutName: "Göğüs ve İtiş Gücü Geliştirme", totalDuration: 15, targetRegion: "Göğüs ve Arka Kol", difficulty: "Orta", caloriesBurned: 140,
    exercises: [
      { name: "Push-Up (Şınav)", setsReps: "4 set x 10 tekrar", instructions: "Vücudunuzu düz bir çizgide tutarak kollar yardımıyla gövdenizi yere yaklaştırıp tekrar itin." },
      { name: "Incline Push-Up", setsReps: "3 set x 12 tekrar", instructions: "Şınav hareketini yükseltilmiş bir zemin kullanarak göğüs altını hedefleyecek şekilde uygulayın." },
      { name: "Chair Dips (Arka Kol)", setsReps: "3 set x 12 tekrar", instructions: "Ellerinizi bir sandalyenin kenarına koyup kalçanızı öne çıkarın, dirsekleri bükerek inip tekrar yükselin." }
    ]
  },
  sirt: {
    workoutName: "Sırt Kasları ve Postür Egzersizleri", totalDuration: 18, targetRegion: "Sırt ve Kanat", difficulty: "Başlangıç", caloriesBurned: 110,
    exercises: [
      { name: "Superman Egzersizi", setsReps: "3 set x 15 tekrar", instructions: "Yüzüstü yatıp kollarınızı ve bacaklarınızı aynı anda yukarı kaldırarak sırt ve bel kaslarınızı sıkıştırın." },
      { name: "Prone W-to-Y Raises", setsReps: "3 set x 12 tekrar", instructions: "Yüzüstü yatıp kollarınızı dirseklerden bükerek W şekli yapın, ileri doğru uzatarak Y şekli oluşturun." },
      { name: "Dumbbell Row (Su Şişesi İle)", setsReps: "4 set x 15 tekrar", instructions: "Hafifçe öne eğilip elinizdeki ağırlıkları dirseklerinizi vücudunuza yakın tutarak yukarı çekin." }
    ]
  },
  omuz: {
    workoutName: "Omuz ve Kol Şekillendirme", totalDuration: 15, targetRegion: "Omuz ve Kollar", difficulty: "Başlangıç/Orta", caloriesBurned: 120,
    exercises: [
      { name: "Pike Push-Up", setsReps: "3 set x 8 tekrar", instructions: "Vücudunuzu ters V şeklinde getirip kalçayı havaya dikin. Başınızı ellerinizin arasına doğru yaklaştırıp kendinizi itin." },
      { name: "Lateral Raise (Su Şişesi ile)", setsReps: "3 set x 15 tekrar", instructions: "Ayakta dik durup yanlara doğru kolları omuz hizasına kadar dümdüz açıp yavaşça indirin." },
      { name: "Arm Circles (Kol Çevirme)", setsReps: "2 set x 45 saniye", instructions: "Kollarınızı yanlara doğru gergin uzatıp küçük ve kontrollü daireler çizecek şekilde çevirin." }
    ]
  }
};

export const FALLBACK_PHOTO_RECIPE = {
  recipeName: "Fotoğraftan Sote Edilmiş Fit Tavuk Tabağı", prepTime: "25 dk", calories: 390, protein: 36, carbs: 18, fat: 11,
  ingredients: ["Fotoğrafta görülen taze tavuk göğsü", "Fotoğraftaki taze biber ve sebzeler", "1 yemek kaşığı Sızma Zeytinyağı", "Bir çimdik tuz, kekik ve kırmızı toz biber"],
  steps: ["Tavukları ve sebzeleri jülyen şeklinde doğrayın.", "Zeytinyağı ile harlı tavada tavukları soteleyin, ardından sebzeleri ekleyin.", "Baharatları ekleyip servis edin."],
  tips: "Yüksek proteinli, az yağlı bir alternatif."
};

export const FALLBACK_MEAL_ANALYSIS = {
  mealName: "Analiz Edilemeyen Tabak (Tahmini)",
  estimatedWeight: "1 porsiyon",
  calories: 400, protein: 28, carbs: 35, fat: 14, fiber: 5,
  identifiedIngredients: ["Yapay zekâ şu an kullanılamıyor — değerler ortalama bir öğün tahminidir"],
  suggestions: [
    "Tabağın yarısını sebzeyle doldurmak lif ve doygunluğu artırır.",
    "Avuç içi büyüklüğünde bir protein kaynağı hedefleyin.",
    "Yağ ve sos miktarını ölçerek ekleyin; kalorinin en çok kaçtığı yer burasıdır."
  ]
};

export const FALLBACK_FITNESS_PLAN = (level?: string, goal?: string, equipment?: string) => ({
  workoutName: `${goal || "Fit"} - ${level || "Başlangıç"} Rutini (${equipment || "Ekipmansız"})`,
  difficulty: level || "Başlangıç",
  targetRegion: goal || "Tüm Vücut",
  caloriesBurned: 240,
  exercises: [
    { name: "Vücut Ağırlığı Squat", setsReps: "3 Set x 15 Tekrar", instructions: "Ayaklar omuz genişliğinde, sırt dik; sandalyeye oturur gibi çömelin, topuklardan itin." },
    { name: "Şınav (gerekirse dizüstü)", setsReps: "3 Set x 10-12 Tekrar", instructions: "Gövde düz, karın sıkı; göğsü yere yaklaştırıp kontrollü itin." },
    { name: "Mountain Climbers", setsReps: "3 Set x 30 Saniye", instructions: "Plank pozisyonunda dizleri sırayla göğse çekin." },
    { name: "Glute Bridge", setsReps: "3 Set x 20 Tekrar", instructions: "Sırtüstü, ayak tabanları yerde; kalçayı sıkarak yukarı kaldırın." }
  ]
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

/** Çevrimdışı basit metin ayrıştırıcı ("3 yumurta, 2 dilim ekmek"). */
export function offlineParseFood(text: string) {
  const time = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  const table: [string[], number, number, number, number][] = [
    [["yumurta"], 75, 6, 0, 5],
    [["peynir"], 90, 7, 1, 7],
    [["zeytin"], 45, 0, 1, 4],
    [["ekmek", "tost"], 140, 4, 28, 1],
    [["tavuk"], 220, 30, 0, 6],
    [["pilav", "makarna"], 250, 5, 45, 3],
    [["yoğurt"], 120, 8, 10, 5],
    [["muz"], 105, 1, 27, 0],
    [["elma"], 95, 0, 25, 0],
    [["yulaf"], 150, 5, 27, 3],
  ];
  return text
    .toLocaleLowerCase("tr-TR")
    .split(/,|\bveya\b|\bve\b|\+/)
    .map((w) => w.trim())
    .filter(Boolean)
    .map((clean, idx) => {
      // "3 yumurta" → 3 porsiyon; "150g tavuk" gibi gram/ml miktarlarında 1 porsiyon say.
      const m = clean.match(/^(\d+(?:[.,]\d+)?)\s*(\S*)/);
      const isUnit = !!m && /^(g|gr|gram|kg|ml|lt|litre)$/.test(m[2]);
      const qty = m && !isUnit ? Math.min(Number(m[1].replace(",", ".")) || 1, 10) : 1;
      const row = table.find(([keys]) => keys.some((k) => clean.includes(k)));
      const [cal, p, c, f] = row ? row.slice(1) as number[] : [150, 6, 15, 4];
      return {
        id: `offline-${Date.now()}-${idx}`,
        name: clean.charAt(0).toLocaleUpperCase("tr-TR") + clean.slice(1),
        calories: Math.round(cal * qty), protein: Math.round(p * qty), carbs: Math.round(c * qty), fat: Math.round(f * qty),
        time
      };
    });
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
  { focus: "Üst vücut (itiş)", exercises: ["Bench press 4x8", "Omuz press 3x10", "Eğimli dumbbell press 3x10", "Dips 3x10", "Triceps pushdown 3x12"] },
  { focus: "Alt vücut", exercises: ["Squat 4x8", "Romanian deadlift 3x10", "Lunge 3x10", "Leg curl 3x12", "Calf raise 4x15"] },
  { focus: "Üst vücut (çekiş)", exercises: ["Barfiks / Lat pulldown 4x8", "Barbell row 3x10", "Face pull 3x12", "Biceps curl 3x12", "Plank 3x45 sn"] },
  { focus: "Tüm vücut + kardiyo", exercises: ["Deadlift 3x6", "Goblet squat 3x12", "Şınav 3x12", "Kettlebell swing 3x15", "20 dk tempolu yürüyüş"] },
];

export function FALLBACK_WEEKLY_PLAN(
  targets: { calories: number; protein: number; carbs: number; fat: number } | null,
  trainingDays: number
) {
  const t = targets ?? { calories: 2000, protein: 120, carbs: 230, fat: 65 };
  // Antrenman günlerini haftaya yay (örn. 4 gün → Pzt, Sal, Per, Cum)
  const trainingSet = new Set(
    ({ 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] } as Record<number, number[]>)[trainingDays] ?? [0, 1, 3, 4]
  );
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
        ? { title: split.focus, durationMin: 55, exercises: [...split.exercises] }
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
