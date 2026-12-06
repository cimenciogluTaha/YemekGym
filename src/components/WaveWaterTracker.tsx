import { useState, useEffect } from 'react';
import { Droplet, Plus, Minus } from 'lucide-react';

interface WaveWaterTrackerProps {
  waterConsumed: number;
  waterLimit: number;
  onAddWater: (amount: number) => void;
}

export default function WaveWaterTracker({ waterConsumed, waterLimit, onAddWater }: WaveWaterTrackerProps) {
  const percent = Math.min(Math.round((waterConsumed / (waterLimit || 3000)) * 100), 100);

  // Web Audio API Sound Effect
  const playSplashSound = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      
      // Use existing context if available or create a new one
      if (!(window as any).globalAudioCtx) {
        (window as any).globalAudioCtx = new AudioCtx();
      }
      
      const ctx = (window as any).globalAudioCtx;
      
      // Resume if suspended (required by browser auto-play policies)
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      // Frequency sweep for splash effect
      osc.frequency.setValueAtTime(150, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(700, ctx.currentTime + 0.15);
      osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.3);

      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch (e) {
      console.warn("Audio Context error:", e);
    }
  };

  const handleAdd = (amount: number) => {
    onAddWater(amount);
    playSplashSound();
  };

  const handleSub = (amount: number) => {
    onAddWater(-amount);
    playSplashSound();
  };

  return (
    <div id="water-tracker-card" className="flex flex-col items-center justify-between p-6 bg-gradient-to-br from-[#0F1E36] via-[#0D182A] to-[#080E1A] border-2 border-blue-500/40 rounded-3xl relative overflow-hidden shadow-[0_0_35px_rgba(59,130,246,0.25)] w-full h-full min-h-[300px]">
      {/* Background neon blob */}
      <div className="absolute right-0 bottom-0 w-32 h-32 bg-blue-500/10 blur-3xl rounded-full pointer-events-none" />

      <div className="flex items-center justify-between w-full mb-4 z-10">
        <div className="flex items-center gap-2">
          <Droplet className="w-5 h-5 text-blue-400 fill-blue-400 animate-pulse" />
          <h3 className="font-black text-blue-300 text-sm uppercase tracking-wider">Su Tüketimi</h3>
        </div>
        <span className="text-[10px] bg-blue-500/25 text-blue-100 border border-blue-400/30 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider font-mono shadow-[0_0_10px_rgba(59,130,246,0.3)]">
          Hedef: {waterLimit} mL
        </span>
      </div>

      {/* Circle Water Container with wave */}
      <div 
        className="relative w-44 h-44 rounded-full border-4 border-blue-400/20 p-1 flex items-center justify-center bg-[#132341]/60 shadow-[inset_0_0_20px_rgba(59,130,246,0.2),0_0_25px_rgba(59,130,246,0.35)] backdrop-blur-md overflow-hidden z-10 select-none"
        style={{ WebkitMaskImage: '-webkit-radial-gradient(white, black)', transform: 'translateZ(0)' }}
      >
        {/* Dynamic Water Layer */}
        <div 
          className="absolute left-0 right-0 bottom-0 bg-gradient-to-t from-blue-700 via-blue-500 to-cyan-400 transition-all duration-700 ease-out"
          style={{ 
            height: `${percent}%` 
          }}
        >
          {/* Waves on top of the dynamic water level */}
          <div className="absolute w-[200%] h-8 left-[-50%] -top-6 pointer-events-none">
            {/* Animasyon SVG'de değil sarmalayıcı kutuda: tarayıcı böylece ekran kartında oynatır
                (SVG'ye uygulanınca her kare işlemcide yeniden çiziliyordu). */}
            <div className="absolute left-0 w-full h-8 will-change-transform" style={{ animation: 'waveHorizontal 6s linear infinite' }}>
              <svg viewBox="0 0 120 28" className="w-full h-8 fill-blue-400/30">
                <path d="M0,15 C30,15 30,5 60,5 C90,5 90,15 120,15 L120,30 L0,30 Z" />
              </svg>
            </div>
            <div className="absolute left-0 w-full h-8 will-change-transform" style={{ animation: 'waveHorizontalDouble 4s linear infinite' }}>
              <svg viewBox="0 0 120 28" className="w-full h-8 fill-blue-300/50">
                <path d="M0,10 C30,10 30,20 60,20 C90,20 90,10 120,10 L120,30 L0,30 Z" />
              </svg>
            </div>
          </div>
        </div>

        {/* Text indicators */}
        <div className="relative z-20 flex flex-col items-center pointer-events-none">
          <span className="text-4xl font-black text-white tracking-tighter drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">{percent}%</span>
          <span className="text-[11px] text-blue-100 font-mono font-bold mt-1.5 bg-black/60 px-2.5 py-0.5 rounded-full border border-blue-400/20 shadow-md">{waterConsumed} / {waterLimit} mL</span>
        </div>
      </div>

      {/* Buttons to quick add/sub water */}
      <div className="flex flex-col gap-2 w-full mt-4 z-10">
        <div className="grid grid-cols-2 gap-2 w-full">
          <button 
            type="button"
            onClick={() => handleAdd(250)}
            className="flex items-center justify-center gap-1 bg-gradient-to-r from-blue-600 to-blue-800 hover:from-blue-500 hover:to-blue-700 text-white border border-blue-400/30 hover:border-blue-300 py-2 rounded-xl text-xs font-black tracking-wide transition-all cursor-pointer shadow-[0_2px_10px_rgba(59,130,246,0.2)] hover:scale-105 active:scale-95"
          >
            <Plus className="w-3 h-3 text-cyan-200 stroke-[3]" /> +250 mL
          </button>
          <button 
            type="button"
            onClick={() => handleAdd(500)}
            className="flex items-center justify-center gap-1 bg-gradient-to-r from-cyan-600 to-blue-700 hover:from-cyan-500 hover:to-blue-600 text-white border border-cyan-400/30 hover:border-cyan-300 py-2 rounded-xl text-xs font-black tracking-wide transition-all cursor-pointer shadow-[0_2px_10px_rgba(6,182,212,0.2)] hover:scale-105 active:scale-95"
          >
            <Plus className="w-3 h-3 text-white stroke-[3]" /> +500 mL
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 w-full">
          <button 
            type="button"
            onClick={() => handleSub(250)}
            className="flex items-center justify-center gap-1 bg-gradient-to-r from-blue-950/40 to-cyan-950/40 hover:from-blue-900/40 hover:to-cyan-900/40 text-blue-300 border border-blue-500/20 hover:border-blue-400/40 py-2 rounded-xl text-xs font-black tracking-wide transition-all cursor-pointer shadow-[0_2px_10px_rgba(59,130,246,0.1)] hover:scale-105 active:scale-95"
          >
            <Minus className="w-3 h-3 text-cyan-300 stroke-[3]" /> -250 mL
          </button>
          <button 
            type="button"
            onClick={() => handleSub(500)}
            className="flex items-center justify-center gap-1 bg-gradient-to-r from-blue-950/40 to-cyan-950/40 hover:from-blue-900/40 hover:to-cyan-900/40 text-blue-300 border border-blue-500/20 hover:border-blue-400/40 py-2 rounded-xl text-xs font-black tracking-wide transition-all cursor-pointer shadow-[0_2px_10px_rgba(59,130,246,0.1)] hover:scale-105 active:scale-95"
          >
            <Minus className="w-3 h-3 text-cyan-300 stroke-[3]" /> -500 mL
          </button>
        </div>
      </div>

      {/* Custom Keyframes in inline CSS for the component */}
      <style>{`
        @keyframes waveHorizontal {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @keyframes waveHorizontalDouble {
          0% { transform: translateX(0); }
          100% { transform: translateX(50%); }
        }
      `}</style>
    </div>
  );
}
