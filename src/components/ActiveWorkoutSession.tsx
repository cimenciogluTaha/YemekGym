import { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Check, ArrowRight, ArrowLeft, Timer, Coffee, Award, AlertTriangle, ShieldAlert } from 'lucide-react';
import { Workout } from '../types';

interface ActiveWorkoutSessionProps {
  workout: Workout;
  onComplete: (elapsedMin: number, caloriesBurned: number) => void;
  onCancel: () => void;
  triggerNotification: (msg: string) => void;
}

export default function ActiveWorkoutSession({ workout, onComplete, onCancel, triggerNotification }: ActiveWorkoutSessionProps) {
  // Stats tracking states
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(true);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  
  // Exercise states
  const [completedExercises, setCompletedExercises] = useState<Record<number, boolean>>({});
  
  // Rest timer states
  const [restSeconds, setRestSeconds] = useState(0);
  const [isRestActive, setIsRestActive] = useState(false);
  const [selectedRestDuration, setSelectedRestDuration] = useState(45); // default 45 seconds

  // Timer intervals references
  const mainTimerRef = useRef<NodeJS.Timeout | null>(null);
  const restTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Sound effects emulation state (visual wave only, no actual audio files to fail loading)
  const [isMuted, setIsMuted] = useState(false);

  // 1. Core stopwatch interval logic (Only ticks when running and rest mode is NOT active)
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isRunning && !isRestActive) {
      interval = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRunning, isRestActive]);

  // 2. Rest Countdown interval logic
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isRestActive && restSeconds > 0) {
      interval = setInterval(() => {
        setRestSeconds((prev) => {
          if (prev <= 1) {
            setIsRestActive(false);
            triggerNotification("🔔 Dinlenme süresi tamamlandı! Sıradaki egzersize devam edebilirsiniz.");
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRestActive, restSeconds]);

  // Helper selectors
  const totalExercises = workout.exercises.length;
  const activeEx = workout.exercises[currentIdx];

  const formatTime = (secs: number) => {
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  // Navigations
  const handleNext = () => {
    // Check off current exercise as done
    setCompletedExercises(p => ({ ...p, [currentIdx]: true }));
    
    if (currentIdx < totalExercises - 1) {
      setCurrentIdx(currentIdx + 1);
      // Auto-trigger optional rest period
      startRestCountdown();
    } else {
      triggerNotification("🎉 Tebrikler! Tüm egzersiz adımlarını tamamladınız. Antrenmanı kaydedebilirsiniz.");
    }
  };

  const handlePrev = () => {
    if (currentIdx > 0) {
      setCurrentIdx(currentIdx - 1);
    }
  };

  const startRestCountdown = () => {
    setIsRestActive(true);
    setRestSeconds(selectedRestDuration);
    triggerNotification(`⏱️ ${selectedRestDuration} saniyelik hak ettiğiniz dinlenme süresi başladı.`);
  };

  const handleToggleCompleteItem = (idx: number) => {
    setCompletedExercises(p => ({ ...p, [idx]: !p[idx] }));
  };

  // Calculations on completion
  const handleFinishWorkout = () => {
    const elapsedMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
    // Pro-rata calorie estimation base on timer vs target duration
    // If workout has a totalDuration, ratio is elapsedMinutes / totalDuration; otherwise default linear
    const baseTargetDuration = workout.totalDuration || 30;
    const ratio = Math.min(2.0, elapsedMinutes / baseTargetDuration); // cap to 200% max energy
    const calculatedCalories = Math.round(workout.caloriesBurned * (ratio > 0 ? ratio : 1));

    onComplete(elapsedMinutes, calculatedCalories);
  };

  // Progress computation
  const completedCount = Object.values(completedExercises).filter(Boolean).length;
  const progressPercent = Math.round((completedCount / totalExercises) * 100);

  return (
    <div id="active-workout-tracker-hud" className="max-w-4xl mx-auto bg-[#111319] border border-emerald-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden animate-fade-in my-4">
      {/* Visual background decorations */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none z-0"></div>
      <div className="absolute -bottom-10 -left-10 w-48 h-48 bg-orange-500/5 blur-3xl rounded-full pointer-events-none z-0"></div>

      {/* Header status bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-emerald-500/10 text-emerald-400 rounded-2xl flex items-center justify-center font-extrabold animate-pulse">
            ⏱️
          </div>
          <div>
            <span className="text-[9px] bg-emerald-500/20 text-emerald-300 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider font-mono">
              Aktif Spor Seansı • LIVE
            </span>
            <h3 className="text-xl font-black text-white mt-0.5">{workout.workoutName}</h3>
            <p className="text-xs text-gray-400 mt-0.5">{workout.targetRegion} Bölgesi • Zevk Seviyesi: {workout.difficulty}</p>
          </div>
        </div>

        {/* Stopwatch Controller Display */}
        <div className="bg-[#181C26] px-5 py-3 rounded-2xl border border-white/5 flex items-center gap-4 shadow-inner">
          <div className="text-right">
            <span className="text-[9px] text-gray-500 uppercase tracking-widest font-mono font-bold block">Toplam Süre</span>
            <span className="text-2xl font-black tracking-widest text-emerald-400 font-mono">
              {formatTime(elapsedSeconds)}
            </span>
          </div>

          <div className="flex items-center gap-2 border-l border-white/10 pl-4">
            <button
              onClick={() => setIsRunning(!isRunning)}
              className={`p-2.5 rounded-xl transition-all cursor-pointer ${
                isRunning 
                  ? 'bg-amber-500/10 text-amber-400 hover:bg-amber-500/25' 
                  : 'bg-emerald-500 text-black hover:bg-emerald-400'
              }`}
              title={isRunning ? "Durdur (Pause)" : "Devam Et (Resume)"}
            >
              {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
             <button
              onClick={() => {
                setElapsedSeconds(0);
                setCurrentIdx(0);
                setCompletedExercises({});
                setIsRestActive(false);
                setRestSeconds(0);
                setIsRunning(true);
                triggerNotification("⏱️ Antrenman seansı tamamen sıfırlandı, baştan başlıyorsunuz!");
              }}
              className="p-2.5 bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white rounded-xl transition-all cursor-pointer"
              title="Sıfırla"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main interactive grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 mt-6">
        
        {/* Left column: Active Focus Exercise Tracker */}
        <div className="md:col-span-7 flex flex-col gap-6">
          <div className="bg-[#181C25] p-6 rounded-2xl border border-emerald-500/10 relative">
            <div className="absolute top-3 right-3 text-[10px] text-gray-500 font-mono font-bold">
              Adım {currentIdx + 1}/{totalExercises}
            </div>

            <span className="text-[10px] text-emerald-400 font-mono font-bold uppercase tracking-widest block mb-1">
              Aktif Yapılacak Hareket
            </span>
            <h4 className="text-2xl font-black text-white leading-snug">{activeEx?.name}</h4>
            
            <div className="my-4 inline-block px-3 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/10 rounded-xl font-black font-mono text-sm tracking-wide">
              🔥 {activeEx?.setsReps}
            </div>

            <div className="bg-black/20 p-4 rounded-xl border border-white/5 min-h-[100px] mt-2">
              <span className="text-[10px] uppercase font-bold tracking-widest text-gray-500 block mb-1.5">Nasıl Yapılır? (Talimatlar)</span>
              <p className="text-xs sm:text-sm text-gray-300 leading-relaxed font-medium">{activeEx?.instructions}</p>
            </div>

            {/* Step navigation and trigger checklist */}
            <div className="flex gap-4 mt-6">
              <button
                disabled={currentIdx === 0}
                onClick={handlePrev}
                className="px-4 py-3 bg-white/5 hover:bg-white/10 text-gray-300 disabled:opacity-20 rounded-xl text-xs font-bold font-mono flex items-center gap-1.5 transition-all cursor-pointer border border-white/5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Önceki
              </button>

              <button
                onClick={handleNext}
                className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-black rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
              >
                {currentIdx < totalExercises - 1 ? (
                  <>
                    Tamamla & Sonrakine Geç <ArrowRight className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    Tümünü Bitenlere Ekle <Check className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Quick Rest countdown widget panel */}
          <div className="bg-[#181C25] p-5 rounded-2xl border border-white/5 relative overflow-hidden">
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-2">
                <Coffee className="w-4 h-4 text-amber-400" />
                <h5 className="text-xs font-bold text-white uppercase tracking-wider">Set-Arası Dinlenme Sayacı</h5>
              </div>

              {/* Set rest durations selection */}
              <div className="flex gap-1">
                {[30, 45, 60, 90].map((sec) => (
                  <button
                    key={sec}
                    onClick={() => {
                      setSelectedRestDuration(sec);
                      if (isRestActive) setRestSeconds(sec);
                    }}
                    className={`px-2 py-0.5 text-[10px] font-bold font-mono rounded transition-colors ${
                      selectedRestDuration === sec ? 'bg-amber-500 text-black' : 'bg-black/30 text-gray-500 hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            {isRestActive ? (
              <div className="bg-amber-500/5 p-4 rounded-xl border border-amber-500/10 flex items-center justify-between animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-amber-500/10 flex items-center justify-center font-bold text-amber-400 animate-spin-slow">
                    ⏳
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 font-semibold block">Nefes Ver & Su Yudumla</span>
                    <span className="text-xs text-amber-300 font-bold">Dinlenme devam ediyor...</span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-2xl font-black font-mono text-amber-400">{restSeconds}s</span>
                  <button
                    onClick={() => setIsRestActive(false)}
                    className="block text-[10px] font-bold text-red-400 hover:underline cursor-pointer"
                  >
                    Dinlenmeyi Atla
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={startRestCountdown}
                className="w-full py-3 bg-black/20 hover:bg-black/45 border border-white/5 text-xs text-amber-400 rounded-xl font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                🛋️ Hemen Dinlenme Süresi Başlat ({selectedRestDuration} saniye)
              </button>
            )}
          </div>
        </div>

        {/* Right column: Interactive checklist & summary finalizer */}
        <div className="md:col-span-5 flex flex-col justify-between gap-6">
          <div className="bg-[#181C25] p-5 rounded-2xl border border-white/5 flex-1 flex flex-col justify-between">
            <div>
              <h5 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3.5">Antrenman Akış Kontrolü</h5>
              
              <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                {workout.exercises.map((ex, idx) => {
                  const isDone = completedExercises[idx];
                  const isActive = idx === currentIdx;
                  return (
                    <div 
                      key={idx}
                      onClick={() => setCurrentIdx(idx)}
                      className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-all ${
                        isActive 
                          ? 'bg-emerald-500/10 border-emerald-500/20' 
                          : 'bg-black/10 border-transparent hover:border-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                          isDone 
                            ? 'bg-emerald-500 text-black' 
                            : 'bg-white/5 text-gray-400'
                        }`}>
                          {isDone ? '✓' : idx + 1}
                        </span>
                        <p className={`text-xs font-semibold truncate ${
                          isDone ? 'text-gray-500 line-through' : 'text-gray-300'
                        } ${isActive ? 'text-emerald-400 font-extrabold' : ''}`}>
                          {ex.name}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] text-gray-500 font-mono whitespace-nowrap">{ex.setsReps}</span>
                        <input
                          type="checkbox"
                          checked={!!isDone}
                          onChange={(e) => {
                            e.stopPropagation();
                            handleToggleCompleteItem(idx);
                          }}
                          className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-500 bg-[#0F1116] border-white/10 cursor-pointer"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Workout session overall progress bar */}
            <div className="mt-5 pt-4 border-t border-white/5">
              <div className="flex justify-between text-[11px] font-bold mb-1.5">
                <span className="text-gray-400">Genel Tamamlanma</span>
                <span className="text-emerald-400">{progressPercent}%</span>
              </div>
              <div className="w-full h-2 bg-black/40 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-emerald-400 rounded-full transition-all duration-300" 
                  style={{ width: `${progressPercent}%` }}
                ></div>
              </div>
            </div>
          </div>

          {/* Completion execution action frame */}
          <div className="bg-[#181C25] p-5 rounded-2xl border border-white/5 relative overflow-hidden">
            <span className="text-[10px] uppercase tracking-wider text-gray-500 block mb-2 font-mono">Antrenman Sonu Verileri</span>
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div className="bg-[#0E1116] p-3 rounded-xl border border-white/5">
                <span className="text-[9px] text-gray-500 font-bold uppercase block leading-none">Geçen Süre (Tahmini)</span>
                <span className="text-lg font-black text-white font-mono mt-1.5 block">
                  {Math.max(1, Math.round(elapsedSeconds / 60))} dk
                </span>
              </div>
              <div className="bg-[#0E1116] p-3 rounded-xl border border-white/5">
                <span className="text-[9px] text-gray-500 font-bold uppercase block leading-none">Hesaplanan Kalori</span>
                <span className="text-lg font-black text-rose-400 font-mono mt-1.5 block">
                  ~{Math.round(workout.caloriesBurned * (Math.max(1, Math.round(elapsedSeconds / 60)) / (workout.totalDuration || 30)))} kcal
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {showCancelConfirm ? (
                <div className="bg-red-500/10 border border-red-500/20 p-3 rounded-xl flex items-center justify-between gap-2 animate-pulse">
                  <span className="text-[10px] text-red-200 font-bold">Oturum kapatılsın mı? İlerlemeniz kaybolacak.</span>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      onClick={() => {
                        setShowCancelConfirm(false);
                        onCancel();
                      }}
                      className="px-2.5 py-1.5 bg-red-500 hover:bg-red-400 text-black font-extrabold text-[10px] rounded cursor-pointer"
                    >
                      Evet, İptal Et
                    </button>
                    <button
                      onClick={() => setShowCancelConfirm(false)}
                      className="px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-gray-300 font-bold text-[10px] rounded cursor-pointer"
                    >
                      Vazgeç
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowCancelConfirm(true)}
                    className="px-4 py-3 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                  >
                    Seansı İptal Et
                  </button>

                  <button
                    onClick={handleFinishWorkout}
                    className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-black rounded-xl text-xs font-black transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Award className="w-4 h-4" /> Antrenmanı Sonlandır & Kaydet
                  </button>
                </div>
              )}
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
