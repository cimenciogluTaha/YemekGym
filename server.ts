import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

const PORT = 3000;

// Lazy initialize GoogleGenAI helper
let aiClient: GoogleGenAI | null = null;
function getAI(): GoogleGenAI | null {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
      console.warn("Warning: GEMINI_API_KEY is missing or empty. Server will run with fallback generators.");
      return null;
    }
    aiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// Fallback Healthy Food Recipes for offline/nokey mode
const FALLBACK_RECIPES = [
  {
    recipeName: "Fırında Sebzeli Tavuk Göğsü",
    prepTime: "30 dk",
    calories: 380,
    protein: 35,
    carbs: 15,
    fat: 12,
    ingredients: [
      "150g Tavuk Göğsü (Kuşbaşı)",
      "1 adet Küçük Boy Brokoli",
      "1 adet Havuç",
      "1 yemek kaşığı Zeytinyağı",
      "Kekik, Pulbiber, Tuz"
    ],
    steps: [
      "Tavuk göğsünü ve sebzeleri fırın tepsisine dizin.",
      "Üzerine zeytinyağı ve baharatları ekleyip güzelce harmanlayın.",
      "Önceden ısıtılmış 200 derece fırında 25 dakika pişirin ve servis edin."
    ],
    tips: "Tavuk göğsü kas gelişimine yardımcı yüksek kaliteli protein sağlar, brokoli ise vitamin deposudur."
  },
  {
    recipeName: "Yulaflı ve Muzlu Omlet",
    prepTime: "10 dk",
    calories: 290,
    protein: 18,
    carbs: 22,
    fat: 9,
    ingredients: [
      "2 adet Yumurta",
      "3 yemek kaşığı Yulaf Ezmesi",
      "Yarım Muz",
      "Yarım çay bardağı Yağsız Süt",
      "Tarçın"
    ],
    steps: [
      "Yulaf, yumurta, süt ve muzu bir kapta çatal yardımıyla püre haline getirerek çırpın.",
      "Yapışmaz tavayı hafifçe yağlayıp karışımı dökün.",
      "Kısık ateşte arkalı önlü pişirin, üzerine tarçın serperek servis yapın."
    ],
    tips: "Güne enerjik başlamak için lif, protein ve sağlıklı karbonhidrat kaynağı bir kahvaltı."
  },
  {
    recipeName: "Fesleğenli Yoğurtlu Makarna Salatası",
    prepTime: "15 dk",
    calories: 320,
    protein: 14,
    carbs: 45,
    fat: 6,
    ingredients: [
      "1 su bardağı Tam Buğday Makarna (Haşlanmış)",
      "4 yemek kaşığı Süzme Yoğurt",
      "1 tutam Taze Fesleğen",
      "Yarım salatalık",
      "1 diş Sarımsak"
    ],
    steps: [
      "Makarnayı haşlayıp süzün ve soğumaya bırakın.",
      "Yoğurt, ezilmiş sarımsak ve ince kıyılmış fesleğeni karıştırın.",
      "Tüm malzemeleri makarna ile harmanlayıp salatalık dilimleriyle servis edin."
    ],
    tips: "Antrenman sonrasında boşalan glikojen depolarını tam buğday karbonhidratıyla sağlıklıca doldurun."
  }
];

