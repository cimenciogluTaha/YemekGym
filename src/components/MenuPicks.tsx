// Dışarıda yemek modu: restoran menüsü fotoğrafından günün kalan hedefine en uygun seçimler.
import { useState } from 'react';
import { Check, Plus, ThumbsDown, Utensils, Lightbulb } from 'lucide-react';
import { LOCALE } from '../i18n';

export interface MenuPick { name: string; why: string; tip: string; calories: number; protein: number; carbs: number; fat: number }
export interface MenuResult { picks: MenuPick[]; avoid: { name: string; why: string }[]; remaining: number | null }

export default function MenuPicks({ result, onLog }: { result: MenuResult; onLog: (p: MenuPick) => void }) {
  const [added, setAdded] = useState<string[]>([]);
  return (
    <div className="bg-[#0E1116] p-5 rounded-2xl border border-white/5 space-y-5 animate-fade-in">
      <div>
        <span className="text-[10px] bg-amber-500/10 text-amber-300 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider font-mono">Menüden seçimler</span>
        {result.remaining != null && (
          <p className="text-xs text-gray-400 mt-2">Bugün kalan: <b className="text-white">{result.remaining.toLocaleString(LOCALE)} kcal</b></p>
        )}
      </div>

      <div className="space-y-3">
        {result.picks.map((p, i) => {
          const done = added.includes(p.name);
          const over = result.remaining != null && p.calories > result.remaining;
          return (
            <div key={p.name} className={`p-4 rounded-xl border ${i === 0 ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-white/5 bg-black/20'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden />
                    {i === 0 ? 'En iyi seçim: ' : ''}{p.name}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-1">{p.why}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { onLog(p); setAdded((a) => [...a, p.name]); }}
                  disabled={done}
                  aria-label={`${p.name} öğünlerime ekle`}
                  className={`shrink-0 px-3 min-h-[40px] rounded-xl text-xs font-bold flex items-center gap-1 ${done ? 'bg-white/5 text-emerald-300' : 'bg-emerald-500 text-black'}`}
                >
                  {done ? <><Check className="w-3.5 h-3.5" /> Eklendi</> : <><Plus className="w-3.5 h-3.5" /> Yedim</>}
                </button>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11px] font-mono">
                <span className={over ? 'text-amber-300' : 'text-white'}>~{p.calories} kcal</span>
                <span className="text-gray-400">P: {p.protein} g</span>
                <span className="text-gray-400">K: {p.carbs} g</span>
                <span className="text-gray-400">Y: {p.fat} g</span>
              </div>
              {p.tip && (
                <p className="text-[11px] text-sky-300 mt-2 flex items-start gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden /> {p.tip}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {result.avoid.length > 0 && (
        <div>
          <p className="text-[11px] font-bold text-rose-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <ThumbsDown className="w-3.5 h-3.5" aria-hidden /> Bugün uzak dur
          </p>
          <ul className="space-y-1.5">
            {result.avoid.map((a) => (
              <li key={a.name} className="text-[11px] text-gray-400"><b className="text-gray-200">{a.name}</b>: {a.why}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-[10px] text-gray-500">Değerler standart restoran porsiyonu için yapay zekâ tahminidir; porsiyon ve tarif mekâna göre değişir.</p>
    </div>
  );
}
