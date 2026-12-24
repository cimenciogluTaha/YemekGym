import { LANG } from '../i18n';
import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Scale, TrendingDown, TrendingUp, Calendar, AlertTriangle, ChevronRight, Plus } from 'lucide-react';
import { smoothWeights } from '../utils/progress';
import { parseWeight, recordWeight } from '../utils/weightLog';

interface WeightEntry {
  date: string; // grafikte gösterilen etiket, örn. "5 Ara"
  weight: number;
  /** YYYY-MM-DD (yeni kayıtlarda; hedef tahmini bunu kullanır) */
  iso?: string;
}

interface ProgressChartsProps {
  currentWeight: number | null;
  onWeightUpdated?: (newWeight: number) => void;
  dailyLogCalConsumed?: number;
  dailyLogCalBurned?: number;
}

const DAY_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

/** Son 7 günün gerçek alınan/yakılan kalorisi: beslenme günlüğü + (varsa) saatin aktif kalorisi. */
function buildWeekCalories(todayConsumed: number, todayBurned: number) {
  let watch: Record<string, number> = {};
  try {
    const h = JSON.parse(localStorage.getItem('vitacore_health_history') || 'null');
    for (const d of h?.list ?? []) if (d?.date && d.calories) watch[d.date] = d.calories;
  } catch { /* yok say */ }
  const pad = (n: number) => String(n).padStart(2, '0');
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    // Kayıt yoksa null: grafikte "kayıt yok" yazılır, 0 kcal yenmiş gibi gösterilmez
    let consumed: number | null = null, burned: number | null = null;
    if (i === 0) {
      consumed = todayConsumed || null;
      burned = todayBurned || null;
    } else {
      try {
        const log = JSON.parse(localStorage.getItem(`vitacore_log_${key}`) || 'null');
        if (log?.foodLogs?.length) consumed = log.foodLogs.reduce((a: number, f: any) => a + (Number(f?.calories) || 0), 0);
        if (log?.exerciseLogs?.length) burned = log.exerciseLogs.reduce((a: number, e: any) => a + (Number(e?.caloriesBurned) || 0), 0);
      } catch { /* yok say */ }
    }
    if (watch[key]) burned = Math.max(burned ?? 0, watch[key]);
    out.push({ day: i === 0 ? 'Bugün' : DAY_SHORT[d.getDay()], consumed: consumed === null ? null : Math.round(consumed), burned: burned === null ? null : Math.round(burned) });
  }
  return out;
}