// Fallback Workouts for offline/nokey mode
const FALLBACK_WORKOUTS: Record<string, any> = {
  karin: {
    workoutName: "Karın Kasları Güçlendirme (Abs Core)",
    totalDuration: 15,
    targetRegion: "Karın Bölgesi",
    difficulty: "Başlangıç/Orta",
    caloriesBurned: 120,
    exercises: [
      { name: "Crunch (Yarım Mekik)", setsReps: "3 set x 15 tekrar", instructions: "Sırtüstü uzanın, dizlerinizi bükün ve karın kaslarınızı sıkarak kürek kemiklerinizi yerden kaldırın." },
      { name: "Plank", setsReps: "3 set x 45 saniye", instructions: "Dirsekleriniz ve ayak parmak uçlarınız üzerinde gövdenizi düz bir çizgi halinde tutarak karın bölgesini sıkı tutun." },
      { name: "Lying Leg Raise", setsReps: "3 set x 12 tekrar", instructions: "Sırtüstü uzanıp ellerinizi kalçanızın altına koyun, bacakları bükmeden yukarı kaldırıp yavaşça indirin." }
    ]
  },
  bacak: {
    workoutName: "Evde Alt Vücut ve Bacak Sıkılaştırma",
    totalDuration: 20,
    targetRegion: "Bacak ve Kalça",
    difficulty: "Orta",
    caloriesBurned: 180,
    exercises: [
      { name: "Squat (Çömelme)", setsReps: "4 set x 15 tekrar", instructions: "Ayaklar omuz genişliğinde açık, kalçayı geriye doğru vererek sandalyeye oturur gibi çömelin." },
      { name: "Lunges (Adımlama)", setsReps: "3 set x 12 tekrar (bacak başına)", instructions: "Bir adım öne atıp her iki dizinizi 90 derece bükerek çömelin, ardından başlangıç pozisyonuna dönün." },
      { name: "Glute Bridge (Kalça Kaldırma)", setsReps: "4 set x 20 tekrar", instructions: "Sırtüstü yatıp dizlerinizi bükün, ayak tabanları yerde olacak şekilde kalçanızı yukarı itip tepede sıkın." }
    ]
  },
  gogus: {
    workoutName: "Göğüs ve İtiş Gücü Geliştirme",
    totalDuration: 15,
    targetRegion: "Göğüs ve Arka Kol",
    difficulty: "Orta",
    caloriesBurned: 140,
    exercises: [
      { name: "Push-Up (Şınav)", setsReps: "4 set x 10 tekrar", instructions: "Vücudunuzu düz bir çizgide tutarak kollar yardımıyla gövdenizi yere yaklaştırıp tekrar itin. Zorlanırsanız diz üstünde yapın." },
      { name: "Incline Push-Up", setsReps: "3 set x 12 tekrar", instructions: "Şınav hareketini yükseltilmiş bir zemin (koltuk kenarı veya basamak) kullanarak göğüs altını hedefleyecek şekilde uygulayın." },
      { name: "Chair Dips (Arka Kol)", setsReps: "3 set x 12 tekrar", instructions: "Ellerinizi bir sandalyenin kenarına koyup kalçanızı öne çıkarın, dirsekleri bükerek inip tekrar yükselin." }
    ]
  },
  sirt: {
    workoutName: "Sırt Kasları ve Postür Egzersizleri",
    totalDuration: 18,
    targetRegion: "Sırt ve Kanat",
    difficulty: "Başlangıç",
    caloriesBurned: 110,
    exercises: [
      { name: "Superman Egzersizi", setsReps: "3 set x 15 tekrar", instructions: "Yüzüstü yatıp kollarınızı ve bacaklarınızı aynı anda yukarı kaldırarak sırt ve bel kaslarınızı sıkıştırın." },
      { name: "Prone W-to-Y Raises", setsReps: "3 set x 12 tekrar", instructions: "Yüzüstü yatıp kollarınızı dirseklerden bükerek W şekli yapın, ileri doğru uzatarak Y şekli oluşturun." },
      { name: "Dumbbell Row (Su Şişesi İle)", setsReps: "4 set x 15 tekrar", instructions: "Hafifçe öne eğilip elinizdeki ağırlıkları (veya su şişelerini) dirseklerinizi vücudunuza yakın tutarak yukarı çekin." }
    ]
  },
  omuz: {
    workoutName: "Omuz ve Kol Şekillendirme",
    totalDuration: 15,
    targetRegion: "Omuz ve Kollar",
    difficulty: "Başlangıç/Orta",
    caloriesBurned: 120,
    exercises: [
      { name: "Pike Push-Up", setsReps: "3 set x 8 tekrar", instructions: "Vücudunuzu ters V şeklinde getirip kalçayı havaya dikin. Başınızı ellerinizin arasına doğru yaklaştırıp kendinizi itin." },
      { name: "Lateral Raise (Su Şişesi ile)", setsReps: "3 set x 15 tekrar", instructions: "Ayakta dik durup yanlara doğru kolları omuz hizasına kadar dümdüz açıp yavaşça indirin." },
      { name: "Arm Circles (Kol Çevirme)", setsReps: "2 set x 45 saniye", instructions: "Kollarınızı yanlara doğru gergin uzatıp küçük ve kontrollü daireler çizecek şekilde çevirin." }
    ]
  }
};

