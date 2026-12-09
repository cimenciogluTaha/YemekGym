import React, { useState, useEffect } from 'react';
import { Calendar, Heart, Activity, Flame, Plus, Trash2, Droplets, Smile, Brain, Zap, Clock, AlertCircle, HeartPulse } from 'lucide-react';
import { LOCALE, LANG } from '../i18n';

interface PeriodLog {
  id: string;
  date: string;
  cycleLength: number;
  periodLength: number;
  symptoms: {
    mood: string;       // e.g. "Mutlu", "Hassas", "Yorgun", "Gergin"
    pain: number;       // 1-5 scale
    energy: number;     // 1-5 scale
    notes: string;
  };
}

export default function PeriodCycleTracker() {
  const [logs, setLogs] = useState<PeriodLog[]>([]);
  const [lastPeriodDate, setLastPeriodDate] = useState<string>('2026-05-10');
  const [cycleLength, setCycleLength] = useState<number>(28);
  const [periodLength, setPeriodLength] = useState<number>(5);
  
  // Symptom Logging Form
  const [logDate, setLogDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [currentMood, setCurrentMood] = useState<string>('Dengeli');
  const [painLevel, setPainLevel] = useState<number>(2);
  const [energyLevel, setEnergyLevel] = useState<number>(4);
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
    alert("Günlük belirtileriniz kaydedildi!");
  };

  const handleDeleteLog = (id: string) => {
    const updated = logs.filter(l => l.id !== id);
    setLogs(updated);
    localStorage.setItem('vitacore_period_logs', JSON.stringify(updated));
  };

  // Calculations for current cycle status
  const today = new Date();
  today.setHours(0,0,0,0);
  const startDate = new Date(lastPeriodDate);
  startDate.setHours(0,0,0,0);

  const diffTime = Math.abs(today.getTime() - startDate.getTime());
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  const cycleDay = (diffDays % cycleLength) + 1;

  // Cycle Phase Calculations
  let currentPhase = 'Foliküler Evre';
  let phaseDesc = '';
  let macroTip = '';
  let exerciseTip = '';
  let phaseColor = 'text-indigo-400 border-indigo-500/10 bg-indigo-500/5';

  if (cycleDay <= periodLength) {
    currentPhase = 'Menstruel Evre (Regl)';
    phaseColor = 'text-rose-400 border-rose-500/10 bg-rose-500/5';
    phaseDesc = 'Vücut östrojen ve progesteron seviyelerinin en dipte olduğu arınma aşamasındadır. Demir depoları ve magnezyum yenileme önceliklidir.';
    macroTip = 'Demir ve magnezyum zengini kabak çekirdeği, koyu yeşil sebzeler ve yağsız kırmızı et tercih edin. Bitki çayları (papatya, rezene) krampları azaltır.';
    exerciseTip = 'Ağır antrenmanlar yerine dinlendirici yin yoga, hafif yürüyüşler ve esneme hareketleri yapın.';
  } else if (cycleDay <= 12) {
    currentPhase = 'Foliküler Evre';
    phaseColor = 'text-emerald-400 border-emerald-500/10 bg-emerald-500/5';
    phaseDesc = 'Östrojen yavaşça yükselir, enerji ve zihinsel odaklanma tavan yapar. Hücre yenilenmesi ve kas inşası için en verimli dönemdir.';
    macroTip = 'Dengeli protein ve kompleks karbonhidratlar (yulaf ezmesi, kinoa). Bağısıklık ve karaciğer desteği için brokoli ve karnabahar.';
    exerciseTip = 'Kas gelişimini destekleyen direnç / ağırlık antrenmanları ve HIIT temposuna geçiş için ideal zamandır.';
  } else if (cycleDay <= 16) {
    currentPhase = 'Ovulasyon Evresi (Yumurtlama)';
    phaseColor = 'text-amber-400 border-amber-500/10 bg-amber-500/5';
    phaseDesc = 'Lüteinizan hormon (LH) zirvededir ve vücut sıcaklığı hafifçe yükselir. En yüksek kardiyovasküler kapasitede ve güçte olduğunuz evredir.';
    macroTip = 'Anti-inflamatuar beslenme! Bol omega-3 (somon, ceviz), kırmızı orman meyveleri ve çiğ badem.';
    exerciseTip = 'Yüksek yoğunluklu interval egzersizleri (HIIT), koşu ve rekor ağırlık denemeleri bu dönemde mükemmel sonuç verir.';
  } else {
    currentPhase = 'Luteal Evre (PMS Öncesi)';
    phaseColor = 'text-purple-400 border-purple-500/10 bg-purple-500/5';
    phaseDesc = 'Progesteron hormonu baskındır. Vücut su tutmaya ve metabolizma hızı hafif artışla kalori yakmaya meyillidir.';
    macroTip = 'Basit şeker krizlerini önlemek için glisemik indeksi düşük tatlı patates, muz ve bitter çikolata tüketin. Tuzu azaltarak ödemi hafifletin.';
    exerciseTip = 'Orta şiddette kardiyovasküler egzersizler, mat pilatesi ve sirkadyen yürüyüşleri gerginliği alır.';
  }

  // Next predicted period date calculation
  const nextPeriodDate = new Date(startDate);
  nextPeriodDate.setDate(startDate.getDate() + cycleLength);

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
              <p className="text-[10px] text-gray-400">Kadın Sağlığı, Semptom Günlüğü ve Faz Odaklı Sağlıklı Diyet Entegrasyonu</p>
            </div>
          </div>

          {/* Quick cycle setup inputs */}
          <div className="flex flex-wrap gap-2 text-xs font-mono">
            <div className="bg-[#0A0C10]/40 border border-white/5 px-3 py-1.5 rounded-xl flex items-center gap-1.5 select-none">
              <span className="text-gray-450">Son Regl:</span>
              <input
                type="date"
                value={lastPeriodDate}
                onChange={e => saveSettings(e.target.value, cycleLength, periodLength)}
                className="bg-transparent border-none text-rose-300 font-bold focus:outline-none"
              />
            </div>
            <div className="bg-[#0A0C10]/40 border border-white/5 px-3 py-1.5 rounded-xl flex items-center gap-1 select-none">
              <span className="text-gray-450">Süreç:</span>
              <input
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

        {/* BIO-GAUGE: DYNAMIC PHASE & PROGRESS BAR */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          
          {/* Phase circle indicator */}
          <div className="bg-[#0A0C10]/40 border border-white/5 rounded-2xl p-4 flex flex-col items-center justify-center text-center space-y-2 select-none">
            <div className="relative w-24 h-24 rounded-full border-4 border-rose-500/10 flex flex-col items-center justify-center bg-rose-500/5">
              <Droplets className="w-6 h-6 text-rose-400 animate-bounce" />
              <span className="text-xl font-black text-rose-300 font-mono mt-0.5">{LANG === 'tr' ? `${cycleDay}. Gün` : `Day ${cycleDay}`}</span>
              <span className="text-[8px] text-gray-500 font-bold uppercase">Döngü Günü</span>
            </div>
            <div>
              <span className={`text-xs px-2.5 py-1 rounded-full font-black uppercase text-[9px] ${phaseColor}`}>
                {currentPhase}
              </span>
            </div>
          </div>

          {/* Core phase evaluations details */}
          <div className="md:col-span-2 space-y-3">
            <div className="bg-white/[0.02] border border-white/5 p-4 rounded-2xl space-y-2">
              <h4 className="text-[11px] font-black font-mono text-rose-400 uppercase tracking-widest flex items-center gap-1.5">
                <HeartPulse className="w-3.5 h-3.5" /> Biyolojik Faz Değerlendirmesi
              </h4>
              <p className="text-xs text-gray-300 leading-relaxed font-sans">{phaseDesc}</p>
            </div>

            {/* Calculations metrics */}
            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="bg-[#0A0C10]/45 p-3 rounded-xl border border-white/5">
                <span className="text-[9px] text-gray-500 block">GELECEK REGL TARİHİ</span>
                <span className="text-[11px] font-black text-white mt-1 block">
                  {nextPeriodDate.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
              </div>
              <div className="bg-[#0A0C10]/45 p-3 rounded-xl border border-white/5">
                <span className="text-[9px] text-gray-500 block">YUMURTLAMA DOYUMU</span>
                <span className="text-[11px] font-black text-white mt-1 block">
                  {cycleDay > 11 && cycleDay < 18 ? '🔥 Aktif Pencere' : '❄️ Düşük Risk'}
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
              <span className="text-xs font-extrabold text-white uppercase tracking-wider label-font">Kozmetik ve Diyetik Tavsiye</span>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed font-sans">{macroTip}</p>
          </div>

          {/* Workout / fitness guide card */}
          <div className="bg-[#0A0C10]/25 border border-white/5 p-4 rounded-2xl space-y-2.5">
            <div className="flex items-center gap-2 border-b border-white/5 pb-2">
              <Flame className="w-4 h-4 text-rose-450 text-rose-400" />
              <span className="text-xs font-extrabold text-white uppercase tracking-wider label-font">Faz Bazlı Egzersiz Ritmi</span>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed font-sans">{exerciseTip}</p>
          </div>

        </div>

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
              <input
                type="date"
                value={logDate}
                onChange={e => setLogDate(e.target.value)}
                className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none font-bold"
              />
            </div>
            <div>
              <label className="text-[9px] text-gray-550 block mb-1">Ruh Hali Mod:</label>
              <select
                value={currentMood}
                onChange={e => setCurrentMood(e.target.value)}
                className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none font-bold"
              >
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
                <span className="text-rose-400 font-bold">{painLevel} / 5</span>
              </div>
              <input
                type="range"
                min="1"
                max="5"
                value={painLevel}
                onChange={e => setPainLevel(Number(e.target.value))}
                className="w-full accent-rose-500 cursor-pointer text-rose-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-mono">
                <span className="text-gray-400">Vücut Enerji Skoru</span>
                <span className="text-emerald-400 font-bold">{energyLevel} / 5</span>
              </div>
              <input
                type="range"
                min="1"
                max="5"
                value={energyLevel}
                onChange={e => setEnergyLevel(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer focus:outline-none"
              />
            </div>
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
                      <strong className="text-gray-300 font-mono">{new Date(log.date).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}</strong>
                      <span className="text-gray-450 bg-white/5 px-1.5 py-0.5 rounded text-[9px] font-mono leading-none">{log.symptoms.mood}</span>
                    </div>
                    {log.symptoms.notes && <p className="text-gray-400 italic">"{log.symptoms.notes}"</p>}
                    <p className="text-gray-500 text-[10px]">Ağrı: {log.symptoms.pain}/5 • Enerji: {log.symptoms.energy}/5</p>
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
