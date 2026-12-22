// Canlı seansta halter hareketleri için: bara takılacak plakalar (çizimli) ve ısınma setleri.
// Isınma setleri yalnızca yol gösterir; güç kaydına ve rekorlara işlenmez.
import { useState } from 'react';
import { ChevronDown, Flame, Check } from 'lucide-react';
import { platesPerSide, warmupSets, readBar, saveBar, BAR_OPTIONS, fmtKg, type BarKg } from '../utils/plates';
import { LOCALE } from '../i18n';
import { tap } from '../utils/native';

// Plaka renkleri (uluslararası yarışma renkleri) ve göreli yükseklikleri
const PLATE_STYLE: Record<number, { c: string; h: number }> = {
  25: { c: '#DC2626', h: 100 }, 20: { c: '#2563EB', h: 100 }, 15: { c: '#EAB308', h: 88 },
  10: { c: '#16A34A', h: 76 }, 5: { c: '#E5E7EB', h: 58 }, 2.5: { c: '#374151', h: 46 }, 1.25: { c: '#9CA3AF', h: 38 },
};

function PlateBar({ plates }: { plates: number[] }) {
  // Değişince plakalar yeniden kayarak oturur (anahtar plaka dizisi)
  return (
    <div key={plates.join('-')} className="relative h-24 flex items-center" aria-hidden>
      <div className="absolute left-0 right-0 h-2 rounded-full bg-gray-400/70" />
      <div className="relative w-8 h-5 rounded-sm bg-gray-300" />
      <div className="relative h-full flex items-center gap-[2px] ml-[2px]">
        {plates.map((p, i) => (
          <span key={i} className="plate-in block w-[15px] rounded-[4px] shadow-sm border border-black/20"
            style={{ height: `${PLATE_STYLE[p]?.h ?? 40}%`, minHeight: 28, background: PLATE_STYLE[p]?.c, animationDelay: `${i * 70}ms` }} />
        ))}
      </div>
      <div className="relative w-2 h-3 rounded-sm bg-gray-300 ml-[2px]" />
    </div>
  );
}

export default function BarbellHelper({ kg, exercise }: { kg: number | null; exercise: string }) {
  const [open, setOpen] = useState(false);
  const [bar, setBar] = useState<BarKg>(readBar);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const r = kg != null ? platesPerSide(kg, bar) : null;
  const warm = kg != null ? warmupSets(kg, bar) : [];
  const f = (v: number) => fmtKg(v, LOCALE);

  return (
    <div className="mt-3 rounded-xl bg-black/20 border border-white/5">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 px-3 min-h-[44px] text-xs font-bold text-gray-300">
        <span className="flex items-center gap-1.5"><Flame className="w-4 h-4 text-orange-400" aria-hidden /> Plakalar ve ısınma</span>
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-3">
          <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
            Bar:
            {BAR_OPTIONS.map((b) => (
              <button key={b} type="button" aria-pressed={bar === b} onClick={() => { setBar(b); saveBar(b); }}
                className={`px-2.5 min-h-[32px] rounded-lg font-bold ${bar === b ? 'bg-emerald-500 text-black' : 'bg-white/5 text-gray-300'}`}>
                {b} kg
              </button>
            ))}
          </div>

          {kg == null ? (
            <p className="text-[11px] text-gray-400">Plakaları görmek için sete ağırlık yaz.</p>
          ) : !r ? (
            <p className="text-[11px] text-gray-400">{`Bu ağırlık bardan (${bar} kg) hafif.`}</p>
          ) : (
            <div>
              <PlateBar plates={r.plates} />
              <p className="text-xs text-white font-bold mt-1">
                {r.plates.length ? `Her tarafa: ${r.plates.map(f).join(' + ')} kg` : 'Yalnızca boş bar'}
              </p>
              {r.rest > 0 && <p className="text-[11px] text-amber-300 mt-0.5">{`Plakalarla tam tutmuyor: ${f(kg - r.rest)} kg yüklenebilir.`}</p>}
            </div>
          )}

          {warm.length > 0 && (
            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Isınma setleri (kayda geçmez)</p>
              <ul className="space-y-1.5">
                {warm.map((w) => {
                  const k = `${exercise}|${w.kg}`;
                  return (
                    <li key={k}>
                      <button type="button" aria-pressed={!!done[k]}
                        onClick={() => { setDone((d) => ({ ...d, [k]: !d[k] })); if (!done[k]) tap('light'); }}
                        className={`w-full flex items-center justify-between px-3 min-h-[40px] rounded-lg text-xs font-bold ${done[k] ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-gray-200'}`}>
                        <span>{f(w.kg)} kg × {w.reps}</span>
                        {done[k] && <Check className="w-4 h-4" aria-hidden />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
