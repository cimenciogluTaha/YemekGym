import { useState } from 'react';
import { Moon, Zap, Activity, BatteryCharging } from 'lucide-react';

export default function SleepRecovery() {
  const [showDetail, setShowDetail] = useState(false);
  const recoveryScore = 86; // out of 100
  
  return (
    <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 relative overflow-hidden flex flex-col cursor-pointer transition-all hover:border-white/10" onClick={() => setShowDetail(!showDetail)}>
      {/* Background glow for high recovery */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 blur-3xl rounded-full pointer-events-none"></div>

      <div className="flex justify-between items-start mb-6 relative z-10">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Moon className="w-5 h-5 text-indigo-400" /> Uyku & Toparlanma
        </h3>
        <span className="text-xs bg-indigo-500/10 text-indigo-400 px-3 py-1 rounded-full font-bold">
          Optimum
        </span>
      </div>

      <div className="flex-1 flex items-center justify-between relative z-10 mb-4">
        <div>
          <span className="text-4xl font-extrabold tracking-tight text-white block">
            {recoveryScore}
            <span className="text-xl text-gray-500 ml-1">/100</span>
          </span>
          <span className="text-[10px] text-gray-400 uppercase tracking-widest font-bold block mt-1">
            Vücut Bataryası
          </span>
        </div>
        
        {/* Simple Ring Chart */}
        <div className="relative flex items-center justify-center">
          <svg className="w-20 h-20 transform -rotate-90">
            <circle cx="40" cy="40" r="36" stroke="currentColor" strokeWidth="6" fill="transparent" className="text-gray-800" />
            <circle 
              cx="40" cy="40" r="36" 
              stroke="currentColor" strokeWidth="6" fill="transparent" 
              strokeDasharray={2 * Math.PI * 36} 
              strokeDashoffset={(2 * Math.PI * 36) - ((recoveryScore / 100) * (2 * Math.PI * 36))} 
              className="text-indigo-500 transition-all duration-1000 ease-out" 
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center text-indigo-400">
            <BatteryCharging className="w-6 h-6" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mt-auto relative z-10">
        <div className="bg-[#0E1116] p-3 rounded-2xl border border-white/5 flex flex-col">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold mb-1">Uyku Süresi</span>
          <span className="text-sm text-gray-200 font-semibold">7s 24d</span>
        </div>
        <div className="bg-[#0E1116] p-3 rounded-2xl border border-white/5 flex flex-col">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold mb-1">Derin Uyku</span>
          <span className="text-sm text-indigo-300 font-semibold">1s 45d</span>
        </div>
        <div className="bg-[#0E1116] p-3 rounded-2xl border border-white/5 flex flex-col">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold mb-1">Nabız (RHR)</span>
          <span className="text-sm text-emerald-400 font-semibold">54 bpm</span>
        </div>
      </div>

      {showDetail && (
        <div className="mt-4 pt-4 border-t border-white/5 animate-fade-in relative z-10">
          <p className="text-xs text-gray-400 leading-relaxed">
            <strong className="text-indigo-400">Harika bir uyku çektin!</strong> Vücut bataryan güne %86 kapasite ile başlıyor. Bugün yüksek yoğunluklu (HIIT) hedeflerine veya ağır ağırlık antrenmanlarına odaklanabilirsin.
          </p>
        </div>
      )}
    </div>
  );
}
