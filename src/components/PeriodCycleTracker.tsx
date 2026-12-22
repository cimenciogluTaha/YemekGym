import React, { useState, useEffect } from 'react';
import { Calendar, Heart, Activity, Flame, Plus, Trash2, Droplets, Smile, Brain, Zap, Clock, AlertCircle, HeartPulse } from 'lucide-react';
import { LOCALE, LANG } from '../i18n';
import { cycleState, type CyclePhase } from '../utils/cycle';
import toast from 'react-hot-toast';

interface PeriodLog {
  id: string;
  date: string;
  cycleLength: number;
  periodLength: number;
  symptoms: {
    mood: string;       // e.g. "Mutlu", "Hassas", "Yorgun", "Gergin"
    pain: number | null;   // 1-5; null: seçilmedi
    energy: number | null; // 1-5; null: seçilmedi
    notes: string;
  };
}

const PHASES: Record<CyclePhase, { name: string; desc: string; food: string; move: string; color: string }> = {
  menstrual: {
    name: 'Regl dönemi', color: 'text-rose-400 border-rose-500/10 bg-rose-500/5',
    desc: 'Regl günleri. Yorgunluk ve kramp olabilir; kendini nasıl hissettiğine göre hareket et.',
    food: 'Demir içeren besinler (kırmızı et, mercimek, koyu yeşil yapraklılar) iyi bir seçimdir. C vitamini demirin emilimini artırır.',
    move: 'Ağrın varsa hafif yürüyüş ve esneme yeterli. İyi hissediyorsan antrenmanına devam edebilirsin.',
  },
  follicular: {
    name: 'Foliküler dönem', color: 'text-emerald-400 border-emerald-500/10 bg-emerald-500/5',
    desc: 'Regl sonrası, yumurtlama öncesi dönem. Bazı kişiler bu günlerde daha enerjik hisseder.',
    food: 'Yeterli protein ve tam tahıllarla dengeli beslen.',
    move: 'Antrenmanına normal temponda devam edebilirsin.',
  },
  ovulation: {
    name: 'Tahmini yumurtlama dönemi', color: 'text-amber-400 border-amber-500/10 bg-amber-500/5',
    desc: 'Takvime göre tahmini yumurtlama günleri. Kesin gün kişiden kişiye ve aydan aya değişir.',
    food: 'Sebze, meyve, protein ve sağlıklı yağları dengede tut.',
    move: 'İyi hissediyorsan planladığın antrenmanı yap.',
  },
  luteal: {
    name: 'Luteal dönem', color: 'text-purple-400 border-purple-500/10 bg-purple-500/5',
    desc: 'Yumurtlama sonrası dönem. Su tutma, iştah artışı ya da ruh hali değişimi görülebilir.',
    food: 'Tuzu azaltmak şişkinliği hafifletebilir; lifli besinler tok tutar.',
    move: 'Yorgun hissedersen yoğunluğu azalt; hafif tempolu hareket iyi gelebilir.',
  },
};

