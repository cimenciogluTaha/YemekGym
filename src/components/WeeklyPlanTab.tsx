import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays, RefreshCw, Utensils, Dumbbell, Plus, Check, ShoppingCart, Copy, Lightbulb, Watch, AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { callAI } from '../utils/aiClient';
import { getPlanLocal, savePlan, syncPlan, type SavedPlan, type WeeklyPlan, type PlanMeal } from '../utils/userData';
import { todayActiveCalories } from '../utils/health';
import { addToList, readJSON, writeJSON, SHOPPING_KEY, type ShoppingItem } from '../utils/pantry';
import { LANG, LOCALE } from '../i18n';
import { planInOtherLanguage } from '../utils/planLang';
import PlanCheckIn, { planVerdict } from './PlanCheckIn';
import { scalePlan } from '../utils/planAdjust';
import { usePremium } from '../utils/premium';

interface WeeklyPlanTabProps {
  onAddFoods: (foods: { name: string; calories: number; protein: number; carbs: number; fat: number }[]) => void;
  onLogWorkout: (name: string, durationMin: number, calories: number) => void;
  calorieGoal: number;
  onWeightUpdated: (kg: number) => void;
  onApplyCalorieGoal: (kcal: number) => void;
}

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const todayName = () => DAYS[(new Date().getDay() + 6) % 7];

const GOALS = ['Yağ yakımı', 'Kas kazanımı', 'Kilo koruma ve kondisyon'];
const EQUIPMENT = ['Spor salonu', 'Evde dambıl', 'Ekipmansız'];
// İlk üç harf yetmez: Pazartesi/Pazar ve Cuma/Cumartesi aynı görünür
const DAY_SHORT: Record<string, string> = { Pazartesi: 'Pzt', Salı: 'Sal', Çarşamba: 'Çar', Perşembe: 'Per', Cuma: 'Cum', Cumartesi: 'Cmt', Pazar: 'Paz' };
const LEVELS = ['Başlangıç', 'Orta', 'İleri'];

const SETTINGS_KEY = 'vitacore_plan_settings';

/** Bugün saatin ölçtüğü ek aktivite planlanan günü aşıyorsa önerilen ek kalori. */
export function wearableBonus(): number {
  const active = todayActiveCalories();
  // Plan, günlük hayat aktivitesini (≈300 kcal) zaten içerir; fazlasının yarısını telafi et
  return active > 300 ? Math.min(600, Math.round(((active - 300) * 0.5) / 10) * 10) : 0;
}

