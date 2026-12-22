import { PlayCircle } from 'lucide-react';
import { matchExercise } from '../data/exercises';

/** Hareketi 3B figürde açan düğme; figürün bilmediği harekette hiç görünmez. */
export default function WatchMove({ name, onShow, withName }: { name: string; onShow?: (name: string) => void; withName?: boolean }) {
  const hit = onShow ? matchExercise(name) : null;
  if (!hit) return null;
  return (
    <button type="button" onClick={() => onShow!(hit.name)}
      className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-emerald-500/15 text-emerald-300 text-[11px] font-bold">
      <PlayCircle className="w-4 h-4 shrink-0" aria-hidden /> {withName ? <span>{hit.name}</span> : <span>Nasıl yapılır, izle</span>}
    </button>
  );
}
