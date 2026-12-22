import { useState } from 'react';
import { Dumbbell, Plus, Check, RefreshCw, Zap, Shield, AlertCircle } from 'lucide-react';
import { callAI } from '../utils/aiClient';
import WatchMove from './WatchMove';

interface Exercise {
  name: string;
  setsReps: string;
  instructions: string;
}

interface FitnessPlan {
  workoutName: string;
  difficulty: string;
  targetRegion: string;
  caloriesBurned: number;
  exercises: Exercise[];
}

interface FitnessTabProps {
  onLogWorkout: (workoutName: string, durationMin: number, caloriesBurn: number) => void;
  onStartWorkout?: (workout: any) => void;
  triggerNotification: (msg: string) => void;
  onShowMove?: (name: string) => void;
}

export default function FitnessTab({ onLogWorkout, onStartWorkout, triggerNotification, onShowMove }: FitnessTabProps) {
  const [level, setLevel] = useState('Orta Seviye');
  const [goal, setGoal] = useState('Yağ Yakımı & Kondisyon');
  const [equipment, setEquipment] = useState('Ekipmansız (Kendi Ağırlığınla)');
  const [generating, setGenerating] = useState(false);
  const [plan, setPlan] = useState<FitnessPlan | null>(null);
  const [logged, setLogged] = useState(false);
  const [error, setError] = useState('');

  const generateFitnessPlan = async () => {
    setGenerating(true);
    setPlan(null);
    setLogged(false);
    setError('');

    try {
      const data = await callAI('generate-fitness-plan', {
        level,
        goal,
        equipment
      });
      if (data.workout) {
        setPlan(data.workout);
        triggerNotification(data.isAI === false ? 'Yapay zekâ yanıt vermedi. Sana özel değil, hazır bir program gösteriliyor.' : '⚡ Sana özel antrenman programın hazır!');
      } else {
        setError(data.error || 'Plan türetilemedi. Lütfen daha sonra tekrar deneyiniz.');
      }
    } catch (err: any) {
      setError(err?.message || 'Plan oluşturulamadı. Tekrar dene.');
    } finally {
      setGenerating(false);
    }
  };

  const deviveLogWorkout = () => {
    if (!plan) return;
    onLogWorkout(
      `${plan.workoutName} (${plan.targetRegion})`,
      30, // Estimating 30 minutes duration for macro logger
      plan.caloriesBurned
    );
    setLogged(true);
    triggerNotification(`🔥 "${plan.workoutName}" bitti ve ${plan.caloriesBurned} kcal yakılan haneye işlendi.`);
  };

  return (
    <div id="personalized-fitness-panel" className="bg-[#15181F] rounded-3xl border border-white/5 p-6 relative overflow-hidden animate-fade-in shadow-xl">
      <div className="absolute top-0 right-0 w-32 h-32 bg-yellow-500/5 blur-3xl rounded-full pointer-events-none z-0"></div>

      <div className="mb-6">
        <h2 className="text-2xl font-extrabold text-white flex items-center gap-2">
          <Dumbbell className="w-6 h-6 text-emerald-500" /> Antrenman Oluştur: Ev & Salon
        </h2>
        <p className="text-xs text-gray-500 mt-1">Seviyenize, amacınıza ve ev/salon ekipman durumunuza göre sakatlıksız kusursuz spor programı oluşturun</p>
      </div>

      {error && (
        <div className="mb-5 p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 animate-pulse" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* PARAMS INPUTS FORM */}
        <div className="lg:col-span-5 bg-[#0E1116] p-6 rounded-2xl border border-white/5 space-y-4">
          <div>
            <label htmlFor="fit-f1" className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">Spor Seviyeniz</label>
            <select id="fit-f1"
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-full bg-[#15181F] border border-white/15 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="Başlangıç Seviye">Yeni Başlayan (Hafif Tempoyla)</option>
              <option value="Orta Seviye">Orta Seviye (Düzenli spor yapan)</option>
              <option value="İleri Seviye">Sporcu Seviyesi (Yüksek Kondisyon)</option>
            </select>
          </div>

          <div>
            <label htmlFor="fit-f2" className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5 font-mono">Hedeflenen Spor Amacı</label>
            <select id="fit-f2"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="w-full bg-[#15181F] border border-white/15 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="Yağ Yakımı & Kondisyon">Sıkılaşma & Yağ Yakımı (Deficit)</option>
              <option value="Kas Gelişimi & Güç">Kas Kütlesi ve Kuvvet Kazanımı (Bulk)</option>
              <option value="Esneklik, Duruş & Postür">Omurga Sağlığı & Esneklik (Yoga/Core)</option>
              <option value="Hipertrofi (Hacim)">Hacimlenme & Maksimum Güç</option>
            </select>
          </div>

          <div>
            <label htmlFor="fit-f3" className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">Mevcut Ekipman Durumu</label>
            <select id="fit-f3"
              value={equipment}
              onChange={(e) => setEquipment(e.target.value)}
              className="w-full bg-[#15181F] border border-white/15 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="Ekipmansız (Kendi Ağırlığınla)">Ekipmansız (Yalnızca Vücut Ağırlığı)</option>
              <option value="Temel Direnç Lastiği & Dumbbell">Hafif Dumbbell ve Direnç Bantları</option>
              <option value="Kapsamlı Spor Salonu Üyeliği">Kapsamlı Spor Salonu Makine Parkuru</option>
            </select>
          </div>

          <button
            onClick={generateFitnessPlan}
            disabled={generating}
            className="w-full py-3.5 bg-gradient-to-r from-yellow-500 to-amber-600 hover:from-yellow-400 hover:to-amber-500 text-black font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
          >
            {generating ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-black" />
                Antrenör Program Çıkartıyor...
              </>
            ) : (
              <>
                <Zap className="w-4 h-4 text-black fill-black" />
                Antrenman Oluştur
              </>
            )}
          </button>
        </div>

        {/* REGIME DISPLAY OUTPUT SCREEN */}
        <div className="lg:col-span-7 justify-center flex flex-col">
          {plan ? (
            <div className="bg-[#0E1116] p-6 rounded-2xl border border-white/5 space-y-5 animate-fade-in shadow-inner max-h-[500px] overflow-y-auto">
              <div className="flex flex-col gap-4 border-b border-white/5 pb-4">
                <div>
                  <span className="text-[10px] bg-amber-500/10 text-amber-500 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider font-mono">Günlük AI Rejimi</span>
                  <h3 className="text-lg font-black text-white mt-1.5 font-display">{plan.workoutName}</h3>
                  <div className="flex items-center gap-4 mt-1.5 text-xs text-gray-500 font-medium">
                    <span>Hedef: <strong className="text-gray-300">{plan.targetRegion}</strong></span>
                    <span>Zorluk: <strong className="text-gray-300">{plan.difficulty}</strong></span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  {onStartWorkout && (
                    <button
                      onClick={() => {
                        onStartWorkout({
                          workoutName: plan.workoutName,
                          totalDuration: 30, // Default estimated minutes
                          targetRegion: plan.targetRegion,
                          difficulty: plan.difficulty,
                          caloriesBurned: plan.caloriesBurned,
                          exercises: plan.exercises
                        });
                      }}
                      className="flex-1 py-3 bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-400 hover:to-amber-450 text-black font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md"
                    >
                      ⚡ Antrenmanı Başlat
                    </button>
                  )}

                  <button
                    onClick={deviveLogWorkout}
                    disabled={logged}
                    className={`flex-1 py-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md ${
                      logged 
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20' 
                        : 'bg-emerald-500 hover:bg-emerald-400 text-black'
                    }`}
                  >
                    {logged ? (
                      <>
                        <Check className="w-4 h-4" /> Tamamlandı & Kaydedildi
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" /> Hemen Tamamla
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* ESTIMATED HEART AND CALORIES BURN */}
              <div className="grid grid-cols-2 gap-4 text-center bg-[#15181F] p-3.5 rounded-xl border border-white/5">
                <div>
                  <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest block font-mono">Tahmini Yakılacak Kalori</span>
                  <span className="text-lg font-black text-rose-400 mt-1 block">~{plan.caloriesBurned} kCal</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest block font-mono">Önerilen Set Arası Dinlenme</span>
                  <span className="text-lg font-black text-sky-400 mt-1 block">45-60 Saniye</span>
                </div>
              </div>

              {/* LIST OF MOTIVATIONAL PREVIEW MOVEMENTS */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-gray-300 uppercase tracking-widest font-mono">💪 Egzersiz Akış Listesi</h4>
                
                <div className="space-y-2.5">
                  {plan.exercises.map((ex, exK) => (
                    <div key={exK} className="bg-[#15181F] p-4 rounded-xl border border-white/5 relative">
                      <div className="flex justify-between items-start gap-4">
                        <div>
                          <span className="text-[11px] font-black text-[#A0AEC0] flex items-center gap-1.5 uppercase">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                            {ex.name}
                          </span>
                        </div>
                        <span className="text-[10px] bg-white/5 px-2.5 py-1 rounded font-bold text-gray-300 font-mono italic shrink-0">
                          {ex.setsReps}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 mt-2.5 bg-black/15 p-2 rounded-lg leading-relaxed">{ex.instructions}</p>
                      <div className="mt-2 empty:hidden"><WatchMove name={ex.name} onShow={onShowMove} /></div>
                    </div>
                  ))}
                </div>
              </div>

              {/* CORE STABILITY AND SCIENTIFIC RECOVERY */}
              <div className="p-4 bg-emerald-500/5 border border-emerald-500/10 rounded-xl text-emerald-400 text-xs leading-relaxed flex items-start gap-3">
                <Shield className="w-5 h-5 shrink-0" />
                <div>
                  <span className="font-extrabold block text-emerald-300 uppercase tracking-widest text-[10px] mb-1 font-mono">🔒 Güvenlik & Sakatlık Önlemleri</span>
                  Esneme yapmadan hırslı ağırlıklara girmeyin. Hareketlerin negatif fazını (ağırlığı indirirken) yavaş yapın. Nefesi kaldırırken verin, indirirken derin çekin. Hidrasyon için her egzersiz arası 2 yudum su için.
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 border border-dashed border-white/5 bg-[#0F1117] rounded-3xl p-6">
              <Dumbbell className="w-10 h-10 text-gray-600 mx-auto mb-3.5 animate-pulse" />
              <p className="text-sm font-semibold text-gray-400 font-display">Günlük Spor Programı Planlaması</p>
              <p className="text-xs text-gray-500 mt-1 max-w-[280px] mx-auto leading-relaxed">Ekipman durumunuza ve fitness seviyenize göre kişileştirilmiş günlük egzersiz listeniz oluşturulduktan sonra burada görüntülenecektir.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
