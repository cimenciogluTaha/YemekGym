// Bugünkü kafein ve alkol: yalnızca adından tanınan içecekler sayılır; hiçbiri yoksa kart görünmez.
import { Coffee, Wine } from 'lucide-react';
import { t } from '../i18n';
import { CAFFEINE_LIMIT, drinksToday } from '../utils/drinks';
import type { FoodLogItem } from '../types';

export default function DrinksCard({ foods }: { foods: FoodLogItem[] }) {
  const d = drinksToday(foods);
  if (!d.caffeineItems && !d.alcoholItems) return null;
  const pct = Math.min(100, Math.round((d.caffeine / CAFFEINE_LIMIT) * 100));
  const late = d.lastCaffeine && d.lastCaffeine >= '17:00';
  return (
    <div className="mt-3 p-4 rounded-2xl border border-white/5 bg-black/20 space-y-3">
      {d.caffeineItems > 0 && (
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-white flex items-center gap-1.5"><Coffee className="w-4 h-4 text-amber-400" /> Kafein</span>
            <span className="text-gray-300">{t('~{a} / {b} mg', { a: d.caffeine, b: CAFFEINE_LIMIT })}</span>
          </div>
          <div className="h-1.5 mt-2 rounded-full bg-white/5 overflow-hidden"><div className={`h-full rounded-full transition-[width] duration-500 ${pct >= 100 ? 'bg-rose-500' : 'bg-amber-400'}`} style={{ width: `${pct}%` }} /></div>
          {late && <p className="text-[11px] text-amber-300 mt-1.5">{t('Son kafein {time}. Akşam kafeini uykunu bölebilir.', { time: d.lastCaffeine! })}</p>}
        </div>
      )}
      {d.alcoholItems > 0 && (
        <p className="text-xs text-gray-300 flex items-center gap-1.5"><Wine className="w-4 h-4 text-rose-400" /> Alkolden gelen: <b className="text-white">{d.alcoholKcal} kcal</b></p>
      )}
      <p className="text-[10px] text-gray-500">Yemek adlarından tahmin edilir; içeceğin türüne göre değişebilir.</p>
    </div>
  );
}
