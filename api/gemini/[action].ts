import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI, Type } from '@google/genai';

// Lazy initialize GoogleGenAI helper
let aiClient: GoogleGenAI | null = null;
function getAI(): GoogleGenAI | null {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
      console.warn("Warning: GEMINI_API_KEY is missing or empty.");
      return null;
    }
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

// ─── Fallback Data ────────────────────────────────────────────────
const FALLBACK_RECIPES = [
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

const FALLBACK_WORKOUTS: Record<string, any> = {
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

// ─── Image parsing helper ─────────────────────────────────────────
function parseImage(image: any) {
  try {
    let base64Data = typeof image === "string" ? image : image.data;
    let mimeType = (typeof image === "object" && image.mimeType) ? image.mimeType : "image/jpeg";
    if (base64Data && base64Data.includes("base64,")) {
      const parts = base64Data.split("base64,");
      base64Data = parts[1];
      const mimeMatch = parts[0].match(/data:(.*?);/);
      if (mimeMatch) mimeType = mimeMatch[1];
    }
    if (base64Data) {
      return { inlineData: { mimeType, data: base64Data } };
    }
  } catch (err) {
    console.error("Error parsing image:", err);
  }
  return null;
}

// ─── Route Handlers ───────────────────────────────────────────────

async function handleGenerateRecipe(body: any) {
  const { ingredients, mealType, fitnessGoal, dietType, image } = body;
  const ai = getAI();
  const imagePart = image ? parseImage(image) : null;

  if (!ai) {
    let matchedRecipe = FALLBACK_RECIPES[0];
    if (imagePart) {
      matchedRecipe = { recipeName: "Fotoğraftan Sote Edilmiş Fit Tavuk Tabağı", prepTime: "25 dk", calories: 390, protein: 36, carbs: 18, fat: 11, ingredients: ["Fotoğrafta görülen taze tavuk göğsü", "Fotoğraftaki taze biber ve sebzeler", "1 yemek kaşığı Hakiki Sızma Zeytinyağı", "Bir çimdik kaya tuzu, kekik ve kırmızı toz biber"], steps: ["Fotoğraftaki tavukları ve taze sebzeleri jülyen şeklinde doğrayın.", "Zeytinyağı ile harlı bir tavada tavukları soteleyin, ortasında sebzeleri ekleyip çevirin.", "Baharatları ekleyerek servis tabağına alın."], tips: "Fotoğraftaki malzemeler kas inşası için harika ve yüksek proteinli, az yağlı bir alternatif sunuyor." };
    } else if (ingredients?.toLowerCase().includes("yulaf")) {
      matchedRecipe = FALLBACK_RECIPES[1];
    } else if (ingredients?.toLowerCase().includes("makarna") || ingredients?.toLowerCase().includes("yoğurt")) {
      matchedRecipe = FALLBACK_RECIPES[2];
    } else if (ingredients) {
      const itemsList = ingredients.split(",").map((i: string) => i.trim());
      matchedRecipe = { recipeName: `${itemsList[0] || "Pratik"} ve Sebzeli Sağlıklı Tabak`, prepTime: "20 dk", calories: 340, protein: 24, carbs: 32, fat: 10, ingredients: [...itemsList.map((i: string) => `Dilediğiniz miktarda ${i}`), "1 tatlı kaşığı Zeytinyağı", "Kekik ve isteğe bağlı tuz/karabiber"], steps: ["Malzemeleri güzelce yıkayın ve jülyen veya küp şeklinde doğrayın.", "Hafifçe ısıtılmış zeytinyağında tavada soteleyin.", "Baharatları ekleyerek sıcak servis yapın."], tips: `Elinizdeki malzemelerle hazırlayabileceğiniz düşük kalorili, diyet dostu bir öğün.` };
    }
    return { recipe: matchedRecipe, isAI: false, message: "Tarif yerel kütüphaneden türetildi (Çevrimdışı Mod)." };
  }

  const prompt = `Lütfen Türkçe dilde, şu girdilere göre sağlıklı bir yemek tarifi oluştur:\n${imagePart ? "Görsel olarak yüklenen fotoğraftaki malzemeleri derinlemesine analiz et." : ""}\nMalzemeler: ${ingredients || (imagePart ? "Fotoğrafta görülen malzemeler" : "Sağlıklı ev malzemeleri")}\nÖğün Türü: ${mealType || "Herhangi bir öğün"}\nDiyet Türü: ${dietType || "Dengeli"}\nFitness Amacı: ${fitnessGoal || "Genel Sağlıklı Yaşam"}\nJSON formatında sun.`;

  let contents: any = imagePart ? { parts: [imagePart, { text: prompt }] } : prompt;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-flash-latest",
      contents,
      config: {
        systemInstruction: "Sen profesyonel bir diyetisyen ve şefsin. Sadece istenen şemaya tamamen uyan bir JSON yanıtı döndürmelisin.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recipeName: { type: Type.STRING }, prepTime: { type: Type.STRING },
            calories: { type: Type.INTEGER }, protein: { type: Type.INTEGER },
            carbs: { type: Type.INTEGER }, fat: { type: Type.INTEGER },
            ingredients: { type: Type.ARRAY, items: { type: Type.STRING } },
            steps: { type: Type.ARRAY, items: { type: Type.STRING } },
            tips: { type: Type.STRING }
          },
          required: ["recipeName", "prepTime", "calories", "protein", "carbs", "fat", "ingredients", "steps", "tips"]
        }
      }
    });
    return { recipe: JSON.parse(response.text?.trim() || "{}"), isAI: true };
  } catch (error: any) {
    console.error("Gemini Recipe Generation Error:", error);
    return { recipe: FALLBACK_RECIPES[0], isAI: false, error: error.message };
  }
}