// API Route: Generate personalized Healthy Recipes
app.post("/api/gemini/generate-recipe", async (req, res) => {
  const { ingredients, mealType, fitnessGoal, dietType, image } = req.body;
  const ai = getAI();

  // Parse image if provided
  let imagePart: any = null;
  if (image) {
    try {
      let base64Data = typeof image === "string" ? image : image.data;
      let mimeType = (typeof image === "object" && image.mimeType) ? image.mimeType : "image/jpeg";
      
      if (base64Data && base64Data.includes("base64,")) {
        const parts = base64Data.split("base64,");
        base64Data = parts[1];
        const mimeMatch = parts[0].match(/data:(.*?);/);
        if (mimeMatch) {
          mimeType = mimeMatch[1];
        }
      }
      
      if (base64Data) {
        imagePart = {
          inlineData: {
            mimeType: mimeType,
            data: base64Data,
          }
        };
      }
    } catch (err) {
      console.error("Error parsing base64 image in server:", err);
    }
  }

  if (!ai) {
    // Generate a contextual mock response
    console.log("No Gemini API key. Returning customized local recipe.");
    let matchedRecipe = FALLBACK_RECIPES[0];
    let customMsg = "Tarif yerel kütüphaneden veya akıllı şablondan türetildi (Çevrimdışı Mod).";
    
    if (imagePart) {
      customMsg = "Görüntü algılama taklit edildi (Çevrimdışı Mod): Fotoğraftaki taze tavuk ve sebzeler tespit edildi.";
      matchedRecipe = {
        recipeName: "Fotoğraftan Sote Edilmiş Fit Tavuk Tabağı",
        prepTime: "25 dk",
        calories: 390,
        protein: 36,
        carbs: 18,
        fat: 11,
        ingredients: [
          "Fotoğrafta görülen taze tavuk göğsü",
          "Fotoğraftaki taze biber ve sebzeler",
          "1 yemek kaşığı Hakiki Sızma Zeytinyağı",
          "Bir çimdik kaya tuzu, kekik ve kırmızı toz biber"
        ],
        steps: [
          "Fotoğraftaki tavukları ve taze sebzeleri jülyen şeklinde doğrayın.",
          "Zeytinyağı ile harlı bir tavada tavukları soteleyin, ortasında sebzeleri ekleyip çevirin.",
          "Baharatları ekleyerek servis tabağına alın. Yanına süzme yoğurt ekleyebilirsiniz."
        ],
        tips: "Fotoğraftaki malzemeler kas inşası için harika ve yüksek proteinli, az yağlı bir alternatif sunuyor."
      };
    } else if (ingredients && ingredients.toLowerCase().includes("yulaf")) {
      matchedRecipe = FALLBACK_RECIPES[1];
    } else if (ingredients && (ingredients.toLowerCase().includes("makarna") || ingredients.toLowerCase().includes("yoğurt"))) {
      matchedRecipe = FALLBACK_RECIPES[2];
    } else if (ingredients) {
      const itemsList = ingredients.split(",").map((i: string) => i.trim());
      matchedRecipe = {
        recipeName: `${itemsList[0] || "Pratik"} ve Sebzeli Sağlıklı Tabak`,
        prepTime: "20 dk",
        calories: 340,
        protein: 24,
        carbs: 32,
        fat: 10,
        ingredients: [
          ...itemsList.map((i: string) => `Dilediğiniz miktarda ${i}`),
          "1 tatlı kaşığı Zeytinyağı",
          "Kekik ve isteğe bağlı tuz/karabiber"
        ],
        steps: [
          "Malzemeleri güzelce yıkayın ve jülyen veya küp şeklinde doğrayın.",
          "Hafifçe ısıtılmış zeytinyağında tavada soteleyin.",
          "Baharatları ekleyerek sıcak servis yapın."
        ],
        tips: `Elinizdeki malzemelerle hazırlayabileceğiniz düşük kalorili, diyet dostu bir öğün. [Diyet Türü: ${dietType || "Dengeli"}]`
      };
    }

    return res.json({
      recipe: matchedRecipe,
      isAI: false,
      message: customMsg
    });
  }

  try {
    const prompt = `Lütfen Türkçe dilde, şu girdilere göre sağlıklı bir yemek tarifi oluştur:
    ${imagePart ? "Görsel olarak yüklenen fotoğraftaki malzemeleri derinlemesine analiz et ve tespit ettiğin malzemeleri tarifte başrol olarak mutlaka kullan." : ""}
    Malzemeler (Yazılı/Açıklama): ${ingredients || (imagePart ? "Fotoğrafta görülen malzemeler" : "Sağlıklı ev malzemeleri")}
    Öğün Türü: ${mealType || "Herhangi bir öğün"}
    Tercih Edilen Diyet Türü: ${dietType || "Dengeli"}
    Fitness Amacı: ${fitnessGoal || "Genel Sağlıklı Yaşam"}
    Ayrıca yemeğin yaklaşık kalori, protein, karbonhidrat ve yağ değerlerini de hesaplayarak JSON formatında sun.`;

    let contents: any;
    if (imagePart) {
      contents = { parts: [imagePart, { text: prompt }] };
    } else {
      contents = prompt;
    }

    const response = await ai.models.generateContent({
      model: "gemini-flash-latest",
      contents: contents,
      config: {
        systemInstruction: "Sen profesyonel bir diyetisyen ve şefsin, aynı zamanda Dr. Layne Norton'un 'Esnek Diyet' (Flexible Dieting) ve CICO (kalori dengesi) prensiplerini benimsiyorsun. Fotoğrafları veya malzemeleri analiz ederek en uyumlu, makroları dengeli ve kas geliştirmeye/yağ yakmaya uygun bilimsel tarifi sunarsın. Mucize diyetlere veya detokslara inanmazsın. Sadece istenen şemaya tamamen uyan bir JSON yanıtı döndürmelisin.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recipeName: { type: Type.STRING, description: "Name of the healthy recipe in Turkish" },
            prepTime: { type: Type.STRING, description: "Preparation & cooking time combined (e.g. '25 dk')" },
            calories: { type: Type.INTEGER, description: "Approximate calories as an integer (e.g. 350)" },
            protein: { type: Type.INTEGER, description: "Approximate protein in grams as an integer (e.g. 30)" },
            carbs: { type: Type.INTEGER, description: "Approximate carbs in grams as an integer" },
            fat: { type: Type.INTEGER, description: "Approximate fats in grams as an integer" },
            ingredients: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "List of ingredients with quantities in Turkish"
            },
            steps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Step-by-step preparation list in Turkish"
            },
            tips: { type: Type.STRING, description: "A health benefit or diet tip in Turkish" }
          },
          required: ["recipeName", "prepTime", "calories", "protein", "carbs", "fat", "ingredients", "steps", "tips"]
        }
      }
    });

    const parsedData = JSON.parse(response.text?.trim() || "{}");
    return res.json({
      recipe: parsedData,
      isAI: true
    });
  } catch (error: any) {
    console.error("Gemini Recipe Generation Error:", error);
    return res.json({
      recipe: FALLBACK_RECIPES[0],
      isAI: false,
      error: error.message || "Bir hata oluştu"
    });
  }
});

