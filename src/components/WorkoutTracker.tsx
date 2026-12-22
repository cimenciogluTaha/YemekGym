// Haftalık antrenman: günler gerçek kayıtlardan dolan tüpler. Güne dokununca o günün antrenmanları açılır,
// unutulan antrenman iki dokunuşla eklenir. Hedef haftada kaç gün olduğudur; her pazartesi baştan başlar.
import { useEffect, useMemo, useState } from 'react';
import { m as motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Dumbbell, HeartPulse, Minus, Moon, Plus, StretchHorizontal } from 'lucide-react';
import toast from 'react-hot-toast';
import { auth } from '../firebase';
import { useNutrition } from '../contexts/NutritionContext';
import { daysAgo, editPastDay, readLog } from '../utils/logStore';
import { getPlanLocal, PLAN_EVENT } from '../utils/userData';
import { estimateKcal, GOAL_KEY, readGoal, readRest, REST_KEY, weekDates, workoutDay, type WorkoutKind } from '../utils/workoutWeek';
import { tap } from '../utils/native';
import { LOCALE, t } from '../i18n';
import CountUp from './CountUp';
import Mascot from './Mascot';
import { reducedMotion } from './Liquid';

const KINDS: { id: WorkoutKind; label: string; icon: typeof Dumbbell }[] = [
  { id: 'strength', label: 'Ağırlık', icon: Dumbbell },
  { id: 'cardio', label: 'Kardiyo', icon: HeartPulse },
  { id: 'flex', label: 'Yoga/Esneme', icon: StretchHorizontal },
];
const MINUTES = [20, 30, 45, 60];
const PLAN_DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const HIT_KEY = 'yemekgym_week_goal_hit';
const at = (d: string) => new Date(`${d}T12:00`);

