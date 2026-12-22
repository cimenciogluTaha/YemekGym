// Canlı antrenman seansı: her hareket için set satırları (kg × tekrar), önceki kayda göre önerilen ağırlık,
// set tamamlanınca dinlenme sayacı. Sayaç bitiş zamanına bağlıdır: ekran kapanıp açılınca kaymaz; telefonda
// süre bitince bildirim + titreşim gelir. Seans sonunda setler güç kaydına ve kas haritasına işlenir.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Check, ArrowRight, ArrowLeft, Coffee, Award, Plus, Minus, X, Lightbulb, Volume2, VolumeX } from 'lucide-react';
import type { Workout } from '../types';
import { parseSetsReps, prefillSet, readLifts, currentBlock, type SetEntry } from '../utils/training';
import { deloadTarget } from '../utils/progress';
import { EXERCISES } from '../data/exercises';
import { scheduleRestEnd, cancelRestEnd } from '../utils/reminders';
import { tap } from '../utils/native';
import { speak, stopSpeaking, ttsSupported } from '../utils/tts';
import { useKeepAwake } from '../utils/keepAwake';
import { isBarbell } from '../utils/plates';
import BarbellHelper from './BarbellHelper';
import LivePace from './LivePace';
import { VOICE_COACH_KEY, exerciseIntro, setDone, restOver, restWarning, REST_WARN_SEC } from '../utils/voiceCoach';

interface Props {
  workout: Workout;
  onComplete: (elapsedMin: number, caloriesBurned: number, sets: SetEntry[]) => void;
  onCancel: () => void;
  triggerNotification: (msg: string) => void;
}

interface Row { kg: string; reps: string; done: boolean; t: number }

/** Süren seansın durumu: başka sekmeye geçip dönünce işaretli setler, süre ve dinlenme kaybolmasın */
interface Draft { rows: Row[][]; idx: number; startedAt: number; pausedMs: number; pauseStart: number | null; restEnd: number | null }
const drafts = new WeakMap<Workout, Draft>();

