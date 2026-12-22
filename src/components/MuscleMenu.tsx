// 3B figürün altındaki hareket menüsü: kas grubu → bölge → hareketler. Seçilen hareketi figür yapar.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, LayoutGrid, Play, X } from 'lucide-react';
import { EQUIPMENT_LABEL, EXERCISES, type ExerciseDef } from '../data/exercises';
import { REGIONS, REGION_BY_ID, type FilterGroup, type RegionId } from '../utils/bodyRegions';

const GROUPS: [FilterGroup, string][] = [['gogus', 'Göğüs'], ['sirt', 'Sırt'], ['omuz', 'Omuz ve kol'], ['karin', 'Karın'], ['bacak', 'Bacak ve kalça']];
/** Bölgeyi çalıştıran hareketler: önce ana hedefi bu bölge olanlar */
const movesOf = (r: RegionId) => EXERCISES.filter((e) => e.regions.includes(r)).sort((a, b) => e0(b, r) - e0(a, r));
const e0 = (e: ExerciseDef, r: RegionId) => (e.regions[0] === r ? 1 : 0);

export interface MuscleMenuProps {
  light: boolean;
  open: boolean;
  onOpen: (open: boolean) => void;
  selected: Set<RegionId>;
  /** Figürde en son dokunulan bölge: menü orada açılır */
  picked: RegionId | null;
  onToggle: (id: RegionId) => void;
  status: (id: RegionId) => { dot: string; text: string };
  demo: ExerciseDef | null;
  onPlay: (name: string | null) => void;
}

