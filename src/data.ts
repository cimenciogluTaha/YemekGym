import { Recipe, Workout } from "./types";

export const PRELOADED_RECIPES: Recipe[] = [
  {
    recipeName: "Fesleğenli Avokadolu Tost",
    prepTime: "8 dk",
    calories: 280,
    protein: 11,
    carbs: 26,
    fat: 15,
    ingredients: [
      "1 dilim Tam Buğday Ekmeği",
      "Yarım olgun Avokado",
      "1 tatlı kaşığı Sızma Zeytinyağı",
      "4-5 adet Çeri Domates",
      "2 dilim Süzme Peynir",
      "Taze Fesleğen, Çörekotu"
    ],
    steps: [
      "Avokadoyu bir tabakta zeytinyağı, limon suyu ve hafif tuzla çatal yardımıyla ezin.",
      "Tam buğday ekmeğini kızartma makinesinde veya yağsız tavada çıtırlaştırın.",
      "Ezilmiş avokadoyu ekmeğin üzerine yayın. Üstüne ince dilimlenmiş süzme peynir ve çeri domatesleri dizin.",
      "Taze fesleğen yaprakları ve çörekotu serperek servis edin."
    ],
    tips: "Avokado kalbe faydalı tekli doymamış sağlıklı yağ asitleri içerir, gün boyu metabolizmayı destekler."
  },
  {
    recipeName: "Yüksek Proteinli Chia Puding",
    prepTime: "10 dk (bekleme süreli)",
    calories: 240,
    protein: 14,
    carbs: 20,
    fat: 8,
    ingredients: [
      "1.5 su bardağı Yarım Yağlı Süt (veya Badem Sütü)",
      "3 yemek kaşığı Chia Tohumu",
      "1 ölçek Protein Tozu (isteğe bağlı) veya 2 kaşık Süzme Yoğurt",
      "1 tatlı kaşığı Süzme Bal",
      "4-5 adet çilek veya yaban mersini",
      "3 adet çiğ badem"
    ],
    steps: [
      "Bir kavanoza süt, chia tohumu ve balı (kullanıyorsanız yoğurt veya protein tozunu) ekleyin.",
      "Kavanozun ağzını kapatıp 2-3 dakika boyunca iyice sallayın.",
      "Buzdolabında en az 3-4 saat (önerilen bir gece) chia tohumlarının jöle kıvamına gelmesi için bekletin.",
      "Tüketmeden önce üzerine taze meyveler ve dövülmüş badem ekleyerek süsleyin."
    ],
    tips: "Chia tohumları harika bir bitkisel Omega-3 ve lif kaynağıdır. Tok tutucu etkisi çok yüksektir."
  },
  {
    recipeName: "Izgara Fit Köfte ve Fırın Patates",
    prepTime: "25 dk",
    calories: 420,
    protein: 38,
    carbs: 35,
    fat: 14,
    ingredients: [
      "150g Yağsız Dana Kıyma",
      "1/2 adet ince kıyılmış Kuru Soğan",
      "1 tutam Maydanoz",
      "2 yemek kaşığı Galeta Unu (veya yulaf unu)",
      "1 adet Orta Boy Patates (Elma dilim)",
      "Kimyon, Karabiber, Pulbiber, Tuz"
    ],
    steps: [
      "Kıyma, soğan, maydanoz, baharatlar ve yulaf ununu bir kapta homojen olana kadar yoğurun ve köfte şekli verin.",
      "Patates dilimlerini kekik ve 1 çay kaşığı zeytinyağı ile soslayın.",
      "Yağlı kağıt serili fırın tepsisine köfteleri ve patatesleri yerleştirin.",
      "190 dereceye ısıtılmış fırında yaklaşık 20-25 dakika pişirin."
    ],
    tips: "Antrenman yaptıktan sonra gövdenin toparlanması ve kas inşası için mükemmel makrolara sahip tam bir ana öğün."
  },
  {
    recipeName: "Fıstık Ezmeli Muzlu Fit Yulaf Lapası",
    prepTime: "6 dk",
    calories: 360,
    protein: 12,
    carbs: 52,
    fat: 11,
    ingredients: [
      "4 yemek kaşığı Yulaf Ezmesi",
      "1 su bardağı Süt veya Su",
      "1 tatlı kaşığı Doğal Fıstık Ezmesi",
      "Yarım Muz",
      "1 çay kaşığı Kakao veya Tarçın"
    ],
    steps: [
      "Yulaf ezmesi ve sütü bir sos tenceresine alarak kısık ateşte sürekli karıştırarak lapa kıvamına getirin.",
      "Kıvamlalan yulafı kaseye aktarın.",
      "Üzerine fıstık ezmesini ekleyin, muz dilimlerini yerleştirin ve tarçın serperek ılık tüketin."
    ],
    tips: "Yavaş sindirilen kompleks karbonhidrat barındırır. Antrenman öncesi enerji patlaması için idealdir."
  }
];