async function handleGenerateWorkout(body: any) {
  const { targetRegion, duration, difficulty } = body;
  const ai = getAI();

  if (!ai) {
    const key = (targetRegion || "karin").toLowerCase();
    let selected = FALLBACK_WORKOUTS.karin;
    if (key.includes("bacak") || key.includes("kalça")) selected = FALLBACK_WORKOUTS.bacak;
    else if (key.includes("göğüs") || key.includes("gogus")) selected = FALLBACK_WORKOUTS.gogus;
    else if (key.includes("sırt") || key.includes("sirt")) selected = FALLBACK_WORKOUTS.sirt;
    else if (key.includes("omuz") || key.includes("kol")) selected = FALLBACK_WORKOUTS.omuz;
    return { workout: selected, isAI: false };
  }

  const prompt = `Türkçe dilde, ${targetRegion || "Tüm Vücut"} hedefli, ${duration || "20"} dakikalık, ${difficulty || "Orta"} zorlukta antrenman oluştur. JSON formatında döndür.`;
  try {
    const response = await ai.models.generateContent({
      model: "gemini-flash-latest", contents: prompt,
      config: {
        systemInstruction: "Sen profesyonel bir kişisel spor antrenörüsün. Sadece istenen şemaya uyan Türkçe JSON döndür.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            workoutName: { type: Type.STRING }, totalDuration: { type: Type.INTEGER },
            targetRegion: { type: Type.STRING }, difficulty: { type: Type.STRING },
            caloriesBurned: { type: Type.INTEGER },
            exercises: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { name: { type: Type.STRING }, setsReps: { type: Type.STRING }, instructions: { type: Type.STRING } }, required: ["name", "setsReps", "instructions"] } }
          },
          required: ["workoutName", "totalDuration", "targetRegion", "difficulty", "caloriesBurned", "exercises"]
        }
      }
    });
    return { workout: JSON.parse(response.text?.trim() || "{}"), isAI: true };
  } catch (error: any) {
    console.error("Gemini Workout Generation Error:", error);
    return { workout: FALLBACK_WORKOUTS.karin, isAI: false, error: error.message };
  }
}