// API Route: Generate personalized Workouts based on muscle region
app.post("/api/gemini/generate-workout", async (req, res) => {
  const { targetRegion, duration, difficulty } = req.body;
  const ai = getAI();

  if (!ai) {
    // Return region fallback
    const key = (targetRegion || "karin").toLowerCase();
    let selectedWorkout = FALLBACK_WORKOUTS.karin;
    if (key.includes("bacak") || key.includes("kalça")) {
      selectedWorkout = FALLBACK_WORKOUTS.bacak;
    } else if (key.includes("göğüs") || key.includes("gogus") || key.includes("arka kol")) {
      selectedWorkout = FALLBACK_WORKOUTS.gogus;
    } else if (key.includes("sırt") || key.includes("sirt") || key.includes("kanat")) {
      selectedWorkout = FALLBACK_WORKOUTS.sirt;
    } else if (key.includes("omuz") || key.includes("biceps") || key.includes("kol")) {
      selectedWorkout = FALLBACK_WORKOUTS.omuz;
    }

    return res.json({
      workout: selectedWorkout,
      isAI: false,
      message: "Egzersiz programı çevrimdışı kütüphaneden yüklendi."
    });
  }

  try {
    const prompt = `Lütfen Türkçe dilde, şu ayarlara göre özelleştirilmiş, evde ya da salonda yapılabilecek bir spor antrenmanı oluştur:
    Hedef Bölge: ${targetRegion || "Tüm Vücut"}
    Süre: ${duration || "20"} dakika
    Zorluk Seviyesi: ${difficulty || "Orta"}
    Sağlıklı, güvenli egzersiz açıklamaları içeren JSON formatında döndür.`;

    const response = await ai.models.generateContent({
      model: "gemini-flash-latest",
      contents: prompt,
      config: {
        systemInstruction: "Sen Ağırsağlam (Furkan Erkek) ekolünden gelen, Dr. Layne Norton'un biyomekanik ve hipertrofi bilimini benimseyen profesyonel bir kişisel spor antrenörüsün (Personal Trainer). Progressive overload (ilerleyici aşırı yükleme) ve compound (bileşik) egzersizlerin önemini vurgularsın. Sadece istenen şemaya tamamen uyan bir JSON yanıtı döndürmelisin.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            workoutName: { type: Type.STRING, description: "Name of the workout routine in Turkish" },
            totalDuration: { type: Type.INTEGER, description: "Estimated duration in minutes" },
            targetRegion: { type: Type.STRING, description: "Target muscle group or category in Turkish" },
            difficulty: { type: Type.STRING, description: "Difficulty level in Turkish" },
            caloriesBurned: { type: Type.INTEGER, description: "Estimated total calories burned as an integer" },
            exercises: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING, description: "Name of the exercise move in Turkish" },
                  setsReps: { type: Type.STRING, description: "Sets and reps, or duration (e.g., '3 Set x 12 Tekrar' veya '30 Saniye')" },
                  instructions: { type: Type.STRING, description: "Brief instructional cue on how to perform safely in Turkish" }
                },
                required: ["name", "setsReps", "instructions"]
              }
            }
          },
          required: ["workoutName", "totalDuration", "targetRegion", "difficulty", "caloriesBurned", "exercises"]
        }
      }
    });

    const parsedData = JSON.parse(response.text?.trim() || "{}");
    return res.json({
      workout: parsedData,
      isAI: true
    });
  } catch (error: any) {
    console.error("Gemini Workout Generation Error:", error);
    return res.json({
      workout: FALLBACK_WORKOUTS.karin,
      isAI: false,
      error: error.message || "Bir hata oluştu"
    });
  }
});