export default function MuscleMenu({ light, open, onOpen, selected, picked, onToggle, status, demo, onPlay }: MuscleMenuProps) {
  const [region, setRegion] = useState<RegionId>(picked ?? 'gogus');
  useEffect(() => { if (picked) setRegion(picked); }, [picked]);
  const group = REGION_BY_ID[region].group;
  const list = useMemo(() => movesOf(region), [region]);
  // İzlenen hareket listedeyse önceki/sonraki aynı bölgede gezer
  const at = demo ? list.findIndex((e) => e.name === demo.name) : -1;
  const step = (d: number) => onPlay(list[(at + d + list.length) % list.length].name);

  // Tuşla açılınca menü üst çubuğun altına gelir ki liste ekrana sığsın; hareket seçilince ekran figüre döner
  const btn = useRef<HTMLButtonElement>(null);
  const toggleOpen = () => {
    onOpen(!open);
    if (open) return;
    const top = btn.current?.getBoundingClientRect().top ?? 0;
    window.scrollBy({ top: top - 140, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const card = light ? 'bg-zinc-50 border-zinc-200' : 'bg-white/[0.04] border-white/10';
  const strong = light ? 'text-zinc-900' : 'text-white', soft = light ? 'text-zinc-600' : 'text-gray-400';

  return (
    <div className="mt-3">
      {demo && (
        <div className={`rounded-2xl border p-3 mb-2 ${card}`} aria-live="polite">
          <div className="flex items-center gap-2">
            {at >= 0 && list.length > 1 && (
              <button type="button" onClick={() => step(-1)} aria-label="Önceki hareket" className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${light ? 'bg-white border border-zinc-200 text-zinc-700' : 'bg-white/5 text-gray-200'}`}><ChevronLeft className="w-5 h-5" /></button>
            )}
            <div className="flex-1 min-w-0 text-center">
              <p className={`text-sm font-black truncate ${strong}`}>{demo.name}</p>
              <p className={`text-[11px] ${soft}`}><span>{EQUIPMENT_LABEL[demo.equipment]}</span> · <span>{demo.setsReps}</span></p>
            </div>
            {at >= 0 && list.length > 1 && (
              <button type="button" onClick={() => step(1)} aria-label="Sonraki hareket" className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${light ? 'bg-white border border-zinc-200 text-zinc-700' : 'bg-white/5 text-gray-200'}`}><ChevronRight className="w-5 h-5" /></button>
            )}
          </div>
          <p className={`text-xs leading-relaxed mt-2 ${light ? 'text-zinc-700' : 'text-gray-300'}`}>{demo.tip}</p>
        </div>
      )}

      <button ref={btn} type="button" onClick={toggleOpen} aria-expanded={open} aria-controls="muscle-menu"
        className="w-full min-h-[52px] px-4 rounded-2xl bg-emerald-500 text-black flex items-center gap-3 active:scale-[0.99] transition-transform">
        <LayoutGrid className="w-5 h-5 shrink-0" aria-hidden />
        <span className="flex-1 text-left">
          <span className="block text-sm font-black leading-tight">Bölge ve hareket seç</span>
          <span className="block text-[11px] font-semibold opacity-75">{REGION_BY_ID[region].label}</span>
        </span>
        {open ? <X className="w-5 h-5" aria-hidden /> : <ChevronDown className="w-5 h-5" aria-hidden />}
      </button>

      {open && (
        <div id="muscle-menu" className={`mt-2 rounded-2xl border overflow-hidden animate-fade-in ${card}`}>
          <div className={`flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden p-2 border-b ${light ? 'border-zinc-200' : 'border-white/10'}`} role="group" aria-label="Kas grubu">
            {GROUPS.map(([g, l]) => (
              <button key={g} type="button" aria-pressed={g === group} onClick={() => setRegion(REGIONS.find((r) => r.group === g)!.id)}
                className={`shrink-0 px-3 min-h-[40px] rounded-xl text-xs font-extrabold ${g === group ? (light ? 'bg-emerald-700 text-[#fff]' : 'bg-white text-black') : soft}`}>{l}</button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5 p-3 pb-1" role="group" aria-label="Kas bölgeleri">
            {REGIONS.filter((r) => r.group === group).map((r) => {
              const s = status(r.id), on = r.id === region;
              return (
                <button key={r.id} type="button" aria-pressed={on} onClick={() => setRegion(r.id)}
                  className={`flex items-center gap-1.5 px-3 min-h-[40px] rounded-full text-xs font-bold border ${on ? 'bg-emerald-500/15 border-emerald-500 ' + (light ? 'text-emerald-800' : 'text-emerald-300') : light ? 'bg-white border-zinc-200 text-zinc-700' : 'border-white/10 text-gray-300'}`}>
                  <span className={`w-2 h-2 rounded-full ${s.dot}`} aria-hidden />
                  <span>{r.label}</span>
                  <span className="sr-only">, {s.text}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <p className={`text-[11px] ${soft}`}>{status(region).text}</p>
            <button type="button" aria-pressed={selected.has(region)} onClick={() => onToggle(region)}
              className={`px-3 min-h-[36px] rounded-xl text-[11px] font-bold border ${selected.has(region) ? 'bg-emerald-500 border-emerald-500 text-black' : light ? 'bg-white border-zinc-200 text-zinc-700' : 'border-white/10 text-gray-300'}`}>
              {selected.has(region) ? 'Antrenmana eklendi' : 'Antrenmana ekle'}
            </button>
          </div>

          <ul className="max-h-[46vh] overflow-y-auto overscroll-contain px-2 pb-2 space-y-1">
            {list.map((e) => {
              const on = demo?.name === e.name;
              return (
                <li key={e.name}>
                  <button type="button" onClick={() => { onPlay(e.name); onOpen(false); }} aria-current={on || undefined}
                    className={`w-full flex items-center gap-3 px-2.5 min-h-[52px] rounded-xl text-left ${on ? 'bg-emerald-500/15' : light ? 'active:bg-zinc-100' : 'active:bg-white/5'}`}>
                    <span className="w-9 h-9 shrink-0 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center"><Play className="w-4 h-4 fill-current" aria-hidden /></span>
                    <span className="flex-1 min-w-0">
                      <span className={`block text-[13px] font-bold truncate ${strong}`}>{e.name}</span>
                      <span className={`block text-[11px] ${soft}`}><span>{EQUIPMENT_LABEL[e.equipment]}</span> · <span>{e.setsReps}</span></span>
                    </span>
                    {e.regions[0] !== region && <span className={`shrink-0 text-[10px] font-bold ${soft}`}>Yardımcı kas</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
