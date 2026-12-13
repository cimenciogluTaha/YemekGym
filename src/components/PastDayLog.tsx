// Geçmiş güne kayıt: son 7 günden birine unutulan öğünü ya da egzersizi ekle, yanlış girileni sil.
import { useEffect, useState } from 'react';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { auth } from '../firebase';
import { daysAgo, editPastDay, frequentFoods, readLog } from '../utils/logStore';
import { LOCALE, t } from '../i18n';
import { tap } from '../utils/native';
import type { DailyLog } from '../types';

const DAYS = [1, 2, 3, 4, 5, 6, 7];
const label = (n: number) => n === 1 ? t('Dün') : new Date(daysAgo(n) + 'T12:00').toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric' });
const num = (s: string) => { const v = Number(s.replace(',', '.')); return Number.isFinite(v) && v >= 0 ? Math.round(v) : NaN; };

export default function PastDayLog() {
  const [open, setOpen] = useState(false);
  const [ago, setAgo] = useState(1);
  const [log, setLog] = useState<DailyLog | null>(null);
  const [kind, setKind] = useState<'food' | 'exercise'>('food');
  const [f, setF] = useState({ name: '', kcal: '', p: '', c: '', y: '', min: '', time: '13:00' });
  const [busy, setBusy] = useState(false);
  const date = daysAgo(ago);

  useEffect(() => { if (open) setLog(readLog(date)); }, [open, date]);

  const save = async (change: (l: DailyLog) => DailyLog, msg: string) => {
    setBusy(true);
    try {
      setLog(await editPastDay(auth.currentUser?.uid ?? null, date, change));
      tap('success');
      toast.success(msg);
    } catch (e: any) {
      toast.error(e?.message || 'Kaydedilemedi. Tekrar dene.');
    } finally { setBusy(false); }
  };

  const add = () => {
    const name = f.name.trim().slice(0, 100);
    const kcal = num(f.kcal);
    if (!name || Number.isNaN(kcal)) { toast.error('Ad ve kalori gerekli.'); return; }
    const id = `past-${Date.now().toString(36)}`;
    if (kind === 'food') {
      const g = (s: string) => (s.trim() ? (Number.isNaN(num(s)) ? 0 : num(s)) : 0);
      save((l) => ({ ...l, foodLogs: [...(l.foodLogs ?? []), { id, name, calories: kcal, protein: g(f.p), carbs: g(f.c), fat: g(f.y), time: f.time }] }), 'Geçmiş güne eklendi.');
    } else {
      const min = num(f.min);
      save((l) => ({ ...l, exerciseLogs: [...(l.exerciseLogs ?? []), { id, name, caloriesBurned: kcal, duration: Number.isNaN(min) ? 0 : min, time: f.time }] }), 'Geçmiş güne eklendi.');
    }
    setF((x) => ({ ...x, name: '', kcal: '', p: '', c: '', y: '', min: '' }));
  };

  const pick = (q: ReturnType<typeof frequentFoods>[number]) => setF((x) => ({ ...x, name: q.name, kcal: String(q.calories), p: String(q.protein), c: String(q.carbs), y: String(q.fat) }));

  const input = 'w-full bg-[#0A0C10] border border-white/10 rounded-xl py-2 px-3 text-sm text-white min-w-0';

  if (!open) return (
    <button type="button" onClick={() => setOpen(true)} className="w-full mt-3 py-2.5 rounded-xl bg-white/5 text-gray-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
      <CalendarClock className="w-4 h-4" /> Geçmiş güne ekle
    </button>
  );

  const items = [...(log?.foodLogs ?? []).map((x) => ({ ...x, k: 'food' as const, kcal: x.calories })), ...(log?.exerciseLogs ?? []).map((x) => ({ ...x, k: 'exercise' as const, kcal: x.caloriesBurned }))];

  return (
    <div className="mt-3 p-4 rounded-2xl border border-white/10 bg-black/20 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-white flex items-center gap-2"><CalendarClock className="w-4 h-4 text-emerald-400" /> Geçmiş güne ekle</p>
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-gray-400 cursor-pointer">Kapat</button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1" data-no-swipe role="group" aria-label="Gün seç">
        {DAYS.map((n) => (
          <button key={n} type="button" aria-pressed={ago === n} onClick={() => setAgo(n)} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${ago === n ? 'bg-emerald-500 text-black' : 'bg-white/5 text-gray-300'}`}>{label(n)}</button>
        ))}
      </div>

      <div className="space-y-1.5">
        {items.length === 0 ? <p className="text-xs text-gray-500">Bu gün için kayıt yok.</p> : items.map((x) => (
          <div key={x.id} className="flex items-center justify-between gap-2 text-xs bg-white/5 rounded-lg px-3 py-2">
            <span className="text-gray-200 truncate min-w-0">{x.time} · {x.name}</span>
            <span className="flex items-center gap-2 shrink-0">
              <span className={x.k === 'food' ? 'text-emerald-400' : 'text-orange-400'}>{x.k === 'food' ? '+' : '−'}{x.kcal} kcal</span>
              <button type="button" disabled={busy} aria-label={`${x.name} sil`} onClick={() => save((l) => x.k === 'food' ? { ...l, foodLogs: l.foodLogs.filter((i) => i.id !== x.id) } : { ...l, exerciseLogs: l.exerciseLogs.filter((i) => i.id !== x.id) }, 'Kayıt silindi.')} className="text-gray-500 hover:text-rose-400 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Kayıt türü">
        {(['food', 'exercise'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${kind === k ? 'bg-white/15 text-white' : 'bg-white/5 text-gray-400'}`}>{k === 'food' ? 'Öğün' : 'Egzersiz'}</button>
        ))}
      </div>
      {kind === 'food' && (() => { const q = frequentFoods(30, 6); return q.length ? (
        <div className="flex gap-1.5 overflow-x-auto pb-1" data-no-swipe>
          {q.map((x) => <button key={x.name} type="button" onClick={() => pick(x)} className="shrink-0 px-2.5 py-1 rounded-full bg-white/5 text-[11px] text-gray-300 cursor-pointer" data-i18n-skip>{x.name}</button>)}
        </div>) : null; })()}
      <div className="grid grid-cols-3 gap-1.5">
        <input className={`${input} col-span-2`} placeholder={kind === 'food' ? 'Ne yedin?' : 'Ne yaptın?'} value={f.name} maxLength={100} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Yiyecek ya da egzersiz adı" />
        <input className={input} type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} aria-label="Kayıt saati" />
        <input className={input} inputMode="numeric" placeholder="kcal" value={f.kcal} onChange={(e) => setF({ ...f, kcal: e.target.value })} aria-label="Kalori" />
        {kind === 'food' ? <>
          <input className={input} inputMode="numeric" placeholder="P (g)" value={f.p} onChange={(e) => setF({ ...f, p: e.target.value })} aria-label="Protein (g)" />
          <input className={input} inputMode="numeric" placeholder="K (g)" value={f.c} onChange={(e) => setF({ ...f, c: e.target.value })} aria-label="Karbonhidrat (g)" />
          <input className={input} inputMode="numeric" placeholder="Y (g)" value={f.y} onChange={(e) => setF({ ...f, y: e.target.value })} aria-label="Yağ (g)" />
        </> : <input className={`${input} col-span-2`} inputMode="numeric" placeholder="Süre (dk)" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} aria-label="Süre (dk)" />}
      </div>
      <button type="button" disabled={busy} onClick={add} className="w-full py-2.5 rounded-xl bg-emerald-500 text-black text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer">
        <Plus className="w-4 h-4" /> {t('{day} için ekle', { day: label(ago) })}
      </button>
    </div>
  );
}