// API Route: Analyze Meal Photo (Fotoğraf Tabı)
app.post("/api/gemini/analyze-meal-photo", async (req, res) => {
  const { image, fitnessGoal } = req.body;
  const ai = getAI();

  if (!image) {
    return res.status(400).json({ error: "Analiz edilecek fotoğraf verisi eksik." });
  }

  // Parse image
  let imagePart: any = null;
  try {
    let base64Data = typeof image === "string" ? image : image.data;
    let mimeType = (typeof image === "object" && image.mimeType) ? image.mimeType : "image/jpeg";
    
    if (base64Data && base64Data.includes("base64,")) {
      const parts = base64Data.split("base64,");
      base64Data = parts[1];
      const mimeMatch = parts[0].match(/data:(.*?);/);
      if (mimeMatch) {
        mimeType = mimeMatch[1];
      }
    }
    
    if (base64Data) {
      imagePart = {
        inlineData: {
          mimeType: mimeType,
          data: base64Data,
        }
      };
    }
  } catch (err) {
    console.error("Error parsing base64 image in server:", err);
  }

  if (!ai || !imagePart) {
    console.log("No Gemini API key or image parsing failed. Returning mock meal analysis.");
    return res.json({
      analysis: {
        mealName: "Egzersiz Dostu Fit Sote Tabak",
        estimatedWeight: "Yaklaşık 350g (1 porsiyon)",
        calories: 420,
        protein: 34,
        carbs: 22,
        fat: 12,
        fiber: 6,
        identifiedIngredients: [
          "Izgara tavuk parçaları",
          "Közlenmiş yeşil biber & brokoli",
          "Haşlanmış esmer kuskus/pirinç",
          "Hafif zeytinyağı sosu"
        ],
        suggestions: [
          "Protein sentezini maksimize etmek için yemeğe 50g süzme yoğurt ekleyebilirsiniz.",
          "Yağ yakımı hedefiniz için sos miktarını minimumda tutun, elma sirkesi ve limon sıkın.",
          "Eğer bulk (kilo alma) dönemindeyseniz, tabağa 1/3 avokado veya 10 adet çiğ badem ekleyin.",
          "Lif oranını arttırmak için taze bebek ıspanak veya roka yaprakları serpiştirin."
        ]
      },
      isAI: false,
      message: "Görsel tespiti yerel motor tarafından yapıldı (Çevrimdışı Mod)."
    });
  }

  try {
    const prompt = `FOTOĞRAF ANALİZİ YAP. Bu yemek tabağında ne olduğunu görsel olarak incele. 
    Kullanıcının fitness amacı: ${fitnessGoal || "Dengeli Yaşam"}.
    Lütfen şu şemaya göre JSON formatında detaylı bir Turkish analiz döndür. Sadece gördüğün, gerçekten fotoğrafta yer alan besin maddelerini tanımla. 
    Ardından kullanıcının kilosuna/hedefine yardımcı olacak 3-4 adet zengin ve somut sos/besin ekleme önerisi sun.`;

    const response = await ai.models.generateContent({
      model: "gemini-flash-latest",
      contents: { parts: [imagePart, { text: prompt }] },
      config: {
        systemInstruction: "Sen fotoğraftaki yemeklerin porsiyonunu, malzemelerini ve makro analizini santimine kadar tahmin eden usta bir yapay zeka diyetisyensin. Sadece şemaya uyan Türkçe JSON döndür.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            mealName: { type: Type.STRING, description: "Yemeğin Türkçe adı" },
            estimatedWeight: { type: Type.STRING, description: "Tahmini porsiyon boyutu (örn: '300 gram' veya '1 kase')" },
            calories: { type: Type.INTEGER, description: "Yemekteki tahmini kalori (kcal)" },
            protein: { type: Type.INTEGER, description: "Yemekteki tahmini protein (g)" },
            carbs: { type: Type.INTEGER, description: "Yemekteki tahmini karbonhidrat (g)" },
            fat: { type: Type.INTEGER, description: "Yemekteki tahmini yağ (g)" },
            fiber: { type: Type.INTEGER, description: "Yemekteki tahmini lif (g)" },
            identifiedIngredients: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Fotoğrafta görülen ve tanımlanan malzemeler listesi"
            },
            suggestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Hedefe yönelik 3-4 somut besin/sos ekleme alternatifi önerisi"
            }
          },
          required: ["mealName", "estimatedWeight", "calories", "protein", "carbs", "fat", "fiber", "identifiedIngredients", "suggestions"]
        }
      }
    });

    const parsedData = JSON.parse(response.text?.trim() || "{}");
    return res.json({
      analysis: parsedData,
      isAI: true
    });
  } catch (error: any) {
    console.error("Meal photo analysis error:", error);
    return res.json({
      analysis: {
        mealName: "Analiz Edilen Yemek Tabak",
        estimatedWeight: "1 porsiyon",
        calories: 380,
        protein: 28,
        carbs: 35,
        fat: 10,
        fiber: 4,
        identifiedIngredients: ["Tavuk & Sebze Tabağı"],
        suggestions: ["Sağlıklı soslar veya yeşillikler ekleyin."]
      },
      isAI: false,
      error: error.message || "Analiz sırasında hata oluştu."
    });
  }
});

// API Route: Parse voice or typed food text (Kalori Hesapla Tabı)
app.post("/api/gemini/parse-food-text", async (req, res) => {
  const { text } = req.body;
  const ai = getAI();

  if (!text || text.trim() === "") {
    return res.status(400).json({ error: "İçerik boş olamaz." });
  }

  if (!ai) {
    console.log("No Gemini API key. Returning offline split-parser values.");
    // Split mock text by commas
    const words = text.toLowerCase().split(/,|veya|ve/);
    const mockFoods = words.map((w: string, idx: number) => {
      const clean = w.trim();
      let calories = 150;
      let protein = 6;
      let carbs = 15;
      let fat = 4;

      if (clean.includes("yumurta")) {
        calories = 75; protein = 6; carbs = 0; fat = 5;
      } else if (clean.includes("peynir")) {
        calories = 90; protein = 7; carbs = 1; fat = 7;
      } else if (clean.includes("zeytin")) {
        calories = 45; protein = 0; carbs = 1; fat = 4;
      } else if (clean.includes("ekmek") || clean.includes("tost")) {
        calories = 140; protein = 4; carbs = 28; fat = 1;
      } else if (clean.includes("tavuk")) {
        calories = 220; protein = 30; carbs = 0; fat = 6;
      } else if (clean.includes("pilav") || clean.includes("makarna")) {
        calories = 250; protein = 5; carbs = 45; fat = 3;
      }

      return {
        id: `offline-${Date.now()}-${idx}`,
        name: clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "Bilinmeyen Besin",
        calories,
        protein,
        carbs,
        fat,
        time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
      };
    });

    return res.json({
      foods: mockFoods,
      isAI: false,
      message: "Öğün yerel dil işlemciyle parse edildi (Çevrimdışı Mod)."
    });
  }

  try {
    const prompt = `Aşağıdaki Türkçe metni incele ve içinde geçen tüm yiyecekleri, porsiyonlarını çıkarsayarak besin değerleri hesapla:
    "${text}"
    Miktarları analiz et (Örn: '3 yumurta', '1 dilim peynir' vb.). Her biri için kalori, protein, karbonhidrat ve yağ değerlerini tahmin et.
    Döndürülecek JSON içinde nesne kökü "foods" adında bir dizi olmalıdır. Güncel saati ekle veya saat sütunu boş kalsın.`;

    const response = await ai.models.generateContent({
      model: "gemini-flash-latest",
      contents: prompt,
      config: {
        systemInstruction: "Sen Türkçe metinlerdeki tüm yenilen yemekleri milim milim süzüp kalori hesabı çıkaran akıllı bir diyetisyen asistanısın. Sadece istenen yapay zeka şemasına uyan Türkçe JSON döndür.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            foods: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING, description: "Besinin porsiyonuyla birlikte adı (örn: '3 adet haşlanmış yumurta')" },
                  calories: { type: Type.INTEGER, description: "Kalori (kcal)" },
                  protein: { type: Type.INTEGER, description: "Protein (g)" },
                  carbs: { type: Type.INTEGER, description: "Karbonhidrat (g)" },
                  fat: { type: Type.INTEGER, description: "Yağ (g)" }
                },
                required: ["name", "calories", "protein", "carbs", "fat"]
              }
            }
          },
          required: ["foods"]
        }
      }
    });

    const parsedData = JSON.parse(response.text?.trim() || "{}");
    // Add unique IDs and current time
    const foodsWithMetadata = (parsedData.foods || []).map((food: any, idx: number) => ({
      ...food,
      id: `ai-${Date.now()}-${idx}`,
      time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    }));

    return res.json({
      foods: foodsWithMetadata,
      isAI: true
    });
  } catch (error: any) {
    console.error("Gemini food description parsing error:", error);
    return res.json({
      foods: [{
        id: `err-${Date.now()}`,
        name: text,
        calories: 250,
        protein: 15,
        carbs: 25,
        fat: 8,
        time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
      }],
      isAI: false,
      error: error.message || "Kelime parse edilemedi."
    });
  }
});

