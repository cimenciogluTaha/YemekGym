import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useBackCloseWhileMounted } from '../utils/backButton';
import { ScanBarcode, X, Loader2, Search } from 'lucide-react';
import { scaleMicros, type Micros } from '../utils/micros';
import { canScanBarcode, lookupBarcode, scanBarcode, type LabelProduct } from '../utils/barcode';

export interface BarcodeFood {
  name: string; calories: number; protein: number; carbs: number; fat: number; grams: number; micros?: Micros;
}

/** Paketli ürün: barkodu okut/yaz → Open Food Facts'teki ambalaj değerleri → gram gir → ekle */
export default function BarcodeAdd({ onAdd, onClose }: { onAdd: (f: BarcodeFood) => void; onClose: () => void }) {
  useBackCloseWhileMounted(onClose);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [product, setProduct] = useState<LabelProduct | null>(null);
  const [grams, setGrams] = useState(100);
  const [manual, setManual] = useState(false);

  const startManual = (name = '') => {
    setManual(true);
    setProduct({ code: code.replace(/\D/g, ''), name, kcal: 0, p: 0, c: 0, f: 0, perMl: false });
    setGrams(100);
  };
  const setVal = (k: 'kcal' | 'p' | 'c' | 'f', v: string) =>
    setProduct(pr => pr && { ...pr, [k]: Math.max(0, Math.min(k === 'kcal' ? 900 : 100, Number(v.replace(',', '.')) || 0)) });

  const find = async (c: string) => {
    setBusy(true); setError(''); setProduct(null); setManual(false);
    try {
      const p = await lookupBarcode(c);
      setProduct(p);
      setGrams(p.servingGrams || 100);
    } catch (e: any) {
      setError(e?.message || 'Ürün bulunamadı.');
      if (e?.productName !== undefined || /veritaban\w* yok/.test(e?.message || '')) startManual(e?.productName || '');
    } finally {
      setBusy(false);
    }
  };

  const scan = async () => {
    setError('');
    try {
      const c = await scanBarcode();
      if (c) { setCode(c); await find(c); }
    } catch (e: any) {
      if (!/cancel/i.test(e?.message || '')) setError(e?.message || 'Tarama başarısız.');
    }
  };

  const k = grams / 100;
  const unit = product?.perMl ? 'ml' : 'g';
  // Kayan sayfa kabının dışına (body) çizilir; yoksa alt menünün arkasında kalır
  return createPortal(
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 p-4 pb-28" onClick={onClose}>
      <div className="w-full max-w-sm bg-[#15181F] border border-white/10 rounded-3xl p-5 space-y-3" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2"><ScanBarcode className="w-5 h-5 text-emerald-400" /> Barkodla ekle</h3>
          <button onClick={onClose} aria-label="Kapat" className="p-1.5 text-gray-400 hover:text-white rounded-lg"><X className="w-4 h-4" /></button>
        </div>

        {canScanBarcode() && (
          <button onClick={scan} disabled={busy} className="w-full py-3 rounded-2xl bg-emerald-500 text-black text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60">
            <ScanBarcode className="w-4 h-4" /> Kamerayla okut
          </button>
        )}
        <div className="flex gap-2">
          <input
            value={code}
            onChange={e => setCode(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && code && find(code)}
            inputMode="numeric"
            placeholder="ya da barkod numarasını yaz"
            aria-label="Barkod numarası"
            className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[#0E1116] border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-400/50"
          />
          <button onClick={() => find(code)} disabled={!code || busy} aria-label="Ürünü bul" className="px-3 rounded-xl bg-white/5 text-gray-200 disabled:opacity-50">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          </button>
        </div>

        {error && <p className="text-xs text-amber-300">{error}</p>}
        {!product && !busy && (
          <button onClick={() => startManual()} className="text-[11px] text-gray-400 underline underline-offset-2">Barkod yok mu? Değerleri ambalajdan elle gir</button>
        )}

        {product && manual && (
          <div className="space-y-2 bg-[#0E1116] border border-white/5 rounded-2xl p-3">
            <input
              value={product.name}
              onChange={e => setProduct(pr => pr && { ...pr, name: e.target.value.slice(0, 80) })}
              placeholder="Ürün adı"
              aria-label="Ürün adı"
              className="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/10 text-sm text-white"
            />
            <p className="text-[10px] text-gray-500">Ambalajdaki besin tablosu, 100 g başına:</p>
            <div className="grid grid-cols-4 gap-1.5">
              {([['kcal', 'kcal'], ['p', 'Protein'], ['c', 'Karb.'], ['f', 'Yağ']] as const).map(([k, label]) => (
                <label key={k} className="text-[9px] text-gray-400 flex flex-col gap-0.5">
                  {label}
                  <input
                    type="number" inputMode="decimal" defaultValue="" placeholder="0"
                    onChange={e => setVal(k, e.target.value)}
                    aria-label={`${label} (100 g)`}
                    className="w-full px-1.5 py-1.5 rounded-lg bg-black/30 border border-white/10 text-xs text-white text-right"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {product && (
          <div className="space-y-3 bg-[#0E1116] border border-white/5 rounded-2xl p-3">
            {!manual && <div>
              <p className="text-sm font-bold text-white leading-tight">{product.name}</p>
              {product.brand && <p className="text-[11px] text-gray-500">{product.brand}</p>}
              <p className="text-[10px] text-gray-500 mt-1">100 {unit}: {product.kcal} kcal • P {product.p} • K {product.c} • Y {product.f}</p>
            </div>}
            <label className="flex items-center justify-between gap-3 text-xs text-gray-300">
              Ne kadar yedin / içtin?
              <span className="flex items-center gap-1">
                <input
                  type="number" inputMode="numeric" value={grams}
                  onChange={e => setGrams(Math.max(0, Math.min(5000, Number(e.target.value) || 0)))}
                  aria-label={`Miktar (${unit})`}
                  className="w-20 px-2 py-1.5 rounded-lg bg-black/30 border border-white/10 text-right text-white"
                /> {unit}
              </span>
            </label>
            <p className="text-sm font-bold text-emerald-400">
              {Math.round(product.kcal * k)} kcal <span className="text-[11px] text-gray-400 font-mono">• P {Math.round(product.p * k)}g • K {Math.round(product.c * k)}g • Y {Math.round(product.f * k)}g</span>
            </p>
            <button
              disabled={grams <= 0 || !product.name.trim() || product.kcal <= 0}
              onClick={() => onAdd({
                name: `${product.name}${product.brand ? ` (${product.brand})` : ''} (≈${grams} ${unit})`.slice(0, 120),
                calories: Math.round(product.kcal * k), protein: Math.round(product.p * k),
                carbs: Math.round(product.c * k), fat: Math.round(product.f * k), grams,
                micros: scaleMicros(product.m, grams),
              })}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-black text-sm font-bold disabled:opacity-50"
            >
              Günlüğe ekle
            </button>
            <p className="text-[9px] text-gray-500">{manual ? 'Kaynak: senin girdiğin ambalaj değerleri.' : 'Kaynak: Open Food Facts (ambalaj etiketi). Değerleri ambalajla karşılaştırabilirsin.'}</p>
          </div>
        )}
      </div>
    </div>
  , document.body);
}
