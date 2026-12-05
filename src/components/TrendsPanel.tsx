import { useEffect, useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { TrendingUp, Sparkles, RefreshCw, Info } from 'lucide-react';
import toast from 'react-hot-toast';
import { callAI } from '../utils/aiClient';
import { checkAvailability, fetchHistory, historyFromLogs, loadHistory, type HistoryDay } from '../utils/health';

type Metric = 'steps' | 'sleepMinutes' | 'restingHeartRate' | 'weight' | 'calories' | 'eaten';

const METRICS: { key: Metric; label: string; unit: string; color: string; kind: 'bar' | 'line'; format?: (v: number) => string }[] = [
  { key: 'steps', label: 'Adım', unit: '', color: '#10B981', kind: 'bar', format: (v) => v.toLocaleString('tr-TR') },
  { key: 'sleepMinutes', label: 'Uyku', unit: '', color: '#818CF8', kind: 'bar', format: (v) => `${Math.floor(v / 60)}s ${Math.round(v % 60)}dk` },
  { key: 'restingHeartRate', label: 'Dinlenik nabız', unit: ' bpm', color: '#F43F5E', kind: 'line' },
  { key: 'weight', label: 'Kilo', unit: ' kg', color: '#F59E0B', kind: 'line' },
  { key: 'calories', label: 'Aktif kcal', unit: ' kcal', color: '#FB923C', kind: 'bar' },
  { key: 'eaten', label: 'Yenilen kcal', unit: ' kcal', color: '#22D3EE', kind: 'bar' },
];

const ANALYSIS_KEY = 'vitacore_trend_analysis';
const short = (date: string) => {
  const [, m, d] = date.split('-');
  return `${Number(d)}.${Number(m)}`;
};

interface Analysis { headline: string; insights: string[]; suggestion: string }

export default function TrendsPanel() {
  const [range, setRange] = useState<7 | 30>(7);
  const [metric, setMetric] = useState<Metric>('steps');
  const [native, setNative] = useState<boolean | null>(null);
  const [list, setList] = useState<HistoryDay[]>(() => {
    const h = loadHistory();
    return h?.list?.slice(-7) ?? historyFromLogs(7);
  });
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(() => {
    try { return JSON.parse(localStorage.getItem(ANALYSIS_KEY) || 'null'); } catch { return null; }
  });
  const [analyzing, setAnalyzing] = useState(false);

  const load = async (days: 7 | 30) => {
    setLoading(true);
    try {
      const a = await checkAvailability();
      setNative(a.ok);
      setList(a.ok ? await fetchHistory(days).catch((e) => { if (e?.name === 'NoHealthPermissionError') return historyFromLogs(days); throw e; }) : historyFromLogs(days));
    } catch (e: any) {
      toast.error('Geçmiş veriler okunamadı: ' + (e?.message || ''));
      setList(historyFromLogs(days));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(range); }, [range]);

  const meta = METRICS.find((m) => m.key === metric)!;
  const series = useMemo(
    () => list.map((d) => ({ date: short(d.date), value: typeof d[metric] === 'number' && (d[metric] as number) > 0 ? (d[metric] as number) : null })),
    [list, metric]
  );
  const values = series.map((s) => s.value).filter((v): v is number => v !== null);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const fmt = (v: number) => (meta.format ? meta.format(v) : `${Math.round(v * 10) / 10}${meta.unit}`);

  const analyze = async () => {
    setAnalyzing(true);
    try {
      const data = await callAI<{ analysis: Analysis; isAI: boolean }>('analyze-trends', { days: list });
      setAnalysis(data.analysis);
      localStorage.setItem(ANALYSIS_KEY, JSON.stringify(data.analysis));
    } catch (e: any) {
      toast.error(e?.message || 'Yorum alınamadı');
    } finally {
      setAnalyzing(false);
    }
  };

  const hasData = list.some((d) => METRICS.some((m) => typeof d[m.key] === 'number' && (d[m.key] as number) > 0));

  return (
    <div className="bg-[#15181F] p-5 rounded-3xl border border-white/5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h3 className="text-xs uppercase tracking-widest text-gray-400 font-semibold flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-400" /> Eğilimler
        </h3>
        <div className="flex items-center gap-2">
          {[7, 30].map((r) => (
            <button
              key={r}
              onClick={() => setRange(r as 7 | 30)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${range === r ? 'bg-emerald-500 text-black' : 'bg-black/30 text-gray-300 hover:bg-white/5'}`}
            >
              {r} gün
            </button>
          ))}
          <button onClick={() => load(range)} disabled={loading} title="Yenile" className="p-1.5 rounded-lg bg-black/30 text-gray-300 hover:bg-white/5 cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {native === false && (
        <p className="flex items-start gap-2 text-[11px] text-amber-300 bg-amber-500/10 rounded-xl p-2.5">
          <Info className="w-4 h-4 shrink-0" /> Saat verileri yalnızca mobil uygulamada okunur; burada yalnızca beslenme günlüğün gösteriliyor.
        </p>
      )}

      <div className="flex flex-wrap gap-1.5">
        {METRICS.map((m) => (
          <button
            key={m.key}
            onClick={() => setMetric(m.key)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${metric === m.key ? 'border-white/30 text-white bg-white/10' : 'border-white/5 text-gray-400 hover:text-gray-200'}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="h-48">
        {values.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-gray-500 text-center px-6">
            Bu dönem için {meta.label.toLocaleLowerCase('tr-TR')} verisi yok.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {meta.kind === 'bar' ? (
              <BarChart data={series} margin={{ top: 5, right: 5, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#6B7280', fontSize: 10 }} tickLine={false} axisLine={false} interval={range === 30 ? 4 : 0} />
                <YAxis tick={{ fill: '#6B7280', fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={(v) => (metric === 'sleepMinutes' ? `${Math.round(v / 60)}s` : v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} contentStyle={{ background: '#0F1117', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, fontSize: 12 }} formatter={(v: any) => [fmt(Number(v)), meta.label]} />
                <Bar dataKey="value" fill={meta.color} radius={[6, 6, 0, 0]} />
              </BarChart>
            ) : (
              <LineChart data={series} margin={{ top: 5, right: 5, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#6B7280', fontSize: 10 }} tickLine={false} axisLine={false} interval={range === 30 ? 4 : 0} />
                <YAxis domain={['dataMin - 2', 'dataMax + 2']} tick={{ fill: '#6B7280', fontSize: 10 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: '#0F1117', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, fontSize: 12 }} formatter={(v: any) => [fmt(Number(v)), meta.label]} />
                <Line type="monotone" dataKey="value" stroke={meta.color} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
              </LineChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
      {avg !== null && <p className="text-[11px] text-gray-400">Ortalama: <span className="text-white font-bold">{fmt(avg)}</span> ({values.length} gün)</p>}

      {/* Yapay zekâ yorumu */}
      <div className="border-t border-white/5 pt-4 space-y-2">
        <button
          onClick={analyze}
          disabled={analyzing || !hasData}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-violet-500 text-black hover:bg-violet-400 disabled:opacity-50 cursor-pointer"
        >
          {analyzing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {analyzing ? 'Yorumlanıyor…' : `Son ${range} günü yorumla`}
        </button>
        {analysis && (
          <div className="bg-black/20 border border-white/5 rounded-2xl p-3 space-y-2">
            <p className="text-sm text-white font-bold">{analysis.headline}</p>
            <ul className="space-y-1">
              {analysis.insights.map((s, i) => <li key={i} className="text-xs text-gray-300">• {s}</li>)}
            </ul>
            <p className="text-xs text-emerald-300"><span className="font-bold">Öneri:</span> {analysis.suggestion}</p>
          </div>
        )}
      </div>
    </div>
  );
}
