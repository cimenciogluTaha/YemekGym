import { useState, useEffect, memo } from 'react';
import { Wind, Activity, CheckCircle2 } from 'lucide-react';

function BreathingZone() {
  const [isActive, setIsActive] = useState(false);
  const [phase, setPhase] = useState<'IDLE' | 'INHALING' | 'HOLDING' | 'EXHALING'>('IDLE');
  const [timer, setTimer] = useState(0);

  // 4-7-8 breathing technique logic
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isActive) {
      if (phase === 'IDLE') {
        setPhase('INHALING');
        setTimer(4);
      }
      
      interval = setInterval(() => {
        setTimer((prev) => {
          if (prev <= 1) {
            // switch phase
            if (phase === 'INHALING') {
              setPhase('HOLDING');
              return 7;
            } else if (phase === 'HOLDING') {
              setPhase('EXHALING');
              return 8;
            } else if (phase === 'EXHALING') {
              setPhase('INHALING');
              return 4;
            }
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      setPhase('IDLE');
      setTimer(0);
    }
    
    return () => clearInterval(interval);
  }, [isActive, phase]);

  return (
    <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 relative overflow-hidden flex flex-col items-center text-center justify-between min-h-[350px]">
      <div className="w-full flex justify-between items-start mb-4 z-10 relative">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Wind className="w-5 h-5 text-teal-400" /> Nefes Egzersizi
        </h3>
        <span className="text-[10px] uppercase font-bold tracking-widest text-teal-500/50">4-7-8 Tekniği</span>
      </div>

      <div className="relative flex items-center justify-center w-full flex-1">
        
        {/* Animated breathing circles */}
        <div 
          className={`absolute rounded-full border-2 border-teal-500/30 transition-all ease-linear
            ${phase === 'INHALING' ? 'w-48 h-48 opacity-50 duration-[4000ms]' : 
              phase === 'HOLDING' ? 'w-48 h-48 opacity-100 duration-1000' : 
              phase === 'EXHALING' ? 'w-24 h-24 opacity-30 duration-[8000ms]' : 'w-24 h-24 opacity-20 duration-500'}
          `} 
        />
        <div 
          className={`absolute rounded-full bg-teal-500/10 blur-xl transition-all ease-linear
            ${phase === 'INHALING' ? 'w-56 h-56 opacity-60 duration-[4000ms]' : 
              phase === 'HOLDING' ? 'w-56 h-56 opacity-80 duration-1000' : 
              phase === 'EXHALING' ? 'w-20 h-20 opacity-20 duration-[8000ms]' : 'w-24 h-24 opacity-0 duration-500'}
          `} 
        />
        
        <div className={`relative z-10 w-24 h-24 rounded-full flex flex-col items-center justify-center transition-colors duration-1000 shadow-xl
          ${phase === 'INHALING' ? 'bg-teal-500/20 text-teal-300' : 
            phase === 'HOLDING' ? 'bg-indigo-500/20 text-indigo-300' : 
            phase === 'EXHALING' ? 'bg-blue-500/20 text-blue-300' : 'bg-[#0E1116] text-gray-500 border border-white/5'}
        `}>
          {isActive ? (
            <>
              <span className="text-3xl font-extrabold">{timer}</span>
              <span className="text-[10px] uppercase font-bold tracking-widest mt-1">
                {phase === 'INHALING' && 'NEFES AL'}
                {phase === 'HOLDING' && 'TUT'}
                {phase === 'EXHALING' && 'NEFES VER'}
              </span>
            </>
          ) : (
            <Activity className="w-8 h-8 opacity-50" />
          )}
        </div>
      </div>

      <div className="w-full z-10 relative mt-4">
        {!isActive ? (
          <button 
            onClick={() => setIsActive(true)}
            className="w-full py-4 rounded-xl bg-teal-500/20 text-teal-400 font-bold uppercase tracking-wider text-sm hover:bg-teal-500/30 transition-colors"
          >
            Sakinleş & Başla
          </button>
        ) : (
          <button 
            onClick={() => setIsActive(false)}
            className="w-full py-4 rounded-xl bg-gray-800 text-gray-400 font-bold uppercase tracking-wider text-sm hover:bg-gray-700 hover:text-white transition-colors"
          >
            Bitir
          </button>
        )}
      </div>
    </div>
  );
}

// Ana ekranda su/adım eklenince yeniden çizilmesin: prop'ları değişmedikçe atlanır
export default memo(BreathingZone);
