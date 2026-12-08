// Ödeme yuvası — ŞU AN KAPALI. Play Store yayınından önce burası doldurulacak.
//
// Önerilen yol (Android): Google Play Billing + RevenueCat (aylık 2.500 $ gelire kadar ücretsiz).
//  1. Play Console'da abonelik ürünlerini oluştur (ör. yemekgym_premium_monthly, yemekgym_premium_yearly).
//  2. RevenueCat Capacitor eklentisini kur; PLANS'taki productId'leri eşle.
//  3. purchase() içinde satın almayı başlat; RevenueCat webhook'u /api/gemini/billing-webhook ucuna gelir
//     (lib/billing/revenuecat.ts hazır, REVENUECAT_WEBHOOK_SECRET tanımlanınca açılır) ve
//     o fonksiyon entitlements/{uid} belgesine { plan: 'premium', startedAt, days } yazsın
//     (istemci 'premium' yazamaz; Firestore kuralı engeller — yalnızca Admin SDK/konsol yazar).
//  4. BILLING_ENABLED'ı true yap.
// Web için: Türkiye'de iyzico/PayTR (şirket/şahıs işletmesi ve mesafeli satış sözleşmesi gerekir).

export const BILLING_ENABLED = false;

export interface Plan {
  id: 'monthly' | 'yearly';
  productId: string;
  title: string;
  /** Gösterim fiyatı; gerçek fiyat mağazadan okunacak */
  priceLabel: string;
  note?: string;
}

export const PLANS: Plan[] = [
  { id: 'monthly', productId: 'yemekgym_premium_monthly', title: 'Aylık', priceLabel: 'Yakında' },
  { id: 'yearly', productId: 'yemekgym_premium_yearly', title: 'Yıllık', priceLabel: 'Yakında', note: '2 ay bedava' },
];

export async function purchase(_plan: Plan): Promise<void> {
  throw new Error('Satın alma yakında açılacak. Şimdilik 14 günlük ücretsiz denemeyi kullanabilirsin.');
}

export async function restorePurchases(): Promise<void> {
  throw new Error('Satın alma yakında açılacak.');
}