export default function PeriodCycleTracker() {
  const [logs, setLogs] = useState<PeriodLog[]>([]);
  const [lastPeriodDate, setLastPeriodDate] = useState<string>('');
  const [cycleLength, setCycleLength] = useState<number>(28);
  const [periodLength, setPeriodLength] = useState<number>(5);
  
  // Symptom Logging Form
  const [logDate, setLogDate] = useState<string>(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const [currentMood, setCurrentMood] = useState<string>('');
  const [painLevel, setPainLevel] = useState<number | null>(null);
  const [energyLevel, setEnergyLevel] = useState<number | null>(null);
  const [userNotes, setUserNotes] = useState<string>('');

  useEffect(() => {
    const storedLogs = localStorage.getItem('vitacore_period_logs');
    const storedLastDate = localStorage.getItem('vitacore_last_period_date');
    const storedCycleLen = localStorage.getItem('vitacore_cycle_length');
    const storedPeriodLen = localStorage.getItem('vitacore_period_length');

    if (storedLogs) setLogs(JSON.parse(storedLogs));
    if (storedLastDate) setLastPeriodDate(storedLastDate);
    if (storedCycleLen) setCycleLength(Number(storedCycleLen));
    if (storedPeriodLen) setPeriodLength(Number(storedPeriodLen));
  }, []);

  const saveSettings = (date: string, cycle: number, period: number) => {
    setLastPeriodDate(date);
    setCycleLength(cycle);
    setPeriodLength(period);
    localStorage.setItem('vitacore_last_period_date', date);
    localStorage.setItem('vitacore_cycle_length', cycle.toString());
    localStorage.setItem('vitacore_period_length', period.toString());
  };

  const handleAddSymptomLog = (e: React.FormEvent) => {
    e.preventDefault();
    // Yalnızca kullanıcının seçtikleri kaydedilir
    if (!currentMood && painLevel === null && energyLevel === null && !userNotes.trim()) {
      toast.error('Önce en az bir belirti seç ya da not yaz.');
      return;
    }
    const newLog: PeriodLog = {
      id: Date.now().toString(),
      date: logDate,
      cycleLength,
      periodLength,
      symptoms: {
        mood: currentMood,
        pain: painLevel,
        energy: energyLevel,
        notes: userNotes.trim()
      }
    };
    const updated = [newLog, ...logs].slice(0, 30); // Keep last 30 entries
    setLogs(updated);
    localStorage.setItem('vitacore_period_logs', JSON.stringify(updated));
    setUserNotes('');
    setCurrentMood('');
    setPainLevel(null);
    setEnergyLevel(null);
    toast.success('Belirtilerin kaydedildi.');
  };

  const handleDeleteLog = (id: string) => {
    const updated = logs.filter(l => l.id !== id);
    setLogs(updated);
    localStorage.setItem('vitacore_period_logs', JSON.stringify(updated));
  };

  const cycle = cycleState(lastPeriodDate, cycleLength, periodLength);
  const phase = cycle.status === 'ok' ? PHASES[cycle.phase] : null;
  const fmtDay = (d: Date) => d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div id="period-cycle-panel" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      
      {/* LEFT: CYCLE SETTINGS, COUNTER AND DIET CORRELATION */}
      <div className="lg:col-span-8 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl space-y-6">
        <div className="absolute right-0 top-0 w-32 h-32 bg-rose-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/5 pb-4 gap-4">
          <div className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-450 text-rose-400 animate-pulse" />
            <div>
              <h3 className="font-extrabold text-white text-sm uppercase tracking-wider">Regl & Döngü Takip Sistemi</h3>
              <p className="text-[10px] text-gray-400">Regl takvimi ve belirti günlüğü</p>
            </div>
          </div>

          {/* Quick cycle setup inputs */}
          <div className="flex flex-wrap gap-2 text-xs font-mono">
            <div className="bg-[#0A0C10]/40 border border-white/5 px-3 py-1.5 rounded-xl flex items-center gap-1.5 select-none">
              <span className="text-gray-450">Son Regl:</span>
              <input aria-label="Son regl başlangıcı"
                type="date"
                value={lastPeriodDate}
                onChange={e => saveSettings(e.target.value, cycleLength, periodLength)}
                className="bg-transparent border-none text-rose-300 font-bold focus:outline-none"
              />
            </div>
            <div className="bg-[#0A0C10]/40 border border-white/5 px-3 py-1.5 rounded-xl flex items-center gap-1 select-none">
              <span className="text-gray-450">Süreç:</span>
              <input aria-label="Döngü süresi (gün)"
                type="number"
                min="20"
                max="45"
                value={cycleLength}
                onChange={e => saveSettings(lastPeriodDate, Number(e.target.value), periodLength)}
                className="bg-transparent border-none text-rose-300 font-bold w-7 text-center focus:outline-none"
              />
              <span className="text-[9px] text-gray-400">Gün</span>
            </div>
          </div>
        </div>

        {cycle.status === 'unset' && (
          <p className="rounded-2xl border border-white/5 bg-[#0A0C10]/40 p-5 text-sm text-gray-300">Son regl başlangıç tarihini yukarıdan gir. Tarih girilmeden tahmin gösterilmez.</p>
        )}
        {cycle.status === 'late' && (
          <p className="rounded-2xl border border-white/5 bg-[#0A0C10]/40 p-5 text-sm text-gray-300">
            {cycle.daysLate === 0 ? 'Takvime göre yeni regl bugün bekleniyor.' : `Beklenen tarihin üstünden ${cycle.daysLate} gün geçti.`}{' '}
            <span>Başladıysa tarihi yukarıdan güncelle. Beklenmedik bir gecikmede doktora danış.</span>
          </p>
        )}

        {/* BIO-GAUGE: DYNAMIC PHASE & PROGRESS BAR */}
        {cycle.status === 'ok' && phase && (<>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          
          {/* Phase circle indicator */}
          <div className="bg-[#0A0C10]/40 border border-white/5 rounded-2xl p-4 flex flex-col items-center justify-center text-center space-y-2 select-none">
            <div className="relative w-24 h-24 rounded-full border-4 border-rose-500/10 flex flex-col items-center justify-center bg-rose-500/5">
              <Droplets className="w-6 h-6 text-rose-400 animate-bounce" />
              <span className="text-xl font-black text-rose-300 font-mono mt-0.5">{LANG === 'tr' ? `${cycle.day}. Gün` : `Day ${cycle.day}`}</span>
              <span className="text-[8px] text-gray-500 font-bold uppercase">Döngü Günü</span>
            </div>
            <div>
              <span className={`text-xs px-2.5 py-1 rounded-full font-black uppercase text-[9px] ${phase.color}`}>
                {phase.name}
              </span>
            </div>
          </div>

          {/* Core phase evaluations details */}
          <div className="md:col-span-2 space-y-3">
            <div className="bg-white/[0.02] border border-white/5 p-4 rounded-2xl space-y-2">
              <h4 className="text-[11px] font-black font-mono text-rose-400 uppercase tracking-widest flex items-center gap-1.5">
                <HeartPulse className="w-3.5 h-3.5" /> Bu dönem hakkında
              </h4>
              <p className="text-xs text-gray-300 leading-relaxed font-sans">{phase.desc}</p>
            </div>

            {/* Calculations metrics */}
            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="bg-[#0A0C10]/45 p-3 rounded-xl border border-white/5">
                <span className="text-[9px] text-gray-500 block">Tahmini sonraki regl</span>
                <span className="text-[11px] font-black text-white mt-1 block">
                  {fmtDay(cycle.next)}
                </span>
              </div>
              <div className="bg-[#0A0C10]/45 p-3 rounded-xl border border-white/5">
                <span className="text-[9px] text-gray-500 block">Tahmini yumurtlama</span>
                <span className="text-[11px] font-black text-white mt-1 block">
                  {fmtDay(cycle.ovulation)}
                </span>
              </div>
            </div>
          </div>

        </div>

        {/* DIETARY ENHANCEMENTS AND WORKOUT CORRELATIONS LIST */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          {/* Macro nutrition guide card */}
          <div className="bg-[#0A0C10]/25 border border-white/5 p-4 rounded-2xl space-y-2.5">
            <div className="flex items-center gap-2 border-b border-white/5 pb-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-extrabold text-white uppercase tracking-wider label-font">Beslenme önerisi</span>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed font-sans">{phase.food}</p>
          </div>

          {/* Workout / fitness guide card */}
          <div className="bg-[#0A0C10]/25 border border-white/5 p-4 rounded-2xl space-y-2.5">
            <div className="flex items-center gap-2 border-b border-white/5 pb-2">
              <Flame className="w-4 h-4 text-rose-450 text-rose-400" />
              <span className="text-xs font-extrabold text-white uppercase tracking-wider label-font">Hareket önerisi</span>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed font-sans">{phase.move}</p>
          </div>

        </div>
        <p className="text-xs text-gray-400">Bunlar yalnızca girdiğin tarihe göre takvim tahminidir. Gebelikten korunmak ya da gebelik planlamak için kullanma.</p>
        </>)}

      </div>

      {/* RIGHT: SYMPTOM LOGGER & HISTORICAL STREAM */}
      <div className="lg:col-span-4 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl flex flex-col justify-between min-h-[440px]">
        <div className="absolute right-0 top-0 w-32 h-32 bg-rose-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="border-b border-white/5 pb-4 mb-4">
          <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
            <Smile className="w-5 h-5 text-rose-450 text-rose-400" /> Günlük Belirti Kayıt Alanı
          </h3>
          <p className="text-[10px] text-gray-400">Bugünkü Biyometrik Semptomları Dosyala</p>
        </div>

        <form onSubmit={handleAddSymptomLog} className="space-y-4">
          
          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            <div>
              <label className="text-[9px] text-gray-550 block mb-1">Kayıt Tarihi:</label>
              <input aria-label="Kayıt tarihi"
                type="date"
                value={logDate}
                onChange={e => setLogDate(e.target.value)}
                className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none font-bold"
              />
            </div>
            <div>
              <label className="text-[9px] text-gray-550 block mb-1">Ruh Hali Mod:</label>
              <select aria-label="Ruh hali"
                value={currentMood}
                onChange={e => setCurrentMood(e.target.value)}
                className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none font-bold"
              >
                <option value="">Seçilmedi</option>
                <option value="Dengeli">😊 Dengeli</option>
                <option value="Hassas">🥺 Hassas</option>
                <option value="Yorgun">😴 Yorgun</option>
                <option value="Gergin">⚡ Gergin</option>
                <option value="Dinç">🔥 Dinç</option>
              </select>
            </div>
          </div>

          {/* Pain & Energy Sliders */}
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <div className="flex justify-between font-mono">
                <span className="text-gray-400">Kramp / Ağrı Şiddeti</span>
                <span className="text-rose-400 font-bold">{painLevel === null ? 'Seçilmedi' : `${painLevel} / 5`}</span>
              </div>
<div role="group" aria-label="Kramp / Ağrı Şiddeti" className="grid grid-cols-5 gap-1">
                {[1, 2, 3, 4, 5].map((v) => (
                  <button key={v} type="button" aria-pressed={painLevel === v} onClick={() => setPainLevel(painLevel === v ? null : v)}
                    className={`min-h-10 rounded-lg text-xs font-bold cursor-pointer ${painLevel === v ? 'bg-rose-500 text-black' : 'bg-white/5 text-gray-400'}`}>
                    {v}
                  </button>
                ))}
              </div>            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-mono">
                <span className="text-gray-400">Vücut Enerji Skoru</span>
                <span className="text-emerald-400 font-bold">{energyLevel === null ? 'Seçilmedi' : `${energyLevel} / 5`}</span>
              </div>
<div role="group" aria-label="Vücut Enerji Skoru" className="grid grid-cols-5 gap-1">
                {[1, 2, 3, 4, 5].map((v) => (
                  <button key={v} type="button" aria-pressed={energyLevel === v} onClick={() => setEnergyLevel(energyLevel === v ? null : v)}
                    className={`min-h-10 rounded-lg text-xs font-bold cursor-pointer ${energyLevel === v ? 'bg-emerald-500 text-black' : 'bg-white/5 text-gray-400'}`}>
                    {v}
                  </button>
                ))}
              </div>            </div>
          </div>

          <div>
            <input
              type="text"
              placeholder="Özel belirtiler, ilaç veya istekler..."
              value={userNotes}
              onChange={e => setUserNotes(e.target.value)}
              className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none placeholder-gray-550"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-rose-500 hover:bg-rose-450 text-black font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Semptom Kaydı Ekle
          </button>
        </form>

        {/* Historical Logs List */}
        <div className="border-t border-white/5 pt-4 mt-4 flex-1">
          <span className="text-[9px] font-bold text-gray-500 uppercase tracking-widest block mb-2 font-mono">Son Semptom Kayıtları</span>
          
          {logs.length > 0 ? (
            <div className="max-h-[140px] overflow-y-auto space-y-2 pr-1 scrollbar-thin scrollbar-thumb-white/5">
              {logs.map((log) => (
                <div key={log.id} className="bg-[#0A0C10]/40 border border-white/5 p-2.5 rounded-xl text-[11px] flex justify-between items-start gap-2">
                  <div className="space-y-1 leading-tight">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-rose-400" />
                      <strong className="text-gray-300 font-mono">{new Date(`${log.date}T12:00:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}</strong>
                      {log.symptoms.mood && <span className="text-gray-450 bg-white/5 px-1.5 py-0.5 rounded text-[9px] font-mono leading-none">{log.symptoms.mood}</span>}
                    </div>
                    {log.symptoms.notes && <p className="text-gray-400 italic">"{log.symptoms.notes}"</p>}
                    {(log.symptoms.pain != null || log.symptoms.energy != null) && (
                      <p className="text-gray-500 text-[10px]">
                        {log.symptoms.pain != null && <span>{`Ağrı: ${log.symptoms.pain}/5`}</span>}
                        {log.symptoms.pain != null && log.symptoms.energy != null && ' • '}
                        {log.symptoms.energy != null && <span>{`Enerji: ${log.symptoms.energy}/5`}</span>}
                      </p>
                    )}
                  </div>

                  <button aria-label="Kaydı sil"
                    onClick={() => handleDeleteLog(log.id)}
                    className="p-1 text-gray-600 hover:text-red-400 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-5 text-gray-600 font-mono text-[10px]">Semptom kaydı bulunamadı.</div>
          )}
        </div>

      </div>

    </div>
  );
}
