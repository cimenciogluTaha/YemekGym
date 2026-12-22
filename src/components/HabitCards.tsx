import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Flame, Droplets, Beef, Footprints, NotebookPen, Zap, RotateCcw, Plus, CalendarCheck2, Loader2, Award, Lock, Share2, BookmarkPlus, X, ChefHat, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { readAnalysis, type TrendAnalysis } from '../utils/trendAnalysis';
import { useNutrition } from '../contexts/NutritionContext';
import {
  streak, readLog, daysAgo, factsFor, computeBadges, takeNewBadges, frequentFoods, yesterdayFoods, lastWeekRange, weekSummary,
  type FrequentFood,
} from '../utils/logStore';
import { callAI } from '../utils/aiClient';
import { tap } from '../utils/native';
import { compareWeeks } from '../utils/streakCore';
import { shareCard } from '../utils/shareCard';
const RecipeBuilder = lazy(() => import('./RecipeBuilder'));
import { getTemplates, saveTemplate, deleteTemplate, templateKcal, type MealTemplate } from '../utils/mealTemplates';
import { LOCALE, t } from '../i18n';
import Skeleton from './micro/Skeleton';
import { useCountUp } from './Liquid';

const nowTime = () => new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

// ─── Seriler ve rozetler ─────────────────────────────────────────
export function StreaksCard() {
  const { dailyLog } = useNutrition();
  // Günlük değiştikçe yeniden hesapla (localStorage yazımı 500 ms gecikmeli)
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setTimeout(() => setTick(x => x + 1), 700); return () => clearTimeout(t); }, [dailyLog]);

  const data = useMemo(() => ({
    logged: streak('logged'),
    water: streak('waterGoalMet'),
    protein: streak('proteinGoalMet'),
    steps: streak('stepsGoalMet'),
    badges: computeBadges(),
  }), [tick]);

  useEffect(() => {
    const fresh = takeNewBadges(data.badges);
    if (!fresh.length) return;
    import('canvas-confetti').then(({ default: confetti }) => confetti({ particleCount: 90, spread: 70, origin: { y: 0.7 }, colors: ['#2E5B43', '#9CC5A8', '#F2C46D', '#ffffff'] })).catch(() => { /* çevrimdışı */ });
    tap('success');
    fresh.forEach(b => toast.success(`Yeni rozet: ${b.name}`));
  }, [data]);

  const items = [
    { label: 'Kayıt serisi', icon: NotebookPen, s: data.logged, tint: 'bg-[#DCE8DE] text-[#2E5B43]' },
    { label: 'Su hedefi', icon: Droplets, s: data.water, tint: 'bg-[#DDEBF2] text-[#1F6E96]' },
    { label: 'Protein', icon: Beef, s: data.protein, tint: 'bg-[#F6E7D4] text-[#B4641C]' },
    { label: 'Adım', icon: Footprints, s: data.steps, tint: 'bg-[#E7E1F5] text-[#6D4FC2]' },
  ];
  const unlocked = data.badges.filter(b => b.unlocked).length;
  const wk = useMemo(() => compareWeeks(Array.from({ length: 14 }, (_, i) => {
    const l = readLog(daysAgo(i));
    return { logged: factsFor(daysAgo(i)).logged, kcal: (l?.foodLogs ?? []).reduce((s, f) => s + (Number(f.calories) || 0), 0) };
  })), [tick]);

  return (
    <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Flame className="w-5 h-5 text-orange-400" /> Seriler & Rozetler
        </h3>
        <span className="text-[11px] font-bold text-gray-400">{unlocked}/{data.badges.length} rozet</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {items.map(it => (
          <div key={it.label} className="bg-[#0E1116] border border-white/5 rounded-2xl p-3 flex flex-col gap-2">
            <span className={`w-8 h-8 rounded-full flex items-center justify-center ${it.tint}`}><it.icon className="w-4 h-4" /></span>
            <div>
              <p className="text-2xl font-extrabold text-white leading-none"><CountUp value={it.s.count} /><span className="text-xs font-semibold text-gray-500 ml-1">gün</span></p>
              <p className="text-[11px] text-gray-400 mt-1">{it.label}{it.s.today ? ' · bugün ✓' : ''}</p>
              {it.s.protected > 0 && <p className="text-[10px] text-sky-400 mt-0.5" title="7 günde 1 kaçırılan gün seriyi bozmaz">🛡️ {t('{n} koruma kullanıldı', { n: it.s.protected })}</p>}
            </div>
          </div>
        ))}
      </div>

      {wk.now.days > 0 && (
        <div className="rounded-2xl bg-black/20 border border-white/5 p-3 text-xs text-gray-300 space-y-1">
          <p className="font-bold text-white">Son 7 gün</p>
          <p>{t('{n} gün kayıt', { n: wk.now.days })}{wk.prev ? <> · {wk.diffDays! > 0 ? t('önceki haftadan {n} gün fazla', { n: wk.diffDays! }) : wk.diffDays! < 0 ? t('önceki haftadan {n} gün az', { n: -wk.diffDays! }) : t('önceki haftayla aynı')}</> : null}</p>
          {wk.now.avgKcal != null && <p>{t('Kayıtlı günlerde ortalama {n} kcal', { n: wk.now.avgKcal.toLocaleString(LOCALE) })}{wk.prev?.avgKcal != null ? ` (${t('önceki hafta {n}', { n: wk.prev.avgKcal.toLocaleString(LOCALE) })})` : ''}</p>}
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto scrollbar-hidden -mx-1 px-1 pb-1">
        {data.badges.map(b => (
          <div
            key={b.id}
            title={b.desc}
            className={`shrink-0 w-[104px] rounded-2xl p-3 border text-center ${b.unlocked ? 'bg-amber-500/10 border-amber-500/20' : 'bg-[#0E1116] border-white/5 opacity-70'}`}
          >
            <span className={`mx-auto w-9 h-9 rounded-full flex items-center justify-center ${b.unlocked ? 'bg-[#F3EDC9] text-[#8A6E0C]' : 'bg-white/5 text-gray-500'}`}>
              {b.unlocked ? <Award className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
            </span>
            <p className="text-[11px] font-bold text-white mt-2 leading-tight">{b.name}</p>
            <p className="text-[10px] text-gray-500 mt-0.5">{b.unlocked ? b.desc : b.progress}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Sayı ilk görünüşte 0'dan yükselir */
function CountUp({ value }: { value: number }) {
  return <>{useCountUp(value)}</>;
}

// ─── Hızlı ekleme: sık yenenler ve dünkü öğünler ─────────────────
export function QuickAddCard() {
  const { dailyLog, setDailyLog } = useNutrition();
  const foods = useMemo(() => frequentFoods(30, 8), [dailyLog.foodLogs.length]);
  const yesterday = useMemo(() => yesterdayFoods(), []);
  const [templates, setTemplates] = useState<MealTemplate[]>(getTemplates);
  const [naming, setNaming] = useState(false);
  const [tplName, setTplName] = useState('');
  const [building, setBuilding] = useState(false);

  const addTemplate = (t: MealTemplate) => {
    const time = nowTime();
    setDailyLog(prev => ({
      ...prev,
      foodLogs: [...prev.foodLogs, ...t.items.map((f, i) => ({ ...f, id: `t_${Date.now().toString(36)}_${i}`, time }))],
    }));
    tap('success');
    toast.success(`${t.name} eklendi (${templateKcal(t)} kcal)`);
  };

  const saveToday = () => {
    const t = saveTemplate(tplName, dailyLog.foodLogs);
    if (!t) { toast.error('Şablona bir ad ver.'); return; }
    setTemplates(getTemplates()); setNaming(false); setTplName('');
    toast.success(`"${t.name}" şablonu kaydedildi (${t.items.length} yemek)`);
  };

  const removeTemplate = (t: MealTemplate) => {
    deleteTemplate(t.id); setTemplates(getTemplates());
    toast(`"${t.name}" silindi`, { icon: '🗑️' });
  };

  const add = (f: Pick<FrequentFood, 'name' | 'calories' | 'protein' | 'carbs' | 'fat' | 'micros'>) => {
    setDailyLog(prev => ({
      ...prev,
      foodLogs: [...prev.foodLogs, {
        id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: f.name, calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat, time: nowTime(),
        ...(f.micros ? { micros: f.micros } : {}),
      }],
    }));
    tap('light');
    toast.success(`${f.name} eklendi (${f.calories} kcal)`);
  };

  const repeatYesterday = () => {
    if (!yesterday.length) return;
    const t = nowTime();
    setDailyLog(prev => ({
      ...prev,
      foodLogs: [...prev.foodLogs, ...yesterday.map((f, i) => ({ ...f, id: `y_${Date.now().toString(36)}_${i}`, time: t }))],
    }));
    tap('success');
    toast.success(`Dünkü ${yesterday.length} öğün eklendi`);
  };


  return (
    <div className="bg-[#15181F] p-5 rounded-3xl border border-white/5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Zap className="w-5 h-5 text-amber-400" /> Hızlı ekle
        </h3>
        <div className="flex flex-wrap justify-end gap-1.5">
        <button type="button" onClick={() => setBuilding(true)}
          className="text-[11px] font-bold px-3 py-1.5 rounded-full bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 flex items-center gap-1.5 cursor-pointer min-h-[32px]">
          <ChefHat className="w-3.5 h-3.5" aria-hidden /> Tarif oluştur
        </button>
        {yesterday.length > 0 && (
          <button
            onClick={repeatYesterday}
            className="text-[11px] font-bold px-3 py-1.5 rounded-full bg-white/5 text-gray-300 hover:bg-white/10 flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Dünü tekrarla ({yesterday.length})
          </button>
        )}
        </div>
      </div>
      {templates.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Öğün şablonları">
          {templates.map(t => (
            <span key={t.id} className="flex items-center rounded-full bg-amber-500/10 border border-amber-500/20">
              <button type="button" onClick={() => addTemplate(t)} className="pl-3 pr-2 py-1.5 text-left cursor-pointer active:scale-95 transition-transform min-h-[32px]">
                <span className="text-xs font-bold text-amber-200">📋 {t.name}</span>
                <span className="text-[10px] text-gray-400 ml-1.5">{t.items.length} yemek · {templateKcal(t)} kcal</span>
              </button>
              <button type="button" onClick={() => removeTemplate(t)} className="w-8 h-8 flex items-center justify-center text-gray-500 hover:text-rose-400" aria-label={`${t.name} şablonunu sil`}>
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
      {foods.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {foods.map(f => (
            <button
              key={f.name}
              onClick={() => add(f)}
              className="group flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-full bg-[#0E1116] border border-white/5 hover:border-white/10 text-left cursor-pointer active:scale-95 transition-transform"
            >
              <span className="text-xs font-semibold text-gray-200 max-w-[160px] truncate">{f.name}</span>
              <span className="text-[10px] text-gray-500">{f.calories} kcal</span>
              <span className="w-6 h-6 rounded-full bg-emerald-500 text-black flex items-center justify-center"><Plus className="w-3.5 h-3.5" /></span>
            </button>
          ))}
        </div>
      )}
      {dailyLog.foodLogs.length > 0 && (naming ? (
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); saveToday(); }}>
          <input value={tplName} onChange={e => setTplName(e.target.value)} maxLength={30} autoFocus placeholder="Şablon adı (örn. Kahvaltım)" aria-label="Şablon adı"
            className="flex-1 min-w-0 rounded-xl bg-[#0E1116] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-gray-500 focus:outline-none focus:border-amber-400/50" />
          <button type="submit" className="px-3 rounded-xl bg-amber-500 text-black text-xs font-bold">Kaydet</button>
          <button type="button" onClick={() => setNaming(false)} className="px-2 rounded-xl text-gray-400 text-xs" aria-label="Vazgeç"><X className="w-4 h-4" /></button>
        </form>
      ) : (
        <button type="button" onClick={() => setNaming(true)} className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5 min-h-[32px] cursor-pointer">
          <BookmarkPlus className="w-3.5 h-3.5" aria-hidden /> Bugünkü {dailyLog.foodLogs.length} yemeği şablon olarak kaydet
        </button>
      ))}
      {building && (
        <Suspense fallback={null}>
          <RecipeBuilder onClose={() => setBuilding(false)} onSaved={() => setTemplates(getTemplates())} />
        </Suspense>
      )}
      <p className="text-[10px] text-gray-500">Şablonlar ve son 30 günde en sık kaydettiklerin. Dokununca bugüne eklenir.</p>
    </div>
  );
}

// ─── Haftalık rapor ─────────────────────────────────────────────
const REPORT_KEY = 'vitacore_weekly_report';

export function WeeklyReportCard() {
  const range = useMemo(() => lastWeekRange(), []);
  const summary = useMemo(() => weekSummary(range.dates), [range]);
  const [analysis, setAnalysis] = useState<TrendAnalysis | null>(() => {
    try {
      const r = JSON.parse(localStorage.getItem(REPORT_KEY) || 'null');
      return r?.week === range.key ? readAnalysis(r.analysis) : null;
    } catch { return null; }
  });
  const [loading, setLoading] = useState(false);

  const hasData = summary.loggedDays > 0 || summary.avgSteps !== null || summary.avgSleep !== null;

  const generate = async () => {
    setLoading(true);
    try {
      const data = await callAI<{ analysis: TrendAnalysis; isAI: boolean }>('analyze-trends', { days: summary.days, period: 'week' });
      const next = readAnalysis({ ...data.analysis, isAI: data.isAI });
      if (!next) throw new Error('Rapor hazırlanamadı');
      setAnalysis(next);
      localStorage.setItem(REPORT_KEY, JSON.stringify({ week: range.key, analysis: next }));
    } catch (e: any) {
      toast.error(e?.message || 'Rapor hazırlanamadı');
    } finally {
      setLoading(false);
    }
  };

  // Hafta için ilk açılışta raporu kendiliğinden hazırla
  useEffect(() => {
    if (!analysis && hasData && !loading && localStorage.getItem(`${REPORT_KEY}_auto`) !== range.key) {
      localStorage.setItem(`${REPORT_KEY}_auto`, range.key);
      generate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fmtDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  const tiles = [
    { label: 'Kayıtlı gün', value: `${summary.loggedDays}/7` },
    { label: 'Ort. kalori', value: summary.avgCalories !== null ? `${summary.avgCalories}` : '—' },
    { label: 'Ort. protein', value: summary.avgProtein !== null ? `${summary.avgProtein} g` : '—' },
    { label: 'Ort. adım', value: summary.avgSteps !== null ? summary.avgSteps.toLocaleString(LOCALE) : '—' },
    { label: 'Ort. uyku', value: summary.avgSleep !== null ? `${Math.floor(summary.avgSleep / 60)}s ${summary.avgSleep % 60}dk` : '—' },
    { label: 'Kilo değişimi', value: summary.weightChange !== null ? `${summary.weightChange > 0 ? '+' : ''}${summary.weightChange} kg` : '—' },
  ];

  return (
    <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <CalendarCheck2 className="w-5 h-5 text-emerald-400" /> Geçen haftan
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-gray-500">{fmtDate(range.start)} – {fmtDate(range.end)}</span>
          {hasData && (
            <button
              onClick={() => shareCard({
                title: 'Haftam', range: `${fmtDate(range.start)} – ${fmtDate(range.end)}`, tiles,
                highlight: analysis?.headline,
                footer: `Hedef tutturulan gün — su ${summary.waterDays}, protein ${summary.proteinDays}, adım ${summary.stepsDays}`,
              }).catch((e) => { if (e?.name !== 'AbortError' && !/cancel/i.test(e?.message || '')) toast.error('Paylaşılamadı'); })}
              aria-label="Haftalık özeti görsel olarak paylaş"
              className="p-1.5 rounded-lg text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {!hasData ? (
        <p className="text-xs text-gray-400 py-6 text-center">Geçen hafta için kayıt yok. Bu hafta kaydettiklerin pazartesi burada özetlenecek.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {tiles.map(t => (
              <div key={t.label} className="bg-[#0E1116] border border-white/5 rounded-2xl p-3">
                <p className="text-[10px] text-gray-500 font-semibold">{t.label}</p>
                <p className="text-sm font-bold text-white mt-1">{t.value}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-gray-400">
            Hedef tutturulan gün: su {summary.waterDays}, protein {summary.proteinDays}, adım {summary.stepsDays}
          </p>

          {loading ? (
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4"><Skeleton /></div>
          ) : analysis ? (
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4 space-y-2">
              <p className="text-sm font-bold text-white">{analysis.headline}</p>
              {analysis.isAI === false && <p className="text-[11px] text-amber-400">Yapay zekâ yanıt vermedi; bu özet kayıtlarından basit kurallarla hesaplandı.</p>}
              <ul className="space-y-1">
                {analysis.insights.map((x, i) => <li key={i} className="text-xs text-gray-300">• {x}</li>)}
              </ul>
              {analysis.suggestion && <p className="text-xs text-emerald-400 font-semibold">Bu hafta: {analysis.suggestion}</p>}
            </div>
          ) : (
            <button
              onClick={generate}
              disabled={loading}
              className="w-full py-3 rounded-2xl bg-emerald-500 text-black text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />} Koç haftanı yorumlasın
            </button>
          )}
        </>
      )}
    </div>
  );
}
