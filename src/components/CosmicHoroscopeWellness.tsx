import React, { useState, useEffect } from 'react';
import { Sparkles, Star, Compass, Info, Flame, Earth, Wind, Droplets, Moon, Sun, RefreshCw, Send, HelpCircle } from 'lucide-react';

interface ZodiacData {
  name: string;
  symbol: string;
  element: 'Ateş' | 'Toprak' | 'Hava' | 'Su';
  elementIcon: string;
  character: string;
  ruler: string;
  metabolism: string;
  dietRules: string[];
  wellnessAdvice: string;
  mineralRule: string;
}

const ZODIAC_REGISTRY: Record<string, ZodiacData> = {
  Koç: {
    name: "Koç",
    symbol: "♈ Aries",
    element: "Ateş",
    elementIcon: "🔥",
    character: "Aktif, cesur, sabırsız ve öncü.",
    ruler: "Mars",
    metabolism: "Çok hızlı ama aşırı ısınmaya (inflamasyona) meyilli.",
    dietRules: [
      "Serinletici ve sakinleştirici besinler (salatalık, semizotu) tüketin.",
      "Baharatlı ve aşırı asidik gıdaları sınırlayın.",
      "Kahve yerine yatıştırıcı rooibos ve yeşil çay tercih edin."
    ],
    wellnessAdvice: "Zihinsel aşırı yükü atmak için gün sonu nefes meditasyonu ve düzenli sirkadyen yürüyüşleri yapın.",
    mineralRule: "Beyin hücrelerini koruyan Potasyum Fosfat zengini muz ve baklagiller."
  },
  Boğa: {
    name: "Boğa",
    symbol: "♉ Taurus",
    element: "Toprak",
    elementIcon: "🪵",
    character: "Sabırlı, dengeli, gurme ve kararlı.",
    ruler: "Venüs",
    metabolism: "Yavaş ve su tutmaya, kilo almaya meyillidir.",
    dietRules: [
      "Metabolizmayı canlandıracak taze zencefil, limonlu su ve acı biber ekleyin.",
      "Nişastalı besinleri azaltıp, lifli yeşil sebzelere ağırlık verin.",
      "Porsiyon kontrolünü kolaylaştırmak için yemekten önce 1 bardak ılık su için."
    ],
    wellnessAdvice: "Açık havada doğa yürüyüşleri yapmak topraklanmanızı sağlar ve stres seviyesini dengeler.",
    mineralRule: "Tiroid hormonu dengesi için iyotlu tuz ve deniz yosunları, kereviz sapı suyu."
  },
  İkizler: {
    name: "İkizler",
    symbol: "♊ Gemini",
    element: "Hava",
    elementIcon: "💨",
    character: "Meraklı, konuşkan, uyumlu ve entelektüel.",
    ruler: "Merkür",
    metabolism: "Çok hızlı ama düzensiz sinir sistemi nedeniyle hazımsızlık çekebilir.",
    dietRules: [
      "Dalgınlıkla öğün atlamayın. Düzenli aralıklarla protein tüketin.",
      "Zihni sakinleştiren kompleks karbonhidratlar (yulaf ve kinoa).",
      "Sakin yemek yeme ritüelleri uygulayın, ekran karşısında yemeyin."
    ],
    wellnessAdvice: "Aşırı zihinsel yorgunluğu hafifletmek için magnezyum banyosu veya lavanta yağı koklayın.",
    mineralRule: "Akciğer ve sinir koruyucu Potasyum Klorür içeren kuşkonmaz, domates ve kereviz."
  },
  Yengeç: {
    name: "Yengeç",
    symbol: "♋ Cancer",
    element: "Su",
    elementIcon: "💧",
    character: "Duygusal, şefkatli, korumacı ve sezgisel.",
    ruler: "Ay",
    metabolism: "Duygusal dalgalanmalara bağlı olarak aşırı yeme veya iştahsızlık eğilimi.",
    dietRules: [
      "Sindirim sistemini yormayan pişmiş, sıcak çorbalar ve buharda sebzeler.",
      "Vücuttaki su birikimini önlemek için tuz tüketimini azaltın, maydanoz çayı için.",
      "Duygusal açlık krizlerinde 10 dakika durup su için ve hislerinizi dinleyin."
    ],
    wellnessAdvice: "Sıcak bir duş, göl veya deniz kenarı dinlenmeleri ruhsal dengenizi saniyeler içinde yeniler.",
    mineralRule: "Doku sıvısı dengesi için Kalsiyum Florür içeren süt ürünleri, yumurta sarısı."
  },
  Aslan: {
    name: "Aslan",
    symbol: "♌ Leo",
    element: "Ateş",
    elementIcon: "🔥",
    character: "Cömert, karizmatik, gururlu ve lider.",
    ruler: "Güneş",
    metabolism: "Güçlü bir sindirim ateşi ama yüksek tansiyon ve kalp yoruculuğu.",
    dietRules: [
      "Kalp sağlığı için zeytinyağı, ceviz, chia tohumu ve avokado gibi sağlıklı yağlar.",
      "Aşırı kırmızı et tüketimini azaltıp beyaz et ve baklagillere yönelin.",
      "Vücut ısısını dengelemek için bol sulu meyveler (karpuz, kavun)."
    ],
    wellnessAdvice: "Sabah güneş ışığı (sirkadyen ritim ayarlayıcı) altında 15 dakika çıplak ayakla toprağa basın.",
    mineralRule: "Kas kuvvetlendirici Magnezyum Sülfat zengini badem, ceviz ve ıspanak."
  },
  Başak: {
    name: "Başak",
    symbol: "♍ Virgo",
    element: "Toprak",
    elementIcon: "🪵",
    character: "Titiz, analitik, yardımsever ve pratik.",
    ruler: "Merkür",
    metabolism: "Hassas bağırsak florası ve mikrobiyota hassasiyeti.",
    dietRules: [
      "Bağırsak sağlığı için zengin probiyotikler (ev kökenli kefir ve turşu).",
      "Gluten intoleransı riskine karşı karabuğday ve esmer pirinç tercih edin.",
      "Fazla çiğ tüketim şişkinlik yapabilir, hafif sotelenmiş sebzeler yiyin."
    ],
    wellnessAdvice: "Mükemmeliyetçi kafa yapısını dinlendirmek adına orman yürüyüşleri ve dijital detoks yapın.",
    mineralRule: "Bağırsak çeperini yatıştırıcı Potasyum Sülfat içeren hindiba, esmer buğday."
  },
  Terazi: {
    name: "Terazi",
    symbol: "♎ Libra",
    element: "Hava",
    elementIcon: "💨",
    character: "Zarif, barışçıl, adaletli ve kararsız.",
    ruler: "Venüs",
    metabolism: "Böbrekler ve boşaltım sistemi hassaslığı.",
    dietRules: [
      "Böbrek süzmesini canlandırmak için günde en az 3 litre alkali su tüketin.",
      "Yüksek asit oluşturan şarküteri ürünlerinden ve asitli içeceklerden kaçının.",
      "Diyetinizi renkli tutun: klorofil deposu yeşil sebze suları için."
    ],
    wellnessAdvice: "Aşırı kararsızlığı yönetmek için yoga asanaları ve omurga esnetme hareketlerine odaklanın.",
    mineralRule: "Asit-baz dengesini sağlayan Sodyum Fosfat zengini yaban mersini, çilek ve turp."
  },
  Akrep: {
    name: "Akrep",
    symbol: "♏ Scorpio",
    element: "Su",
    elementIcon: "💧",
    character: "Tutkulu, sezgisel, gizemli ve yenilenen.",
    ruler: "Plüton ve Mars",
    metabolism: "Harika bir rejenerasyon gücü, toksin biriktirmeye yatkınlık.",
    dietRules: [
      "Detoksifikasyon için karahindiba çayı, enginar, kereviz ve kırmızı pancar.",
      "Baharatın fazlası vücudu tahriş edebilir, taze kekik ve nane kullanın.",
      "Bağışıklık hücresi desteği için sarmısak, soğan ve zencefili sofradan eksik etmeyin."
    ],
    wellnessAdvice: "Derin nefes terapileri ve toksin atıcı kızılötesi sauna seansları yenilenmenizi hızlandırır.",
    mineralRule: "Hücre onaran ve kemikleri koruyan Kalsiyum Sülfat zengini incir, erik ve soğan."
  },
  Yay: {
    name: "Yay",
    symbol: "♐ Sagittarius",
    element: "Ateş",
    elementIcon: "🔥",
    character: "Maceracı, iyimser, bilge ve özgürlükçü.",
    ruler: "Jüpiter",
    metabolism: "Karaciğer hassaslığı, uyluk bölgesi kilo toplama eğilimi.",
    dietRules: [
      "Karaciğeri detokslayan deve dikeni, limonlu yeşillikler ve enginar.",
      "Alkol ve ağır paketli hazır gıdalardan kesinlikle uzak durun.",
      "Uzun yürüyüşleri desteklemek için kolajen kaynaklı kemik suyu tüketin."
    ],
    wellnessAdvice: "Sıkışmış enerjiyi dağıtmak için yeni parkurlarda koşular yapın ve uykunuzu karanlıkta geçirin.",
    mineralRule: "Hücre suyu iletimini kuran Silica zengini yulaflar, esmer pirinç kapçığı."
  },
  Oğlak: {
    name: "Oğlak",
    symbol: "♑ Capricorn",
    element: "Toprak",
    elementIcon: "🪵",
    character: "Disiplinli, sabırlı, hırslı ve soğukkanlı.",
    ruler: "Satürn",
    metabolism: "Eklemler ve kemik yapısı yorgunlukları, durgun metabolizma.",
    dietRules: [
      "Kalsiyum emilimini arttırmak için D vitamini zengini besinler ve güneşlenme.",
      "Isıtıcı baharatlar (zerdeçal, karabiber, tarçın) ile sindirimi uyarın.",
      "Dengeli öğün konseptini şaşmayın; keto veya katı aralıklı oruç size göredir."
    ],
    wellnessAdvice: "Yetişkin sorumluluklarından sıyrılmak üzere düzenli eklem pilatesi yapın.",
    mineralRule: "Kemik ve diş koruyucu Kalsiyum Fosfat içeren lahana, badem sütü, süzme yoğurt."
  },
  Oğlak_Kova: {
    name: "Kova",
    symbol: "♒ Aquarius",
    element: "Hava",
    elementIcon: "💨",
    character: "Özgün, hümanist, yenilikçi ve bağımsız.",
    ruler: "Uranüs",
    metabolism: "Kan dolaşımı zorlukları (soğuk el ve ayaklar), sinirsel tansiyon.",
    dietRules: [
      "Dolaşımı hızlandıracak zencefil, tarçın ve bol ılık içecekler seçin.",
      "Aşırı sodyumu sınırlayıp potasyum dengesini koruyun.",
      "Yeni nesil vegan veya glütensiz hafif tarifleri denemek bağırsaklarınızı ferahlatır."
    ],
    wellnessAdvice: "Aşırı ekran maruziyetini azaltıp, akşam saatlerinde meditasyon müzikleriyle sükunete geçin.",
    mineralRule: "Sodyum Klorür ve hidratasyon kurucu elma, portakal, asma yaprağı."
  },
  Balık: {
    name: "Balık",
    symbol: "♓ Pisces",
    element: "Su",
    elementIcon: "💧",
    character: "Duyarlı, hayalperest, sanatsal ve fedakar.",
    ruler: "Neptün",
    metabolism: "Çok hassas lenfatik drenaj sistemi ve alerjik reaksiyon eğilimi.",
    dietRules: [
      "Diyetinizden işlenmiş şekeri çıkartın. Şeker lenf dolaşımını tıkar.",
      "Bağışıklık kalkanı için C vitamini deposu limoni meyveler, kuşburnu ve kivi.",
      "Vücut direncini arttırmak için organik zencefil ve zerdeçal shots tüketin."
    ],
    wellnessAdvice: "Yüzme, su içerikli masaj ritüelleri veya sirkadyen uykudan hemen önce hayal kurma terapileri yapın.",
    mineralRule: "Demir Fosfat ve kırmızı hücre canlandırıcı çilek, ıspanak, kuru kayısı."
  }
};

