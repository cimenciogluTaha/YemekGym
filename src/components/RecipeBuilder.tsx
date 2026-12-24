import { flyFood } from '../utils/flyFood';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChefHat, Search, Plus, Trash2, X, Loader2, Link2 } from 'lucide-react';
import toast from 'react-hot-toast';
import type { CatalogFood } from '../../lib/nutrition/catalog';
import { useNutrition } from '../contexts/NutritionContext';
import { searchFoods, recipePerPortion, importedIngredients, type Ingredient } from '../utils/recipeBuilder';
import { loadCustomFoods, makeCustomFood, saveCustomFood, type CustomInput } from '../utils/customFoods';
import { saveTemplate } from '../utils/mealTemplates';
import { tap } from '../utils/native';
import { callAI } from '../utils/aiClient';
import { LANG } from '../i18n';

const loadCatalog = (): Promise<CatalogFood[]> => LANG === 'en'
  ? import('../../lib/nutrition/en').then(m => [...loadCustomFoods(), ...m.catalogEn()])
  : import('../../lib/nutrition/catalog').then(m => [...loadCustomFoods(), ...m.CATALOG]);

const nowTime = () => new Date().toTimeString().slice(0, 5);

/** Malzeme eklenince varsayılan miktar: ev ölçüsü varsa bir porsiyon/adet, yoksa 100 g. */
const defaultGrams = (f: CatalogFood) => Math.round(f.u.porsiyon ?? f.u.adet ?? f.u.tane ?? 100);

