import { useMemo, useState } from 'react';
import { Dumbbell, Trophy, Plus, Trash2, TrendingUp, CalendarRange } from 'lucide-react';
import toast from 'react-hot-toast';
import { estimate1RM, suggestNextSet, deloadTarget } from '../utils/progress';
import { currentBlock, BLOCK_RESTART_KEY } from '../utils/training';
import { LOCALE } from '../i18n';
import { tap } from '../utils/native';
import CountUp from './CountUp';

const KEY = 'vitacore_strength_log';
const MAX_ENTRIES = 300;
const SUGGESTIONS = ['Bench Press', 'Squat', 'Deadlift', 'Overhead Press', 'Barbell Row', 'Lat Pulldown', 'Leg Press', 'Biceps Curl', 'Hip Thrust', 'Barfiks'];

interface Lift { id: string; exercise: string; kg: number; reps: number; date: string }

function load(): Lift[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter(l => l && typeof l.exercise === 'string' && l.kg > 0 && l.reps > 0) : [];
  } catch { return []; }
}

const today = () => {
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
const fmt = (iso: string) => new Date(iso + 'T00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });

/** Kaldırış kaydı: her hareket için en iyi tahmini 1RM (Epley) ve rekor kutlaması. */
export default function StrengthPRs() {
  const [lifts, setLifts] = useState<Lift[]>(load);
  const [exercise, setExercise] = useState('');
  const [kg, setKg] = useState('');
  const [reps, setReps] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [hit, setHit] = useState<string | null>(null); // az önce rekor kırılan hareket

  const save = (next: Lift[]) => { setLifts(next); localStorage.setItem(KEY, JSON.stringify(next)); };

  const groups = useMemo(() => {
    const m = new Map<string, { name: string; best: Lift; bestRm: number; list: Lift[] }>();
    for (const l of lifts) {
      const k = norm(l.exercise);
      const rm = estimate1RM(l.kg, l.reps);
      const g = m.get(k);
      if (!g) m.set(k, { name: l.exercise, best: l, bestRm: rm, list: [l] });
      else { g.list.push(l); if (rm > g.bestRm) { g.best = l; g.bestRm = rm; } }
    }
    return [...m.entries()]
      .map(([k, g]) => ({ key: k, ...g, list: g.list.sort((a, b) => b.date.localeCompare(a.date)) }))
      .sort((a, b) => b.list[0].date.localeCompare(a.list[0].date));
  }, [lifts]);

  const add = () => {
    const name = exercise.trim().replace(/\s+/g, ' ');
    const w = parseFloat(kg.replace(',', '.'));
    const r = parseInt(reps, 10);
    if (!name || name.length > 40) return toast.error('Hareket adını yaz (en fazla 40 harf).');
    if (!(w > 0 && w <= 500)) return toast.error('Ağırlık 0–500 kg arasında olmalı.');
    if (!(r >= 1 && r <= 50)) return toast.error('Tekrar 1–50 arasında olmalı.');
    const rm = estimate1RM(w, r);
    const prev = groups.find(g => g.key === norm(name));
    const entry: Lift = { id: `${Date.now()}`, exercise: prev?.name ?? name, kg: w, reps: r, date: today() };
    save([entry, ...lifts].slice(0, MAX_ENTRIES));
    const record = !!prev && rm > prev.bestRm;
    setHit(record ? prev.key : null);
    if (record) tap('success');
    if (prev && rm > prev.bestRm) toast.success(`Yeni rekor! ${entry.exercise}: tahmini 1RM ${rm} kg (önceki ${prev.bestRm})`, { icon: '🏆' });
    else if (!prev) toast.success(`${entry.exercise} eklendi. İlk rekorun: ${rm} kg`);
    else toast.success('Set kaydedildi.');
    setKg(''); setReps('');
  };

  const remove = (id: string) => save(lifts.filter(l => l.id !== id));
  const [restartTick, setRestartTick] = useState(0);
  const block = useMemo(() => currentBlock(Date.now(), lifts), [lifts, restartTick]);
  const restartBlock = () => {
    localStorage.setItem(BLOCK_RESTART_KEY, String(Date.now()));
    setRestartTick((t) => t + 1);
    toast('Yeni yüklenme bloğu bugünden başladı.');
  };
  const fmtDay = (t: number) => new Date(t).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
  const input = 'w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-3 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-violet-400/50';

  return (
    <div className="rounded-3xl border border-white/5 bg-[#121620] p-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-violet-500/15 flex items-center justify-center">
          <Dumbbell className="w-5 h-5 text-violet-400" aria-hidden />
        </div>
        <div>
          <h3 className="text-base font-black text-white">Güç rekorları</h3>
          <p className="text-[11px] text-gray-400">En iyi setini kaydet; tahmini 1 tekrar maksimumun (1RM) hesaplanır</p>
        </div>
      </div>

      {block && (
        <div className={`rounded-2xl p-4 border ${block.deload ? 'bg-sky-500/10 border-sky-500/20' : 'bg-white/[0.03] border-white/5'}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-300 flex items-center gap-1.5">
              <CalendarRange className="w-3.5 h-3.5" aria-hidden /> Yüklenme bloğu · Hafta {block.week}/4
            </p>
            <button type="button" onClick={restartBlock} className="text-[11px] text-gray-400 underline min-h-[32px] px-1">Yeniden başlat</button>
          </div>
          <div className="flex gap-1 mt-2" aria-hidden>
            {[1, 2, 3, 4].map((w) => (
              <div key={w} className={`h-1.5 flex-1 rounded-full ${w === 4 ? (w <= block.week ? 'bg-sky-400' : 'bg-sky-400/20') : w <= block.week ? 'bg-violet-400' : 'bg-white/10'}`} />
            ))}
          </div>
          <p className="text-[11px] text-gray-400 mt-2">
            {block.deload
              ? 'Deload haftası: set sayısını yarıya indir, ağırlıkları ~%10 azalt. Vücudun toparlanıp bir sonraki blokta daha güçlü döner. Canlı seans bunu otomatik uygular.'
              : `Yüklenme haftası: her antrenmanda bir tekrar ya da biraz ağırlık ekle. Deload haftası ${fmtDay(block.deloadStartsAt)} başlıyor.`}
          </p>
        </div>
      )}

      <div className="space-y-2">
        <input className={input} list="yg-lift-names" value={exercise} onChange={e => setExercise(e.target.value)} placeholder="Hareket (örn. Bench Press)" maxLength={40} aria-label="Hareket" />
        <datalist id="yg-lift-names">{SUGGESTIONS.map(s => <option key={s} value={s} />)}</datalist>
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
          <input className={input} inputMode="decimal" value={kg} onChange={e => setKg(e.target.value)} placeholder="kg" aria-label="Ağırlık (kg)" />
          <input className={input} inputMode="numeric" value={reps} onChange={e => setReps(e.target.value)} placeholder="tekrar" aria-label="Tekrar" onKeyDown={e => e.key === 'Enter' && add()} />
          <button type="button" onClick={add} className="px-4 rounded-xl bg-violet-500 text-white font-extrabold text-sm flex items-center gap-1" aria-label="Seti kaydet">
            <Plus className="w-4 h-4" /> Ekle
          </button>
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="text-xs text-gray-500 text-center py-6">Henüz kayıt yok. Antrenmandan sonra en ağır setini ekle.</p>
      ) : (
        <ul className="space-y-2">
          {groups.map(g => (
            <li key={g.key === hit ? `${g.key}-${g.bestRm}` : g.key} className={`rounded-2xl bg-white/[0.03] border border-white/5 ${g.key === hit ? 'pr-hit' : ''}`}>
              <button type="button" onClick={() => setOpen(open === g.key ? null : g.key)} className="w-full flex items-center justify-between p-4 text-left" aria-expanded={open === g.key}>
                <div>
                  <p className="text-sm font-black text-white">{g.name}</p>
                  <p className="text-[11px] text-gray-400">En iyi: {g.best.kg} kg × {g.best.reps} · {fmt(g.best.date)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-amber-500 font-bold uppercase flex items-center gap-1 justify-end"><Trophy className="w-3 h-3" aria-hidden /> 1RM</p>
                  <p className="text-lg font-black text-white"><CountUp value={g.bestRm} /> kg</p>
                </div>
              </button>
              {open === g.key && (() => {
                const next = block?.deload
                  ? { ...deloadTarget(g.list[0].kg, g.list[0].reps, 1), note: 'Deload haftası: hafif tut, tükenişe gitme; gelecek hafta kaldığın yerden devam.' }
                  : suggestNextSet(g.name, g.list);
                return next ? (
                  <div className="unfold mx-4 mb-2 rounded-xl bg-violet-500/10 border border-violet-500/20 p-3">
                    <p className="text-[11px] font-bold text-violet-300 flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5" aria-hidden /> Sonraki antrenman: {next.kg} kg × {next.reps}
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5">{next.note}</p>
                    <button type="button" onClick={() => { setExercise(g.name); setKg(String(next.kg)); setReps(String(next.reps)); }}
                      className="mt-2 min-h-[32px] px-3 rounded-lg bg-violet-500/20 text-violet-200 text-[11px] font-bold">
                      Forma doldur
                    </button>
                  </div>
                ) : null;
              })()}
              {open === g.key && (
                <ul className="unfold px-4 pb-3 space-y-1">
                  {g.list.slice(0, 10).map(l => (
                    <li key={l.id} className="flex items-center justify-between text-xs text-gray-300 py-1 border-t border-white/5">
                      <span>{fmt(l.date)} · {l.kg} kg × {l.reps} <span className="text-gray-500">(≈{estimate1RM(l.kg, l.reps)})</span></span>
                      <button type="button" onClick={() => remove(l.id)} className="p-2 -m-1 text-gray-500 hover:text-rose-400" aria-label="Kaydı sil">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[10px] text-gray-500">Tahmin Epley formülüyle yapılır; 12 tekrardan yüksek setlerde güvenilirliği düşer. Gerçek maksimumu denemeden önce ısın ve yardımcı (spotter) kullan.</p>
    </div>
  );
}