export default function ProgressCharts({ currentWeight, onWeightUpdated, dailyLogCalConsumed = 0, dailyLogCalBurned = 0 }: ProgressChartsProps) {
  const [weightInput, setWeightInput] = useState(currentWeight ? String(currentWeight) : '');
  const [weightHistory, setWeightHistory] = useState<WeightEntry[]>([]);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [calorieData, setCalorieData] = useState(() => buildWeekCalories(dailyLogCalConsumed, dailyLogCalBurned));

  // Load weight history
  useEffect(() => {
    const stored = localStorage.getItem('vitacore_weight_history');
    if (stored) {
      try {
        // Eski sürümün eklediği 6 örnek (sahte) kilo kaydını temizle
        const parsed: WeightEntry[] = JSON.parse(stored);
        const mockDates = ['11 Mayıs', '13 Mayıs', '15 Mayıs', '17 Mayıs', '19 Mayıs', '21 Mayıs'];
        const isMock = parsed.length >= 6 && mockDates.every(d => parsed.some(p => p.date === d));
        const clean = isMock ? parsed.filter(p => !mockDates.includes(p.date)) : parsed;
        if (clean.length !== parsed.length) localStorage.setItem('vitacore_weight_history', JSON.stringify(clean));
        setWeightHistory(clean);
      } catch (e) {
        setWeightHistory([]);
      }
    }
    // Tartı, haftalık program ekranından da girilebilir
  }, [currentWeight]);


  useEffect(() => {
    setCalorieData(buildWeekCalories(dailyLogCalConsumed, dailyLogCalBurned));
  }, [dailyLogCalConsumed, dailyLogCalBurned]);

  const handleAddWeight = () => {
    const val = parseWeight(weightInput);
    if (!val) {
      toast.error("Lütfen geçerli bir ağırlık (kg) değeri girin.");
      return;
    }
    setWeightHistory(recordWeight(val));

    if (onWeightUpdated) {
      onWeightUpdated(val);
    }
  };

  const shown = weightHistory.slice(-10);
  // Yumuşatılmış eğilim tüm geçmişten hesaplanır, sonra görünen kısma kesilir
  const smooth = smoothWeights(weightHistory.map(w => Number(w.weight))).slice(-10);
  const getTrendPath = () => {
    if (shown.length < 3) return '';
    const ws = shown.map(w => w.weight);
    const min = Math.min(...ws) - 1, max = Math.max(...ws) + 1;
    return smooth.map((v, i) => {
      const x = 30 + (i / (shown.length - 1)) * 440;
      const y = 150 - ((Math.min(max, Math.max(min, v)) - min) / (max - min || 1)) * 120;
      return `${i ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
  };
  const trendPath = getTrendPath();

  // Cubic Bezier curve calculation helper for smoothing out SVG lines
  const getCurvePath = () => {
    if (shown.length < 2) return '';
    const width = 500;
    const height = 180;
    const padding = 30;

    const weights = shown.map(w => w.weight);
    const minWeight = Math.min(...weights) - 1;
    const maxWeight = Math.max(...weights) + 1;
    const range = maxWeight - minWeight || 1;

    const points = shown.map((item, idx) => {
      const x = padding + (idx / (shown.length - 1)) * (width - padding * 2);
      const y = height - padding - ((item.weight - minWeight) / range) * (height - padding * 2);
      return { x, y };
    });

    // Start of Path string
    let d = `M ${points[0].x} ${points[0].y}`;

    for (let i = 0; i < points.length - 1; i++) {
      const curr = points[i];
      const next = points[i + 1];
      // Control points for Smooth Cubic Bezier Curves
      const cpX1 = curr.x + (next.x - curr.x) / 3;
      const cpY1 = curr.y;
      const cpX2 = curr.x + 2 * (next.x - curr.x) / 3;
      const cpY2 = next.y;

      d += ` C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${next.x} ${next.y}`;
    }

    return d;
  };

  const getPointsPositions = () => {
    if (shown.length === 0) return [];
    const width = 500;
    const height = 180;
    const padding = 30;

    const weights = shown.map(w => w.weight);
    const minWeight = Math.min(...weights) - 1;
    const maxWeight = Math.max(...weights) + 1;
    const range = maxWeight - minWeight || 1;

    return shown.map((item, idx) => {
      const x = shown.length === 1 ? width / 2 : padding + (idx / (shown.length - 1)) * (width - padding * 2);
      const y = height - padding - ((item.weight - minWeight) / range) * (height - padding * 2);
      return { x, y, ...item };
    });
  };

  const coords = getPointsPositions();
  const pathData = getCurvePath();

  // Helper values
  const startWeight = shown[0]?.weight || currentWeight;
  const lastWeight = shown[shown.length - 1]?.weight || currentWeight;
  // Tek kayıtla değişim hesaplanmaz
  const overallDiff = shown.length > 1 && lastWeight && startWeight ? Number((lastWeight - startWeight).toFixed(1)) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      
      {/* WEIGHT HISTORY CHART (SVG BEZIER) */}
      <div className="lg:col-span-7 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl flex flex-col justify-between">
        <div className="absolute right-0 top-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-4 mb-4">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-extrabold text-white text-sm uppercase tracking-wider">Ağırlık Takibi</h3>
              <p className="text-[10px] text-gray-400">Son 10 kayıt · kesikli sarı çizgi: yumuşatılmış eğilim</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input 
              type="number" 
              step="0.1"
              value={weightInput}
              onChange={e => setWeightInput(e.target.value)}
              className="bg-[#0F1117] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 w-24 text-center font-mono"
              placeholder="Kilo"
            />
            <button
              onClick={handleAddWeight}
              className="p-1.5 bg-emerald-500 hover:bg-emerald-400 text-black rounded-xl transition-all cursor-pointer shadow-md"
              title="Kilo Ekle"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* SVG Bezier Line */}
        <div className="relative w-full h-[180px] bg-[#0A0C10]/40 rounded-2xl border border-white/5 p-1 flex items-center justify-center">
          {shown.length >= 2 ? (
            <svg viewBox="0 0 500 180" className="w-full h-full line-reveal">
              <defs>
                {/* Emerald Gradient */}
                <linearGradient id="emeraldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#10B981" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
                {/* Grid line pattern */}
                <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
                  <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(255,255,255,0.02)" strokeWidth="1" />
                </pattern>
                {/* Glow filter */}
                <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>

              <rect width="100%" height="100%" fill="url(#grid)" />

              {/* Horizontal grid lines (dashed) */}
              <line x1="30" y1="45" x2="470" y2="45" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />
              <line x1="30" y1="90" x2="470" y2="90" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />
              <line x1="30" y1="135" x2="470" y2="135" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />

              {/* Smooth Bezier Curve Path */}
              <path 
                d={pathData} 
                fill="none" 
                stroke="url(#emeraldGrad)" 
                strokeWidth="3.5" 
                strokeLinecap="round"
                filter="url(#glow)"
              />

              {trendPath && (
                <path d={trendPath} fill="none" stroke="#FBBF24" strokeWidth="2" strokeDasharray="6 5" strokeLinecap="round" opacity="0.85" />
              )}

              {/* Interpolated weight data values onto dots */}
              {coords.map((item, i) => (
                <g key={i} className="cursor-pointer">
                  {/* Outer circle pulse on hover */}
                  <circle 
                    cx={item.x} 
                    cy={item.y} 
                    r={hoveredIndex === i ? 8 : 4} 
                    fill="#10B981" 
                    className="transition-all duration-150"
                  />
                  <circle 
                    cx={item.x} 
                    cy={item.y} 
                    r={12} 
                    fill="transparent"
                    onMouseEnter={() => setHoveredIndex(i)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  />
                  {/* Axis Text labeling dates */}
                  {i % 2 === 0 && (
                    <text 
                      x={item.x} 
                      y="170" 
                      fill="rgba(156,163,175,0.6)" 
                      fontSize="9" 
                      textAnchor="middle"
                      className="font-mono"
                    >
                      {item.date}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          ) : (
            <div className="text-xs text-gray-500 font-mono text-center">Grafiği oluşturmak için kilo değerleri ekleyin.</div>
          )}

          {/* Interactive HTML Tooltip synced on hover coordinates */}
          {hoveredIndex !== null && coords[hoveredIndex] && (
            <div 
              className="absolute z-20 bg-[#1A1E29] border border-emerald-500/20 px-2 py-1 rounded-lg shadow-xl text-[10px] font-bold text-emerald-400 font-mono pointer-events-none transition-all duration-150"
              style={{
                left: `${(coords[hoveredIndex].x / 500) * 100}%`,
                top: `${(coords[hoveredIndex].y / 180) * 100 - 18}%`,
                transform: 'translateX(-50%)'
              }}
            >
              {coords[hoveredIndex].weight} kg ({coords[hoveredIndex].date})
            </div>
          )}
        </div>

        {/* Change Tracker metric summary card */}
        <div className="grid grid-cols-3 gap-2 mt-4 text-center font-mono">
          <div className="bg-[#0A0C10]/40 p-2.5 rounded-xl border border-white/5">
            <span className="text-[9px] text-gray-500 uppercase font-bold">{LANG === 'tr' ? 'Başlangıç' : 'Start'}</span>
            <span className="text-xs text-white font-black block mt-1">{startWeight ? `${startWeight} kg` : '—'}</span>
          </div>
          <div className="bg-[#0A0C10]/40 p-2.5 rounded-xl border border-white/5">
            <span className="text-[9px] text-gray-500 uppercase font-bold">Güncel</span>
            <span className="text-xs text-white font-black block mt-1">{lastWeight ? `${lastWeight} kg` : '—'}</span>
          </div>
          <div className="bg-[#0A0C10]/40 p-2.5 rounded-xl border border-white/5 flex flex-col items-center justify-center">
            <span className="text-[9px] text-gray-500 uppercase font-bold">Toplam Değişim</span>
            <span className={`text-xs font-black block mt-1 flex items-center justify-center gap-0.5 ${
              !overallDiff ? 'text-gray-400' : overallDiff < 0 ? 'text-emerald-400' : overallDiff > 0 ? 'text-rose-400' : 'text-gray-400'
            }`}>
              {!overallDiff ? null : overallDiff < 0 ? <TrendingDown className="w-3.5 h-3.5" /> : overallDiff > 0 ? <TrendingUp className="w-3.5 h-3.5" /> : null}
              {overallDiff === null ? '—' : `${overallDiff > 0 ? '+' : ''}${overallDiff} kg`}
            </span>
          </div>
        </div>
      </div>

      {/* CALORIE BUDGET BAR CHART */}
      <div className="lg:col-span-5 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl flex flex-col justify-between">
        <div className="absolute right-0 top-0 w-32 h-32 bg-orange-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="border-b border-white/5 pb-4 mb-4">
          <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
            <Calendar className="w-5 h-5 text-orange-400" /> Kalori Bütçesi
          </h3>
          <p className="text-[10px] text-gray-400">7 Günlük Alınan / Yakılan Kalori Dağılımı</p>
        </div>

        {/* Double Bar Chart */}
        <div className="flex items-end justify-between h-[150px] gap-2 px-1 relative">
          {calorieData.map((item, i) => {
            const consumedHeight = Math.min(((item.consumed ?? 0) / 3200) * 100, 100);
            const burnedHeight = Math.min(((item.burned ?? 0) / 1600) * 100, 100);

            return (
              <div key={item.day} className="flex flex-col items-center flex-1 h-full justify-end group relative cursor-pointer">
                {/* Hidden interactive tooltip showing kcal */}
                <div className="absolute top-[-32px] scale-0 group-hover:scale-100 bg-[#1A1E29] border border-orange-500/10 px-2 py-1.5 rounded-xl shadow-xl text-[9px] font-bold text-gray-200 font-mono flex flex-col items-center gap-0.5 pointer-events-none transition-all duration-200 z-10 w-24 text-center">
                  {item.consumed === null && item.burned === null ? <span>Kayıt yok</span> : <>
                  <span>🟢 Alınan: {item.consumed ?? '—'}</span>
                  <span>🔥 Yakılan: {item.burned ?? '—'}</span>
                  </>}
                </div>

                <div className="flex gap-1 h-full items-end justify-center w-full">
                  {/* Calorie Consumed bar (Green) */}
                  <div 
                    className="w-2 bg-emerald-500 rounded-t-sm transition-all duration-700 ease-out bar-grow"
                    style={{ animationDelay: `${i * 40}ms`, height: `${consumedHeight}%` }}
                  />
                  {/* Calorie Burned bar (Orange) */}
                  <div 
                    className="w-2 bg-orange-500 rounded-t-sm transition-all duration-700 ease-out bar-grow"
                    style={{ animationDelay: `${i * 40 + 20}ms`, height: `${burnedHeight}%` }}
                  />
                </div>

                <span className="text-[10px] text-gray-500 font-extrabold mt-2 font-mono group-hover:text-white transition-all">
                  {item.day}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-center gap-4 text-[10px] font-bold font-mono text-gray-450 mt-4 border-t border-white/5 pt-3">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Alınan Kalori</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-500" /> Yakılan Kalori</span>
        </div>
      </div>
    </div>
  );
}
