<div align="center">

<img src="public/logo-192.png" alt="YemekGym" width="96" height="96" />

# YemekGym

**Yapay zekâ destekli beslenme ve antrenman asistanı**

Ne yediğini yaz, söyle ya da fotoğrafını çek; kalorisi, makroları ve mikro besinleri hesaplansın.
Antrenmanını planla, ilerlemeni izle, arkadaşlarınla yarış.

[![Web](https://img.shields.io/badge/Web-yemek--gym.vercel.app-10B981?style=for-the-badge&logo=vercel&logoColor=white)](https://yemek-gym.vercel.app)
[![Android](https://img.shields.io/badge/Android-APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/cimenciogluTaha/YemekGym/releases/tag/android-latest)
[![Testler](https://img.shields.io/github/actions/workflow/status/cimenciogluTaha/YemekGym/tests.yml?branch=main&style=for-the-badge&label=Testler)](https://github.com/cimenciogluTaha/YemekGym/actions/workflows/tests.yml)
[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-0F172A?style=for-the-badge)](LICENSE)

</div>

---

## Özellikler

### 🍽️ Beslenme
- **Doğal dille kayıt** — "2 yumurta, 30 g beyaz peynir, 1 kase mercimek çorbası" yaz ya da söyle; porsiyonlar grama çevrilir.
- **Fotoğrafla analiz** — Tabağın fotoğrafından yemekler ve porsiyonlar tahmin edilir.
- **Barkod** — Paketli ürünlerin değerleri ambalaj etiketinden (Open Food Facts) gelir.
- **Güvenilir besin tablosu** — 200'den fazla temel gıda ve Türk mutfağı tarifi, USDA FoodData Central verisiyle; internet yokken de çalışır.
- **Mikro besinler** — Lif, şeker, doymuş yağ, sodyum, potasyum, kalsiyum, demir, C ve D vitamini; DSÖ/EFSA önerileriyle karşılaştırma.
- **Akıllı dolap ve tarifler** — Elindeki malzemelerle tarif önerisi, alışveriş listesi, topluluk tarifleri.

### 💪 Antrenman
- Seviyene, hedefine ve ekipmanına göre haftalık program
- Bölgesel kas çalışmaları ve 3B etkileşimli vücut haritası
- Set/tekrar takibiyle canlı antrenman, güç rekorları (tahmini 1RM)

### 📈 Takip
- Günlük özet, su, adım, uyku, aralıklı oruç ve takviye takibi
- Kilo eğilimi ve hedefe ulaşma tarihi tahmini
- Haftalık rapor, rozetler, seri takibi
- Arkadaşlar, liderlik tablosu ve düellolar; anlık bildirimler

### 🎙️ Koç
- Sorularını yanıtlayan, son 7 gününü yorumlayan yapay zekâ koç
- Sesle kayıt (Türkçe konuşma tanıma)

---

## Gizlilik ve güvenlik

- Sağlık verilerin yalnızca senin hesabında tutulur; Firestore güvenlik kuralları başka hiç kimsenin (uygulama yöneticisi dahil) bu verileri okumasına izin vermez.
- Yapay zekâ anahtarları yalnızca sunucuda durur; istekler oturum doğrulaması ve kullanıcı başına kota ile korunur.
- Hesabını ve tüm verilerini uygulama içinden kalıcı olarak silebilirsin.
- [KVKK aydınlatma metni](https://yemek-gym.vercel.app/kvkk.html) · [Gizlilik politikası](https://yemek-gym.vercel.app/privacy.html)

Bir güvenlik açığı bulursan lütfen herkese açık bir issue açmak yerine depo sahibine GitHub üzerinden özel olarak bildir.

---

## Teknolojiler

| Katman | Kullanılan |
|---|---|
| Arayüz | React 19, TypeScript, Vite, Tailwind CSS, Motion |
| Mobil | Capacitor (Android), PWA |
| Veri ve kimlik | Firebase Authentication, Cloud Firestore, Cloud Messaging |
| Sunucu | Vercel sunucusuz fonksiyonlar |
| Yapay zekâ | Google Gemini, Groq (yedek sağlayıcı) |
| Besin verisi | USDA FoodData Central, Open Food Facts |

---

## Yerelde çalıştırma

Gereksinimler: Node.js 20+, bir Firebase projesi (Authentication + Firestore) ve en az bir yapay zekâ anahtarı (Gemini ya da Groq, ikisinin de ücretsiz katmanı var).

```bash
git clone https://github.com/cimenciogluTaha/YemekGym.git
cd YemekGym
npm install
cp .env.example .env   # değerleri kendi anahtarlarınla doldur
npm run dev            # http://localhost:3000
```

> `.env` dosyası Git'e eklenmez; anahtarlarını asla commit etme. Değişkenlerin açıklamaları `.env.example` içindedir.

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Üretim derlemesi |
| `npm run lint` | TypeScript tip kontrolü |
| `npm test` | Birim testleri |
| `npm run test:rules` | Firestore güvenlik kuralı testleri (Firebase emülatörü gerekir) |

---

## Lisans

[MIT](LICENSE) © Taha Çimencioğlu