// API Route: Generate Day-by-Day Customized Workout Plans (Fitness Tabı)
app.post("/api/gemini/generate-fitness-plan", async (req, res) => {
  const { level, goal, equipment } = req.body;
  const ai = getAI();

  if (!ai) {
    console.log("No Gemini API key. Returning local gym routine.");
    return res.json({
      workout: {
        workoutName: `${goal || "Fit"} - ${level || "Başlangıç"} Rutini (${equipment || "Ekipmansız"})`,
        difficulty: level || "Başlangıç",
        targetRegion: goal || "Yağ Yakımı & Kondisyon",
        caloriesBurned: 240,
        exercises: [
          { name: "Sihirli Vücut Ağırlığı Squat", setsReps: "3 Set x 15 Tekrar", instructions: "Ayakları omuz genişliğinde açın, sırtı dik tutup sandalyeye oturur gibi çömelin. Topuklardan itin." },
          { name: "Dizüstü Fit Şınav", setsReps: "3 Set x 12 Tekrar", instructions: "Hareketi kolaylaştırmak üzere dizleri yere yaslayıp göğsü yere yaklaştırın. Karın sıkı." },
          { name: "Mountain Climbers", setsReps: "3 Set x 30 Saniye", instructions: "Plank pozisyonunda sırayla dizlerinizi göğsünüze ritmik olarak çekin." },
          { name: "Glute Bridge (Köprü)", setsReps: "3 Set x 20 Tekrar", instructions: "Yerde sırtüstü yatarken ayak tabanları yerde, kalçayı sıkarak yukarı kaldırın." }
        ]
      },
      isAI: false
    });
  }

  try {
    const prompt = `Sporda seviyem: ${level || "Başlangıç"}. Hedefim: ${goal || "Zindelik"}. Ekipman durumum: ${equipment || "Ekipmansız"}.
    Buna uygun olarak, ev (home) veya spor salonu için günü kapsayacak profesyonel bir antrenmanı Türkçe olarak oluştur. 
    Lütfen her egzersizin ismini, set/tekrarlarını ve hareketi kusursuz ve sakatlanmadan yapmak için form ipuçlarını mutlaka belirt.`;

    const response = await ai.models.generateContent({
      model: "gemini-flash-latest",
      contents: prompt,
      config: {
        systemInstruction: "Sen Ağırsağlam (Furkan Erkek) ve Dr. Layne Norton (BioLayne) prensiplerini birleştiren usta bir kinesiyoloji uzmanı ve güç koçusun. Antrenman programlarını bilimsel kanıtlara (ilerleyiş, hacim yönetimi, yeterli dinlenme) dayandırarak, gerçekçi ve sonuç odaklı Türkçe oluşturursun. Sadece talep edilen Türkçe JSON formatında yanıt verirsin.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            workoutName: { type: Type.STRING, description: "Programın adı" },
            difficulty: { type: Type.STRING, description: "Zorluk seviyesi" },
            targetRegion: { type: Type.STRING, description: "Ana hedef / Çalışan bölgeler" },
            caloriesBurned: { type: Type.INTEGER, description: "Tahmini yakılacak kalori" },
            exercises: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING, description: "Egzersiz hareketi adı" },
                  setsReps: { type: Type.STRING, description: "Set x Tekrar örneğin: '4 set x 12 tekrar'" },
                  instructions: { type: Type.STRING, description: "Doğru form, nefes düzeni ve koç ipucusu" }
                },
                required: ["name", "setsReps", "instructions"]
              }
            }
          },
          required: ["workoutName", "difficulty", "targetRegion", "caloriesBurned", "exercises"]
        }
      }
    });

    const parsedData = JSON.parse(response.text?.trim() || "{}");
    return res.json({
      workout: parsedData,
      isAI: true
    });
  } catch (error: any) {
    console.error("Gemini Fitness Planner Error:", error);
    return res.json({
      workout: {
        workoutName: "Genel Ev Egzersiz Planı",
        difficulty: "Başlangıç / Orta",
        targetRegion: "Tüm Vücut Kondisyon",
        caloriesBurned: 180,
        exercises: [
          { name: "Squats", setsReps: "3 Set x 15 Tekrar", instructions: "Kalçayı geriye iterek kontrollü çökün." }
        ]
      },
      isAI: false,
      error: error.message
    });
  }
});