// --- CELESTIAL LOVE AND STAR MAP DETAILS ---
interface CosmicAstroDetails {
  coords: { x: number; y: number }[];
  planetAlign: string;
  loveAdvice: string;
  funnyPrediction: string;
}

const COSMIC_ASTRO_DETAILS: Record<string, CosmicAstroDetails> = {
  Koç: {
    coords: [{ x: 25, y: 35 }, { x: 45, y: 30 }, { x: 75, y: 55 }, { x: 82, y: 75 }],
    planetAlign: "Güneş ve Mars sekstil açıda, Jüpiter burcunda düz dönüyor!",
    loveAdvice: "Jüpiter senin hanene girdi, bu hafta aşkı spor salonunda koşarken bulabilirsin! 🏃‍♂️💘",
    funnyPrediction: "Merkür retrosu bitti ama Mars halen sabırsız. Eski sevgiline 'Naber?' yazacağına 20 squat daha yap, fitliğini koru!"
  },
  Boğa: {
    coords: [{ x: 20, y: 25 }, { x: 35, y: 40 }, { x: 55, y: 45 }, { x: 70, y: 30 }, { x: 85, y: 20 }, { x: 55, y: 65 }, { x: 50, y: 80 }],
    planetAlign: "Venüs ve Jüpiter kavuşumu, Plüton 10. evinde ters dönüyor!",
    loveAdvice: "Venüs dönüp dolaşıp senin burcuna yerleşti! Gurme bir akşam yemeğinde o göz süzen bakış aşkı getirecek. 🥩🕯️",
    funnyPrediction: "Plüton ters açıda, kıskançlığı bir kenara bırakıp yeşil detoksuna sarıl. Cildin parlasın, her yer aşk dolsun!"
  },
  İkizler: {
    coords: [{ x: 30, y: 15 }, { x: 30, y: 45 }, { x: 30, y: 75 }, { x: 70, y: 15 }, { x: 70, y: 45 }, { x: 70, y: 75 }, { x: 30, y: 45 }, { x: 70, y: 45 }],
    planetAlign: "Yönetici gezegenin Merkür 5. evde dönüyor, Mars sert bir açıda!",
    loveAdvice: "Kararsız halinle iki kişi arasında kalabilirsin, ama en doğrusu spor hocana gizlice aşık olmak! 🚲💘",
    funnyPrediction: "Uranüs bu hafta ani sürprizler peşinde. Sosyal medyada fırtınalar estir ama cheat meal dozunu kaçırıp tüm makroları kırma!"
  },
  Yengeç: {
    coords: [{ x: 50, y: 15 }, { x: 50, y: 45 }, { x: 30, y: 75 }, { x: 70, y: 75 }],
    planetAlign: "Ay dolunay fazında parlıyor, Neptün 12. evinde yüceliyor!",
    loveAdvice: "Evde battaniye altında ağlayarak nostalji yapacağına, yoga matında şöyle bir esne ve açılan göksel sevgiye odaklan! 🧘‍♀️💖",
    funnyPrediction: "Neptün platonik hayaller kurduruyor. Boş hayalleri bırak, gerçek protein ve kalsiyum depolarını doldur, kemiklerin sızlamasın!"
  },
  Aslan: {
    coords: [{ x: 20, y: 50 }, { x: 35, y: 35 }, { x: 55, y: 30 }, { x: 75, y: 40 }, { x: 85, y: 60 }, { x: 70, y: 75 }, { x: 50, y: 75 }, { x: 30, y: 65 }],
    planetAlign: "Güneş tepe noktasında ışıldıyor, Jüpiter 11. evinden göz kırpıyor!",
    loveAdvice: "Aura patlaması yaşıyorsun! Spor salonunda tüm gözler üstünde olacak. Kozmik çekim gücünle aşkı aniden yakalayacaksın! 🦁✨",
    funnyPrediction: "Jüpiter ego savaşları yaptırmak isteyebilir, hemen sahneden in ve bir bardak sakinleştirici papatya çayı içip sakinleş."
  },
  Başak: {
    coords: [{ x: 25, y: 20 }, { x: 40, y: 35 }, { x: 55, y: 30 }, { x: 70, y: 45 }, { x: 80, y: 65 }, { x: 60, y: 75 }, { x: 45, y: 65 }],
    planetAlign: "Satürn gerilemesi sona erdi, Merkür burcunla mükemmel açıda!",
    loveAdvice: "Kusursuz flörtü ararken fırsatları kaçırma! En iyisi protein tozunu tam ölçekte koyan düzenli birini bulup kalbini açmak! 🥛💘",
    funnyPrediction: "Merkür geriliyor, her ufacık detayı kafana takıp durursan kortizol seviyen fırlar ve su tutarsın. Rahatla gitsin!"
  },
  Terazi: {
    coords: [{ x: 50, y: 20 }, { x: 35, y: 45 }, { x: 65, y: 45 }, { x: 50, y: 75 }, { x: 50, y: 90 }],
    planetAlign: "Venüs ve Terazi uyumu tavan yaptı, Mars 7. evinde seyahat ediyor!",
    loveAdvice: "Flörtöz havan bu hafta tavan yapacak! Jüpiter döndü ve kalbin pır pır çarpmaya hazır hale geldi, aşka kapını aç! ⚖️❤️",
    funnyPrediction: "Mars dengeni test ediyor, kararsızlığı bırakıp gelen kahve tekliflerine cesaretle 'Evet' de, yoksa o talih kuşu uçuyor!"
  },
  Akrep: {
    coords: [{ x: 20, y: 25 }, { x: 35, y: 30 }, { x: 45, y: 45 }, { x: 50, y: 60 }, { x: 45, y: 75 }, { x: 55, y: 85 }, { x: 70, y: 75 }],
    planetAlign: "Plüton ve Mars yıkıcı ve yeniden yapıcı açılarda burcunu destekliyor!",
    loveAdvice: "Ölümcül bakışlarınla etrafı kasıp kavuracaksın. Jüpiter öyle bir döndü ki burcun tutkulu bir aşk girdabına girmek üzere! 🦂🔥",
    funnyPrediction: "Gizli intikam senaryoları yazacağına, metabolizmanı coşturacak kırmızı pancar suyu sıkıp toksinlerini uzaya fırlat!"
  },
  Yay: {
    coords: [{ x: 30, y: 20 }, { x: 45, y: 30 }, { x: 60, y: 25 }, { x: 75, y: 35 }, { x: 55, y: 55 }, { x: 40, y: 75 }, { x: 75, y: 70 }],
    planetAlign: "Bolluk ve bereket gezegeni Jüpiter dönüyor, burcun aşkı ve şansı çekecektir!",
    loveAdvice: "Maceracı ruhuna yaraşır bir tesadüf aşkı doğuyor! Bir seyahatte veya yeni rotada tüm engelleri aşacak biriyle karşılaşacaksın! 🏹💖",
    funnyPrediction: "Yaylar okunu her yöne aynı anda fırlatmayı sever ama bu hafta tek hedefe odaklanıp o katı spor ve sağlık diyetini sakın delme!"
  },
  Oğlak: {
    coords: [{ x: 20, y: 30 }, { x: 35, y: 30 }, { x: 55, y: 45 }, { x: 75, y: 60 }, { x: 70, y: 80 }, { x: 45, y: 80 }, { x: 30, y: 60 }],
    planetAlign: "Satürn burcunun sırtını sıvazlıyor, Güneş kariyere ışık tutuyor!",
    loveAdvice: "Her zamanki disiplinli modunu kenara bırak! Bu hafta gelen o deli dolu aşk senin kariyer planlarını tatlı tatlı alt üst edecek! 💼💘",
    funnyPrediction: "Aşırı soğukkanlı olmak kalbini dondurur. Ciddiyeti azalt, partnerine muzlu ve fıstık ezmeli şifalı bir smoothie ikram et."
  },
  Kova: {
    coords: [{ x: 25, y: 20 }, { x: 45, y: 35 }, { x: 60, y: 35 }, { x: 75, y: 50 }, { x: 85, y: 75 }, { x: 60, y: 70 }, { x: 40, y: 80 }],
    planetAlign: "Uranüs deha ışığı saçıyor, Venüs hava elementi burçlarına gülümsüyor!",
    loveAdvice: "Zor beğenen entelektüel kalbin sonunda eriyor! Çok garip bir mecrada, belki bir kitapçıda kafalarınız tokuşacak ve elektrik alacaksınız! ⚡❤️",
    funnyPrediction: "Duygusal buz dağı gibi takılmayı bırakıp sevdiklerine sıcak bitki çayı ikram et ki kalplerindeki o buzlar eriyip gitsin!"
  },
  Balık: {
    coords: [{ x: 20, y: 20 }, { x: 35, y: 30 }, { x: 50, y: 30 }, { x: 65, y: 45 }, { x: 75, y: 65 }, { x: 50, y: 65 }, { x: 35, y: 80 }],
    planetAlign: "Neptün'ün sihri devrede, Ay yörüngesi hislerini ve algılarını katlıyor!",
    loveAdvice: "Rüya alemlerinden gerçek dünyaya iniyorsun! Rüyanda gördüğün o gizemli ve şifacı ruh bu hafta gerçek hayatta karşına çıkacak! 🌊💖",
    funnyPrediction: "Duygusal dalgalara kapılıp şerbetli tatlılara saldırma! Alerjik lenf sistemini korumak için meditasyona sığın ve formunu kaybetme!"
  }
};