async function handleAnalyzeMealPhoto(body: any) {
  const { image, fitnessGoal } = body;
  const imagePart = image ? parseImage(image) : null;
  const ai = getAI();

  if (!ai || !imagePart) {
    return {
      analysis: { mealName: "Egzersiz Dostu Fit Sote Tabak", estimatedWeight: "Yaklaşık 350g", calories: 420, protein: 34, carbs: 22, fat: 12, fiber: 6, identifiedIngredients: ["Izgara tavuk parçaları", "Közlenmiş yeşil biber & brokoli"], suggestions: ["Protein sentezini maksimize etmek için yemeğe 50g süzme yoğurt ekleyebilirsiniz."] },
      isAI: false
    };
  }

  const prompt = `FOTOĞRAF ANALİZİ YAP. Kullanıcının fitness amacı: ${fitnessGoal || "Dengeli Yaşam"}. JSON formatında detaylı analiz döndür.`;
  try {
    const response = await ai.models.generateContent({
      model: "gemini-flash-latest",
      contents: { parts: [imagePart, { text: prompt }] },
      config: {
        systemInstruction: "Sen fotoğraftaki yemeklerin porsiyonunu ve makro analizini tahmin eden yapay zeka diyetisyensin. Türkçe JSON döndür.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            mealName: { type: Type.STRING }, estimatedWeight: { type: Type.STRING },
            calories: { type: Type.INTEGER }, protein: { type: Type.INTEGER },
            carbs: { type: Type.INTEGER }, fat: { type: Type.INTEGER }, fiber: { type: Type.INTEGER },
            identifiedIngredients: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestions: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["mealName", "estimatedWeight", "calories", "protein", "carbs", "fat", "fiber", "identifiedIngredients", "suggestions"]
        }
      }
    });
    return { analysis: JSON.parse(response.text?.trim() || "{}"), isAI: true };
  } catch (error: any) {
    console.error("Meal photo analysis error:", error);
    return { 
      analysis: { mealName: "Analiz Edilen Yemek Tabak", estimatedWeight: "1 porsiyon", calories: 380, protein: 28, carbs: 35, fat: 10, fiber: 4, identifiedIngredients: ["Tavuk & Sebze Tabağı"], suggestions: ["Sağlıklı soslar veya yeşillikler ekleyin."] },
      isAI: false, 
      error: error.message 
    };
  }
}

async function handleParseFoodText(body: any) {
  const { text } = body;
  const ai = getAI();

  if (!ai) {
    const words = text.toLowerCase().split(/,|veya|ve/);
    const mockFoods = words.map((w: string, idx: number) => {
      const clean = w.trim();
      let calories = 150, protein = 6, carbs = 15, fat = 4;
      if (clean.includes("yumurta")) { calories = 75; protein = 6; carbs = 0; fat = 5; }
      else if (clean.includes("tavuk")) { calories = 220; protein = 30; carbs = 0; fat = 6; }
      else if (clean.includes("pilav") || clean.includes("makarna")) { calories = 250; protein = 5; carbs = 45; fat = 3; }
      return { id: `offline-${Date.now()}-${idx}`, name: clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "Bilinmeyen Besin", calories, protein, carbs, fat, time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) };
    });
    return { foods: mockFoods, isAI: false };
  }

  const prompt = `Aşağıdaki Türkçe metindeki yiyecekleri incele ve besin değerlerini hesapla: "${text}". JSON formatında döndür.`;
  try {
    const response = await ai.models.generateContent({
      model: "gemini-flash-latest", contents: prompt,
      config: {
        systemInstruction: "Sen Türkçe metinlerdeki yemekleri süzüp kalori hesabı çıkaran diyetisyen asistanısın. Türkçe JSON döndür.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            foods: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { name: { type: Type.STRING }, calories: { type: Type.INTEGER }, protein: { type: Type.INTEGER }, carbs: { type: Type.INTEGER }, fat: { type: Type.INTEGER } }, required: ["name", "calories", "protein", "carbs", "fat"] } }
          },
          required: ["foods"]
        }
      }
    });
    const parsed = JSON.parse(response.text?.trim() || "{}");
    const foodsWithMeta = (parsed.foods || []).map((f: any, i: number) => ({ ...f, id: `ai-${Date.now()}-${i}`, time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) }));
    return { foods: foodsWithMeta, isAI: true };
  } catch (error: any) {
    console.error("Gemini food parsing error:", error);
    return {
      foods: [{ id: `err-${Date.now()}`, name: text, calories: 250, protein: 15, carbs: 25, fat: 8, time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) }],
      isAI: false,
      error: error.message
    };
  }
}

