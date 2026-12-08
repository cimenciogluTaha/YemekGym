import { useState } from 'react';
import { Utensils, RefreshCw, Plus, Clock, ChevronDown } from 'lucide-react';
import toast from 'react-hot-toast';
import { callAI } from '../../utils/aiClient';
import { LIST_MENU_KEY, openPantry, readJSON, writeJSON, type PantryItem, type ShoppingItem } from '../../utils/pantry';
import { card, btn } from './ui';

interface MenuMeal { type: string; name: string; uses: string[]; calories: number; protein: number }
interface Menu {
  summary: string;
  days: { day: string; meals: MenuMeal[] }[];
  useFirst: string[];
  missing: { item: string; reason: string }[];
}
interface SavedMenu { menu: Menu; source: 'list' | 'pantry'; at: number }

/** Listedeki ya da kilerdeki ürünlerle günlük menü ve eksik önerisi */
export default function MenuPanel({ items, pantry, onAddToList }: {
  items: ShoppingItem[];
  pantry: PantryItem[];
  onAddToList: (names: string[], group: string) => number;
}) {
  const open = openPantry(pantry);
  const [source, setSource] = useState<'list' | 'pantry'>(open.length && !items.length ? 'pantry' : 'list');
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState<SavedMenu | null>(() => readJSON<SavedMenu | null>(LIST_MENU_KEY, null));
  const [openDay, setOpenDay] = useState(0);

  const names = source === 'list' ? items.map((i) => i.name) : open.map((i) => (i.grams ? `${i.name} (≈${i.grams} g)` : i.name));

  const build = async () => {
    if (!names.length) return;
    setLoading(true);
    try {
      const data = await callAI<any>('pantry-menu', { items: names, days });
      if (!data.menu) {
        toast.error(data.error || 'Menü hazırlanamadı.');
        return;
      }
      const s: SavedMenu = { menu: data.menu, source, at: Date.now() };
      setSaved(s);
      writeJSON(LIST_MENU_KEY, s);
      setOpenDay(0);
    } catch (err: any) {
      toast.error(err?.message || 'Menü hazırlanamadı.');
    } finally {
      setLoading(false);
    }
  };

  const addMissing = (item: string) => {
    const n = onAddToList([item], 'Menü Önerisi');
    toast.success(n ? `"${item}" listene eklendi` : 'Zaten listende');
  };

  const menu = saved?.menu;
  const chip = (on: boolean) => `${btn} py-2 ${on ? 'bg-emerald-500 text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`;

  return (
    <div className="space-y-4">
      <div className={`${card} space-y-4`}>
        <div>
          <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
            <Utensils className="w-5 h-5 text-emerald-400" /> Elindekilerle menü
          </h3>
          <p className="text-[11px] text-gray-400 mt-1">Yalnızca listendeki ya da kilerindeki ürünlerle, hedefine uygun ve israfsız günlük menü.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setSource('list')} className={chip(source === 'list')}>Listeden ({items.length})</button>
          <button onClick={() => setSource('pantry')} className={chip(source === 'pantry')}>Kilerden ({open.length})</button>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-gray-400">Kaç gün:</span>
          {[3, 5, 7].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`${chip(days === d)} px-4`}>{d}</button>
          ))}
        </div>
        <button onClick={build} disabled={!names.length || loading} className={`${btn} w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-black`}>
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> {loading ? 'Menü hazırlanıyor…' : menu ? 'Yeni menü oluştur' : 'Menü oluştur'}
        </button>
        {!names.length && <p className="text-[11px] text-gray-500 text-center">{source === 'list' ? 'Önce listeye ürün ekle.' : 'Kilerin boş: listeden aldıklarını kilere taşı.'}</p>}
      </div>

      {menu && (
        <>
          <div className={`${card} space-y-3`}>
            <p className="text-xs text-gray-200 leading-relaxed">{menu.summary}</p>
            {menu.useFirst?.length > 0 && (
              <div>
                <div className="flex items-center gap-1 text-[10px] font-bold text-amber-300 uppercase tracking-widest mb-1.5"><Clock className="w-3.5 h-3.5" /> Önce bunları kullan</div>
                <div className="flex flex-wrap gap-1.5">
                  {menu.useFirst.map((u, i) => <span key={i} className="text-[11px] text-amber-100 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2 py-1">{u}</span>)}
                </div>
              </div>
            )}
            {menu.missing?.length > 0 && (
              <div>
                <div className="text-[10px] font-bold text-emerald-300 uppercase tracking-widest mb-1.5">Hedefine ulaşmak için ekle</div>
                <div className="space-y-1.5">
                  {menu.missing.map((m, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-black/20 border border-white/5">
                      <div className="text-[11px]"><b className="text-white">{m.item}</b><span className="text-gray-400"> · {m.reason}</span></div>
                      <button onClick={() => addMissing(m.item)} aria-label={`${m.item} listeye ekle`} className={`${btn} py-1.5 bg-emerald-500/15 text-emerald-300 shrink-0`}><Plus className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {menu.days.map((d, i) => {
              const kcal = d.meals.reduce((t, m) => t + (m.calories || 0), 0);
              const prot = d.meals.reduce((t, m) => t + (m.protein || 0), 0);
              const isOpen = openDay === i;
              return (
                <div key={i} className="bg-[#121620] border border-white/5 rounded-2xl overflow-hidden">
                  <button onClick={() => setOpenDay(isOpen ? -1 : i)} className="w-full flex items-center justify-between p-4 cursor-pointer" aria-expanded={isOpen}>
                    <span className="text-sm font-bold text-white">{d.day}</span>
                    <span className="flex items-center gap-2 text-[11px] text-gray-400">{kcal} kcal · {prot} g protein <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} /></span>
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 space-y-2">
                      {d.meals.map((m, j) => (
                        <div key={j} className="p-3 rounded-xl bg-black/20 border border-white/5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-emerald-400 uppercase">{m.type}</span>
                            <span className="text-[10px] text-gray-400">{m.calories} kcal · {m.protein} g P</span>
                          </div>
                          <div className="text-xs text-white mt-1">{m.name}</div>
                          {m.uses?.length > 0 && <div className="text-[10px] text-gray-500 mt-1">Kullanılan: {m.uses.join(', ')}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-[10px] text-gray-500 text-center">Değerler tahminidir; öğünü yerken kaydetmeyi unutma.</p>
        </>
      )}
    </div>
  );
}