/** Kendi tarifini oluştur: USDA kataloğundan malzemeler, porsiyon başına kalori, makro ve mikro besinler. */
export default function RecipeBuilder({ onClose, onSaved }: { onClose: () => void; onSaved?: () => void }) {
  const { setDailyLog } = useNutrition();
  const [catalog, setCatalog] = useState<CatalogFood[] | null>(null);
  const [name, setName] = useState('');
  const [portions, setPortions] = useState('2');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Ingredient[]>([]);
  const [link, setLink] = useState('');
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState<{ source: string; unmatched: string[] } | null>(null);
  const [own, setOwn] = useState<(CustomInput & { line?: string }) | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadCatalog().then(setCatalog).catch(() => toast.error('Besin tablosu yüklenemedi.'));
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    dialogRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const results = useMemo(() => (catalog ? searchFoods(catalog, q) : []), [catalog, q]);
  const per = useMemo(() => recipePerPortion(items, Number(portions)), [items, portions]);
  const nPortions = Math.max(1, Math.min(50, Math.round(Number(portions)) || 1));

  const addFood = (f: CatalogFood) => {
    setItems(prev => prev.some(i => i.food.k === f.k) ? prev : [...prev, { food: f, grams: defaultGrams(f) }]);
    setQ('');
    tap('light');
  };
  // Linkten tarif: malzemeler besin tablosuyla eşlenir; kalori ve makrolar yine tablodan hesaplanır
  const importLink = async () => {
    const url = link.trim();
    if (!/^https?:\/\/\S+\.\S+/i.test(url)) { toast.error('Geçerli bir bağlantı yapıştır (https:// ile başlayan).'); return; }
    setImporting(true);
    try {
      const [data, cat] = await Promise.all([callAI<any>('import-recipe', { url }), catalog ? Promise.resolve(catalog) : loadCatalog()]);
      const r = data?.recipe;
      if (!r) { toast.error(data?.error || 'Tarif aktarılamadı.'); return; }
      const list = importedIngredients(cat, r.items);
      if (!list.length) { toast.error('Tarifin malzemeleri besin tablosunda bulunamadı.'); return; }
      setCatalog(cat);
      setItems(list);
      if (r.name) setName(String(r.name).slice(0, 30));
      setPortions(String(Math.max(1, Math.min(50, Number(r.servings) || 2))));
      setImported({ source: String(r.source || ''), unmatched: Array.isArray(r.unmatched) ? r.unmatched.slice(0, 20) : [] });
      setLink('');
      tap('success');
      toast.success(`${list.length} malzeme aktarıldı. Miktarları kontrol et.`);
    } catch (e: any) {
      toast.error(e?.message || 'Tarif aktarılamadı.');
    } finally {
      setImporting(false);
    }
  };

  const openOwn = (nm: string, line?: string) => setOwn({ name: nm.slice(0, 40), kcal: '', protein: '', carbs: '', fat: '', line });
  const addOwn = () => {
    if (!own) return;
    const r = makeCustomFood(own);
    if ('error' in r) { toast.error(r.error); return; }
    saveCustomFood(r.food);
    setCatalog(prev => prev && [r.food, ...prev.filter(f => f.k !== r.food.k)]);
    // Değerleri düzeltilen malzeme tarifte zaten varsa yenisiyle değişir
    setItems(prev => prev.some(i => i.food.k === r.food.k) ? prev.map(i => i.food.k === r.food.k ? { ...i, food: r.food } : i) : [...prev, { food: r.food, grams: 100 }]);
    if (own.line) skip(own.line);
    setOwn(null); setQ('');
    tap('success');
  };
  const skip = (line: string) => setImported(prev => prev && { ...prev, unmatched: prev.unmatched.filter(u => u !== line) });

  const setGrams = (k: string, v: string) => setItems(prev => prev.map(i => i.food.k === k ? { ...i, grams: Math.max(0, Math.min(5000, Number(v.replace(',', '.')) || 0)) } : i));

  const asItem = () => {
    const n = name.trim().replace(/\s+/g, ' ');
    if (!n) { toast.error('Tarife bir ad ver.'); return null; }
    if (!per) { toast.error('En az bir malzeme ekle.'); return null; }
    return { n, item: { name: `${n} (1 porsiyon, ~${per.grams} g)`, calories: per.calories, protein: per.protein, carbs: per.carbs, fat: per.fat, ...(per.micros ? { micros: per.micros } : {}) } };
  };

  const save = (alsoAdd: boolean) => {
    const r = asItem();
    if (!r) return;
    saveTemplate(r.n, [r.item]);
    if (alsoAdd) {
      setDailyLog(prev => ({ ...prev, foodLogs: [...prev.foodLogs, { ...r.item, id: `r_${Date.now().toString(36)}`, time: nowTime() }] }));
      flyFood(r.item.calories);
    }
    tap('success');
    toast.success(alsoAdd ? `${r.n} kaydedildi ve bugüne 1 porsiyon eklendi` : `${r.n} şablonlara kaydedildi`);
    onSaved?.();
    onClose();
  };

  const input = 'rounded-xl bg-[#0E1116] border border-white/10 px-3 py-2.5 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-amber-400/50';

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="rb-title" onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-[#15181F] border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] space-y-4 outline-none">
        <div className="flex items-center justify-between gap-3">
          <h2 id="rb-title" className="text-base font-black text-white flex items-center gap-2">
            <ChefHat className="w-5 h-5 text-amber-400" aria-hidden /> Tarif oluştur
          </h2>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-gray-300" aria-label="Kapat">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-white/[0.03] border border-white/5 p-3 space-y-2">
          <label className="text-[11px] text-gray-400 font-bold flex items-center gap-1.5" htmlFor="rb-link">
            <Link2 className="w-3.5 h-3.5 text-amber-400" aria-hidden /> Linkten aktar
          </label>
          <div className="flex gap-2">
            <input id="rb-link" className={`${input} flex-1 min-w-0`} value={link} onChange={e => setLink(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !importing && importLink()}
              inputMode="url" autoComplete="off" placeholder="Tarif sayfasının bağlantısını yapıştır" />
            <button type="button" onClick={importLink} disabled={importing || !link.trim()}
              className="px-4 rounded-xl bg-amber-500 text-black text-xs font-extrabold disabled:opacity-50 flex items-center gap-1.5">
              {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : null}
              {importing ? 'Aktarılıyor' : 'Aktar'}
            </button>
          </div>
          {imported && (
            <div className="text-[10px] text-gray-400 space-y-1">
              {imported.source && <p>Kaynak: {imported.source}. Miktarlar tarifteki ölçülerden grama çevrildi; kontrol et.</p>}
              {imported.unmatched.length > 0 && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-2.5 space-y-1.5">
                  <p className="text-amber-200 text-[11px] font-bold">Bu malzemeler toplama dahil değil</p>
                  {imported.unmatched.map((u, n) => (
                    <div key={n} className="flex items-center gap-2">
                      <span className="flex-1 min-w-0 text-[11px] text-gray-200 break-words">{u}</span>
                      <button type="button" onClick={() => openOwn(u, u)} className="shrink-0 min-h-[36px] px-2.5 rounded-lg bg-amber-500 text-black text-[11px] font-bold">Değer gir</button>
                      <button type="button" onClick={() => skip(u)} className="shrink-0 min-h-[36px] px-2.5 rounded-lg bg-white/5 text-gray-200 text-[11px] font-bold">Atla</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-[1fr_96px] gap-2">
          <label className="text-[11px] text-gray-400 font-bold">Tarif adı
            <input className={`${input} w-full mt-1`} value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder="örn. Annemin mercimeği" />
          </label>
          <label className="text-[11px] text-gray-400 font-bold">Porsiyon
            <input className={`${input} w-full mt-1`} inputMode="numeric" value={portions} onChange={e => setPortions(e.target.value.replace(/\D/g, '').slice(0, 2))} />
          </label>
        </div>

        <div>
          <label className="text-[11px] text-gray-400 font-bold" htmlFor="rb-search">Malzeme ekle</label>
          <div className="relative mt-1">
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
            <input id="rb-search" className={`${input} w-full pl-9`} value={q} onChange={e => setQ(e.target.value)} placeholder="örn. mercimek, soğan, zeytinyağı" autoComplete="off" />
          </div>
          {!catalog && <p className="text-[11px] text-gray-400 mt-2 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> Besin tablosu yükleniyor…</p>}
          {results.length > 0 && (
            <ul className="mt-2 rounded-xl border border-white/10 divide-y divide-white/5 overflow-hidden">
              {results.map(f => (
                <li key={f.k}>
                  <button type="button" onClick={() => addFood(f)} className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-white/5">
                    <span className="text-xs text-gray-200">{f.n}</span>
                    <span className="text-[10px] text-gray-400 shrink-0">{Math.round(f.kcal)} kcal/100 g <Plus className="w-3.5 h-3.5 inline text-amber-400" aria-hidden /></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {catalog && q.trim().length >= 2 && results.length === 0 && !own && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-[11px] text-gray-400">Tabloda bulunamadı; başka bir adla dene ya da ambalajdaki değerleri gir.</p>
              <button type="button" onClick={() => openOwn(q)} className="shrink-0 min-h-[40px] px-3 rounded-xl bg-amber-500 text-black text-xs font-bold">Değer gir</button>
            </div>
          )}
          {own && (
            <div className="mt-2 rounded-2xl bg-white/[0.03] border border-amber-500/30 p-3 space-y-2">
              <p className="text-[11px] text-gray-300 font-bold">Ambalajdaki 100 g değerleri</p>
              <input className={`${input} w-full`} value={own.name} maxLength={40} aria-label="Malzeme adı" placeholder="Malzeme adı" onChange={e => setOwn({ ...own, name: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                {([['kcal', 'Kalori (kcal)'], ['protein', 'Protein (g)'], ['carbs', 'Karbonhidrat (g)'], ['fat', 'Yağ (g)']] as const).map(([k, label]) => (
                  <label key={k} className="text-[11px] text-gray-400 font-bold">{label}
                    <input className={`${input} w-full mt-1`} inputMode="decimal" value={own[k]} onChange={e => setOwn({ ...own, [k]: e.target.value.replace(/[^\d.,]/g, '').slice(0, 6) })} />
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setOwn(null)} className="min-h-[44px] rounded-xl bg-white/5 text-gray-200 text-xs font-bold">Vazgeç</button>
                <button type="button" onClick={addOwn} className="min-h-[44px] rounded-xl bg-amber-500 text-black text-xs font-extrabold">Malzemeyi ekle</button>
              </div>
              <p className="text-[10px] text-gray-400">Telefonunda saklanır; bir dahaki aramada çıkar.</p>
            </div>
          )}
        </div>

        {items.length > 0 && (
          <ul className="space-y-2" aria-label="Malzemeler">
            {items.map(i => (
              <li key={i.food.k} className="flex items-center gap-2 rounded-xl bg-white/[0.03] border border-white/5 p-2 pl-3">
                <span className="flex-1 min-w-0 text-xs text-gray-200 truncate">{i.food.n}</span>
                <input className="w-20 rounded-lg bg-[#0E1116] border border-white/10 px-2 py-1.5 text-xs text-white text-right" inputMode="decimal"
                  value={i.grams || ''} onChange={e => setGrams(i.food.k, e.target.value)} aria-label={`${i.food.n} miktarı (gram)`} />
                <span className="text-[10px] text-gray-400">g</span>
                <button type="button" onClick={() => setItems(prev => prev.filter(x => x.food.k !== i.food.k))} className="w-8 h-8 flex items-center justify-center text-gray-500 hover:text-rose-400" aria-label={`${i.food.n} malzemesini çıkar`}>
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {per && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/20 p-4">
            <p className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">1 porsiyon (~{per.grams} g) · {nPortions} porsiyondan</p>
            <p className="text-2xl font-black text-white mt-1">{per.calories} kcal</p>
            <p className="text-xs text-gray-300">Protein {per.protein} g · Karbonhidrat {per.carbs} g · Yağ {per.fat} g</p>
            {!!imported?.unmatched.length && <p className="text-[11px] text-amber-200 mt-1">{imported.unmatched.length} malzeme eksik; gerçek değer daha yüksek olabilir.</p>}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => save(false)} className="min-h-[44px] rounded-xl bg-white/5 border border-white/10 text-sm font-bold text-gray-200">Şablona kaydet</button>
          <button type="button" onClick={() => save(true)} className="min-h-[44px] rounded-xl bg-amber-500 text-black text-sm font-extrabold">Kaydet + bugüne ekle</button>
        </div>
        <p className="text-[10px] text-gray-400">Değerler USDA FoodData Central'dan ya da senin girdiğin ambalajdan; çiğ malzeme ağırlığıyla gir. Tarif, Hızlı ekle kartındaki şablonlarına eklenir.</p>
      </div>
    </div>,
    document.body,
  );
}