async function handleGenerateFitnessPlan(body: any) {
  const { level, goal, equipment } = body;
  const ai = getAI();

  if (!ai) {
    return {
      workout: {
        workoutName: `${goal || "Fit"} - ${level || "Başlangıç"} Rutini (${equipment || "Ekipmansız"})`,
        difficulty: level || "Başlangıç", targetRegion: goal || "Yağ Yakımı & Kondisyon", caloriesBurned: 240,
        exercises: [
          { name: "Squat", setsReps: "3 Set x 15 Tekrar", instructions: "Ayakları omuz genişliğinde açın, sırtı dik tutup çömelin." },
          { name: "Dizüstü Şınav", setsReps: "3 Set x 12 Tekrar", instructions: "Dizleri yere yaslayıp göğsü yere yaklaştırın." },
          { name: "Mountain Climbers", setsReps: "3 Set x 30 Saniye", instructions: "Plank pozisyonunda sırayla dizlerinizi göğsünüze çekin." },
          { name: "Glute Bridge", setsReps: "3 Set x 20 Tekrar", instructions: "Yerde sırtüstü yatıp kalçayı sıkarak yukarı kaldırın." }
        ]
      }, isAI: false
    };
  }

  const prompt = `Seviye: ${level || "Başlangıç"}. Hedef: ${goal || "Zindelik"}. Ekipman: ${equipment || "Ekipmansız"}. Profesyonel antrenman oluştur. JSON formatında döndür.`;
  try {
    const response = await ai.models.generateContent({
      model: "gemini-flash-latest", contents: prompt,
      config: {
        systemInstruction: "Sen profesyonel bir fitness koçusun. Türkçe JSON döndür.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            workoutName: { type: Type.STRING }, difficulty: { type: Type.STRING },
            targetRegion: { type: Type.STRING }, caloriesBurned: { type: Type.INTEGER },
            exercises: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { name: { type: Type.STRING }, setsReps: { type: Type.STRING }, instructions: { type: Type.STRING } }, required: ["name", "setsReps", "instructions"] } }
          },
          required: ["workoutName", "difficulty", "targetRegion", "caloriesBurned", "exercises"]
        }
      }
    });
    return { workout: JSON.parse(response.text?.trim() || "{}"), isAI: true };
  } catch (error: any) {
    console.error("Gemini Fitness Planner Error:", error);
    return {
      workout: {
        workoutName: "Genel Ev Egzersiz Planı", difficulty: "Başlangıç / Orta", targetRegion: "Tüm Vücut Kondisyon", caloriesBurned: 180,
        exercises: [{ name: "Squats", setsReps: "3 Set x 15 Tekrar", instructions: "Kalçayı geriye iterek kontrollü çökün." }]
      },
      isAI: false,
      error: error.message
    };
  }
}

async function handleGenerateRecipeImage(body: any) {
  const { recipeName } = body;
  const ai = getAI();

  const FALLBACK_IMAGES = [
    "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=600&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=600&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=600&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=600&auto=format&fit=crop&q=80"
  ];

  const pickImage = (name: string) => {
    const key = name.toLowerCase();
    if (key.includes("salata") || key.includes("sebze")) return FALLBACK_IMAGES[0];
    if (key.includes("makarna") || key.includes("tabak")) return FALLBACK_IMAGES[1];
    if (key.includes("çorba") || key.includes("yeşil")) return FALLBACK_IMAGES[2];
    if (key.includes("yulaf") || key.includes("kahvaltı")) return FALLBACK_IMAGES[3];
    if (key.includes("balık") || key.includes("tavuk") || key.includes("et")) return FALLBACK_IMAGES[4];
    return FALLBACK_IMAGES[Math.floor(Math.random() * FALLBACK_IMAGES.length)];
  };

  if (!ai) {
    return { imageUrl: pickImage(recipeName || ""), isAI: false };
  }

  try {
    const pmt = `Studio professional food photography. A highly appetizing portrait shot of ${recipeName}, perfectly plated, ambient cinematic lighting, dark background, photorealistic.`;
    const response = await ai.models.generateImages({
      model: 'imagen-4.0-generate-001',
      prompt: pmt,
      config: { numberOfImages: 1, outputMimeType: 'image/jpeg', aspectRatio: '1:1' },
    });
    if (response.generatedImages?.[0]?.image?.imageBytes) {
      return { imageUrl: `data:image/jpeg;base64,${response.generatedImages[0].image.imageBytes}`, isAI: true };
    }
    throw new Error("No image data.");
  } catch {
    return { imageUrl: pickImage(recipeName || ""), isAI: false };
  }
}