export default function WorkoutTracker({ weight }: { weight: number | null }) {
  const { dailyLog, setDailyLog, todayStr } = useNutrition();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(todayStr);
  const [tick, setTick] = useState(0);
  const [plan, setPlan] = useState(getPlanLocal);
  const [rest, setRest] = useState(readRest);
  const [kind, setKind] = useState<WorkoutKind>('strength');
  const [min, setMin] = useState(30);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filled, setFilled] = useState(reducedMotion); // tüpler ekrana gelince boştan dolar

  useEffect(() => { const id = setTimeout(() => setFilled(true), 120); return () => clearTimeout(id); }, []);
  useEffect(() => { const on = () => setPlan(getPlanLocal()); window.addEventListener(PLAN_EVENT, on); return () => window.removeEventListener(PLAN_EVENT, on); }, []);
  useEffect(() => { setOffset(0); setSelected(todayStr); }, [todayStr]);

  const planned = PLAN_DAYS.map((name) => {
    const w = plan?.plan.days.find((d) => d.day === name)?.workout;
    return w && w.durationMin > 0 && !/dinlen|rest day/i.test(w.title) ? w : null;
  });
  const [goal, setGoal] = useState(() => readGoal(planned.filter(Boolean).length));

  const dates = useMemo(() => weekDates(offset), [offset, todayStr]);
  const days = useMemo(() => dates.map((d) => workoutDay(d, d === todayStr ? dailyLog.exerciseLogs : d < todayStr ? readLog(d)?.exerciseLogs : [])), [dates, dailyLog.exerciseLogs, todayStr, tick]);
  const count = days.filter((d) => d.items.length > 0).length;
  const minutes = days.reduce((s, d) => s + d.minutes, 0), kcal = days.reduce((s, d) => s + d.kcal, 0);
  const top = Math.max(60, ...days.map((d) => d.minutes));
  const reached = count >= goal, left = goal - count;

  // Hedefe bu hafta ilk kez ulaşılınca bir kez kutla
  useEffect(() => {
    if (offset !== 0 || !reached || localStorage.getItem(HIT_KEY) === dates[0]) return;
    localStorage.setItem(HIT_KEY, dates[0]);
    tap('success');
    if (!reducedMotion()) import('canvas-confetti').then(({ default: c }) => c({ particleCount: 60, spread: 80, startVelocity: 30, scalar: 0.8, origin: { y: 0.35 }, colors: ['#7C86FF', '#1CCB86', '#FFA53C', '#FFFFFF'] })).catch(() => { /* çevrimdışı */ });
  }, [reached, offset, dates]);

  const changeGoal = (n: number) => {
    const v = Math.min(7, Math.max(1, n));
    if (v === goal) return;
    tap('light');
    if (count >= v) localStorage.setItem(HIT_KEY, weekDates(0)[0]); // hedefi düşürerek kutlama olmasın
    setGoal(v); localStorage.setItem(GOAL_KEY, String(v));
  };
  const move = (by: number) => {
    tap('light');
    const next = offset + by;
    setOffset(next);
    const w = weekDates(next);
    setSelected(next === 0 ? todayStr : w[6]);
  };

  const i = Math.max(0, dates.indexOf(selected));
  const day = days[i], isRest = rest.includes(day.date), future = day.date > todayStr;
  const editable = day.date === todayStr || (day.date < todayStr && day.date >= daysAgo(7));
  const est = estimateKcal(kind, min, weight);

  const add = async () => {
    const item = { id: `week-${Date.now().toString(36)}`, name: t(KINDS.find((k) => k.id === kind)!.label), duration: min, caloriesBurned: est ?? 0, time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) };
    setBusy(true);
    try {
      if (day.date === todayStr) setDailyLog((l) => ({ ...l, exerciseLogs: [item, ...l.exerciseLogs] }));
      else { await editPastDay(auth.currentUser?.uid ?? null, day.date, (l) => ({ ...l, exerciseLogs: [...(l.exerciseLogs ?? []), item] })); setTick((n) => n + 1); }
      if (isRest) toggleRest();
      tap('success');
      toast.success('Antrenman eklendi.');
    } catch (e: any) {
      toast.error(e?.message || 'Kaydedilemedi. Tekrar dene.');
    } finally { setBusy(false); }
  };
  const toggleRest = () => {
    const next = isRest ? rest.filter((d) => d !== day.date) : [...rest, day.date].sort().slice(-60);
    setRest(next); localStorage.setItem(REST_KEY, JSON.stringify(next)); tap('light');
  };

  const say = offset !== 0
    ? count ? t('O hafta {n} gün antrenman yapmışsın.', { n: count }) : t('O hafta antrenman kaydı yok.')
    : reached ? t('Haftalık hedef tamam! {n} gün antrenman yaptın.', { n: count })
    : count ? t('{n} gün tamam, hedefe {k} gün kaldı.', { n: count, k: left }) : t('Yeni hafta, temiz sayfa. İlk antrenman ne zaman?');

  return (
    <section className="week" aria-label="Haftalık Antrenman">
      <header>
        <div>
          <h4>Haftalık Antrenman</h4>
          <p data-i18n-skip="">{at(dates[0]).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })} – {at(dates[6]).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}</p>
        </div>
        <div className="week-nav">
          <button type="button" onClick={() => move(-1)} disabled={offset <= -8} aria-label="Önceki hafta"><ChevronLeft /></button>
          <button type="button" onClick={() => move(1)} disabled={offset >= 0} aria-label="Sonraki hafta"><ChevronRight /></button>
        </div>
      </header>

      <div className="coach-stage" data-small>
        <div className="coach-mascot"><Mascot mood={offset === 0 && reached ? 'happy' : 'idle'} /></div>
        <p className="coach-bubble" data-i18n-skip=""><span key={say}>{say}</span></p>
      </div>

      <div className="week-days" role="group" aria-label="Gün seç" data-no-swipe>
        {days.map((d, k) => {
          const Icon = KINDS.find((x) => x.id === d.kind)?.icon;
          const target = offset === 0 && !d.items.length && d.date >= todayStr && !rest.includes(d.date) ? planned[k] : null;
          const h = d.items.length ? Math.max(34, Math.min(100, (d.minutes / top) * 100)) : 0;
          const name = at(d.date).toLocaleDateString(LOCALE, { weekday: 'long' });
          return (
            <button key={k} type="button" aria-pressed={d.date === day.date} data-today={d.date === todayStr || undefined}
              aria-label={`${name}: ${d.items.length ? `${d.minutes} ${t('dk')}` : rest.includes(d.date) ? t('Dinlenme') : t('kayıt yok')}`}
              onClick={() => { tap('light'); setSelected(d.date); setAll(false); }}>
              {d.date === day.date && <motion.span layoutId="week-day" className="week-pick" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
              <span className="week-min" data-i18n-skip="">{d.minutes > 0 ? d.minutes : ''}</span>
              <span className="week-tube">
                {target && <i className="week-plan" style={{ height: `${Math.max(34, Math.min(100, (target.durationMin / top) * 100))}%` }} />}
                <i className="week-fill" data-kind={d.kind ?? undefined} style={{ transform: `translateY(${filled ? 100 - h : 100}%)`, transitionDelay: `${k * 55}ms` }} />
                {Icon ? <Icon className="week-icon" key={d.kind} style={{ animationDelay: `${0.35 + k * 0.055}s` }} /> : rest.includes(d.date) ? <Moon className="week-icon quiet" /> : null}
              </span>
              <span className="week-name" data-i18n-skip="">{at(d.date).toLocaleDateString(LOCALE, { weekday: 'short' })}</span>
            </button>
          );
        })}
      </div>

      <div className="week-sum">
        <p><b><CountUp value={count} /></b><span>gün</span></p>
        <p><b><CountUp value={minutes} /></b><span>dakika</span></p>
        <p><b><CountUp value={kcal} /></b><span>kcal</span></p>
        <div className="week-goal">
          <button type="button" onClick={() => changeGoal(goal - 1)} disabled={goal <= 1} aria-label="Haftalık hedefi azalt"><Minus /></button>
          <p><b>{goal}</b><span>gün hedef</span></p>
          <button type="button" onClick={() => changeGoal(goal + 1)} disabled={goal >= 7} aria-label="Haftalık hedefi artır"><Plus /></button>
        </div>
      </div>

      <div key={day.date} className="week-detail">
        <h5 data-i18n-skip="">{at(day.date).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })}</h5>
        {(all ? day.items : day.items.slice(0, 4)).map((x) => {
          const k = KINDS.find((y) => y.id === workoutDay('', [x]).kind)!;
          return <p key={x.id} className="week-item"><k.icon /><span>{x.name}</span><small data-i18n-skip="">{x.duration > 0 ? `${x.duration} ${t('dk')}` : ''}{x.caloriesBurned > 0 ? ` · ${x.caloriesBurned} kcal` : ''}</small></p>;
        })}
        {day.items.length > 4 && !all && <button type="button" className="week-more" onClick={() => setAll(true)}>{t('{n} kayıt daha', { n: day.items.length - 4 })}</button>}
        {!day.items.length && !isRest && planned[i] && offset === 0 && !(day.date < todayStr) && <p className="week-item"><Dumbbell /><span>{planned[i]!.title}</span><small>programında</small></p>}
        {!day.items.length && (isRest || !(planned[i] && offset === 0 && day.date >= todayStr)) && <p className="week-none">{isRest ? 'Dinlenme günü. Kaslar dinlenirken büyür.' : future ? 'Bu gün için plan yok.' : 'Bu gün antrenman kaydı yok.'}</p>}

        {editable && (
          <>
            <div className="week-chips" role="group" aria-label="Antrenman türü">
              {KINDS.map((k) => <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}><k.icon /> <span>{k.label}</span></button>)}
            </div>
            <div className="week-chips four" role="group" aria-label="Süre">
              {MINUTES.map((n) => <button key={n} type="button" aria-pressed={min === n} onClick={() => setMin(n)}><span data-i18n-skip="">{n} {t('dk')}</span></button>)}
            </div>
            <button type="button" className="week-add" disabled={busy} onClick={add}>
              <Plus /> <span>Yaptım, ekle</span>{est !== null && <small data-i18n-skip="">≈{est} kcal</small>}
            </button>
          </>
        )}
        {!day.items.length && (editable || future) && <button type="button" className="week-rest" aria-pressed={isRest} onClick={toggleRest}><Moon /> <span>{isRest ? 'Dinlenme işaretini kaldır' : 'Dinlenme günü yap'}</span></button>}
      </div>
    </section>
  );
}
