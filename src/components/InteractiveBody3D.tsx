import { useState, useEffect } from 'react';
import { Activity, Info } from 'lucide-react';

type FatigueLevel = 'rested' | 'working' | 'fatigued';

interface MuscleState {
  chest: FatigueLevel;
  back: FatigueLevel;
  arms: FatigueLevel;
  core: FatigueLevel;
  legs: FatigueLevel;
}

export default function InteractiveBody3D({ 
  theme = 'dark',
  onRegionSelect,
  selectedRegion
}: { 
  theme?: 'light' | 'dark',
  onRegionSelect?: (region: string) => void,
  selectedRegion?: string
}) {
  const [muscles, setMuscles] = useState<MuscleState>(() => {
    const saved = localStorage.getItem('vitacore_muscle_fatigue');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { }
    }
    return {
      chest: 'rested',
      back: 'rested',
      arms: 'rested',
      core: 'rested',
      legs: 'rested'
    };
  });

  useEffect(() => {
    localStorage.setItem('vitacore_muscle_fatigue', JSON.stringify(muscles));
  }, [muscles]);

  const cycleFatigue = (current: FatigueLevel): FatigueLevel => {
    if (current === 'rested') return 'working';
    if (current === 'working') return 'fatigued';
    return 'rested';
  };

  const toggleMuscle = (muscle: keyof MuscleState) => {
    setMuscles(prev => ({
      ...prev,
      [muscle]: cycleFatigue(prev[muscle])
    }));
    if (onRegionSelect) {
      onRegionSelect(muscle);
    }
  };

  const getFillColor = (level: FatigueLevel) => {
    if (level === 'rested') return theme === 'light' ? '#E5E7EB' : '#1F2937'; // Gray
    if (level === 'working') return '#F59E0B'; // Yellow/Orange
    if (level === 'fatigued') return '#EF4444'; // Red
    return '#1F2937';
  };

  const getStrokeColor = (level: FatigueLevel) => {
    if (level === 'rested') return theme === 'light' ? '#D1D5DB' : '#374151';
    if (level === 'working') return '#FCD34D';
    if (level === 'fatigued') return '#FCA5A5';
    return '#374151';
  };

  const glowEffect = (level: FatigueLevel) => {
    if (level === 'fatigued') return 'drop-shadow(0 0 8px rgba(239, 68, 68, 0.6))';
    if (level === 'working') return 'drop-shadow(0 0 8px rgba(245, 158, 11, 0.6))';
    return 'none';
  };

  return (
    <div className={`w-full max-w-lg mx-auto p-6 rounded-3xl transition-colors ${
      theme === 'light' ? 'bg-white shadow-xl' : 'bg-[#15181F] border border-white/5 shadow-2xl'
    }`}>
      <div className="flex items-center justify-between mb-6">
        <h3 className={`text-xl font-black flex items-center gap-2 ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>
          <Activity className="w-6 h-6 text-emerald-500" />
          İnteraktif Kas Haritası
        </h3>
        <Info className={`w-5 h-5 ${theme === 'light' ? 'text-zinc-400' : 'text-gray-500'}`} />
      </div>

      <p className={`text-sm mb-6 ${theme === 'light' ? 'text-zinc-500' : 'text-gray-400'}`}>
        Çalıştırdığınız kas gruplarına tıklayarak yorgunluk seviyesini işaretleyin (Dinlenmiş &gt; Çalışıyor &gt; Yorgun).
      </p>

      <div className="relative w-full aspect-square flex items-center justify-center bg-gradient-to-b from-transparent to-black/5 rounded-2xl overflow-hidden">
        {/* Abstract SVG Body Map */}
        <svg viewBox="0 0 200 400" className="w-full h-full max-h-[400px]">
          
          {/* Head */}
          <circle cx="100" cy="40" r="25" fill={theme === 'light' ? '#E5E7EB' : '#1F2937'} stroke={theme === 'light' ? '#D1D5DB' : '#374151'} strokeWidth="2" />

          {/* Chest */}
          <path 
            d="M 60 80 C 80 80, 120 80, 140 80 L 130 140 C 110 150, 90 150, 70 140 Z" 
            fill={getFillColor(muscles.chest)} 
            stroke={getStrokeColor(muscles.chest)} 
            strokeWidth="2"
            style={{ filter: glowEffect(muscles.chest), cursor: 'pointer', transition: 'all 0.3s' }}
            onClick={() => toggleMuscle('chest')}
            className="hover:opacity-80"
          />

          {/* Core (Abs) */}
          <path 
            d="M 75 145 C 90 155, 110 155, 125 145 L 120 210 C 100 220, 100 220, 80 210 Z" 
            fill={getFillColor(muscles.core)} 
            stroke={getStrokeColor(muscles.core)} 
            strokeWidth="2"
            style={{ filter: glowEffect(muscles.core), cursor: 'pointer', transition: 'all 0.3s' }}
            onClick={() => toggleMuscle('core')}
            className="hover:opacity-80"
          />

          {/* Back (Visible on the sides/lats conceptually) */}
          <path 
            d="M 55 90 C 40 120, 45 160, 70 145 L 60 85 Z M 145 90 C 160 120, 155 160, 130 145 L 140 85 Z" 
            fill={getFillColor(muscles.back)} 
            stroke={getStrokeColor(muscles.back)} 
            strokeWidth="2"
            style={{ filter: glowEffect(muscles.back), cursor: 'pointer', transition: 'all 0.3s' }}
            onClick={() => toggleMuscle('back')}
            className="hover:opacity-80"
          />

          {/* Arms (Left & Right) */}
          <path 
            d="M 55 85 C 30 90, 20 130, 15 180 C 25 180, 35 180, 40 150 L 50 100 Z M 145 85 C 170 90, 180 130, 185 180 C 175 180, 165 180, 160 150 L 150 100 Z" 
            fill={getFillColor(muscles.arms)} 
            stroke={getStrokeColor(muscles.arms)} 
            strokeWidth="2"
            style={{ filter: glowEffect(muscles.arms), cursor: 'pointer', transition: 'all 0.3s' }}
            onClick={() => toggleMuscle('arms')}
            className="hover:opacity-80"
          />

          {/* Legs (Left & Right) */}
          <path 
            d="M 75 215 C 60 270, 55 330, 60 380 C 75 380, 85 380, 95 310 L 95 220 Z M 125 215 C 140 270, 145 330, 140 380 C 125 380, 115 380, 105 310 L 105 220 Z" 
            fill={getFillColor(muscles.legs)} 
            stroke={getStrokeColor(muscles.legs)} 
            strokeWidth="2"
            style={{ filter: glowEffect(muscles.legs), cursor: 'pointer', transition: 'all 0.3s' }}
            onClick={() => toggleMuscle('legs')}
            className="hover:opacity-80"
          />

        </svg>

        {/* Legend */}
        <div className="absolute bottom-4 left-4 right-4 flex justify-between px-4 py-2 rounded-xl bg-black/40 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-gray-500"></div>
            <span className="text-[10px] font-bold text-white uppercase tracking-wider">Dinlenmiş</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-yellow-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]"></div>
            <span className="text-[10px] font-bold text-white uppercase tracking-wider">Çalışıyor</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]"></div>
            <span className="text-[10px] font-bold text-white uppercase tracking-wider">Yorgun</span>
          </div>
        </div>
      </div>
    </div>
  );
}
