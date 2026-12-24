// Barkod: telefonda Google ML Kit tarayıcısı (cihaz içinde, ücretsiz), değerler Open Food Facts'ten
// (açık veritabanı, ODbL lisansı; değerler ürün ambalajındaki besin tablosundan girilir).
import { Capacitor } from '@capacitor/core';
import { microsFromOFF, type Micros } from './micros';
import { parseQuantity } from './pantry';
import { BarcodeScanner, BarcodeFormat } from '@capacitor-mlkit/barcode-scanning';

export interface LabelProduct {
  code: string;
  name: string;
  brand?: string;
  /** 100 g (ya da 100 ml) başına */
  kcal: number; p: number; c: number; f: number;
  /** Mikro besinler, 100 g başına (ambalajda yazanlar) */
  m?: Micros;
  servingGrams?: number;
  /** Paketin tamamı (g/ml), ambalajdaki miktardan; bilinmiyorsa yok */
  packageGrams?: number;
  perMl: boolean;
}

export const canScanBarcode = () => Capacitor.isNativePlatform();

/** Kamerayla barkod okur; iptal edilirse null. */
export async function scanBarcode(): Promise<string | null> {
  const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
  if (!available) {
    await BarcodeScanner.installGoogleBarcodeScannerModule();
    throw new Error('Barkod tarayıcı telefona kuruluyor. Birkaç saniye sonra tekrar dene.');
  }
  const { barcodes } = await BarcodeScanner.scan({
    formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE],
  }).catch((e: any) => {
    // Vazgeçme iletisi aynen geçer (ekranlar hata saymaz); diğerleri telefonun İngilizce iletisidir
    if (/cancel/i.test(e?.message || '')) throw e;
    throw new Error('Barkod okunamadı. Tekrar dene ya da numarayı elle yaz.');
  });
  return barcodes[0]?.rawValue || null;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : NaN);

/** Open Food Facts'ten ürün; bulunamazsa ya da besin tablosu eksikse açıklayıcı hata atar. */
export async function lookupBarcode(code: string): Promise<LabelProduct> {
  const clean = code.replace(/\D/g, '');
  if (clean.length < 8 || clean.length > 14) throw new Error('Barkod 8–14 haneli olmalı.');
  const url = `https://world.openfoodfacts.org/api/v2/product/${clean}.json?fields=product_name,product_name_tr,brands,nutriments,serving_quantity,quantity`;
  let data: any;
  try {
    const r = await fetch(url);
    data = await r.json();
  } catch {
    throw new Error('Ürün veritabanına ulaşılamadı. İnternet bağlantını kontrol et.');
  }
  if (data?.status !== 1 || !data.product) throw new Error('Bu barkod veritabanında yok. Değerleri ambalajdan elle girebilirsin.');
  const p = data.product;
  const n = p.nutriments || {};
  let kcal = num(n['energy-kcal_100g']);
  if (!Number.isFinite(kcal) && Number.isFinite(num(n['energy_100g']))) kcal = num(n['energy_100g']) / 4.184; // kJ → kcal
  const prot = num(n.proteins_100g), carb = num(n.carbohydrates_100g), fat = num(n.fat_100g);
  if (![kcal, prot, carb, fat].every(Number.isFinite)) {
    const err: any = new Error('Ürün bulundu ama besin tablosu eksik. Ambalajdaki 100 g değerlerini aşağıya gir.');
    err.productName = String(p.product_name_tr || p.product_name || '').trim();
    throw err;
  }
  const serving = num(p.serving_quantity);
  return {
    code: clean,
    name: String(p.product_name_tr || p.product_name || 'Ürün').trim(),
    brand: p.brands ? String(p.brands).split(',')[0].trim() : undefined,
    m: microsFromOFF(n),
    kcal: Math.round(kcal), p: Math.round(prot * 10) / 10, c: Math.round(carb * 10) / 10, f: Math.round(fat * 10) / 10,
    servingGrams: Number.isFinite(serving) && serving > 0 && serving < 2000 ? serving : undefined,
    packageGrams: parseQuantity(p.quantity) || undefined,
    perMl: /ml|l\b/i.test(String(p.quantity || '')) && !/g\b/i.test(String(p.quantity || '')),
  };
}