async function handleGenerateHealthReport(body: any) {
  const { currentWeight, foodLogs, exerciseLogs, waterConsumed, waterLimit, weightHistory, sleepLogs, wellnessPoints } = body;
  const ai = getAI();

  const fallbackReport = {
    overallScore: 82, metabolismScore: 78, sleepScore: 85, activityScore: 82,
    summaryText: "Klinik değerlendirme özetinize göre genel durumunuz gayet dengeli.",
    strengths: ["Su tüketimi ideal seviyede.", "Sirkadyen uyku ritmi saptanmıştır.", "Diyet kalitesi protein açısından zengin."],
    weaknesses: ["Haftalık antrenman yoğunlaştırılabilir.", "Günlük yağ oranı azaltılabilir."],
    recommendations: ["Egzersiz sıklığını haftada 4 güne çıkartın.", "Yatmadan 2 saat önce mavi ışıktan kaçının.", "Tuz tüketimini kontrol edin."]
  };

  if (!ai) return { report: fallbackReport };

  try {
    const prompt = `Türkçe klinik sağlık raporu oluştur. Ağırlık: ${currentWeight || 70}kg, Su: ${waterConsumed || 0}/${waterLimit || 3000}ml, Yemekler: ${JSON.stringify(foodLogs || [])}, Egzersiz: ${JSON.stringify(exerciseLogs || [])}, Kilo Geçmişi: ${JSON.stringify(weightHistory || [])}, Uyku: ${JSON.stringify(sleepLogs || [])}. JSON formatında döndür.`;
    const response = await ai.models.generateContent({
      model: "gemini-flash-latest", contents: prompt,
      config: {
        systemInstruction: "Sen kıdemli bir klinik diyetisyen ve spor fizyoterapistisin. Türkçe JSON döndür.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallScore: { type: Type.INTEGER }, metabolismScore: { type: Type.INTEGER },
            sleepScore: { type: Type.INTEGER }, activityScore: { type: Type.INTEGER },
            summaryText: { type: Type.STRING },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendations: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["overallScore", "metabolismScore", "sleepScore", "activityScore", "summaryText", "strengths", "weaknesses", "recommendations"]
        }
      }
    });
    return { report: JSON.parse(response.text?.trim() || "{}") };
  } catch {
    return { report: fallbackReport };
  }
}

async function handleVoiceCoach(body: any) {
  const { message } = body;
  const ai = getAI();

  if (!ai) {
    return { reply: "Sistem çevrimdışı. Unutma; kalori açığı oluşturmadan yağ yakamazsın, progressive overload yapmadan kas inşa edemezsin. Çalışmaya devam!" };
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-flash-latest", contents: message,
      config: {
        systemInstruction: "Sen motivasyonu yüksek bir fitness koçusun. Kısa, net, bilimsel ve motive edici yanıtlar ver. Türkçe JSON döndür.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: { reply: { type: Type.STRING } },
          required: ["reply"]
        }
      }
    });
    const parsed = JSON.parse(response.text?.trim() || "{}");
    return { reply: parsed.reply || "Yeterli protein al, ağır kaldır ve istikrarlı ol." };
  } catch (error: any) {
    console.error("Gemini Voice Coach Error:", error);
    return { reply: "Sistem şu anda yanıt veremiyor ancak pes etme! Hedeflerine odaklan ve çalışmaya devam et.", error: error.message };
  }
}

// ─── Main Handler ─────────────────────────────────────────────────
export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { action } = req.query;
  const body = req.body;

  try {
    switch (action) {
      case 'generate-recipe':
        return res.json(await handleGenerateRecipe(body));
      case 'generate-workout':
        return res.json(await handleGenerateWorkout(body));
      case 'analyze-meal-photo':
        if (!body.image) return res.status(400).json({ error: "Fotoğraf verisi eksik." });
        return res.json(await handleAnalyzeMealPhoto(body));
      case 'parse-food-text':
        if (!body.text?.trim()) return res.status(400).json({ error: "İçerik boş olamaz." });
        return res.json(await handleParseFoodText(body));
      case 'generate-fitness-plan':
        return res.json(await handleGenerateFitnessPlan(body));
      case 'generate-recipe-image':
        if (!body.recipeName) return res.status(400).json({ error: "Yemek adı belirtilmedi." });
        return res.json(await handleGenerateRecipeImage(body));
      case 'generate-health-report':
        return res.json(await handleGenerateHealthReport(body));
      case 'voice-coach':
        return res.json(await handleVoiceCoach(body));
      default:
        return res.status(404).json({ error: `Unknown action: ${action}` });
    }
  } catch (error: any) {
    console.error(`API Error [${action}]:`, error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
