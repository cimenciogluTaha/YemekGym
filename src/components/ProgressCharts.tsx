import { useState, useEffect } from 'react';
import { Scale, TrendingDown, TrendingUp, Calendar, AlertTriangle, ChevronRight, Plus } from 'lucide-react';

interface WeightEntry {
  date: string; // YYYY-MM-DD
  weight: number;
}

interface ProgressChartsProps {
  currentWeight: number;
  onWeightUpdated?: (newWeight: number) => void;
  dailyLogCalConsumed?: number;
  dailyLogCalBurned?: number;
}

// Initial mock weekly calorie data for calorie bars (Mon-Sat, with custom Sunday values)
const INITIAL_CAL_DATA = [
  { day: 'Pzt', consumed: 2100, burned: 450 },
  { day: 'Sal', consumed: 1950, burned: 600 },
  { day: 'Çar', consumed: 2300, burned: 350 },
  { day: 'Per', consumed: 1800, burned: 750 },
  { day: 'Cum', consumed: 2200, burned: 500 },
  { day: 'Cmt', consumed: 2500, burned: 300 },
  { day: 'Paz', consumed: 2000, burned: 400 }, // Sunday will be updated with daily log if today is Sunday
];

export default function ProgressCharts({ currentWeight, onWeightUpdated, dailyLogCalConsumed = 0, dailyLogCalBurned = 0 }: ProgressChartsProps) {
  const [weightInput, setWeightInput] = useState(currentWeight.toString());
  const [weightHistory, setWeightHistory] = useState<WeightEntry[]>([]);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [calorieData, setCalorieData] = useState(INITIAL_CAL_DATA);

  // Load weight history
  useEffect(() => {
    const stored = localStorage.getItem('vitacore_weight_history');
    if (stored) {
      try {
        setWeightHistory(JSON.parse(stored));
      } catch (e) {
        initializeHistory();
      }
    } else {
      initializeHistory();
    }
  }, []);

  const initializeHistory = () => {
    // Generate some smooth mock historical weight entries
    const hist: WeightEntry[] = [
      { date: '11 Mayıs', weight: currentWeight + 3.5 },
      { date: '13 Mayıs', weight: currentWeight + 2.8 },
      { date: '15 Mayıs', weight: currentWeight + 1.9 },
      { date: '17 Mayıs', weight: currentWeight + 1.4 },
      { date: '19 Mayıs', weight: currentWeight + 0.5 },
      { date: '21 Mayıs', weight: currentWeight }
    ];
    localStorage.setItem('vitacore_weight_history', JSON.stringify(hist));
    setWeightHistory(hist);
  };

  // Update calorie data with actual tracker values for "Today" (let's map it to Sunday / Today)
  useEffect(() => {
    const updated = [...calorieData];
    // Set Sunday (the 7th day) to match our real tracker dashboard
    updated[6] = {
      day: 'Paz',
      consumed: dailyLogCalConsumed || 2000,
      burned: dailyLogCalBurned || 400
    };
    setCalorieData(updated);
  }, [dailyLogCalConsumed, dailyLogCalBurned]);

  const handleAddWeight = () => {
    const val = parseFloat(weightInput);
    if (!val || val <= 30 || val > 250) {
      alert("Lütfen geçerli bir ağırlık (kg) değeri girin.");
      return;
    }

    const today = new Date();
    const dayStr = `${today.getDate()} ${today.toLocaleString('tr-TR', { month: 'short' })}`;

    const existsIndex = weightHistory.findIndex(h => h.date === dayStr);
    let updated: WeightEntry[] = [];
    if (existsIndex > -1) {
      updated = [...weightHistory];
      updated[existsIndex].weight = val;
    } else {
      updated = [...weightHistory, { date: dayStr, weight: val }];
      if (updated.length > 10) {
        updated.shift(); // Keep last 10
      }
    }

    localStorage.setItem('vitacore_weight_history', JSON.stringify(updated));
    setWeightHistory(updated);

    if (onWeightUpdated) {
      onWeightUpdated(val);
    }
  };

  // Cubic Bezier curve calculation helper for smoothing out SVG lines
  const getCurvePath = () => {
    if (weightHistory.length < 2) return '';
    const width = 500;
    const height = 180;
    const padding = 30;

    const weights = weightHistory.map(w => w.weight);
    const minWeight = Math.min(...weights) - 1;
    const maxWeight = Math.max(...weights) + 1;
    const range = maxWeight - minWeight || 1;

    const points = weightHistory.map((item, idx) => {
      const x = padding + (idx / (weightHistory.length - 1)) * (width - padding * 2);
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
    if (weightHistory.length === 0) return [];
    const width = 500;
    const height = 180;
    const padding = 30;

    const weights = weightHistory.map(w => w.weight);
    const minWeight = Math.min(...weights) - 1;
    const maxWeight = Math.max(...weights) + 1;
    const range = maxWeight - minWeight || 1;

    return weightHistory.map((item, idx) => {
      const x = padding + (idx / (weightHistory.length - 1)) * (width - padding * 2);
      const y = height - padding - ((item.weight - minWeight) / range) * (height - padding * 2);
      return { x, y, ...item };
    });
  };

  const coords = getPointsPositions();
  const pathData = getCurvePath();

  // Helper values
  const startWeight = weightHistory[0]?.weight || currentWeight;
  const lastWeight = weightHistory[weightHistory.length - 1]?.weight || currentWeight;
  const overallDiff = Number((lastWeight - startWeight).toFixed(1));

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
              <p className="text-[10px] text-gray-400">Son 10 Kilo Kaydı ve Trend Analizleri</p>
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
          {weightHistory.length >= 2 ? (
            <svg viewBox="0 0 500 180" className="w-full h-full">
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
            <span className="text-[9px] text-gray-500 uppercase font-bold">Başlangıç</span>
            <span className="text-xs text-white font-black block mt-1">{startWeight} kg</span>
          </div>
          <div className="bg-[#0A0C10]/40 p-2.5 rounded-xl border border-white/5">
            <span className="text-[9px] text-gray-500 uppercase font-bold">Güncel</span>
            <span className="text-xs text-white font-black block mt-1">{lastWeight} kg</span>
          </div>
          <div className="bg-[#0A0C10]/40 p-2.5 rounded-xl border border-white/5 flex flex-col items-center justify-center">
            <span className="text-[9px] text-gray-500 uppercase font-bold">Toplam Değişim</span>
            <span className={`text-xs font-black block mt-1 flex items-center justify-center gap-0.5 ${
              overallDiff < 0 ? 'text-emerald-400' : overallDiff > 0 ? 'text-rose-400' : 'text-gray-400'
            }`}>
              {overallDiff < 0 ? <TrendingDown className="w-3.5 h-3.5" /> : overallDiff > 0 ? <TrendingUp className="w-3.5 h-3.5" /> : null}
              {overallDiff > 0 ? `+${overallDiff}` : overallDiff} kg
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
            const consumedHeight = Math.min((item.consumed / 3200) * 100, 100);
            const burnedHeight = Math.min((item.burned / 1600) * 100, 100);

            return (
              <div key={item.day} className="flex flex-col items-center flex-1 h-full justify-end group relative cursor-pointer">
                {/* Hidden interactive tooltip showing kcal */}
                <div className="absolute top-[-32px] scale-0 group-hover:scale-100 bg-[#1A1E29] border border-orange-500/10 px-2 py-1.5 rounded-xl shadow-xl text-[9px] font-bold text-gray-200 font-mono flex flex-col items-center gap-0.5 pointer-events-none transition-all duration-200 z-10 w-24 text-center">
                  <span>🟢 Alınan: {item.consumed}</span>
                  <span>🔥 Yakılan: {item.burned}</span>
                </div>

                <div className="flex gap-1 h-full items-end justify-center w-full">
                  {/* Calorie Consumed bar (Green) */}
                  <div 
                    className="w-2 bg-emerald-500 rounded-t-sm transition-all duration-700 ease-out"
                    style={{ height: `${consumedHeight}%` }}
                  />
                  {/* Calorie Burned bar (Orange) */}
                  <div 
                    className="w-2 bg-orange-500 rounded-t-sm transition-all duration-700 ease-out"
                    style={{ height: `${burnedHeight}%` }}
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
