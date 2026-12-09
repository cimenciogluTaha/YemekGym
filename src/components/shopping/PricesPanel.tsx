import { useMemo, useRef, useState } from 'react';
import { Receipt, Camera, Store, Beef, Wallet, Plus, Info, Check, X, TrendingDown } from 'lucide-react';
import toast from 'react-hot-toast';
import { callAI } from '../../utils/aiClient';
import { downscale } from '../../utils/image';
import {
  PRICES_KEY, addPrices, compareStores, matchKey, normalizeStore, proteinPerTL, readJSON, shelfLifeDays, simplifyName, writeJSON,
  type ListFood, type PantryItem, type PriceEntry, type ShoppingItem,
} from '../../utils/pantry';
import { card, btn, field, tl } from './ui';
import CommunityPricesCard from './CommunityPricesCard';
import TurkeyOnly from '../TurkeyOnly';
import { shareEntries } from '../../utils/communityPrices';
import { LOCALE } from '../../i18n';

const DAY = 86_400_000;

interface ReceiptItem { name: string; key: string; grams: number; price: number; food: boolean; p100?: number; kcal100?: number; keep: boolean }
interface ScannedReceipt { store: string; date: string; total: number; items: ReceiptItem[] }
interface BudgetItem { name: string; price: number; store: string; estimated: boolean }
interface BudgetResult { items: BudgetItem[]; total: number; budget: number; days: number; calories: number; protein: number; notes: string }

