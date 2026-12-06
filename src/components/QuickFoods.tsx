import { useEffect, useState } from 'react';
import { Plus, Star, X } from 'lucide-react';
import { forgetFood, getQuickFoods, toggleFavorite, type QuickFood } from '../utils/quickFoods';

/** Son yenenler ve favoriler: dokun → günlüğe ekle; yıldız → favori */
export default function QuickFoods({ onAdd }: { onAdd: (f: QuickFood) => void }) {
  const [items, setItems] = useState<QuickFood[]>(() => getQuickFoods());
  useEffect(() => {
    const h = () => setItems(getQuickFoods());
    window.addEventListener('yemekgym-quick-foods', h);
    window.addEventListener('storage', h);
    return () => { window.removeEventListener('yemekgym-quick-foods', h); window.removeEventListener('storage', h); };
  }, []);
  if (!items.length) return null;
  return (
    <div className="mb-3 text-left">
      <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500 font-mono mb-1.5">⚡ Hızlı ekle</p>
      <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-0.5">
        {items.slice(0, 12).map((f) => (
          <div key={f.name} className="flex items-center gap-2 p-2 rounded-lg border bg-[#15181F] border-white/5">
            <button
              onClick={() => toggleFavorite(f.name)}
              aria-label={f.fav ? 'Favoriden çıkar' : 'Favorilere ekle'}
              className={`p-1 rounded-md shrink-0 ${f.fav ? 'text-amber-400' : 'text-gray-600 hover:text-amber-300'}`}
            >
              <Star className={`w-3.5 h-3.5 ${f.fav ? 'fill-current' : ''}`} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-white truncate">{f.name}</p>
              <p className="text-[9px] text-gray-500 font-mono">{f.calories} kcal • P {f.protein} • K {f.carbs} • Y {f.fat}</p>
            </div>
            {!f.fav && (
              <button onClick={() => forgetFood(f.name)} aria-label="Listeden kaldır" className="p-1 text-gray-600 hover:text-red-400 shrink-0">
                <X className="w-3 h-3" />
              </button>
            )}
            <button
              onClick={() => onAdd(f)}
              aria-label={`${f.name} ekle`}
              className="flex items-center gap-0.5 px-2 py-1 rounded-md bg-emerald-500/15 text-emerald-300 text-[10px] font-bold shrink-0 hover:bg-emerald-500/25"
            >
              <Plus className="w-3 h-3" /> Ekle
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