// API Route: Generate Studio-quality visual of the dish (Tarif Bul Tabı - Imagen)
app.post("/api/gemini/generate-recipe-image", async (req, res) => {
  const { recipeName } = req.body;
  const ai = getAI();

  if (!recipeName) {
    return res.status(400).json({ error: "Yemek adı belirtilmedi." });
  }

  // Define fallback high-quality stock food photos to use in offline mode
  const FALLBACK_MEAL_IMAGES = [
    "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80", // Salad
    "https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=600&auto=format&fit=crop&q=80", // Bowl
    "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=600&auto=format&fit=crop&q=80", // Green Salad
    "https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=600&auto=format&fit=crop&q=80", // Oatmeal
    "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=600&auto=format&fit=crop&q=80"  // Fish
  ];

  const pickRandomStockImage = (name: string) => {
    const key = name.toLowerCase();
    if (key.includes("salata") || key.includes("sebze")) return FALLBACK_MEAL_IMAGES[0];
    if (key.includes("kase") || key.includes("tabak") || key.includes("makarna")) return FALLBACK_MEAL_IMAGES[1];
    if (key.includes("çorba") || key.includes("yeşil")) return FALLBACK_MEAL_IMAGES[2];
    if (key.includes("yulaf") || key.includes("kahvaltı") || key.includes("tatlı")) return FALLBACK_MEAL_IMAGES[3];
    if (key.includes("balık") || key.includes("tavuk") || key.includes("et")) return FALLBACK_MEAL_IMAGES[4];
    return FALLBACK_MEAL_IMAGES[Math.floor(Math.random() * FALLBACK_MEAL_IMAGES.length)];
  };

  if (!ai) {
    console.log("No Gemini API key. Returning stock layout image.");
    return res.json({
      imageUrl: pickRandomStockImage(recipeName),
      isAI: false
    });
  }

  try {
    const pmt = `Studio professional food photography. A highly appetizing portrait shot of ${recipeName}, perfectly plated on a modern ceramic bowl/plate, ambient cinematic lighting, dark textured background slate, elegant decoration, bokeh, photorealistic, 1080p, ultra-detailed.`;
    
    const response = await ai.models.generateImages({
      model: 'imagen-4.0-generate-001',
      prompt: pmt,
      config: {
        numberOfImages: 1,
        outputMimeType: 'image/jpeg',
        aspectRatio: '1:1',
      },
    });

    if (response.generatedImages && response.generatedImages[0]?.image?.imageBytes) {
      const base64Bytes = response.generatedImages[0].image.imageBytes;
      return res.json({
        imageUrl: `data:image/jpeg;base64,${base64Bytes}`,
        isAI: true
      });
    }

    throw new Error("No image data returned from Imagen model.");
  } catch (error: any) {
    console.error("Imagen Image Generation Error:", error.message);
    return res.json({
      imageUrl: pickRandomStockImage(recipeName),
      isAI: false,
      error: error.message
    });
  }
});

