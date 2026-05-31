<div align="center">

# 🏋️‍♂️ Vitacore (YemekGym)

### Yapay Zeka Destekli Sağlıklı Yaşam & Fitness Asistanı

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev)
[![Firebase](https://img.shields.io/badge/Firebase-12-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebase.google.com)
[![Gemini AI](https://img.shields.io/badge/Gemini_AI-3.5_Flash-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](LICENSE)

**Vitacore**, kullanıcıların beslenme, egzersiz, uyku, su tüketimi ve genel sağlık durumlarını yapay zeka ile takip edip optimize etmelerini sağlayan kapsamlı bir **Progressive Web App (PWA)** platformudur.

[Özellikler](#-özellikler) •
[Kurulum](#-kurulum) •
[Teknolojiler](#%EF%B8%8F-teknoloji-yığını) •
[API Dokümantasyonu](#-api-endpointleri) •
[Proje Yapısı](#-proje-yapısı) •
[Lisans](#-lisans)

</div>

---

## ✨ Özellikler

### 🍽️ Beslenme & Tarif Yönetimi
- **AI Tarif Oluşturucu** — Elinizdeki malzemeleri yazın veya fotoğrafını çekin, Gemini AI size makro-dengeli sağlıklı tarifler üretsin
- **Fotoğrafla Yemek Analizi** — Tabağınızın fotoğrafını çekin, AI kalori ve makro besin değerlerini otomatik hesaplasın
- **Sesli/Yazılı Kalori Takibi** — "3 yumurta, 1 dilim peynir, 2 dilim ekmek yedim" gibi doğal dilde besinleri parse edip kalori hesaplama
- **Barkod Tarayıcı** — Kamera ile ürün barkodlarını okuyarak besin değerlerini otomatik ekleme
- **Akıllı Buzdolabı Planlayıcı** — Buzdolabınızdaki malzemelere göre haftalık yemek planı oluşturma
- **Topluluk Tarifleri** — Kullanıcıların paylaştığı sağlıklı tarifleri keşfetme
- **Imagen 4.0 ile Görsel Üretimi** — Oluşturulan tariflerin profesyonel stüdyo kalitesinde fotoğraflarını AI ile üretme

### 💪 Fitness & Egzersiz
- **Kişiselleştirilmiş Antrenman Planları** — Seviye, hedef ve ekipman durumuna göre AI destekli egzersiz programları
- **Bölgesel Kas Hedefleme** — Karın, bacak, göğüs, sırt ve omuz için özel antrenmanlar
- **Aktif Antrenman Seansı** — Zamanlayıcı ve set takibi ile canlı egzersiz modu
- **3D İnteraktif Vücut Haritası** — Kas gruplarını görselleştirme ve hedef bölge seçimi
- **İlerleme Grafikleri** — Recharts ile detaylı performans ve vücut ölçüm grafikleri

### 🧘 Sağlık & Wellness
- **Su Tüketim Takibi** — Animasyonlu dalga efektli su bardağı ile günlük su takibi
- **Uyku & Sirkadiyen Ritim Takibi** — Uyku kalitesi ve düzeni analizi
- **Nefes Egzersizleri** — Stres yönetimi için rehberli nefes seansları
- **Aralıklı Oruç (IF) Takibi** — Oruç pencerelerini zamanlayıcı ile takip etme
- **Regl Döngüsü Takibi** — Kadın sağlığı için döngü ve semptom takibi
- **Takviye Takibi** — Günlük vitamin ve takviye hatırlatıcı
- **Wellness Çarkı** — Genel sağlık durumunun 360° görselleştirmesi
- **Kozmik Burç & Wellness** — Eğlenceli burç bazlı sağlık önerileri

### 📊 Takip & Raporlama
- **Dashboard İstatistikleri** — Anlık BMI, TDEE ve makro özet paneli
- **Giriş Takvimi** — Günlük giriş takibi ve tutarlılık istatistikleri
- **Liderlik Tablosu** — Topluluk bazlı sıralama ve motivasyon
- **Rozet Sistemi** — Başarılar için ödül rozetleri
- **Detaylı PDF Rapor Üretici** — Haftalık/aylık sağlık raporları oluşturma
- **Alışveriş Listesi** — Tariflere göre otomatik market listesi çıkarma

### 🎙️ Gelişmiş Özellikler
- **Sesli Koç** — AI destekli sesli antrenman ve beslenme koçluğu
- **Premium Hub** — Özel içerik ve gelişmiş özellikler merkezi
- **PWA Desteği** — Telefona yüklenebilir, çevrimdışı çalışabilir uygulama
- **Çevrimdışı Mod** — API anahtarı olmadan da yerel fallback verilerle çalışabilme

---

## 🛠️ Teknoloji Yığını

| Katman | Teknoloji |
|--------|-----------|
| **Frontend** | React 19, TypeScript 5.8, Vite 6 |
| **Stil** | Tailwind CSS 4, Lucide React İkonları |
| **Animasyon** | Motion (Framer Motion) |
| **Grafikler** | Recharts |
| **Backend** | Express.js, Node.js, TSX |
| **Veritabanı** | Firebase Firestore |
| **Kimlik Doğrulama** | Firebase Authentication (Google Sign-In) |
| **Yapay Zeka** | Google Gemini 3.5 Flash, Imagen 4.0 |
| **PWA** | Service Worker, Web App Manifest |

---

## 🚀 Kurulum

### Gereksinimler
- **Node.js** ≥ 18.x
- **npm** ≥ 9.x
- Bir **Firebase** projesi (Authentication + Firestore aktif)
- *(İsteğe bağlı)* **Gemini API Key** — AI özellikleri için

### 1. Depoyu Klonlayın
```bash
git clone https://github.com/cimenciogluTaha/YemekGym.git
cd YemekGym
```

### 2. Bağımlılıkları Yükleyin
```bash
npm install
```

### 3. Ortam Değişkenlerini Ayarlayın
Proje kökünde `.env` dosyası oluşturun:
```env
# Gemini AI API anahtarı (ai.google.dev adresinden alınır)
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"

# Uygulamanın barındırıldığı URL
APP_URL="http://localhost:3000"
```
> **Not:** Gemini API key olmadan da uygulama çalışır — AI özellikleri yerel fallback verilerle otomatik olarak devreye girer.

### 4. Firebase Yapılandırması
`src/firebase.ts` dosyasındaki `firebaseConfig` objesini kendi Firebase projenizin bilgileriyle güncelleyin:
```typescript
const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};
```

### 5. Geliştirme Sunucusunu Başlatın
```bash
npm run dev
```
Uygulama `http://localhost:3000` adresinde çalışacaktır.

### 6. Production Build
```bash
npm run build
npm start
```

---

## 📡 API Endpointleri

Tüm API rotaları Express.js sunucusu üzerinden Gemini AI'a bağlanır. API anahtarı yoksa otomatik olarak yerel fallback verileri döner.

| Metot | Endpoint | Açıklama |
|-------|----------|----------|
| `POST` | `/api/gemini/generate-recipe` | Malzeme veya fotoğraftan sağlıklı tarif oluşturma |
| `POST` | `/api/gemini/generate-workout` | Kas bölgesine göre egzersiz programı üretme |
| `POST` | `/api/gemini/analyze-meal-photo` | Yemek fotoğrafından makro analizi yapma |
| `POST` | `/api/gemini/parse-food-text` | Doğal dildeki yemek metnini parse edip kalori hesaplama |
| `POST` | `/api/gemini/generate-fitness-plan` | Seviye ve hedefe göre antrenman planı oluşturma |
| `POST` | `/api/gemini/generate-recipe-image` | Imagen 4.0 ile tarif görseli üretme |

---

## 📁 Proje Yapısı

```
YemekGym/
├── public/
│   ├── manifest.json          # PWA manifest
│   ├── sw.js                  # Service Worker
│   ├── logo-192.png           # PWA ikonu (192x192)
│   ├── logo-512.png           # PWA ikonu (512x512)
│   └── logo-apple.png         # Apple Touch ikonu
├── src/
│   ├── components/
│   │   ├── ActiveWorkoutSession.tsx   # Canlı antrenman seansı
│   │   ├── Auth.tsx                   # Giriş/kayıt ekranı
│   │   ├── Badges.tsx                 # Rozet sistemi
│   │   ├── BarcodeScanner.tsx         # Barkod tarayıcı
│   │   ├── BreathingZone.tsx          # Nefes egzersizleri
│   │   ├── CommunityRecipes.tsx       # Topluluk tarifleri
│   │   ├── CosmicHoroscopeWellness.tsx # Burç & wellness
│   │   ├── DailySupplements.tsx       # Günlük takviyeler
│   │   ├── DashboardStats.tsx         # Dashboard istatistikleri
│   │   ├── FastingTracker.tsx         # Aralıklı oruç takibi
│   │   ├── FitnessTab.tsx             # Fitness sekmesi
│   │   ├── InteractiveBody3D.tsx      # 3D vücut haritası
│   │   ├── LeaderboardTab.tsx         # Liderlik tablosu
│   │   ├── LoginCalendar.tsx          # Giriş takvimi
│   │   ├── PeriodCycleTracker.tsx     # Regl döngüsü takibi
│   │   ├── PhotoAnalysisTab.tsx       # Fotoğraf analizi
│   │   ├── PremiumHub.tsx             # Premium özellikler
│   │   ├── ProfileTab.tsx             # Profil sayfası
│   │   ├── ProgressCharts.tsx         # İlerleme grafikleri
│   │   ├── ReportGenerator.tsx        # Rapor oluşturucu
│   │   ├── ShoppingListTab.tsx        # Alışveriş listesi
│   │   ├── SleepCircadianTracker.tsx  # Uyku & sirkadiyen ritim
│   │   ├── SleepRecovery.tsx          # Uyku & iyileşme
│   │   ├── SmartFridgePlanner.tsx     # Akıllı buzdolabı planlayıcı
│   │   ├── VoiceCoach.tsx             # Sesli koç
│   │   ├── WaveWaterTracker.tsx       # Su takibi (dalga animasyonu)
│   │   └── WellnessWheel.tsx          # Wellness çarkı
│   ├── App.tsx                # Ana uygulama bileşeni
│   ├── data.ts                # Statik veri ve sabitler
│   ├── firebase.ts            # Firebase yapılandırması
│   ├── index.css              # Global stiller
│   ├── main.tsx               # Uygulama giriş noktası
│   └── types.ts               # TypeScript tip tanımları
├── server.ts                  # Express.js backend & Gemini AI API
├── firestore.rules            # Firestore güvenlik kuralları
├── vite.config.ts             # Vite yapılandırması
├── tsconfig.json              # TypeScript yapılandırması
├── package.json               # Proje bağımlılıkları ve scriptler
├── .env.example               # Ortam değişkenleri şablonu
└── .gitignore                 # Git'in yoksayacağı dosyalar
```

---

## 🔒 Güvenlik

### Firebase API Key Hakkında
Projedeki `firebaseConfig` içindeki `apiKey`, istemci tarafı (client-side) bir anahtardır ve uygulamanın Firebase servislerine bağlanabilmesi için gereklidir. Bu anahtarın GitHub'da görünmesi Firebase mimarisinde **normaldir ve bir güvenlik açığı değildir**.

### Firestore Güvenlik Kuralları
Gerçek veri güvenliği, Firestore Security Rules ile sağlanmaktadır:
- ✅ Varsayılan olarak tüm erişim **reddedilir** (deny-by-default)
- ✅ Kullanıcılar yalnızca **kendi verilerine** okuma/yazma yapabilir
- ✅ Veri şeması doğrulama (validation) kuralları aktiftir
- ✅ Document ID formatı kontrol edilmektedir

### Hassas Bilgiler
- `GEMINI_API_KEY` — **asla** commit etmeyin, `.env` dosyasında tutun
- `.env` dosyası `.gitignore` ile korunmaktadır

---

## 📜 Scriptler

| Script | Açıklama |
|--------|----------|
| `npm run dev` | Geliştirme sunucusunu başlatır (TSX + Vite HMR) |
| `npm run build` | Production build oluşturur (Vite + esbuild) |
| `npm start` | Production sunucusunu başlatır |
| `npm run preview` | Build önizlemesi |
| `npm run lint` | TypeScript tip kontrolü |
| `npm run clean` | Build dosyalarını temizler |

---

## 🤝 Katkıda Bulunma

1. Bu depoyu **fork** edin
2. Yeni bir **feature branch** oluşturun (`git checkout -b feature/yeni-ozellik`)
3. Değişikliklerinizi **commit** edin (`git commit -m 'feat: yeni özellik eklendi'`)
4. Branch'inizi **push** edin (`git push origin feature/yeni-ozellik`)
5. Bir **Pull Request** açın

---

## 📝 Lisans

Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır.

---

<div align="center">

**Taha Çimencioğlu** tarafından ❤️ ile geliştirilmiştir.

[![GitHub](https://img.shields.io/badge/GitHub-cimenciogluTaha-181717?style=for-the-badge&logo=github)](https://github.com/cimenciogluTaha)

</div>
