import React, { useState, useEffect } from 'react';
import { Scan, Camera, Plus, Check, Search, Ban } from 'lucide-react';
import type { Micros } from '../utils/micros';
import { microsFromOFF, scaleMicros } from '../utils/micros';
import { Html5Qrcode } from 'html5-qrcode';

interface ScannedProduct {
  barcode: string;
  brand: string;
  name: string;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  per100?: Per100;
  grams?: number;
}

interface Per100 { calories: number; protein: number; carbs: number; fat: number; micros?: Micros }

/** Açık ve ücretsiz Open Food Facts veritabanından ürün arar (barkod başına). */
async function lookupOpenFoodFacts(barcode: string): Promise<{ brand: string; name: string; per100: Per100; servingGrams: number | null } | null> {
  const res = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,product_name_tr,brands,nutriments,serving_quantity,quantity`,
    { signal: AbortSignal.timeout(10_000) }
  );
  if (!res.ok) return null;
  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;
  const p = data.product;
  const n = p.nutriments || {};
  const kcal = Number(n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : NaN));
  if (!Number.isFinite(kcal)) return null; // besin değeri girilmemiş ürün
  return {
    brand: String(p.brands || '').split(',')[0].trim() || 'Marka belirtilmemiş',
    name: p.product_name_tr || p.product_name || 'Adı belirtilmemiş ürün',
    per100: {
      calories: kcal,
      protein: Number(n.proteins_100g) || 0,
      carbs: Number(n.carbohydrates_100g) || 0,
      fat: Number(n.fat_100g) || 0,
      micros: microsFromOFF(n),
    },
    servingGrams: Number(p.serving_quantity) > 0 ? Number(p.serving_quantity) : null,
  };
}

const scale = (per100: Per100, grams: number) => ({
  calories: Math.round((per100.calories * grams) / 100),
  protein: Math.round((per100.protein * grams) / 10) / 10,
  carbs: Math.round((per100.carbs * grams) / 10) / 10,
  fat: Math.round((per100.fat * grams) / 10) / 10,
});


interface BarcodeScannerProps {
  onAddFoodFromBarcode: (food: { name: string; calories: number; protein: number; carbs: number; fat: number; micros?: Micros }) => void;
}

export default function BarcodeScanner({ onAddFoodFromBarcode }: BarcodeScannerProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [productResult, setProductResult] = useState<ScannedProduct | null>(null);
  
  const [flashOn, setFlashOn] = useState(false);
  const [scannedAndSaved, setScannedAndSaved] = useState(false);
  const [searching, setSearching] = useState(false);
  const [lookupError, setLookupError] = useState('');
  
  const [html5QrCode, setHtml5QrCode] = useState<Html5Qrcode | null>(null);

  useEffect(() => {
    // Cleanup on unmount
    return () => {
      if (html5QrCode && html5QrCode.isScanning) {
        html5QrCode.stop().catch(console.error);
      }
    };
  }, [html5QrCode]);

  const startCamera = async () => {
    try {
      setCameraActive(true);
      setScannedAndSaved(false);
      
      const qrCode = new Html5Qrcode("reader");
      setHtml5QrCode(qrCode);
      
      await qrCode.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 250, height: 150 }
        },
        (decodedText) => {
          // Success callback
          searchProduct(decodedText);
          stopCamera(qrCode);
        },
        (errorMessage) => {
          // parse error, ignore
        }
      );
    } catch (e) {
      setLookupError("Kameraya erişilemedi. Kamera iznini kontrol edin ya da barkodu elle yazın.");
      setCameraActive(false);
    }
  };

  const stopCamera = async (instance = html5QrCode) => {
    if (instance && instance.isScanning) {
      try {
        await instance.stop();
        instance.clear();
      } catch (err) {
        console.error(err);
      }
    }
    setCameraActive(false);
  };

  const playSuccessBeep = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, ctx.currentTime);

      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch (e) {
      console.warn(e);
    }
  };

  const triggerFlash = () => {
    setFlashOn(true);
    setTimeout(() => setFlashOn(false), 250);
  };

  const searchProduct = async (barcode: string) => {
    const rawBarcode = barcode.trim();
    if (!/^\d{8,14}$/.test(rawBarcode)) {
      setLookupError('Lütfen 8-14 haneli geçerli bir barkod numarası girin.');
      return;
    }

    setBarcodeInput(rawBarcode);
    playSuccessBeep();
    triggerFlash();
    setScannedAndSaved(false);
    setLookupError('');
    setProductResult(null);
    setSearching(true);
    try {
      const found = await lookupOpenFoodFacts(rawBarcode);
      if (!found) {
        setLookupError('Bu barkod veritabanında bulunamadı ya da besin değerleri girilmemiş. Ürünü sesle/yazıyla ekleyebilirsiniz.');
        return;
      }
      const grams = found.servingGrams ?? 100;
      setProductResult({
        barcode: rawBarcode,
        brand: found.brand,
        name: found.name,
        serving: `${grams} g`,
        per100: found.per100,
        grams,
        ...scale(found.per100, grams),
      });
    } catch {
      setLookupError('Ürün veritabanına ulaşılamadı. İnternet bağlantınızı kontrol edin.');
    } finally {
      setSearching(false);
    }
  };

  const changeGrams = (grams: number) => {
    setProductResult((p) => (p && p.per100 ? { ...p, grams, serving: `${grams} g`, ...scale(p.per100, grams) } : p));
    setScannedAndSaved(false);
  };

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    searchProduct(barcodeInput);
  };

  const handleAddToDiary = () => {
    if (!productResult) return;
    
    onAddFoodFromBarcode({
      name: `[Barkod] ${productResult.brand} ${productResult.name} (${productResult.serving})`,
      calories: productResult.calories,
      protein: productResult.protein,
      carbs: productResult.carbs,
      fat: productResult.fat,
      micros: scaleMicros(productResult.per100?.micros, productResult.grams ?? 100),
    });
    setScannedAndSaved(true);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
      
      {/* CAMERA VIEWER & SCANNER HUD */}
      <div className="lg:col-span-7 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl flex flex-col items-center justify-between min-h-[380px]">
        <div className="absolute right-0 top-0 w-32 h-32 bg-violet-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="flex items-center justify-between w-full border-b border-white/5 pb-4 mb-4">
          <div className="flex items-center gap-2">
            <Scan className="w-5 h-5 text-violet-400" />
            <div>
              <h3 className="font-extrabold text-white text-sm uppercase tracking-wider">Gerçek Zamanlı Barkod Tarayıcı</h3>
              <p className="text-[10px] text-gray-400">Canlı Kamera Ürün Tanıma</p>
            </div>
          </div>

          <button
            onClick={() => cameraActive ? stopCamera() : startCamera()}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              cameraActive 
                ? 'bg-rose-500 hover:bg-rose-450 text-white shadow-lg' 
                : 'bg-violet-500 hover:bg-violet-400 text-black shadow-lg shadow-violet-950/20'
            }`}
          >
            {cameraActive ? (
              <><Ban className="w-3.5 h-3.5" /> Kamerayı Kapat</>
            ) : (
              <><Camera className="w-3.5 h-3.5" /> Kamerayı Aç</>
            )}
          </button>
        </div>

        {/* Camera Feed Container */}
        <div className="relative w-full min-h-[250px] bg-[#0A0C10] rounded-2xl border border-white/5 flex items-center justify-center overflow-hidden">
          {/* HTML5 QR Code Container */}
          <div id="reader" className="w-full h-full" style={{ display: cameraActive ? 'block' : 'none' }}></div>

          {!cameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 space-y-2 z-10 bg-[#0A0C10]">
              <Camera className="w-8 h-8 text-gray-600 animate-pulse" />
              <span className="text-xs text-gray-450 mt-1">Gıda barkodlarını anında tanımlamak için kameranızı başlatın.</span>
              <span className="text-[10px] text-gray-500">Alternatif olarak aşağıdaki numaraları manuel de girebilirsiniz.</span>
            </div>
          )}

          {flashOn && <div className="absolute inset-0 z-30 bg-white opacity-95 transition-all duration-150" />}
        </div>

        {/* MANUAL BARCODE INPUT FORM */}
        <form onSubmit={handleManualSearch} className="flex gap-2 w-full mt-4">
          <input
            type="text"
            pattern="\d*"
            maxLength={13}
            placeholder="Eksik Barkod Kodu Yazın... (13 Hane)"
            value={barcodeInput}
            onChange={e => setBarcodeInput(e.target.value.replace(/\D/g, ''))}
            className="flex-1 bg-[#0F1117] border border-white/10 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-violet-500 tracking-wide font-mono text-center"
          />
          <button
            type="submit"
            className="px-4 bg-[#1A1E29] hover:bg-[#202735] text-violet-400 border border-violet-500/20 text-xs font-bold rounded-xl transition-all flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" /> Sorgula
          </button>
        </form>
      </div>

      {/* DETAILED RESULTS SCREEN RIGHT PANEL */}
      <div className="lg:col-span-5 bg-[#121620] border border-white/5 rounded-3xl p-6 flex flex-col justify-between min-h-[380px] relative overflow-hidden shadow-xl">
        <div className="absolute right-0 top-0 w-32 h-32 bg-violet-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="border-b border-white/5 pb-4 mb-4">
          <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-1.5">
            <Scan className="w-5 h-5 text-violet-400" /> Besin Analiz Tablosu
          </h3>
          <p className="text-[10px] text-gray-400">Veriler: Open Food Facts (açık ürün veritabanı)</p>
        </div>

        {searching ? (
          <div className="flex flex-col items-center justify-center text-center p-6 space-y-3 py-10 my-auto">
            <Search className="w-8 h-8 text-violet-400 animate-pulse" />
            <p className="text-xs text-gray-400">Ürün aranıyor…</p>
          </div>
        ) : lookupError && !productResult ? (
          <div className="flex flex-col items-center justify-center text-center p-6 space-y-3 py-10 my-auto">
            <Ban className="w-8 h-8 text-rose-400" />
            <p className="text-xs text-gray-300 max-w-[260px] leading-relaxed">{lookupError}</p>
          </div>
        ) : productResult ? (
          <div className="space-y-4 my-auto">
            <div>
              <span className="text-[10px] bg-violet-500/10 text-violet-400 px-2.5 py-1 rounded-full font-mono font-bold uppercase tracking-wider">
                {productResult.brand} Markası
              </span>
              <h4 className="text-base font-black text-white mt-1.5 leading-normal">{productResult.name}</h4>
              <span className="text-[10px] text-gray-500 font-mono mt-0.5 block">Gramaj: {productResult.serving} | Barkod: {productResult.barcode}</span>
            </div>

            {productResult.per100 && (
              <label className="flex items-center justify-between gap-3 text-xs text-gray-400">
                Miktar (gram)
                <input
                  type="number"
                  min={1}
                  max={2000}
                  value={productResult.grams ?? 100}
                  onChange={(e) => changeGrams(Math.max(1, Math.min(2000, Number(e.target.value) || 0)))}
                  className="w-24 bg-[#0F1117] border border-white/10 rounded-lg px-2 py-1.5 text-white text-right font-mono focus:outline-none focus:border-violet-500"
                />
              </label>
            )}

            <div className="bg-[#0A0C10]/45 p-4 rounded-xl border border-white/5 flex items-center justify-between font-mono">
              <span className="text-xs text-gray-400 font-sans">Enerji Değeri:</span>
              <span className="text-base font-black text-violet-400">{productResult.calories} kcal</span>
            </div>

            <div className="space-y-2.5">
              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-gray-400 font-bold">Protein</span>
                  <span className="text-emerald-400 font-bold tracking-wider">{productResult.protein}g</span>
                </div>
                <div className="w-full bg-[#0F1117] h-2.5 rounded-full overflow-hidden border border-white/5">
                  <div className="bg-gradient-to-r from-emerald-500 to-teal-500 h-full rounded-full" style={{ width: `${Math.min((productResult.protein / 30) * 100, 100)}%` }} />
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-gray-400 font-bold">Karbonhidrat</span>
                  <span className="text-indigo-400 font-bold tracking-wider">{productResult.carbs}g</span>
                </div>
                <div className="w-full bg-[#0F1117] h-2.5 rounded-full overflow-hidden border border-white/5">
                  <div className="bg-gradient-to-r from-indigo-500 to-blue-500 h-full rounded-full" style={{ width: `${Math.min((productResult.carbs / 50) * 100, 100)}%` }} />
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-gray-400 font-bold">Sağlıklı Yağ</span>
                  <span className="text-rose-400 font-bold tracking-wider">{productResult.fat}g</span>
                </div>
                <div className="w-full bg-[#0F1117] h-2.5 rounded-full overflow-hidden border border-white/5">
                  <div className="bg-gradient-to-r from-rose-500 to-pink-500 h-full rounded-full" style={{ width: `${Math.min((productResult.fat / 25) * 100, 100)}%` }} />
                </div>
              </div>
            </div>

            {scannedAndSaved ? (
              <div className="flex items-center justify-center gap-1.5 text-xs text-violet-300 font-black bg-violet-500/10 py-3 rounded-xl border border-violet-500/20 animate-pulse">
                <Check className="w-4 h-4" /> Günlüğünüze Kaydedildi!
              </div>
            ) : (
              <button
                onClick={handleAddToDiary}
                className="w-full py-3 bg-violet-500 hover:bg-violet-400 text-black font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all flex items-center justify-center gap-1.5 mt-2"
              >
                <Plus className="w-4 h-4" /> Ürünü Seçili Günlüğe Ekle
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center p-6 space-y-3 py-10 my-auto">
            <div className="p-4 rounded-full bg-[#1A1E29] border border-white/5">
              <Scan className="w-8 h-8 text-gray-500" />
            </div>
            <h4 className="font-bold text-white text-sm">Ürün Okutulmadı</h4>
            <p className="text-xs text-gray-450 max-w-[240px] leading-relaxed">
              Kamerayı açarak gıda barkoduna tutun ya da manuel sorgu alanından veri sorgulayıp besin değerlerini kontrol edin.
            </p>
          </div>
        )}
      </div>
      
      {/* Required for html5-qrcode styles override */}
      <style>{`
        #reader { width: 100%; border: none !important; }
        #reader video { border-radius: 1rem; object-fit: cover; }
        #reader__dashboard_section_csr span, #reader__dashboard_section_swaplink { display: none; }
      `}</style>
    </div>
  );
}