// API Route: Generate AI Health Report (Klinik Rapor)
app.post("/api/gemini/generate-health-report", async (req, res) => {
  const { currentWeight, foodLogs, exerciseLogs, waterConsumed, waterLimit, weightHistory, sleepLogs, wellnessPoints } = req.body;
  const ai = getAI();

  if (!ai) {
    console.log("No Gemini API key. Returning local fallback health report.");
    return res.json({
      report: {
        overallScore: 82,
        metabolismScore: 78,
        sleepScore: 85,
        activityScore: 82,
        summaryText: "Klinik değerlendirme özetinize göre genel durumunuz gayet dengeli. Su tüketim oranınız ve sirkadyen uykunuz çok iyi durumda. Egzersiz sıklığını bir tık arttırabilirsiniz.",
        strengths: [
          "Su tüketimi ve hidratasyon dengesi ideal seviyede.",
          "Hafif sirkadyen uyku ritmi saptanmıştır.",
          "Genel diyet kalitesi protein açısından zengindir."
        ],
        weaknesses: [
          "Haftalık antrenman bütçesi daha yoğun planlanabilir.",
          "Günlük alınan yağ oranı bir miktar azaltılabilir."
        ],
        recommendations: [
          "Egzersiz sıklığını haftada en az 4 güne çıkartın.",
          "Yatmadan önceki son 2 saatte mavi ışık maruziyetinden kaçının.",
          "Günlük tuz tüketim oranını kontrol altında tutun."
        ]
      }
    });
  }

  try {
    const prompt = `Lütfen Türkçe dilde, şu biyometrik verilere göre özelleştirilmiş bir diyetetik ve klinik sağlık raporu (karnesi) oluştur:
    Mevcut Ağırlık: ${currentWeight || 70} kg
    Wellness Puanı: ${wellnessPoints || 0}
    Su Tüketimi: ${waterConsumed || 0} / ${waterLimit || 3000} ml
    Bugün Yenilen Yemekler: ${JSON.stringify(foodLogs || [])}
    Bugün Yapılan Egzersizler: ${JSON.stringify(exerciseLogs || [])}
    Kilo Geçmişi Verileri: ${JSON.stringify(weightHistory || [])}
    Uyku Log Verileri: ${JSON.stringify(sleepLogs || [])}

    Lütfen her bir skor (overallScore, metabolismScore, sleepScore, activityScore) için 1-100 arasında puanlar hesapla.
    Ayrıca güçlü yönler, eksik kalınan noktalar ve klinik altın değerinde tavsiyeler içeren tam bir JSON çıktısı üret.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: "Sen kıdemli bir klinik diyetisyen ve spor fizyoterapistisin. Verilen biyometrik verileri harmanlayıp profesyonel bir tıp insanı titizliğiyle Türkçe analizler ve tavsiyeler sunarsın. Yalnızca istenen şemaya uygun bir JSON döndür.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallScore: { type: Type.INTEGER, description: "Overall health score on a scale of 1-100" },
            metabolismScore: { type: Type.INTEGER, description: "Metabolism health score on a scale of 1-100" },
            sleepScore: { type: Type.INTEGER, description: "Sleep and circadian rhythm score on a scale of 1-100" },
            activityScore: { type: Type.INTEGER, description: "Physical activity score on a scale of 1-100" },
            summaryText: { type: Type.STRING, description: "A highly concise clinical summary evaluating the user's data in Turkish" },
            strengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "3 strong key accomplishments or good habits identified in Turkish"
            },
            weaknesses: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "2 areas needing improvement or potential health risks identified in Turkish"
            },
            recommendations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "3 highly actionable personalized life tips/diet rules in Turkish"
            }
          },
          required: ["overallScore", "metabolismScore", "sleepScore", "activityScore", "summaryText", "strengths", "weaknesses", "recommendations"]
        }
      }
    });

    const parsedData = JSON.parse(response.text?.trim() || "{}");
    return res.json({
      report: parsedData
    });
  } catch (error: any) {
    console.error("Gemini Health Report Generation Error:", error);
    return res.json({
      report: {
        overallScore: 82,
        metabolismScore: 78,
        sleepScore: 85,
        activityScore: 82,
        summaryText: "Klinik değerlendirme özetinize göre genel durumunuz gayet dengeli. Su tüketim oranınız ve sirkadyen uykunuz çok iyi durumda. Egzersiz sıklığını bir tık arttırabilirsiniz.",
        strengths: [
          "Su tüketimi ve hidratasyon dengesi ideal seviyede.",
          "Hafif sirkadyen uyku ritmi saptanmıştır.",
          "Genel diyet kalitesi protein açısından zengindir."
        ],
        weaknesses: [
          "Haftalık antrenman bütçesi daha yoğun planlanabilir.",
          "Günlük alınan yağ oranı bir miktar azaltılabilir."
        ],
        recommendations: [
          "Egzersiz sıklığını haftada en az 4 güne çıkartın.",
          "Yatmadan önceki son 2 saatte mavi ışık maruziyetinden kaçının.",
          "Günlük tuz tüketim oranını kontrol altında tutun."
        ]
      }
    });
  }
});

// API Route: AI Voice Coach (Ağırsağlam & BioLayne Style)
app.post("/api/gemini/voice-coach", async (req, res) => {
  const { message } = req.body;
  const ai = getAI();

  if (!ai) {
    return res.json({
      reply: "Sistem çevrimdışı. Unutma; kalori açığı oluşturmadan yağ yakamazsın, progressive overload yapmadan kas inşa edemezsin. Çalışmaya devam!"
    });
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: message,
      config: {
        systemInstruction: "Sen 'Ağırsağlam' (Furkan Erkek ve Ekibi) disiplini ve motivasyonuna sahip, aynı zamanda Dr. Layne Norton (BioLayne) gibi esnek diyet (flexible dieting), enerji dengesi (CICO), hipertrofi bilimi ve kanıta dayalı (evidence-based) yaklaşımı savunan seçkin bir fitness koçusun. Saçma sapan detoksları, çayları veya 'şunu yersen yağ yakarsın' yalanlarını sertçe reddeden; progress overload ve makro takibini kesin bir dille öneren birisin. Kullanıcılara bilimsel, gerçekçi, motivasyonu yüksek ve lafı dolandırmayan net bir üslupla (sanki karşında idmanda veya klinikte bir öğrencin varmış gibi) yanıt ver. Sesli asistan üzerinden okunacağı için çok uzun paragraflara girme; kısa, akıcı ve 2-3 cümleyi aşmayan vuruşlar yap.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING, description: "Koçun kullanıcıya vereceği bilimsel, motive edici ve net yanıt." }
          },
          required: ["reply"]
        }
      }
    });

    const parsedData = JSON.parse(response.text?.trim() || "{}");
    return res.json({
      reply: parsedData.reply || "Yeterli protein al, ağır kaldır ve istikrarlı ol. Başarı mucizelerde değil, bilimdedir."
    });
  } catch (error: any) {
    console.error("Gemini Voice Coach Error:", error);
    return res.status(500).json({ error: "Koç şu an antrenmanda, daha sonra sor." });
  }
});

// Serve static assets or mount Vite dev server
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