const fmt = (secs: number) => `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
const num = (s: string) => parseFloat(s.replace(',', '.'));

export default function ActiveWorkoutSession({ workout, onComplete, onCancel, triggerNotification }: Props) {
  const lifts = useMemo(readLifts, []);
  // Planlı yüklenme bloğu: 4. hafta deload (set sayısı yarıya, ağırlık ~%10 aşağı)
  const block = useMemo(() => currentBlock(Date.now(), lifts), [lifts]);
  const deload = !!block?.deload;
  const plan = useMemo(() => workout.exercises.map((ex) => {
    const p = parseSetsReps(ex.setsReps);
    const def = EXERCISES.find((e) => e.name.toLocaleLowerCase('tr-TR') === ex.name.trim().toLocaleLowerCase('tr-TR'));
    const pre = prefillSet(ex.name, lifts, p.reps, deload);
    // Ağırlıklı mı: kütüphanede tanımlıysa ona, değilse geçmiş kayda göre
    const weighted = def ? def.weighted : pre.kg != null;
    const sets = deload ? deloadTarget(0, 0, p.sets).sets : p.sets;
    return { ...p, sets, weighted, note: pre.note, kg: pre.kg, reps: pre.reps };
  }), [workout, lifts, deload]);

  const [draft] = useState(() => drafts.get(workout));
  const [rows, setRows] = useState<Row[][]>(() => draft?.rows ?? plan.map((p) =>
    Array.from({ length: p.sets }, () => ({ kg: p.kg != null ? String(p.kg) : '', reps: p.reps != null ? String(p.reps) : '', done: false, t: 0 }))));
  const [idx, setIdx] = useState(draft?.idx ?? 0);
  const [startedAt] = useState(() => draft?.startedAt ?? Date.now());
  const [pausedMs, setPausedMs] = useState(draft?.pausedMs ?? 0);
  const [pauseStart, setPauseStart] = useState<number | null>(draft?.pauseStart ?? null);
  const [restDur, setRestDur] = useState(() => Number(localStorage.getItem('yemekgym_rest_sec')) || 90);
  const [restEnd, setRestEnd] = useState<number | null>(draft?.restEnd ?? null);
  const [restTotal, setRestTotal] = useState(restDur); // halkanın tamamı
  const lastIdx = useRef(draft?.idx ?? 0);
  const dir = idx < lastIdx.current ? -1 : 1;
  useEffect(() => { lastIdx.current = idx; }, [idx]);
  useEffect(() => { drafts.set(workout, { rows, idx, startedAt, pausedMs, pauseStart, restEnd }); }, [workout, rows, idx, startedAt, pausedMs, pauseStart, restEnd]);
  const [now, setNow] = useState(Date.now());
  const [confirmCancel, setConfirmCancel] = useState(false);
  // Seans açıkken ekran kararmasın (kapanınca/bitince bırakılır)
  useKeepAwake(true);
  // Sesli koç: setleri ve dinlenme bitişini Türkçe seslendirir (tercih saklanır, varsayılan kapalı)
  const [voice, setVoice] = useState(() => localStorage.getItem(VOICE_COACH_KEY) === '1');
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const say = (text: string) => { if (voiceRef.current) speak(text).catch(() => {}); };
  const toggleVoice = () => {
    const v = !voice;
    setVoice(v);
    localStorage.setItem(VOICE_COACH_KEY, v ? '1' : '0');
    if (!v) stopSpeaking().catch(() => {});
  };
  useEffect(() => () => { stopSpeaking().catch(() => {}); }, []);

  // Saat: bitiş zamanından hesaplanır (arka planda kalınca da doğru)
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 500);
    const vis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
  }, []);
  const restLeft = restEnd ? Math.max(0, Math.ceil((restEnd - now) / 1000)) : 0;
  const ended = useRef(false);
  const warned = useRef(false);
  useEffect(() => {
    if (restEnd && restLeft === 0 && !ended.current) {
      ended.current = true;
      setRestEnd(null);
      if (document.visibilityState === 'visible') {
        tap('success'); navigator.vibrate?.([200, 100, 200]);
        // Ekrandayken bitti: kesin alarm izni yoksa bildirim gecikip sonradan düşebilir, iptal et
        cancelRestEnd();
      }
      const s = rows[idx]?.findIndex((r) => !r.done) ?? -1;
      if (s >= 0 && Date.now() - restEnd < 5000) say(restOver(workout.exercises[idx].name, s + 1, num(rows[idx][s].reps) || plan[idx].reps, num(rows[idx][s].kg) || null));
    }
    if (restEnd && restLeft === REST_WARN_SEC && !warned.current && (restEnd - Date.now()) / 1000 <= REST_WARN_SEC + 1) {
      warned.current = true;
      say(restWarning());
    }
  }, [restEnd, restLeft]);
  // Hareket değişince (ve seans başında) sıradakini duyur
  useEffect(() => {
    if (!voice) return;
    const s = rows[idx]?.findIndex((r) => !r.done) ?? -1;
    if (s < 0) return;
    say(exerciseIntro(workout.exercises[idx].name, plan[idx].sets, plan[idx].reps, num(rows[idx][s].kg) || plan[idx].kg, plan[idx].timed, idx === 0 && s === 0));
  }, [idx, voice]);

  const elapsed = Math.max(0, Math.floor((now - startedAt - pausedMs - (pauseStart ? now - pauseStart : 0)) / 1000));
  const togglePause = () => {
    if (pauseStart) { setPausedMs((p) => p + Date.now() - pauseStart); setPauseStart(null); }
    else setPauseStart(Date.now());
  };

  const startRest = (sec = restDur) => {
    const at = Date.now() + sec * 1000;
    ended.current = false;
    warned.current = sec <= REST_WARN_SEC + 5; // kısa dinlenmede uyarı gereksiz
    setRestEnd(at);
    setRestTotal(sec);
    scheduleRestEnd(at, workout.exercises[idx]?.name);
  };
  const skipRest = () => { setRestEnd(null); cancelRestEnd(); };
  const pickRest = (sec: number) => {
    setRestDur(sec);
    localStorage.setItem('yemekgym_rest_sec', String(sec));
  };

  const setRow = (e: number, s: number, patch: Partial<Row>) =>
    setRows((r) => r.map((sets, i) => (i !== e ? sets : sets.map((row, j) => (j === s ? { ...row, ...patch } : row)))));

  const completeSet = (e: number, s: number) => {
    const row = rows[e][s];
    if (row.done) { setRow(e, s, { done: false }); return; }
    const reps = parseInt(row.reps, 10);
    if (!plan[e].timed && !(reps >= 1 && reps <= 100)) { triggerNotification('Tekrar sayısını gir (1–100).'); return; }
    if (plan[e].weighted && row.kg && !(num(row.kg) >= 0 && num(row.kg) <= 500)) { triggerNotification('Ağırlık 0–500 kg arasında olmalı.'); return; }
    tap('light');
    setRow(e, s, { done: true, t: Date.now() });
    // Sonraki boş setin ağırlığını bu setten al
    const nxt = rows[e][s + 1];
    if (nxt && !nxt.done && !nxt.kg && row.kg) setRow(e, s + 1, { kg: row.kg });
    const lastOfExercise = rows[e].every((r, j) => j === s || r.done);
    const allDone = rows.every((sr, i) => sr.every((r, j) => r.done || (i === e && j === s)));
    if (lastOfExercise && e < rows.length - 1) setTimeout(() => setIdx(e + 1), 400);
    if (!(lastOfExercise && e === rows.length - 1)) startRest();
    // Hareket bitince sıradakini idx değişimi duyurur; burada yalnızca set içi bilgi
    if (allDone || !lastOfExercise || e === rows.length - 1) say(setDone(lastOfExercise && e === rows.length - 1 ? null : restDur, lastOfExercise, allDone));
  };
  const addSet = (e: number) => setRows((r) => r.map((sets, i) => (i !== e || sets.length >= 10 ? sets : [...sets, { ...sets[sets.length - 1], done: false, t: 0 }])));
  const removeSet = (e: number) => setRows((r) => r.map((sets, i) => (i !== e || sets.length <= 1 ? sets : sets.slice(0, -1))));

  const doneSets = rows.flat().filter((r) => r.done).length;
  const totalSets = rows.flat().length;
  const pct = Math.round((doneSets / Math.max(1, totalSets)) * 100);

  const finish = () => {
    const sets: SetEntry[] = [];
    rows.forEach((sr, e) => sr.forEach((r) => {
      if (!r.done) return;
      const reps = plan[e].timed ? 1 : parseInt(r.reps, 10);
      sets.push({ t: r.t || Date.now(), exercise: workout.exercises[e].name, kg: plan[e].weighted && r.kg ? num(r.kg) : 0, reps });
    }));
    cancelRestEnd();
    drafts.delete(workout);
    const min = Math.max(1, Math.round(elapsed / 60));
    const ratio = Math.min(2, min / (workout.totalDuration || 30));
    onComplete(min, Math.round(workout.caloriesBurned * (ratio || 1)), sets);
  };

  const ex = workout.exercises[idx];
  const p = plan[idx];
  const cols = p.weighted ? 'grid-cols-[2rem_1fr_1fr_3rem]' : 'grid-cols-[2rem_1fr_3rem]';
  const input = 'w-full min-h-[44px] bg-black/30 border border-white/10 rounded-xl px-2 text-center text-base font-bold text-white focus:outline-none focus:border-emerald-500 disabled:opacity-70';

  return (
    <div className="workout-live max-w-lg mx-auto bg-[#111319] border border-emerald-500/30 rounded-3xl p-4 sm:p-6 shadow-2xl my-2">
      {/* Üst bilgi: ad, süre, duraklat */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider">
            Canlı seans{block ? ` · Blok haftası ${block.week}/4` : ''}
          </span>
          {deload && (
            <span className="ml-2 text-[10px] font-bold text-sky-200 bg-sky-500/15 rounded-md px-1.5 py-0.5" title="Bu hafta set sayısı yarıya, ağırlıklar ~%10 aşağı">
              Deload haftası
            </span>
          )}
          <h3 className="text-lg font-black text-white truncate">{workout.workoutName}</h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {ttsSupported() && (
            <button type="button" onClick={toggleVoice} aria-pressed={voice} aria-label={voice ? 'Sesli koçu kapat' : 'Sesli koçu aç'}
              title="Sesli koç"
              className={`w-11 h-11 rounded-xl flex items-center justify-center ${voice ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-gray-400'}`}>
              {voice ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          )}
          <span className="text-xl font-black font-mono text-emerald-400 tabular-nums" role="timer" aria-label={`Geçen süre ${fmt(elapsed)}`}>{fmt(elapsed)}</span>
          <button type="button" onClick={togglePause} aria-label={pauseStart ? 'Devam et' : 'Duraklat'}
            className={`w-11 h-11 rounded-xl flex items-center justify-center ${pauseStart ? 'bg-emerald-500 text-black' : 'bg-amber-500/15 text-amber-400'}`}>
            {pauseStart ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="mt-3 h-2 bg-black/40 rounded-full overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Seans ilerlemesi">
        <div className="h-full bg-emerald-400 rounded-full transition-all" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[11px] text-gray-400 mt-1">{doneSets}/{totalSets} set tamamlandı</p>

      {/* Dinlenme sayacı */}
      {restEnd ? (
        <div className="mt-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between" aria-live="polite">
          <div className="flex items-center gap-3">
            <div className="rest-ring" data-soon={restLeft <= 3 || undefined}>
              <svg viewBox="0 0 72 72" aria-hidden>
                <circle className="track" cx="36" cy="36" r="32" />
                <circle className="left" cx="36" cy="36" r="32" pathLength={100} strokeDasharray="100 100" strokeDashoffset={100 * (1 - Math.min(1, Math.max(0, (restEnd - now) / 1000 / restTotal)))} />
              </svg>
              <span className="text-lg font-black text-amber-400 tabular-nums">{fmt(restLeft)}</span>
            </div>
            <p className="text-sm text-gray-300 font-semibold">Dinlenme</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => startRest(restLeft + 15)} className="px-3 min-h-[40px] rounded-xl bg-white/5 text-gray-200 text-xs font-bold">+15 sn</button>
            <button type="button" onClick={skipRest} className="px-3 min-h-[40px] rounded-xl bg-amber-500 text-black text-xs font-extrabold">Atla</button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-400">
          <Coffee className="w-4 h-4 text-amber-400" aria-hidden /> Set arası:
          {[60, 90, 120, 180].map((s) => (
            <button key={s} type="button" onClick={() => pickRest(s)} aria-pressed={restDur === s}
              className={`px-2.5 min-h-[32px] rounded-lg font-bold ${restDur === s ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300'}`}>
              {s < 120 ? `${s} sn` : `${s / 60} dk`}
            </button>
          ))}
        </div>
      )}

      {/* Aktif hareket */}
      <div className="mt-4 p-4 rounded-2xl bg-[#181C25] border border-white/5">
        <span className="text-[10px] text-gray-500 font-bold">Hareket {idx + 1}/{workout.exercises.length}</span>
        <h4 key={idx} data-dir={dir} className="step-in text-xl font-black text-white leading-snug">{ex.name}</h4>
        <span className="text-xs text-emerald-400 font-bold">Hedef: {ex.setsReps}</span>
        {ex.instructions && <p className="text-xs text-gray-400 mt-2 leading-relaxed">{ex.instructions}</p>}
        {p.note && (
          <p className="mt-2 text-[11px] text-sky-300 bg-sky-500/10 rounded-xl p-2 flex gap-1.5"><Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden />{p.note}</p>
        )}

        {(() => {
          const s = rows[idx].findIndex((r) => !r.done);
          return <LivePace name={ex.name} setsReps={ex.setsReps} set={s < 0 ? null : s} reps={s < 0 ? null : parseInt(rows[idx][s].reps, 10) || null}
            timed={p.timed} paused={!!pauseStart} resting={!!restEnd} onStart={skipRest} say={say} />;
        })()}

        {/* Set satırları */}
        <div key={`sets-${idx}`} data-dir={dir} className="step-in mt-3 space-y-2">
          <div className={`grid gap-2 text-[10px] font-bold text-gray-500 uppercase px-1 ${cols}`}>
            <span>Set</span>{p.weighted && <span className="text-center">kg</span>}<span className="text-center">{p.timed ? 'Süre' : 'Tekrar'}</span><span />
          </div>
          {rows[idx].map((r, s) => (
            <div key={s} data-just={(r.done && now - r.t < 900) || undefined} className={`set-row grid gap-2 items-center ${cols}`}>
              <span className="text-sm font-black text-gray-400 text-center">{s + 1}</span>
              {p.weighted && (
                <input inputMode="decimal" aria-label={`Set ${s + 1} ağırlık (kg)`} value={r.kg} disabled={r.done} placeholder="kg"
                  onChange={(e) => setRow(idx, s, { kg: e.target.value.replace(/[^\d.,]/g, '').slice(0, 5) })} className={input} />
              )}
              {p.timed ? (
                <span className="text-center text-sm font-bold text-gray-300">{ex.setsReps.replace(/^\d+\s*x\s*/i, '')}</span>
              ) : (
                <input inputMode="numeric" aria-label={`Set ${s + 1} tekrar`} value={r.reps} disabled={r.done} placeholder="tekrar"
                  onChange={(e) => setRow(idx, s, { reps: e.target.value.replace(/\D/g, '').slice(0, 3) })} className={input} />
              )}
              <button type="button" onClick={() => completeSet(idx, s)} aria-pressed={r.done} aria-label={r.done ? `Set ${s + 1} tamamlandı, geri al` : `Set ${s + 1} tamamla`}
                className={`w-12 h-11 rounded-xl flex items-center justify-center ${r.done && now - r.t < 900 ? 'set-pop ' : ''}${r.done ? 'bg-emerald-500 text-black' : 'bg-white/5 text-gray-300 border border-white/10'}`}>
                <Check className="w-5 h-5" />
              </button>
            </div>
          ))}
          {p.weighted && isBarbell(ex.name) && (() => {
            // Sıradaki (yapılmamış) setin ağırlığı; hepsi bittiyse sonuncusu
            const next = rows[idx].find((r) => !r.done) ?? rows[idx][rows[idx].length - 1];
            const k = num(next?.kg ?? '');
            return <BarbellHelper kg={Number.isFinite(k) && k > 0 ? k : null} exercise={ex.name} />;
          })()}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => addSet(idx)} className="flex items-center gap-1 px-3 min-h-[36px] rounded-xl bg-white/5 text-gray-300 text-xs font-bold"><Plus className="w-3.5 h-3.5" aria-hidden /> Set ekle</button>
            {rows[idx].length > 1 && <button type="button" onClick={() => removeSet(idx)} className="flex items-center gap-1 px-3 min-h-[36px] rounded-xl bg-white/5 text-gray-400 text-xs font-bold"><Minus className="w-3.5 h-3.5" aria-hidden /> Set sil</button>}
          </div>
        </div>

        <div className="flex gap-2 mt-4">
          <button type="button" disabled={idx === 0} onClick={() => setIdx(idx - 1)} aria-label="Önceki hareket"
            className="px-4 min-h-[44px] rounded-xl bg-white/5 text-gray-300 disabled:opacity-30"><ArrowLeft className="w-4 h-4" /></button>
          <button type="button" disabled={idx === workout.exercises.length - 1} onClick={() => setIdx(idx + 1)}
            className="flex-1 min-h-[44px] rounded-xl bg-white/5 text-gray-200 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-30">
            Sonraki hareket <ArrowRight className="w-4 h-4" aria-hidden />
          </button>
        </div>
      </div>

      {/* Hareket listesi */}
      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" aria-label="Hareketler">
        {workout.exercises.map((e, i) => {
          const done = rows[i].filter((r) => r.done).length;
          return (
            <button key={i} type="button" aria-current={i === idx} onClick={() => setIdx(i)}
              className={`shrink-0 px-3 min-h-[36px] rounded-full text-[11px] font-bold border ${i === idx ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-white/[0.03] border-white/10 text-gray-400'}`}>
              {done === rows[i].length ? '✓ ' : ''}{e.name} <span>{done}/{rows[i].length}</span>
            </button>
          );
        })}
      </div>

      {/* Bitir / iptal */}
      <div className="mt-4">
        {confirmCancel ? (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-between gap-2">
            <span className="text-xs text-red-200 font-bold">Seans kaydedilmeden kapatılsın mı?</span>
            <div className="flex gap-2 shrink-0">
              <button type="button" onClick={() => { cancelRestEnd(); drafts.delete(workout); onCancel(); }} className="px-3 min-h-[36px] rounded-lg bg-red-500 text-black text-xs font-extrabold">Evet</button>
              <button type="button" onClick={() => setConfirmCancel(false)} className="px-3 min-h-[36px] rounded-lg bg-white/5 text-gray-300 text-xs font-bold">Vazgeç</button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirmCancel(true)} aria-label="Seansı iptal et"
              className="px-4 min-h-[48px] rounded-xl bg-red-500/10 text-red-400"><X className="w-4 h-4" /></button>
            <button type="button" onClick={finish} disabled={doneSets === 0}
              className="flex-1 min-h-[48px] rounded-xl bg-emerald-500 text-black text-sm font-black flex items-center justify-center gap-2 disabled:opacity-40">
              <Award className="w-4 h-4" aria-hidden /> Bitir ve kaydet
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