export default function CosmicHoroscopeWellness() {
  const [selectedSign, setSelectedSign] = useState<string>('Koç');
  const [activeTab, setActiveTab] = useState<'diet' | 'cosmic'>('diet');
  const [loading, setLoading] = useState(false);
  const [cosmicReading, setCosmicReading] = useState<string>('');
  const [isAligning, setIsAligning] = useState(false);

  const signData = ZODIAC_REGISTRY[selectedSign] || ZODIAC_REGISTRY['Koç'];
  const astroData = COSMIC_ASTRO_DETAILS[selectedSign] || COSMIC_ASTRO_DETAILS['Koç'];

  const triggerReading = async () => {
    setLoading(true);
    setCosmicReading('');
    try {
      const response = await fetch('/api/gemini/voice-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `${selectedSign} burcuyum. Bugünkü kozmik durumuma ve ${signData.element} elementime göre diyetisyen gözüyle bana Türkçe dilde 2 cümlelik heyecan verici ve motive edici astro-gıda tavsiyesi ver.`
        })
      });
      const data = await response.json();
      setCosmicReading(data.reply || `${selectedSign} burcu olarak göksel hareketler sindirim sisteminizde hafifliği fısıldıyor. Bol su ve dengeli protein bugün müttefikiniz.`);
    } catch {
      // Local fallback reading
      setCosmicReading(`${selectedSign} burcu için şu anda Jüpiter hizalanması sindirim ateşinizi güçlendiriyor. Bu döngüde ödem artırıcı tuz aromalarını kısıtlayıp bol yeşil sebzelere sığınmanız kozmik korumanızı tavan yapacaktır.`);
    } finally {
      setLoading(false);
    }
  };

  // Web Audio API Cosmic Sound Effect
  const playCosmicSound = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(400, ctx.currentTime);
      filter.Q.setValueAtTime(8, ctx.currentTime);
      
      osc.frequency.setValueAtTime(200, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.8);
      filter.frequency.exponentialRampToValueAtTime(2000, ctx.currentTime + 0.8);
      
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.8);
    } catch (e) {
      console.warn("Audio Context error:", e);
    }
  };

  const handleAlignPlanets = () => {
    setIsAligning(true);
    playCosmicSound();
    setTimeout(() => {
      setIsAligning(false);
    }, 1100);
  };

  useEffect(() => {
    triggerReading();
  }, [selectedSign]);

  return (
    <div id="cosmic-wellness-panel" className="bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl space-y-6">
      <div className="absolute -right-20 -top-20 w-44 h-44 bg-violet-600/10 blur-3xl rounded-full pointer-events-none" />
      <div className="absolute right-1/4 bottom-0 w-32 h-32 bg-indigo-500/5 blur-3xl rounded-full pointer-events-none" />

      {/* Title block */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-white/5 pb-4 gap-4">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-violet-400 rotate-12 animate-pulse" />
          <div>
            <h3 className="font-extrabold text-white text-sm uppercase tracking-wider">Astro-Kozmik Beslenme & Wellness</h3>
            <p className="text-[10px] text-gray-400">Burç Elementlerine, Yönetici Gezegenlere Göre Diyet ve Biyolojik Dengeleyici</p>
          </div>
        </div>

        {/* Zodiac Sign Picker Dropdown */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400 font-mono">Burcunuzu Seçin:</span>
          <select
            value={selectedSign}
            onChange={(e) => setSelectedSign(e.target.value)}
            className="bg-[#0F1117] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-violet-300 font-extrabold focus:outline-none focus:border-violet-500 cursor-pointer"
          >
            {Object.keys(ZODIAC_REGISTRY).map(key => (
              <option key={key} value={key}>{ZODIAC_REGISTRY[key].symbol}</option>
            ))}
          </select>
        </div>
      </div>

      {/* TABS SELECTOR */}
      <div className="flex justify-center sm:justify-start">
        <div className="bg-[#0F1117] p-1.5 rounded-2xl border border-white/5 inline-flex gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('diet')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'diet'
                ? 'bg-violet-500/15 text-violet-300 border border-violet-500/20'
                : 'text-gray-400 hover:text-white border border-transparent'
            }`}
          >
            <Compass className="w-4 h-4 text-violet-400" />
            Sağlık & Beslenme Yasaları
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cosmic')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'cosmic'
                ? 'bg-gradient-to-r from-violet-500/20 to-indigo-500/20 text-violet-300 border border-violet-500/30'
                : 'text-gray-400 hover:text-white border border-transparent'
            }`}
          >
            <Star className="w-4 h-4 text-violet-400 fill-violet-400" />
            Yıldız Haritası & Aşk Durumu 🔮
          </button>
        </div>
      </div>

      {/* TABCONTENT: DIET & BIOLOGICAL WELLNESS */}
      {activeTab === 'diet' && (
        <div className="space-y-6 animate-fade-in">
          {/* CORE INFO SUMMARY ROW */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            
            {/* Constellation sign sphere */}
            <div className="md:col-span-4 bg-[#0A0C10]/40 border border-white/5 rounded-2xl p-4 flex flex-col items-center justify-center text-center space-y-2 select-none relative h-[180px]">
              <div className="absolute top-2 left-2 text-[10px] text-violet-500 font-mono uppercase tracking-widest font-extrabold">KOZMİK REHBER</div>
              
              <div className="w-18 h-18 rounded-full border-2 border-dashed border-violet-500/30 flex items-center justify-center bg-violet-500/5 animate-spin-slow">
                <span className="text-3xl filter drop-shadow-[0_0_10px_rgba(139,92,246,0.3)]">{signData.symbol.split(' ')[0]}</span>
              </div>
              
              <div>
                <span className="text-sm font-black text-white">{signData.symbol}</span>
                <p className="text-[10px] text-gray-500 mt-0.5">Yönetici Gezegen: <strong className="text-violet-400 font-mono">{signData.ruler}</strong></p>
              </div>

              <div className="flex items-center gap-1.5 px-3 py-1 bg-white/5 rounded-full border border-white/5">
                <span className="text-xs leading-none">{signData.elementIcon}</span>
                <span className="text-[9px] font-black uppercase text-gray-300">{signData.element} Grubu</span>
              </div>
            </div>

            {/* Dynamic metabolic state */}
            <div className="md:col-span-8 space-y-4">
              
              <div className="bg-white/[0.02] border border-white/5 p-4 rounded-2xl space-y-2">
                <h4 className="text-[11px] font-black font-mono text-violet-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" /> Bütünsel Karakteristik
                </h4>
                <p className="text-xs text-gray-300 leading-relaxed font-sans">{signData.character}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                <div className="bg-[#0A0C10]/45 p-3 rounded-xl border border-white/5">
                  <span className="text-[9px] text-gray-550 block">SİNDİRİM VE METABOLİZMA</span>
                  <p className="text-[11px] font-bold text-gray-350 mt-1 leading-tight">{signData.metabolism}</p>
                </div>
                <div className="bg-[#0A0C10]/45 p-3 rounded-xl border border-white/5">
                  <span className="text-[9px] text-gray-550 block">KOZMİK MİNERAL KURALI</span>
                  <p className="text-[11px] font-bold text-gray-350 mt-1 leading-tight">{signData.mineralRule}</p>
                </div>
              </div>

            </div>

          </div>

          {/* GEMINI COSMIC DAILY DIET TIP */}
          <div className="bg-gradient-to-r from-violet-950/20 to-indigo-950/25 border border-violet-500/20 p-4 rounded-2xl space-y-2.5 relative">
            <div className="absolute right-4 top-4">
              <Sparkles className="w-4 h-4 text-violet-400 animate-bounce" />
            </div>
            
            <h4 className="text-[11px] font-black font-mono text-violet-300 uppercase tracking-widest flex items-center gap-1.5">
              🔮 Günlük İlahi Diyet Kehaneti (Gemini)
            </h4>

            {loading ? (
              <div className="flex items-center gap-2 p-1 font-mono text-[11px] text-violet-300 leading-none">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Yıldız tablonuz saniyeler içinde hizalanıyor...</span>
              </div>
            ) : (
              <p className="text-xs text-violet-200 leading-relaxed italic pr-4">
                "{cosmicReading || 'Burcunuza ait göksel okuma yapılıyor...'}"
              </p>
            )}
          </div>

          {/* PLANETARY DIET AND HYDRATION RULES */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* Diet Rules List */}
            <div className="bg-[#0A0C10]/25 border border-white/5 p-4 rounded-2xl space-y-3">
              <div className="flex items-center gap-2 border-b border-white/5 pb-2">
                <Compass className="w-4 h-4 text-violet-400" />
                <span className="text-xs font-extrabold text-white uppercase tracking-wider font-mono">Astral Beslenme Yasaları</span>
              </div>

              <ul className="space-y-2 select-none">
                {signData.dietRules.map((val, idx) => (
                  <li key={idx} className="text-xs text-gray-300 flex items-start gap-2 leading-relaxed">
                    <span className="text-violet-400 mt-0.5 font-mono text-[10px] shrink-0">✨</span>
                    <span>{val}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Wellness Advice */}
            <div className="bg-[#0A0C10]/25 border border-white/5 p-4 rounded-2xl space-y-3 h-full">
              <div className="flex items-center gap-2 border-b border-white/5 pb-2">
                <Moon className="w-4 h-4 text-violet-400" />
                <span className="text-xs font-extrabold text-white uppercase tracking-wider font-mono">Bütünsel Sağlık & Meditasyon</span>
              </div>
              
              <div className="space-y-2.5">
                <p className="text-xs text-gray-300 leading-relaxed">{signData.wellnessAdvice}</p>
                <div className="text-[10px] text-violet-400 font-mono italic p-2 bg-violet-500/5 rounded-xl border border-violet-500/10 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>Burcunuzun elementi {signData.element} ile barışık kalın.</span>
                </div>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* TABCONTENT: STAR MAP & COSMIC LOVE INTERACTIVE PANEL */}
      {activeTab === 'cosmic' && (
        <div className="space-y-6 animate-fade-in selection:bg-violet-500/30">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            
            {/* INTERACTIVE GLOWING REGISTRY STAR MAP VIEW */}
            <div className="md:col-span-5 bg-[#0A0C10]/80 border-2 border-violet-500/20 rounded-3xl p-4 flex flex-col items-center justify-center text-center space-y-2 relative h-[240px] shadow-[inset_0_4px_24px_rgba(139,92,246,0.15)] overflow-hidden">
              <div className="absolute top-2.5 left-3 text-[9px] text-violet-400 font-mono uppercase tracking-widest font-extrabold flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-ping"></span>
                GÖKSEL YILDIZ TABLOSU
              </div>

              {/* Space Dust Blobs */}
              <div className="absolute w-24 h-24 bg-indigo-500/10 rounded-full blur-2xl top-10 left-10 pointer-events-none" />
              <div className="absolute w-24 h-24 bg-violet-500/10 rounded-full blur-2xl bottom-10 right-10 pointer-events-none" />

              {/* Custom Constellation Canvas */}
              <div className={`w-full h-full max-h-[180px] flex items-center justify-center transition-all duration-1000 ${isAligning ? 'animate-spin scale-90 opacity-40' : ''}`}>
                <svg viewBox="0 0 100 100" className="w-[170px] h-[170px] text-violet-400 drop-shadow-[0_0_10px_rgba(139,92,246,0.4)]">
                  {/* Outer ring */}
                  <circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" strokeWidth="0.5" strokeDasharray="3 4" className="opacity-25" />
                  <circle cx="50" cy="50" r="30" fill="none" stroke="currentColor" strokeWidth="0.3" strokeDasharray="2 2" className="opacity-20" />
                  <circle cx="50" cy="50" r="15" fill="none" stroke="currentColor" strokeWidth="0.5" className="opacity-15" />
                  
                  {/* Coordinate Axes */}
                  <line x1="50" y1="5" x2="50" y2="95" stroke="currentColor" strokeWidth="0.25" strokeDasharray="1 1" className="opacity-20" />
                  <line x1="5" y1="50" x2="95" y2="50" stroke="currentColor" strokeWidth="0.25" strokeDasharray="1 1" className="opacity-20" />

                  {/* Constellation Connection Lines */}
                  {astroData.coords.map((pt, i) => {
                    if (i === 0) return null;
                    const prev = astroData.coords[i - 1];
                    return (
                      <line 
                        key={i} 
                        x1={prev.x} 
                        y1={prev.y} 
                        x2={pt.x} 
                        y2={pt.y} 
                        stroke="#A78BFA" 
                        strokeWidth="1.2" 
                        className="animate-pulse" 
                        style={{ animationDuration: '2.5s' }}
                      />
                    );
                  })}

                  {/* Celestial Constellation Stars */}
                  {astroData.coords.map((pt, i) => (
                    <g key={i} className="cursor-pointer group">
                      <circle 
                        cx={pt.x} 
                        cy={pt.y} 
                        r="3.5" 
                        fill="#FFFFFF" 
                        className="animate-ping opacity-60" 
                        style={{ animationDuration: `${1.5 + (i % 3)}s` }}
                      />
                      <circle 
                        cx={pt.x} 
                        cy={pt.y} 
                        r="2.5" 
                        fill="#8B5CF6" 
                        className="stroke-white stroke-[0.8]" 
                      />
                    </g>
                  ))}
                  
                  {/* Label */}
                  <text x="50" y="93" textAnchor="middle" fill="#A78BFA" fontSize="4.5" className="font-mono font-extrabold uppercase tracking-widest opacity-90 fill-violet-300">
                    {selectedSign} TAKIMYILDIZI
                  </text>
                </svg>
              </div>
            </div>

            {/* COSMIC LOVE & PLANET RETURN DURATION WISDOM PANEL */}
            <div className="md:col-span-7 space-y-4">
              
              {/* Planetary Return Details */}
              <div className="bg-[#0A0C10]/60 border border-white/5 p-4 rounded-2xl relative shadow-md">
                <span className="text-[9px] font-bold text-amber-400 uppercase font-mono tracking-wider block mb-1">🪐 Aktif Gezegen Hizalanması</span>
                <p className="text-xs text-white font-extrabold leading-snug">{astroData.planetAlign}</p>
                <p className="text-[11px] text-gray-405 mt-1 leading-relaxed">
                  Jüpiter kendi yörüngesini tamamlayıp burcunun hanesine ışık tutuyor. Kadere yön veren gezegen akışı başladı!
                </p>
              </div>

              {/* Dynamic Love Fortune Clichés */}
              <div className="bg-gradient-to-br from-[#1D122E] to-[#120D20] border-2 border-violet-500/20 p-4 rounded-3xl relative overflow-hidden shadow-lg">
                <div className="absolute top-0 right-0 w-16 h-16 bg-pink-500/10 blur-xl rounded-full"></div>
                <h4 className="text-[11px] font-black font-mono text-pink-400 uppercase tracking-widest flex items-center gap-1.5 mb-2.5">
                  💘 Jüpiter Döndü! Kozmik Aşk Fısıltısı
                </h4>
                
                {isAligning ? (
                  <div className="py-2.5 flex flex-col items-center justify-center gap-2">
                    <div className="w-5 h-5 border-2 border-pink-400 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-[10px] text-violet-300 font-mono animate-pulse">Gezegenler aşk haneniz için kaydırılıyor...</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm font-black text-pink-100 leading-relaxed font-sans">{astroData.loveAdvice}</p>
                    <div className="mt-3 pt-3 border-t border-white/5">
                      <span className="text-[9px] font-bold text-violet-400 font-mono uppercase tracking-wider block">🚨 Kozmik Astrolog Uyarısı</span>
                      <p className="text-xs text-gray-300 leading-relaxed mt-1 italic">
                        "{astroData.funnyPrediction}"
                      </p>
                    </div>
                  </div>
                )}
              </div>

            </div>

          </div>

          {/* SPIN PLANETARY INTERACTIVE BUTTON */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-[#0A0C10]/40 rounded-3xl border border-white/5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-violet-500/10 flex items-center justify-center animate-pulse">
                <RefreshCw className={`w-5 h-5 text-violet-400 ${isAligning ? 'animate-spin' : ''}`} />
              </div>
              <div>
                <h5 className="text-xs font-black text-white uppercase tracking-wider">Kozmik Sinerjiyi Ölçün</h5>
                <p className="text-[10px] text-gray-500 font-mono">Gezegen yörüngelerini elinizle yeniden hizalayın.</p>
              </div>
            </div>

            <button
              onClick={handleAlignPlanets}
              disabled={isAligning}
              className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-violet-600 via-indigo-600 to-violet-700 hover:from-violet-500 hover:to-indigo-500 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl transition-all shadow-[0_0_15px_rgba(139,92,246,0.3)] hover:scale-105 active:scale-95 disabled:opacity-55 cursor-pointer"
            >
              {isAligning ? 'Gezegenler Hizalanıyor...' : '🌌 Gezegenleri Hizala & Aşkı Çağır'}
            </button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes spinSlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin-slow {
          animation: spinSlow 30s linear infinite;
        }
      `}</style>
    </div>
  );
}