export const PRELOADED_WORKOUTS: Record<string, Workout> = {
  gogus: {
    workoutName: "Göğüs ve İtiş Gücü Antrenmanı",
    totalDuration: 20,
    targetRegion: "Göğüs ve Ön Omuzlar",
    difficulty: "Orta Seviye",
    caloriesBurned: 160,
    exercises: [
      {
        name: "Geleneksel Şınav (Push-Up)",
        setsReps: "4 Set x 12-15 Tekrar",
        instructions: "Avuç içlerinizi omuz hizasından biraz daha geniş yerleştirin. Vücudunuzu düz tutup göğsünüzü yere yaklaştırıp patlayıcı güçle itin."
      },
      {
        name: "Eğimli Sandalye Şınavı (Incline)",
        setsReps: "3 Set x 12 Tekrar",
        instructions: "Ellerinizi bir sehpa veya koltuk kenarına koyarak şınav çekin. Alt göğüs liflerini hedefler."
      },
      {
        name: "Yer Presi (Floor Press - Ağırlık / Şişe ile)",
        setsReps: "4 Set x 15 Tekrar",
        instructions: "Sırtüstü yere yatın. İki elinize de birer dambıl veya dolgulu su şişesi alıp yukarı doğru presleyin, yavaşça göğüs hizasına indirin."
      },
      {
        name: "Sandalye Kenarı Dips (Arka Kol)",
        setsReps: "3 Set x 12 Tekrar",
        instructions: "Ellerinizle geride duran bir sandalyenin kenarından tutun. Kalçanızı aşağıya dikey indirip arka kollarınızı sıkarak tekrar yukarı kalkın."
      }
    ]
  },
  sirt: {
    workoutName: "Geniş V Sırt ve Postür Antrenmanı",
    totalDuration: 22,
    targetRegion: "Sırt, Kanat ve Arka Omuz",
    difficulty: "Başlangıç/Orta",
    caloriesBurned: 150,
    exercises: [
      {
        name: "Süpermen Çekişi (Superman Lat Pull)",
        setsReps: "4 Set x 12 Tekrar",
        instructions: "Yüzüstü yatıp kollarınızı uzatın. Sırtı gererek göğsü yerden kaldırın, ardından dirseklerinizi geriye doğru çekerek hayali bir barı göğsünüze yaklaştırın."
      },
      {
        name: "Çift Kol Dumbbell Row (Öne Eğilerek Çekiş)",
        setsReps: "4 Set x 15 Tekrar",
        instructions: "Dizlerinizi hafif büküp gövdenizi 45 derece öne eğin. Ağırlıkları dirsekleri gövdeye bitişik tutarak kaburgalara doğru güçlüce çekin."
      },
      {
        name: "Yüzüstü T-Raise (Arka Omuz ve Kanat)",
        setsReps: "3 Set x 15 Tekrar",
        instructions: "Yüzüstü yatın. Kollarınızı yanlara T şeklinde açın. Baş parmaklar yukarıyı gösterecek şekilde kürek kemiklerini birbirine sıkıştırıp kaldırın."
      },
      {
        name: "W-to-Y Postür Geliştirici",
        setsReps: "3 Set x 12 Tekrar",
        instructions: "Ayakta veya yüzüstü, kollarınızı kaldırıp dirsekleri bükerek W şekli yapın, omuz başlarını sıkarak Y şekline uzatın."
      }
    ]
  },
  bacak: {
    workoutName: "Sıkı Bacaklar ve Kalça Gücü",
    totalDuration: 25,
    targetRegion: "Quadriceps, Hamstrings ve Kalça",
    difficulty: "Orta/Yüksek",
    caloriesBurned: 220,
    exercises: [
      {
        name: "Temel Squat (Çömelme)",
        setsReps: "4 Set x 15-20 Tekrar",
        instructions: "Ayakları omuz genişliğinde açın. Kalçanızı arkaya verip dizlerinizi bükerek çömelin. Topuklardan güç alarak dikleşin."
      },
      {
        name: "Geri Adım Lunge (Reverse Lunge)",
        setsReps: "3 Set x 12 Tekrar (bacak başına)",
        instructions: "Ayakta dururken bir bacağınızla geriye adım atıp dizinizi yere yaklaştırın. Ön bacağın uyluk kısmı yere paralel olmalıdır."
      },
      {
        name: "Glute Bridge (Yerden Kalça Kaldırma)",
        setsReps: "4 Set x 20 Tekrar",
        instructions: "Yere sırtüstü yatın, dizlerinizi bükün ve ayak tabanlarını basın. Kalçanızı gökyüzüne doğru itip en tepede 1 saniye sıkın."
      },
      {
        name: "Calf Raises (Kalf Yükselişi)",
        setsReps: "3 Set x 25 Tekrar",
        instructions: "Düz bir yerde veya basamak ucunda, ayak parmak uçlarınızda yükselebildiğiniz kadar yükselin ve baldırları gerin."
      }
    ]
  },
  omuz: {
    workoutName: "Geniş Omuzlar ve Kollar Antrenmanı",
    totalDuration: 18,
    targetRegion: "Omuz Başları, Biceps ve Triceps",
    difficulty: "Orta Seviye",
    caloriesBurned: 130,
    exercises: [
      {
        name: "V Vücut Omuz Şınavı (Pike Push-Up)",
        setsReps: "3 Set x 8-10 Tekrar",
        instructions: "Vücudunuzu ters V şekline getirin. Dirseklerinizi yanlara doğru bükerek alnınızı kontolü şekilde yere yaklaştırın ve omuzlarınızla itin."
      },
      {
        name: "Dumbbell Lateral Raise (Yan Omuz Açış)",
        setsReps: "4 Set x 12 Tekrar",
        instructions: "Dik durun. Küçük dambıllarınızı veya su şişelerini dirsekleri hafif bükük şekilde her iki yana omuz seviyenize kadar kaldırıp kontrollü indirin."
      },
      {
        name: "Dumbbell Biceps Curl (Pazı Bükme)",
        setsReps: "3 Set x 15 Tekrar",
        instructions: "Dirsekleri gövdenize sabitleyerek ağırlığı omuzlarınıza doğru bükün, zirvede sıkıp kontrollüce aşağı uzatın."
      },
      {
        name: "Overhead Triceps Extension (Baş Üstü Arka Kol)",
        setsReps: "3 Set x 12 Tekrar",
        instructions: "Ağırlığı iki elinizle kavrayıp başınızın yukarısına kaldırın. Sadece dirseklerinizi bükerek ağırlığı ensenize indirin ve geri düzeltin."
      }
    ]
  },
  karin: {
    workoutName: "Merkez Bölgesi (Core) ve 6-Pack Parçalama",
    totalDuration: 15,
    targetRegion: "Karın Kasları ve Bel Çevresi",
    difficulty: "Herkes İçin Uygun",
    caloriesBurned: 110,
    exercises: [
      {
        name: "Yarım Mekik (Ab Crunch)",
        setsReps: "4 Set x 20 Tekrar",
        instructions: "Sırtüstü uzanın, dizleri bükün. Çenenizi göğsünüzden uzak tutarak karın gücüyle sadece kürek kemiklerinizi yerden sıyırın."
      },
      {
        name: "Rus Dönüşü (Russian Twist)",
        setsReps: "3 Set x 30 Saniye",
        instructions: "Oturup gövdenizi hafifçe geriye yaslayın, ayaklarınızı yerden biraz kesin. Ellerinizi birleştirip gövdenizi sağa ve sola döndürün."
      },
      {
        name: "Bisiklet Mekik (Bicycle Crunch)",
        setsReps: "3 Set x 15 Tekrar (çift taraf)",
        instructions: "Yatarak elleri ensede tutun. Pedallar çevirir gibi bir bacağı uzatırken, diğer taraftaki dirseğe doğru yanaştırıp çapraz sıkıştırma yapın."
      },
      {
        name: "Tam Statik Plank",
        setsReps: "3 Set x 45 Saniye",
        instructions: "Ön kollarınız ve ayak parmak uçlarında tüm vücudu kasmadan dümdüz bir kütle gibi havada asılı tutun. Kalçanızı aşağı düşürmeyin."
      }
    ]
  }
};
export const PRELOADED_WORKOUTS_LIST = Object.values(PRELOADED_WORKOUTS);
