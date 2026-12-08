import { useState, type FormEvent } from 'react';
import { Archive, Check, Trash2, Plus, AlertTriangle, Recycle } from 'lucide-react';
import toast from 'react-hot-toast';
import { closeItem, daysLeft, expiringSoon, openPantry, toPantry, wasteSummary, type PantryItem } from '../../utils/pantry';
import { card, btn, field, tl } from './ui';

/** Kiler: alınan ürünler, son kullanma, kullanıldı / çöpe gitti ve aylık israf özeti */
export default function PantryPanel({ pantry, setPantry }: { pantry: PantryItem[]; setPantry: (p: PantryItem[]) => void }) {
  const [name, setName] = useState('');
  const open = openPantry(pantry).sort((a, b) => a.expiresAt - b.expiresAt);
  const expiring = expiringSoon(pantry);
  const waste = wasteSummary(pantry);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const names = name.split(/\n|,(?!\d)/).map((s) => s.trim()).filter(Boolean);
    if (!names.length) return;
    setPantry([...pantry, ...toPantry(names, [])]);
    setName('');
  };
  const close = (item: PantryItem, wasted: boolean) => {
    setPantry(closeItem(pantry, item.id, wasted));
    toast(wasted ? `${item.name} israf olarak kaydedildi` : `${item.name} kullanıldı ✓`);
  };

  const badge = (i: PantryItem) => {
    const d = daysLeft(i);
    if (d <= 0) return <span className="text-[10px] font-bold text-red-300 bg-red-500/15 rounded-md px-1.5 py-0.5">Süresi doldu</span>;
    if (d <= 2) return <span className="text-[10px] font-bold text-amber-200 bg-amber-500/15 rounded-md px-1.5 py-0.5">{d} gün</span>;
    return <span className="text-[10px] text-gray-400 bg-white/5 rounded-md px-1.5 py-0.5">{d > 60 ? 'uzun ömürlü' : `${d} gün`}</span>;
  };

  return (
    <div className="space-y-4">
      {expiring.length > 0 && (
        <div className="flex items-start gap-2 p-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-[12px] text-red-100">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span><b>{expiring.map((i) => i.name).join(', ')}</b> {expiring.length > 1 ? 'bozulmak üzere' : 'bozulmak üzere'}. Menü sekmesinde "Kilerden" menü oluşturarak önce bunları kullan.</span>
        </div>
      )}

      <div className={`${card} space-y-4`}>
        <div>
          <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
            <Archive className="w-5 h-5 text-emerald-400" /> Kilerim ({open.length})
          </h3>
          <p className="text-[11px] text-gray-400 mt-1">Son kullanma tarihleri ürün türüne göre tahminidir; bir gün önce telefonuna bildirim gelir.</p>
        </div>
        <form onSubmit={add} className="flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Elindeki ürünü ekle, örn. 1 kg yoğurt" className={field} aria-label="Kilere ürün ekle" />
          <button type="submit" className={`${btn} bg-emerald-500 hover:bg-emerald-400 text-black`} aria-label="Ekle"><Plus className="w-4 h-4" /></button>
        </form>

        {open.length ? (
          <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
            {open.map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#0A0C10]/40 border border-white/5">
                <div className="min-w-0">
                  <div className="text-[12px] text-white font-medium truncate">{i.name}</div>
                  <div className="flex items-center gap-1.5 mt-1">
                    {badge(i)}
                    {i.calories > 0 && <span className="text-[10px] text-gray-500">{i.calories} kcal · {i.protein} g P</span>}
                    {i.price ? <span className="text-[10px] text-gray-500">· {tl(i.price)}</span> : null}
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button onClick={() => close(i, false)} aria-label={`${i.name} kullanıldı`} title="Kullandım" className={`${btn} py-1.5 bg-emerald-500/15 text-emerald-300`}><Check className="w-4 h-4" /></button>
                  <button onClick={() => close(i, true)} aria-label={`${i.name} çöpe gitti`} title="Çöpe gitti" className={`${btn} py-1.5 bg-red-500/10 text-red-300`}><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-gray-500 text-center py-6">Kilerin boş. Listede aldıklarını işaretleyip "Alınanları kilere taşı"ya dokun ya da buradan ekle.</p>
        )}
      </div>

      <div className={`${card} space-y-3`}>
        <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
          <Recycle className="w-5 h-5 text-teal-400" /> Son 30 gün israf özeti
        </h3>
        {waste.used + waste.wasted > 0 ? (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-xl bg-black/20"><div className="text-lg font-black text-emerald-300">{waste.used}</div><div className="text-[10px] text-gray-400">kullanıldı</div></div>
              <div className="p-3 rounded-xl bg-black/20"><div className="text-lg font-black text-red-300">{waste.wasted}</div><div className="text-[10px] text-gray-400">çöpe gitti</div></div>
              <div className="p-3 rounded-xl bg-black/20"><div className="text-lg font-black text-white">%{waste.rate}</div><div className="text-[10px] text-gray-400">israf oranı</div></div>
            </div>
            {waste.wasted > 0 && (
              <p className="text-[11px] text-gray-300">
                Çöpe giden: {waste.wastedCalories.toLocaleString('tr-TR')} kcal{waste.wastedMoney > 0 ? `, ${tl(waste.wastedMoney)}` : ''}.
                {waste.topWasted.length > 0 && <> En çok israf edilen: <b>{waste.topWasted.join(', ')}</b> — bunları daha küçük paketlerle almayı dene.</>}
              </p>
            )}
          </>
        ) : (
          <p className="text-[11px] text-gray-500">Kilerdeki ürünleri "kullandım" ya da "çöpe gitti" olarak işaretledikçe burada israfını göreceksin.</p>
        )}
      </div>
    </div>
  );
}