/** Premium: kendi fişlerinden fiyat geçmişi, market karşılaştırma, TL başına protein ve bütçe listesi */
export default function PricesPanel({ items, analysis, pantry, setPantry, onAddToList }: {
  items: ShoppingItem[];
  analysis: ListFood[];
  pantry: PantryItem[];
  setPantry: (p: PantryItem[]) => void;
  onAddToList: (names: string[], group: string) => number;
}) {
  const [log, setLog] = useState<PriceEntry[]>(() => readJSON<PriceEntry[]>(PRICES_KEY, []));
  const [scanning, setScanning] = useState(false);
  const [receipt, setReceipt] = useState<ScannedReceipt | null>(null);
  const [budget, setBudget] = useState('1500');
  const [budgetDays, setBudgetDays] = useState(7);
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [budgetResult, setBudgetResult] = useState<BudgetResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Listedeki ürünlerin katalog anahtarı (analiz yapıldıysa) eşleştirmeyi güçlendirir
  const listForCompare = useMemo(() => items.filter((i) => !i.completed).map((i) => {
    const s = simplifyName(i.name);
    const f = analysis.find((a) => simplifyName(a.name).includes(s) || s.includes(simplifyName(a.name)));
    return { name: i.name, key: f?.key };
  }), [items, analysis]);
  const comparison = useMemo(() => compareStores(log, listForCompare), [log, listForCompare]);
  const protein = useMemo(() => proteinPerTL(log, 8), [log]);
  const storeCount = new Set(log.map((e) => e.store)).size;

  const onFile = async (file?: File) => {
    if (!file) return;
    setScanning(true);
    try {
      const image = await downscale(file, 1600);
      const data = await callAI<any>('scan-receipt', { image });
      const r = data.receipt;
      if (!r?.items?.length) {
        toast.error(data.error || 'Fişte ürün okunamadı. Daha net, düz bir fotoğraf dene.');
        return;
      }
      setReceipt({ store: normalizeStore(r.store), date: r.date, total: r.total, items: r.items.map((i: any) => ({ ...i, keep: !!i.food })) });
    } catch (err: any) {
      toast.error(err?.message || 'Fiş okunamadı.');
    } finally {
      setScanning(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const saveReceipt = () => {
    if (!receipt) return;
    const store = normalizeStore(receipt.store);
    const parsed = Date.parse(receipt.date);
    const date = Number.isFinite(parsed) && parsed <= Date.now() + DAY ? parsed : Date.now();
    const entries: PriceEntry[] = receipt.items.map((i) => ({
      match: matchKey(i.name, i.key), name: i.name, store, price: i.price, grams: i.grams, p100: i.p100, kcal100: i.kcal100, date,
    }));
    const next = addPrices(log, entries);
    setLog(next);
    writeJSON(PRICES_KEY, next);
    const toKeep = receipt.items.filter((i) => i.keep);
    if (toKeep.length) {
      const now = Date.now();
      const added: PantryItem[] = toKeep.map((i, n) => {
        const kcal = i.kcal100 && i.grams ? Math.round((i.kcal100 * i.grams) / 100) : 0;
        const p = i.p100 && i.grams ? Math.round((i.p100 * i.grams) / 100) : 0;
        return {
          id: `r${now.toString(36)}${n}`, name: i.name, key: i.key || undefined, grams: i.grams, addedAt: now,
          expiresAt: now + shelfLifeDays(i.name) * DAY, calories: kcal, protein: p, carbs: 0, fat: 0, price: i.price, store,
        };
      });
      setPantry([...pantry, ...added]);
    }
    toast.success(`${entries.length} fiyat kaydedildi${toKeep.length ? `, ${toKeep.length} ürün kilere eklendi` : ''}`);
    setReceipt(null);
    // Paylaşım açıksa: yalnızca ürün, zincir adı, fiyat ve gram (fiş görseli ve tarih gitmez)
    shareEntries(entries).catch(() => { /* paylaşım başarısızsa kendi kaydı yine durur */ });
  };

  const runBudget = async () => {
    const b = Number(budget);
    if (!(b >= 50)) { toast.error('Bütçe en az 50 TL olmalı.'); return; }
    setBudgetLoading(true);
    try {
      // En son fiyatlar (ürün + market başına bir kayıt)
      const latest = new Map<string, PriceEntry>();
      for (const e of log) latest.set(`${e.match}|${e.store}`, e);
      const prices = [...latest.values()].slice(-150).map((e) => ({ name: e.name, store: e.store, price: e.price, grams: e.grams }));
      const data = await callAI<any>('budget-list', { budget: b, days: budgetDays, prices });
      if (!data.list) { toast.error(data.error || 'Bütçe listesi hazırlanamadı.'); return; }
      setBudgetResult(data.list);
    } catch (err: any) {
      toast.error(err?.message || 'Bütçe listesi hazırlanamadı.');
    } finally {
      setBudgetLoading(false);
    }
  };

  const toggleKeep = (idx: number) => setReceipt((r) => r && { ...r, items: r.items.map((i, n) => (n === idx ? { ...i, keep: !i.keep } : i)) });
  const removeLine = (idx: number) => setReceipt((r) => r && { ...r, items: r.items.filter((_, n) => n !== idx) });

  return (
    <div className="space-y-4">
      <TurkeyOnly text="Türkiye'ye özel: fiş okuma ve market karşılaştırması Türkiye'deki marketler ve TL fiyatlar için yapıldı." />
      <div className="flex items-start gap-2 p-3 rounded-2xl bg-white/[0.03] border border-white/5 text-[11px] text-gray-400">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-gray-500" />
        <span>Fiyatlar yalnızca senin taradığın fişlerden gelir ve telefonunda saklanır. Market sitelerinden veri alınmaz; fiş fotoğrafı saklanmaz.</span>
      </div>

      {/* Fiş tarama */}
      <div className={`${card} space-y-4`}>
        <div>
          <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
            <Receipt className="w-5 h-5 text-amber-400" /> Fiş tara
          </h3>
          <p className="text-[11px] text-gray-400 mt-1">Fişin fotoğrafını çek: ürünler, fiyatlar ve market otomatik kaydedilir, gıdalar kilere eklenir.</p>
        </div>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        <button onClick={() => fileRef.current?.click()} disabled={scanning} className={`${btn} w-full py-3 bg-amber-400 hover:bg-amber-300 text-black`}>
          <Camera className="w-4 h-4" /> {scanning ? 'Fiş okunuyor…' : 'Fiş fotoğrafı çek / seç'}
        </button>
        <p className="text-[10px] text-gray-500 text-center">Kayıtlı: {log.length} fiyat · {storeCount} market</p>

        {receipt && (
          <div className="space-y-3 p-4 rounded-2xl bg-black/25 border border-amber-500/20">
            <div className="grid grid-cols-2 gap-2">
              <input value={receipt.store} onChange={(e) => setReceipt({ ...receipt, store: e.target.value })} className={field} aria-label="Market" placeholder="Market" />
              <input type="date" value={receipt.date} onChange={(e) => setReceipt({ ...receipt, date: e.target.value })} className={field} aria-label="Fiş tarihi" />
            </div>
            <div className="space-y-1 max-h-72 overflow-y-auto pr-1">
              {receipt.items.map((i, n) => (
                <div key={n} className="flex items-center gap-2 p-2 rounded-lg bg-white/[0.03] text-[11px]">
                  <button onClick={() => toggleKeep(n)} aria-label={i.keep ? 'Kilere ekleme' : 'Kilere ekle'} title="Kilere ekle"
                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 cursor-pointer ${i.keep ? 'bg-emerald-500 text-black' : 'bg-white/10'}`}>
                    {i.keep && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <span className="flex-1 text-gray-200 truncate">{i.name}{i.grams ? <span className="text-gray-500"> · {i.grams} g</span> : null}</span>
                  <span className="text-white font-bold">{tl(i.price)}</span>
                  <button onClick={() => removeLine(n)} aria-label={`${i.name} satırını sil`} className="text-gray-500 hover:text-red-400 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between text-[11px] text-gray-400">
              <span>İşaretliler kilere eklenir</span>
              <span>Toplam {tl(receipt.items.reduce((t, i) => t + i.price, 0))}{receipt.total ? ` (fişte ${tl(receipt.total)})` : ''}</span>
            </div>
            <div className="flex gap-2">
              <button onClick={saveReceipt} className={`${btn} flex-1 bg-emerald-500 hover:bg-emerald-400 text-black`}><Check className="w-4 h-4" /> Kaydet</button>
              <button onClick={() => setReceipt(null)} className={`${btn} bg-white/5 text-gray-300`}>Vazgeç</button>
            </div>
          </div>
        )}
      </div>

      {/* Market karşılaştırma */}
      <div className={`${card} space-y-3`}>
        <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
          <Store className="w-5 h-5 text-sky-400" /> Listen hangi markette ucuz?
        </h3>
        {!listForCompare.length ? (
          <p className="text-[11px] text-gray-500">Listende alınmamış ürün yok.</p>
        ) : !comparison.stores.length ? (
          <p className="text-[11px] text-gray-500">Listendeki ürünlerin fiyatı henüz kayıtlı değil. Farklı marketlerden fiş taradıkça karşılaştırma burada çıkar.</p>
        ) : (
          <>
            <div className="space-y-1.5">
              {comparison.stores.map((s, n) => (
                <div key={s.store} className={`flex items-center justify-between p-3 rounded-xl border ${n === 0 ? 'bg-emerald-500/10 border-emerald-500/25' : 'bg-black/20 border-white/5'}`}>
                  <div>
                    <div className="text-[12px] font-bold text-white">{s.store}{n === 0 && <span className="ml-2 text-[10px] text-emerald-300">önerilen</span>}</div>
                    <div className="text-[10px] text-gray-400">{s.covered}/{comparison.itemCount} ürünün fiyatı biliniyor · {s.cheapestCount} üründe en ucuz</div>
                  </div>
                  <span className="text-sm font-black text-white">{tl(s.total)}</span>
                </div>
              ))}
            </div>
            {comparison.best.some((b) => b.savings > 0) && (
              <div className="space-y-1">
                <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-300 uppercase tracking-widest"><TrendingDown className="w-3.5 h-3.5" /> Ürün bazında en ucuz</div>
                {comparison.best.filter((b) => b.savings > 0).map((b) => (
                  <div key={b.name} className="text-[11px] text-gray-300">{b.name}: <b className="text-white">{b.store}</b> <span className="text-gray-500">(kg/adet başı {tl(b.savings)} daha ucuz)</span></div>
                ))}
              </div>
            )}
            {comparison.unknown.length > 0 && <p className="text-[10px] text-gray-500">Fiyatı bilinmeyen: {comparison.unknown.slice(0, 6).join(', ')}{comparison.unknown.length > 6 ? '…' : ''}</p>}
            <p className="text-[10px] text-gray-500">Market toplamı yalnızca o markette fiyatı bilinen ürünleri kapsar; fiyatlar fiş tarihindeki fiyatlardır.</p>
          </>
        )}
      </div>

      <CommunityPricesCard list={listForCompare.map((i) => ({ name: i.name, match: matchKey(i.name, i.key) }))} />

      {/* TL başına protein */}
      <div className={`${card} space-y-3`}>
        <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
          <Beef className="w-5 h-5 text-rose-400" /> 1 TL'ye en çok protein
        </h3>
        {protein.length ? (
          <div className="space-y-1.5">
            {protein.map((p, n) => (
              <div key={p.name + p.store} className="flex items-center justify-between p-2.5 rounded-xl bg-black/20 text-[11px]">
                <span className="text-gray-200"><b className="text-gray-500 mr-1.5">{n + 1}.</b>{p.name} <span className="text-gray-500">· {p.store}</span></span>
                <span className="text-white font-bold">{p.proteinPerTL.toLocaleString(LOCALE)} g/TL <span className="text-gray-500 font-normal">({tl(p.pricePerKg)}/kg)</span></span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-gray-500">Gramajı ve besin değeri bilinen ürünlerin fişini taradıkça burada protein başına en hesaplı gıdaları sıralarız.</p>
        )}
      </div>

      {/* Bütçe modu */}
      <div className={`${card} space-y-3`}>
        <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
          <Wallet className="w-5 h-5 text-emerald-400" /> Bütçeme göre liste
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[10px] text-gray-400">Bütçe (TL)
            <input type="number" inputMode="numeric" min={50} value={budget} onChange={(e) => setBudget(e.target.value)} className={`${field} mt-1`} />
          </label>
          <label className="text-[10px] text-gray-400">Kaç gün
            <select value={budgetDays} onChange={(e) => setBudgetDays(Number(e.target.value))} className={`${field} mt-1`}>
              <option value={7}>1 hafta</option>
              <option value={14}>2 hafta</option>
              <option value={30}>1 ay</option>
            </select>
          </label>
        </div>
        <button onClick={runBudget} disabled={budgetLoading} className={`${btn} w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-black`}>
          {budgetLoading ? 'Hazırlanıyor…' : 'Liste oluştur'}
        </button>
        {budgetResult && (
          <div className="space-y-2">
            {budgetResult.items.map((i, n) => (
              <div key={n} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-black/20 text-[11px]">
                <span className="text-gray-200">{i.name}{i.store && <span className="text-gray-500"> · {i.store}</span>}</span>
                <span className="text-white font-bold shrink-0">{tl(i.price)}{i.estimated && <span className="ml-1 text-[9px] font-normal text-amber-300">tahmini</span>}</span>
              </div>
            ))}
            <div className="flex items-center justify-between text-[12px] font-bold text-white px-1">
              <span>Toplam</span><span>{tl(budgetResult.total)} / {tl(budgetResult.budget)}</span>
            </div>
            <p className="text-[10px] text-gray-400 px-1">≈ {budgetResult.calories.toLocaleString(LOCALE)} kcal · {budgetResult.protein.toLocaleString(LOCALE)} g protein. {budgetResult.notes}</p>
            {budgetResult.items.some((i) => i.estimated) && (
              <p className="text-[10px] text-amber-300/80 px-1">"Tahmini" fiyatlar genel piyasa tahminidir; fiş taradıkça kendi fiyatların kullanılır.</p>
            )}
            <button
              onClick={() => { const n = onAddToList(budgetResult.items.map((i) => i.name), 'Bütçe Listesi'); toast.success(n ? `${n} ürün listene eklendi` : 'Hepsi zaten listende'); }}
              className={`${btn} w-full bg-white/5 hover:bg-white/10 text-emerald-300`}
            >
              <Plus className="w-4 h-4" /> Hepsini alışveriş listeme ekle
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
