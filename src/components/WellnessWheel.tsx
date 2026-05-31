import { useState, useEffect } from 'react';
import { Trophy, Compass, Award, Play, AlertCircle, Check, ArrowRight } from 'lucide-react';

interface WellnessQuest {
  id: number;
  task: string;
  points: number;
  color: string;
}

const QUESTS: WellnessQuest[] = [
  { id: 0, task: "3 Litre Su Tüket", points: 30, color: "#6366F1" },
  { id: 1, task: "10.000 Tempolu Adım At", points: 40, color: "#3B82F6" },
  { id: 2, task: "Sıfır Basit Şeker Günü", points: 50, color: "#10B981" },
  { id: 3, task: "15 Dakika Esneme / Stretch", points: 25, color: "#F59E0B" },
  { id: 4, task: "Gemini Şefinden Tarif Pişir", points: 45, color: "#EF4444" },
  { id: 5, task: "23:00'den Önce Uykuda Ol", points: 35, color: "#EC4899" },
  { id: 6, task: "30 Dakika Aktif Kardiyo Yap", points: 50, color: "#8B5CF6" },
  { id: 7, task: "Bir Öğününün Fotoğrafını Analiz Et", points: 30, color: "#14B8A6" }
];

export default function WellnessWheel() {
  const [points, setPoints] = useState<number>(0);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [winningQuest, setWinningQuest] = useState<WellnessQuest | null>(null);
  const [alreadySpunToday, setAlreadySpunToday] = useState(false);
  const [questAccepted, setQuestAccepted] = useState(false);

  useEffect(() => {
    // Load points & last spin date
    const storedPts = localStorage.getItem('vitacore_wellness_points');
    if (storedPts) setPoints(Number(storedPts));

    const lastSpin = localStorage.getItem('vitacore_wheel_last_spin');
    const today = new Date().toDateString();
    if (lastSpin === today) {
      setAlreadySpunToday(true);
    }
  }, []);

  // Web Audio helper for modular synth sounds
  const playTickSound = (num: number) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(300 + num * 20, ctx.currentTime);

      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch (e) {
      console.warn(e);
    }
  };

  const playWinningFanfare = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      
      const playTone = (freq: number, delay: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
        gain.gain.setValueAtTime(0.1, ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + dur);
      };

      playTone(1200, 0, 0.2);
      playTone(1500, 0.15, 0.3);
    } catch (e) {
      console.warn(e);
    }
  };

  // SVG Pie Slice generator formula
  const getSlicePath = (index: number) => {
    const angleSize = 360 / 8;
    const startAngle = (index * angleSize) - 90; // offset circle top
    const endAngle = startAngle + angleSize;

    const rad = Math.PI / 180;
    const x0 = 100;
    const y0 = 100;
    const r = 90;

    const x1 = x0 + r * Math.cos(startAngle * rad);
    const y1 = y0 + r * Math.sin(startAngle * rad);
    const x2 = x0 + r * Math.cos(endAngle * rad);
    const y2 = y0 + r * Math.sin(endAngle * rad);

    return `M ${x0} ${y0} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
  };

  const getSliceLabelCoords = (index: number) => {
    const angleSize = 360 / 8;
    const middleAngle = (index * angleSize) + (angleSize / 2) - 90;
    const rad = Math.PI / 180;
    const r = 58; // placing labels at centroid radius
    const x = 100 + r * Math.cos(middleAngle * rad);
    const y = 100 + r * Math.sin(middleAngle * rad);
    return { x, y, angle: middleAngle + 90 };
  };

  const handleSpin = () => {
    if (spinning) return;
    
    // Check daily restriction
    const today = new Date().toDateString();
    const lastSpin = localStorage.getItem('vitacore_wheel_last_spin');
    if (lastSpin === today) {
      alert("Günde sadece 1 kez sağlık çarkını çevirebilirsiniz! Yarın yeni görevler için tekrar gelin.");
      return;
    }

    setSpinning(true);
    setWinningQuest(null);
    setQuestAccepted(false);

    // Pick a random prize (0-7 segments)
    const winningIndex = Math.floor(Math.random() * 8);
    const sliceAngle = 360 / 8;
    // Calculate final rotation degrees. Pin is pointing at top-center (index 0 is offset automatically by starting angle)
    // To land on index, we subtract it from 360
    const landDegrees = 360 - (winningIndex * sliceAngle) - (sliceAngle / 2);
    const totalRotation = 1440 + landDegrees; // 4 full spins + precise landing angle

    setRotation(totalRotation);

    // Sound ticking loop pacing down
    const tickCount = 28;
    for (let i = 0; i < tickCount; i++) {
      const delay = 80 + Math.pow(i, 1.9) * 1.5; // slow down curve
      setTimeout(() => {
        playTickSound(i);
      }, delay);
    }

    // Set ending timeout inside CSS transitions bounds (4000ms)
    setTimeout(() => {
      setSpinning(false);
      setWinningQuest(QUESTS[winningIndex]);
      playWinningFanfare();

      // Write daily lock
      localStorage.setItem('vitacore_wheel_last_spin', today);
      setAlreadySpunToday(true);
    }, 4000);
  };

  const handleAcceptQuest = () => {
    if (!winningQuest) return;

    const newPts = points + winningQuest.points;
    setPoints(newPts);
    localStorage.setItem('vitacore_wellness_points', newPts.toString());
    setQuestAccepted(true);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
      
      {/* COMPASS WHEEL CONTAINER */}
      <div className="lg:col-span-7 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl flex flex-col items-center justify-center min-h-[380px]">
        {/* Background blobs */}
        <div className="absolute right-0 top-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="flex items-center justify-between w-full border-b border-white/5 pb-4 mb-5">
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-emerald-450 text-emerald-400" />
            <div>
              <h3 className="font-extrabold text-white text-sm uppercase tracking-wider">Günlük Çark</h3>
              <p className="text-[10px] text-gray-400">Her Gün Yeni Bir Görev Kazan ve Puanları Topla</p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-gradient-to-r from-amber-500/20 to-orange-500/20 border border-amber-500/30 text-amber-400 px-3 py-1 rounded-xl text-xs font-mono font-black shadow-lg">
            <Trophy className="w-4 h-4" /> {points} Puan
          </div>
        </div>

        {/* The Wheel */}
        <div className="relative w-56 h-56 flex items-center justify-center select-none shrink-0 mb-4 bg-[#0A0C10] rounded-full border border-white/10 p-1">
          {/* Top boundary center Pin indicator */}
          <div className="absolute top-[-10px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center">
            <div className="w-5 h-5 rounded-full bg-emerald-400 border-4 border-[#121620] shadow-md shadow-emerald-950/40" />
            <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-emerald-400" />
          </div>

          {/* SVG Canvas spinner */}
          <svg 
            viewBox="0 0 200 200" 
            className="w-full h-full transition-transform ease-out"
            style={{ 
              transform: `rotate(${rotation}deg)`,
              transitionDuration: spinning ? '4s' : '0s',
              transitionTimingFunction: 'cubic-bezier(0.1, 0.8, 0.25, 1)'
            }}
          >
            {/* Pie segments */}
            {QUESTS.map((quest, idx) => {
              const isActive = winningQuest ? winningQuest.id === idx : true;
              return (
                <path
                  key={quest.id}
                  d={getSlicePath(idx)}
                  fill={quest.color}
                  opacity={isActive ? 1.0 : 0.4}
                  className="transition-all duration-300"
                />
              );
            })}

            {/* Hub Central circle decoration */}
            <circle cx="100" cy="100" r="16" fill="#0A0C10" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <circle cx="100" cy="100" r="12" fill="#10B981" />

            {/* Numbers on Slices */}
            {QUESTS.map((quest, idx) => {
              const coords = getSliceLabelCoords(idx);
              const isActive = winningQuest ? winningQuest.id === idx : true;
              return (
                <text
                  key={quest.id}
                  x={coords.x}
                  y={coords.y}
                  textAnchor="middle"
                  alignmentBaseline="middle"
                  transform={`rotate(${coords.angle}, ${coords.x}, ${coords.y})`}
                  fill={isActive ? "#FFFFFF" : "rgba(255,255,255,0.4)"}
                  fontSize="8.5"
                  fontWeight="900"
                  className="font-mono transition-all"
                >
                  +{quest.points}p
                </text>
              );
            })}
          </svg>
        </div>

        {/* Trigger Spin Button */}
        <button
          onClick={handleSpin}
          disabled={spinning || alreadySpunToday}
          className="px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs uppercase tracking-wide rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Play className="w-4 h-4" /> {spinning ? 'DÖNÜYOR...' : alreadySpunToday ? 'YARIN TEKRAR GELİN' : 'ÇARK-I ŞİFAYI ÇEVİR'}
        </button>
      </div>

      {/* RIGHT: QUEST CARD & REWARD INSTRUCTIONS */}
      <div className="lg:col-span-5 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl flex flex-col justify-between min-h-[380px]">
        <div className="absolute right-0 top-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="border-b border-white/5 pb-4 mb-4">
          <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
            <Award className="w-5 h-5 text-emerald-400" /> Çark Ödül Listesi
          </h3>
          <p className="text-[10px] text-gray-400">Görevleri Tamamlayarak Liderlik Sıralamasına Katıl</p>
        </div>

        {winningQuest ? (
          <div className="bg-[#0A0C10]/40 border border-emerald-500/10 p-5 rounded-2xl flex flex-col items-center justify-between text-center space-y-4 animate-fade-in my-auto h-full max-h-[220px]">
            <div className="p-3 rounded-full bg-emerald-500/10 border border-emerald-500/20 relative animate-pulse">
              <Compass className="w-7 h-7 text-emerald-400" />
            </div>

            <div>
              <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-widest font-mono">🏆 GÖREVİ KAZANDINIZ</span>
              <h4 className="text-sm font-black text-white mt-1 leading-normal label-font px-4">{winningQuest.task}</h4>
            </div>

            {questAccepted ? (
              <div className="flex items-center gap-1.5 text-xs text-emerald-450 text-emerald-400 font-extrabold bg-emerald-500/10 px-4 py-2 rounded-xl animate-bounce">
                <Check className="w-4 h-4" /> Görev Başarıyla Kabul Edildi (+{winningQuest.points}p)
              </div>
            ) : (
              <button
                onClick={handleAcceptQuest}
                className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all flex items-center justify-center gap-1"
              >
                Görevi Kabul Et ve {winningQuest.points} Puanı Kap
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3 my-auto">
            {QUESTS.map(quest => (
              <div 
                key={quest.id} 
                className="flex items-center justify-between p-2.5 rounded-xl border border-white/5 bg-[#0A0C10]/20 text-xs text-gray-300 hover:border-white/10 transition-all font-mono"
              >
                <div className="flex items-center gap-2 font-sans truncate pr-1">
                  <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: quest.color }} />
                  <span className="truncate">{quest.task}</span>
                </div>
                <span className="text-emerald-400 font-extrabold shrink-0">+{quest.points}p</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
