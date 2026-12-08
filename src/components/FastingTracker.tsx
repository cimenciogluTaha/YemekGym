import { useState, useEffect, memo } from 'react';
import { Timer, Zap, Flame, Info } from 'lucide-react';

function FastingTracker() {
  // Başlangıç zamanı saklanır: sayfa yenilense ya da uygulama kapansa da oruç sürer.
  const [fastingStartTime, setFastingStartTime] = useState<Date | null>(() => {
    const v = localStorage.getItem('vitacore_fasting_start');
    return v ? new Date(Number(v)) : null;
  });
  const isFasting = fastingStartTime !== null;
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    fastingStartTime ? Math.floor((Date.now() - fastingStartTime.getTime()) / 1000) : 0);

  const goalHours = 16;
  const goalSeconds = goalHours * 3600;

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isFasting && fastingStartTime) {
      interval = setInterval(() => {
        const now = new Date();
        const diff = Math.floor((now.getTime() - fastingStartTime.getTime()) / 1000);
        setElapsedSeconds(diff);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isFasting, fastingStartTime]);

  const toggleFasting = () => {
    if (isFasting) {
      localStorage.removeItem('vitacore_fasting_start');
      setFastingStartTime(null);
      setElapsedSeconds(0);
    } else {
      const now = new Date();
      localStorage.setItem('vitacore_fasting_start', String(now.getTime()));
      setFastingStartTime(now);
      setElapsedSeconds(0);
    }
  };

  // derived states
  const progress = Math.min((elapsedSeconds / goalSeconds) * 100, 100);
  const hoursLeft = Math.max(goalHours - (elapsedSeconds / 3600), 0);
  const formatTime = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const getPhase = () => {
    if (!isFasting) return { name: 'Açlık Yok', color: 'text-gray-500', desc: 'Beslenme Penceresi' };
    const h = elapsedSeconds / 3600;
    if (h < 2) return { name: 'Kan Şekeri Yükseldi', color: 'text-blue-400', desc: 'Sindiriliyor' };
    if (h < 10) return { name: 'Kan Şekeri Düşüyor', color: 'text-indigo-400', desc: 'Enerji Harcanıyor' };
    if (h < 14) return { name: 'Yağ Yakımı', color: 'text-amber-500', desc: 'Vücut yağa yöneldi' };
    return { name: 'Ketozis', color: 'text-emerald-500', desc: 'Derin yağ yakımı ve otofaji' };
  };

  const phase = getPhase();
  const radius = 90;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  return (
    <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 relative overflow-hidden flex flex-col min-h-[350px]">
      <div className="flex justify-between items-start mb-6">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Timer className="w-5 h-5 text-indigo-400" /> Aralıklı Oruç (16:8)
        </h3>
        <span className="text-gray-500" title="16 saat aç, 8 saat yemek penceresi" aria-hidden="true">
          <Info className="w-4 h-4" />
        </span>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center relative my-4">
        <svg className="w-56 h-56 transform -rotate-90">
          <circle 
            cx="112" cy="112" r={radius} 
            stroke="currentColor" strokeWidth="12" fill="transparent" 
            strokeLinecap="round"
            className="text-gray-800/50" 
          />
          {isFasting && (
            <circle 
              cx="112" cy="112" r={radius} 
              stroke="currentColor" strokeWidth="12" fill="transparent" 
              strokeLinecap="round"
              strokeDasharray={circumference} 
              strokeDashoffset={strokeDashoffset} 
              className={`transition-all duration-1000 ${
                progress < 25 ? 'text-blue-500' :
                progress < 50 ? 'text-indigo-500' :
                progress < 80 ? 'text-amber-500' : 'text-emerald-500'
              }`} 
            />
          )}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none mt-2">
          {isFasting ? (
            <>
              <span className="text-3xl font-extrabold tracking-tight text-white mb-1">
                {formatTime(elapsedSeconds)}
              </span>
              <span className={`text-[10px] uppercase font-bold tracking-widest ${phase.color}`}>
                {phase.name}
              </span>
              <span className="text-xs text-gray-400 mt-1">Kalan: {hoursLeft.toFixed(1)} sa</span>
            </>
          ) : (
            <>
              <span className="text-xl font-bold text-gray-300">Hazır mısın?</span>
              <span className="text-xs text-gray-500 mt-1">Son öğünün bittiğinde başlat.</span>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mt-auto">
        <div className="bg-[#0E1116] p-4 rounded-2xl border border-white/5 flex flex-col items-center justify-center text-center">
          <Zap className={`w-6 h-6 mb-2 ${isFasting ? 'text-amber-500' : 'text-gray-600'}`} />
          <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold mb-1">Evre</span>
          <span className="text-xs text-gray-300 font-semibold">{phase.name}</span>
        </div>
        
        <button 
          onClick={toggleFasting}
          className={`p-4 rounded-2xl border font-bold flex flex-col items-center justify-center text-center transition-all ${
            isFasting 
              ? 'bg-red-500/10 border-red-500/30 text-red-500 hover:bg-red-500/20' 
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
          }`}
        >
          {isFasting ? <Flame className="w-6 h-6 mb-1" /> : <Timer className="w-6 h-6 mb-1" />}
          <span className="text-sm">{isFasting ? 'Orucu Bitir' : 'Oruca Başla'}</span>
        </button>
      </div>
    </div>
  );
}

// Ana ekranda su/adım eklenince yeniden çizilmesin: prop'ları değişmedikçe atlanır
export default memo(FastingTracker);