export default function WeeklyPlanTab({ onAddFoods, onLogWorkout, calorieGoal, onWeightUpdated, onApplyCalorieGoal }: WeeklyPlanTabProps) {
  const [saved, setSaved] = useState<SavedPlan | null>(() => getPlanLocal());
  const [selectedDay, setSelectedDay] = useState(todayName());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [settings, setSettings] = useState(() => {
    try {
      return { goal: GOALS[0], trainingDays: 4, equipment: EQUIPMENT[0], level: LEVELS[1], preferences: '', ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
    } catch {
      return { goal: GOALS[0], trainingDays: 4, equipment: EQUIPMENT[0], level: LEVELS[1], preferences: '' };
    }
  });
  const [showForm, setShowForm] = useState(!getPlanLocal());

  useEffect(() => {
    syncPlan().then((p) => {
      if (p) { setSaved(p); setShowForm(false); }
    });
  }, []);

  const { plan, factor } = useMemo<{ plan: WeeklyPlan | null; factor: number }>(
    () => (saved ? scalePlan(saved.plan, saved.calories) : { plan: null, factor: 1 }), [saved]);
  const portion = Math.round((factor - 1) * 100);
  const day = useMemo(() => plan?.days.find((d) => d.day === selectedDay) ?? plan?.days[0], [plan, selectedDay]);
  const bonus = selectedDay === todayName() ? wearableBonus() : 0;
  const dayTotal = (meals: PlanMeal[]) => meals.reduce((a, m) => a + m.calories, 0);

  const generate = async () => {
    setLoading(true);
    setError('');
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    try {
      // Tartıya göre ayarlanmış hedef varsa yeni program da onu esas alır
      const data = await callAI<{ plan: WeeklyPlan; isAI: boolean; error?: string }>('generate-weekly-plan', { ...settings, ...(saved?.calories ? { calorieTarget: saved.calories } : {}) });
      if (!data.plan?.days?.length) throw new Error('Program oluşturulamadı.');
      const next: SavedPlan = { plan: data.plan, createdAt: new Date().toISOString(), isAI: data.isAI, lang: LANG, settings, done: [] };
      // Hedef pek değişmediyse tartı dönemi sürer; yoksa her yeni programda sayım baştan başlardı
      if (saved?.calories) next.calories = saved.calories;
      if (saved && Math.abs((next.calories ?? data.plan.dailyCalories) - (saved.calories ?? saved.plan.dailyCalories)) <= 100) next.since = saved.since ?? saved.createdAt;
      setSaved(next);
      setShowForm(false);
      setSelectedDay(todayName());
      await savePlan(next);
      if (data.isAI) toast.success('Haftalık programın hazır!');
      else toast(data.error || 'Yapay zekâ yanıt vermedi; standart program gösteriliyor.', { icon: 'ℹ️' });
    } catch (e: any) {
      setError(e?.message || 'Program oluşturulamadı.');
    } finally {
      setLoading(false);
    }
  };

  const applyCalories = async (kcal: number) => {
    if (!saved) return;
    const next: SavedPlan = { ...saved, calories: kcal, since: new Date().toISOString() };
    setSaved(next);
    onApplyCalorieGoal(kcal);
    toast.success(`Program günde ${kcal.toLocaleString(LOCALE)} kcal olarak güncellendi`);
    await savePlan(next);
  };

  const addMeal = (m: PlanMeal) => {
    onAddFoods([{ name: `${m.type}: ${m.name}`, calories: m.calories, protein: m.protein, carbs: m.carbs, fat: m.fat }]);
    toast.success(`${m.type} günlüğe eklendi`);
  };

  const toggleDone = async () => {
    if (!saved || !day) return;
    const done = new Set(saved.done ?? []);
    const wasDone = done.has(day.day);
    if (wasDone) done.delete(day.day);
    else {
      done.add(day.day);
      if (day.workout.durationMin > 0 && day.focus !== 'Dinlenme') {
        // Kabaca: kuvvet antrenmanı ≈ 6 kcal/dk
        onLogWorkout(day.workout.title, day.workout.durationMin, Math.round(day.workout.durationMin * 6));
      }
    }
    const next = { ...saved, done: [...done] };
    setSaved(next);
    await savePlan(next);
  };

  const copyShopping = async () => {
    if (!plan) return;
    try {
      await navigator.clipboard.writeText(plan.shoppingList.map((s) => `• ${s}`).join('\n'));
      toast.success('Alışveriş listesi kopyalandı');
    } catch {
      toast.error('Kopyalanamadı');
    }
  };

  const addShoppingToList = () => {
    if (!plan) return;
    const list = readJSON<ShoppingItem[]>(SHOPPING_KEY, []);
    const next = addToList(list, plan.shoppingList, 'Haftalık Program');
    writeJSON(SHOPPING_KEY, next);
    const added = next.length - list.length;
    toast.success(added ? `${added} ürün alışveriş listene eklendi` : 'Bu ürünler zaten listende');
  };

  const input = 'w-full bg-[#0F1117] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-500';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Başlık */}
      <div className="bg-[#15181F] p-5 rounded-3xl border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-400"><CalendarDays className="w-6 h-6" /></div>
          <div>
            <h2 className="text-lg font-black text-white">Haftalık Diyet & Antrenman Programı</h2>
            <p className="text-xs text-gray-400">
              {saved
                ? `${new Date(saved.createdAt).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' })} tarihinde ${saved.isAI ? 'yapay zekâ ile' : 'standart şablonla'} oluşturuldu`
                : 'Profiline, hedefine, saat verine ve koçun hatırladıklarına göre hazırlanır'}
            </p>
          </div>
        </div>
        {plan && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border border-white/10 text-gray-300 hover:bg-white/5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" /> Yeni program
          </button>
        )}
      </div>

      {/* Ayarlar */}
      {showForm && (
        <div className="bg-[#15181F] p-5 rounded-3xl border border-white/5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1 text-[11px] font-bold text-gray-400">
              Hedef
              <select className={input} value={settings.goal} onChange={(e) => setSettings({ ...settings, goal: e.target.value })}>
                {GOALS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-[11px] font-bold text-gray-400">
              Haftada antrenman günü
              <select className={input} value={settings.trainingDays} onChange={(e) => setSettings({ ...settings, trainingDays: Number(e.target.value) })}>
                {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} gün</option>)}
              </select>
            </label>
            <label className="space-y-1 text-[11px] font-bold text-gray-400">
              Ekipman
              <select className={input} value={settings.equipment} onChange={(e) => setSettings({ ...settings, equipment: e.target.value })}>
                {EQUIPMENT.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-[11px] font-bold text-gray-400">
              Seviye
              <select className={input} value={settings.level} onChange={(e) => setSettings({ ...settings, level: e.target.value })}>
                {LEVELS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-[11px] font-bold text-gray-400">
            Beslenme tercihleri / kısıtlar (isteğe bağlı)
            <input
              className={input}
              maxLength={300}
              placeholder="Örn: balık sevmem, laktozsuz, öğle yemeğini dışarıda yiyorum"
              value={settings.preferences}
              onChange={(e) => setSettings({ ...settings, preferences: e.target.value })}
            />
          </label>
          <p className="text-[10px] text-gray-500">Kalori ve makro hedefleri Profil & Makro sekmesindeki bilgilerinden hesaplanır; oradaki bilgilerin güncel olduğundan emin ol.</p>
          {error && (
            <div className="flex items-center gap-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">
              <AlertCircle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <button
            onClick={generate}
            disabled={loading}
            className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-black font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <><RefreshCw className="w-4 h-4 animate-spin" /> Program hazırlanıyor (30 sn kadar sürebilir)…</> : <><CalendarDays className="w-4 h-4" /> Programımı oluştur</>}
          </button>
        </div>
      )}

      {plan && day && (
        <>
          {saved && planInOtherLanguage(saved, LANG) && (
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-3xl p-5 space-y-3">
              <p className="text-sm text-gray-200">Bu program başka bir dilde hazırlanmış. Yenilersen öğünler ve antrenmanlar seçtiğin dilde yazılır.</p>
              <button onClick={generate} disabled={loading} className="min-h-11 px-4 rounded-xl text-sm font-bold bg-emerald-500 text-black disabled:opacity-60 flex items-center gap-2 cursor-pointer">
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> <span>Programı bu dilde yenile</span>
              </button>
              {error && !showForm && <p className="text-xs text-rose-300">{error}</p>}
            </div>
          )}

          {/* Özet + hedefler */}
          <div className="bg-[#15181F] p-5 rounded-3xl border border-white/5 space-y-3">
            <p className="text-sm text-gray-300 leading-relaxed">{plan.summary}</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              {[
                ['Kalori', `${plan.dailyCalories} kcal`, 'text-white'],
                ['Protein', `${plan.protein} g`, 'text-emerald-400'],
                ['Karbonhidrat', `${plan.carbs} g`, 'text-indigo-400'],
                ['Yağ', `${plan.fat} g`, 'text-rose-400'],
              ].map(([l, v, c]) => (
                <div key={l} className="bg-black/20 rounded-2xl p-3">
                  <span className="text-[10px] text-gray-500 uppercase font-bold block">{l}</span>
                  <span className={`text-sm font-black ${c}`}>{v}</span>
                </div>
              ))}
            </div>
          </div>

          {saved && <PlanCheckIn saved={saved} calorieGoal={calorieGoal} onWeightUpdated={onWeightUpdated} onApply={applyCalories} />}

          {/* Gün seçici */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {plan.days.map((d) => {
              const isToday = d.day === todayName();
              const done = saved?.done?.includes(d.day);
              return (
                <button
                  key={d.day}
                  onClick={() => setSelectedDay(d.day)}
                  className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    selectedDay === d.day ? 'bg-emerald-500 text-black border-emerald-500' : 'bg-[#15181F] text-gray-300 border-white/5 hover:border-emerald-500/30'
                  }`}
                >
                  {DAY_SHORT[d.day] ?? d.day.slice(0, 3)}{isToday ? ' •' : ''} {done ? '✓' : ''}
                  <span className="block text-[9px] font-semibold opacity-70 max-w-[90px] truncate">{d.focus}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Öğünler */}
            <div className="bg-[#15181F] p-5 rounded-3xl border border-white/5 space-y-3">
              <h3 className="text-xs uppercase tracking-widest text-gray-400 font-semibold flex items-center justify-between">
                <span className="flex items-center gap-2"><Utensils className="w-4 h-4 text-emerald-400" /> {day.day} öğünleri</span>
                <span className="text-gray-500 normal-case">{dayTotal(day.meals)} kcal</span>
              </h3>
              {Math.abs(portion) >= 3 && (
                <p className="text-xs text-gray-400">
                  {portion < 0 ? `Porsiyonları yaklaşık %${-portion} küçült; kaloriler buna göre hesaplandı.` : `Porsiyonları yaklaşık %${portion} büyüt; kaloriler buna göre hesaplandı.`}
                  {Math.abs(portion) >= 15 && <span> Fark büyüdü, yeni program oluşturman daha iyi olur.</span>}
                </p>
              )}
              {bonus > 0 && (
                <div className="flex items-start gap-2 text-[11px] text-sky-300 bg-sky-500/10 border border-sky-500/20 rounded-xl p-2.5">
                  <Watch className="w-4 h-4 shrink-0" />
                  Saatine göre bugün planlanandan daha hareketlisin: öğünlerine yaklaşık +{bonus} kcal ekleyebilirsin (örn. ara öğünü büyüt).
                </div>
              )}
              {day.meals.map((m, i) => (
                <div key={i} className="flex items-center justify-between gap-3 bg-black/20 border border-white/5 rounded-2xl p-3">
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase text-emerald-400">{m.type}</span>
                    <p className="text-sm text-white font-semibold leading-snug">{m.name}</p>
                    <p className="text-[10px] text-gray-500">{m.calories} kcal · P {m.protein}g · K {m.carbs}g · Y {m.fat}g</p>
                  </div>
                  <button
                    onClick={() => addMeal(m)}
                    title="Günlüğe ekle"
                    className="shrink-0 p-2 rounded-xl bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Antrenman */}
            <div className="bg-[#15181F] p-5 rounded-3xl border border-white/5 space-y-3">
              <h3 className="text-xs uppercase tracking-widest text-gray-400 font-semibold flex items-center gap-2">
                <Dumbbell className="w-4 h-4 text-violet-400" /> {day.workout.title} · {day.workout.durationMin} dk
              </h3>
              <ul className="space-y-1.5">
                {day.workout.exercises.map((ex, i) => (
                  <li key={i} className="text-sm text-gray-200 bg-black/20 border border-white/5 rounded-xl px-3 py-2">{ex}</li>
                ))}
              </ul>
              <button
                onClick={toggleDone}
                className={`w-full py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer ${
                  saved?.done?.includes(day.day) ? 'bg-violet-500/15 text-violet-300 border border-violet-500/30' : 'bg-violet-500 text-black hover:bg-violet-400'
                }`}
              >
                <Check className="w-4 h-4" /> {saved?.done?.includes(day.day) ? 'Tamamlandı (geri al)' : 'Antrenmanı tamamladım'}
              </button>
              <div className="flex items-start gap-2 text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5">
                <Lightbulb className="w-4 h-4 shrink-0" /> {day.tip}
              </div>
            </div>
          </div>

          {/* Alışveriş listesi */}
          <div className="bg-[#15181F] p-5 rounded-3xl border border-white/5">
            <h3 className="text-xs uppercase tracking-widest text-gray-400 font-semibold flex items-center justify-between mb-3">
              <span className="flex items-center gap-2"><ShoppingCart className="w-4 h-4 text-amber-400" /> Haftalık alışveriş listesi</span>
              <span className="flex items-center gap-3">
                <button onClick={addShoppingToList} className="flex items-center gap-1 text-[10px] normal-case text-emerald-300 hover:text-emerald-200 cursor-pointer">
                  <Plus className="w-3.5 h-3.5" /> Listeme ekle
                </button>
                <button onClick={copyShopping} className="flex items-center gap-1 text-[10px] normal-case text-gray-300 hover:text-white cursor-pointer">
                  <Copy className="w-3.5 h-3.5" /> Kopyala
                </button>
              </span>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {plan.shoppingList.map((s, i) => (
                <span key={i} className="text-[11px] text-gray-200 bg-black/20 border border-white/5 rounded-lg px-2 py-1">{s}</span>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Özet ekranı için bugünün planı kartı. */
export function TodayPlanCard({ onOpen, calorieGoal, currentWeight }: { onOpen: () => void; calorieGoal: number; currentWeight: number }) {
  const [saved, setSaved] = useState<SavedPlan | null>(() => getPlanLocal());
  useEffect(() => { syncPlan().then(setSaved); }, []);
  const premium = usePremium();
  const day = saved && scalePlan(saved.plan, saved.calories).plan.days.find((d) => d.day === todayName());
  const ready = useMemo(() => !!saved && premium.isPremium && planVerdict(saved, calorieGoal).kind === 'change', [saved, premium.isPremium, calorieGoal, currentWeight]);
  const bonus = wearableBonus();

  return (
    <button
      onClick={onOpen}
      className="w-full text-left bg-[#15181F] p-5 rounded-3xl border border-white/5 hover:border-emerald-500/30 transition-all cursor-pointer"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 shrink-0"><CalendarDays className="w-5 h-5" /></div>
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-widest text-gray-500 font-bold">Bugünün programı</span>
            {day ? (
              <p className="text-sm text-white font-bold truncate">
                {day.focus} · {day.meals.reduce((a, m) => a + m.calories, 0)} kcal{saved?.done?.includes(day.day) ? ' · ✓ tamamlandı' : ''}
              </p>
            ) : (
              <p className="text-sm text-white font-bold">Haftalık diyet ve antrenman programını oluştur</p>
            )}
            {ready && <p className="text-xs text-emerald-400 font-semibold">Tartına göre yeni kalori önerin hazır</p>}
            {day && bonus > 0 && <p className="text-[10px] text-sky-300">Saatine göre bugün +{bonus} kcal ekleyebilirsin</p>}
          </div>
        </div>
        <span className="text-xs text-emerald-400 font-bold shrink-0">Aç →</span>
      </div>
    </button>
  );
}
