import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Moon, Sun, Clock, Star, Zap, Trash2, Calendar, Award, Watch } from 'lucide-react';
import { checkAvailability, fetchSleepSessions } from '../utils/health';

interface SleepLog {
  id: string;
  date: string;
  bedTime: string;
  wakeTime: string;
  duration: number; // in hours
  quality: number; // 1-5 yıldız; 0 = saatten aktarıldı (kalite bilinmiyor)
  source?: 'watch';
}

// 7 Circadian Segments
const CIRCADIAN_SEGMENTS = [
  { id: 'deep', label: 'Derin Uyku', time: '23:00 - 06:00', desc: 'Melatonin salgısı zirve yapar, bağışıklık sistemi güçlenir ve hücresel onarım gerçekleşir.', icon: '🌙', color: 'stroke-indigo-500' },
  { id: 'wake', label: 'Uyanış & Geçiş', time: '06:00 - 09:00', desc: 'Melatonin üretimi seviyesi durur, kortizol salgılanmaya ve kan basıncı yükselmeye başlar.', icon: '🌅', color: 'stroke-yellow-500' },
  { id: 'focus', label: 'Zihinsel Odak', time: '09:00 - 12:00', desc: 'En yüksek uyanıklık ve bilişsel kapasite seviyesi. Önemli kararlar ve analizler için en ideal saat dilimi.', icon: '🧠', color: 'stroke-emerald-500' },
  { id: 'digest', label: 'Sindirim & Dinlenme', time: '12:00 - 14:00', desc: 'Öğle yemeği sonrası gelen hafif uykululuk hali. Kısa bir şekerleme (15-20 dk) zindelik sağlayabilir.', icon: '🍲', color: 'stroke-orange-500' },
  { id: 'physical', label: 'Fiziksel Zirve', time: '14:00 - 17:00', desc: 'Kas gücü, kardiyovasküler verimlilik ve refleks koordinasyonu en yüksek seviyededir. Antrenman için en verimli saatler.', icon: '⚡', color: 'stroke-rose-500' },
  { id: 'calm', label: 'Sakinleşme', time: '17:00 - 21:00', desc: 'Vücut sıcaklığı düşmeye başlar. Ağır egzersizler ve sindirimi zor gıdalardan kaçınarak geçiş sağlanmalıdır.', icon: '🍵', color: 'stroke-teal-500' },
  { id: 'melatonin', label: 'Melatonin Başlangıcı', time: '21:00 - 23:00', desc: 'Melatonin salgılanmaya başlar. Mavi ışık maruziyetini azaltmak uykunun kalitesi için son derece önemlidir.', icon: '📱', color: 'stroke-violet-500' }
];

// Melatonin & Cortisol Hormone curves (24 datapoints)
const MELATONIN_CURVE = [90,95,98,92,80,50,20,10,5,2,1,0,0,1,2,3,5,8,15,30,55,75,82,88];
const CORTISOL_CURVE = [10,5,2,5,12,45,85,95,90,75,60,50,42,38,35,32,30,25,20,18,15,12,11,10];

export default function SleepCircadianTracker() {
  const [viewMode, setViewMode] = useState<'circadian' | 'hormone'>('circadian');
  const [activeSegment, setActiveSegment] = useState<typeof CIRCADIAN_SEGMENTS[0]>(CIRCADIAN_SEGMENTS[0]);

  // Hormone simulator state
  const [selectedHour, setSelectedHour] = useState<number>(new Date().getHours());

  // Sleep Logger state
  const [bedTime, setBedTime] = useState('23:00');
  const [wakeTime, setWakeTime] = useState('07:00');
  const [sleepQuality, setSleepQuality] = useState(0); // 0: puanlanmadı
  const [hoveredQuality, setHoveredQuality] = useState<number | null>(null);
  const [sleepLogs, setSleepLogs] = useState<SleepLog[]>([]);

  useEffect(() => {
    // Load stored logs
    const stored = localStorage.getItem('vitacore_sleep_logs');
    if (stored) {
      try {
        // Eski sürümün eklediği örnek (sahte) kayıtları temizle
        const parsed: SleepLog[] = JSON.parse(stored);
        const clean = parsed.filter(l => !(['1', '2', '3'].includes(l.id) && /Mayıs$/.test(l.date)));
        if (clean.length !== parsed.length) localStorage.setItem('vitacore_sleep_logs', JSON.stringify(clean));
        setSleepLogs(clean);
      } catch (e) {
        setSleepLogs([]);
      }
    }
    checkAvailability().then(a => setWatchAvailable(a.ok));
  }, []);

  const [watchAvailable, setWatchAvailable] = useState(false);
  const [importing, setImporting] = useState(false);

  // Saatin kaydettiği uykuları günlüğe aktar (aynı gece iki kez eklenmez)
  const importFromWatch = async () => {
    setImporting(true);
    try {
      const sessions = await fetchSleepSessions(14);
      const existing = new Set(sleepLogs.map(l => l.id));
      const added: SleepLog[] = sessions
        .map(s => {
          const d = new Date(s.date + 'T12:00:00');
          return {
            id: `watch-${s.date}`,
            date: `${d.getDate()} ${d.toLocaleString('tr-TR', { month: 'short' })}`,
            bedTime: s.bedTime,
            wakeTime: s.wakeTime,
            duration: Number((s.minutes / 60).toFixed(2)),
            quality: 0,
            source: 'watch' as const,
          };
        })
        .filter(l => !existing.has(l.id));
      const updated = [...added, ...sleepLogs].sort((a, b) => (b.id > a.id ? 1 : -1));
      localStorage.setItem('vitacore_sleep_logs', JSON.stringify(updated));
      setSleepLogs(updated);
      if (added.length) toast.success(`${added.length} gecelik uyku saatten aktarıldı.`);
      else toast('Aktarılacak yeni uyku kaydı bulunamadı.', { id: 'uyku-aktar' });
    } catch (e) {
      console.warn('Uyku verisi okunamadı:', e);
      toast.error('Uyku verisi okunamadı. Tekrar dene.');
    } finally {
      setImporting(false);
    }
  };

  const calculateDuration = (bed: string, wake: string): number => {
    const [bedH, bedM] = bed.split(':').map(Number);
    const [wakeH, wakeM] = wake.split(':').map(Number);

    let bedMin = bedH * 60 + bedM;
    let wakeMin = wakeH * 60 + wakeM;

    // Supports passing midnight (e.g., bed at 23:00, wake at 07:00)
    if (wakeMin < bedMin) {
      wakeMin += 24 * 60;
    }

    return parseFloat(((wakeMin - bedMin) / 60).toFixed(2));
  };

  const handleAddSleepLog = (e: React.FormEvent) => {
    e.preventDefault();
    const duration = calculateDuration(bedTime, wakeTime);

    const today = new Date();
    const dateStr = `${today.getDate()} ${today.toLocaleString('tr-TR', { month: 'short' })}`;

    const newLog: SleepLog = {
      id: Date.now().toString(),
      date: dateStr,
      bedTime,
      wakeTime,
      duration,
      quality: sleepQuality
    };

    const updated = [newLog, ...sleepLogs];
    localStorage.setItem('vitacore_sleep_logs', JSON.stringify(updated));
    setSleepLogs(updated);
  };

  const handleRemoveLog = (id: string) => {
    const updated = sleepLogs.filter(log => log.id !== id);
    localStorage.setItem('vitacore_sleep_logs', JSON.stringify(updated));
    setSleepLogs(updated);
  };

  // Averaging helper hooks
  const totalLogs = sleepLogs.length;
  const avgDuration = totalLogs ? Number((sleepLogs.reduce((acc, curr) => acc + curr.duration, 0) / totalLogs).toFixed(1)) : 0;
  const rated = sleepLogs.filter(l => l.quality > 0);
  const avgQuality = rated.length ? Number((rated.reduce((acc, curr) => acc + curr.quality, 0) / rated.length).toFixed(1)) : 0;

  // Saate özel biyoritm tavsiyesi helper
  const getBiorhythmAdvice = (hour: number) => {
    if (hour >= 23 || hour < 6) {
      return { title: "Melatonin Zirvede", desc: "Zihniniz ve bedeniniz derin yenilenme safhasında. Hücre yenilenmesi zirvede.", color: "text-indigo-400" };
    } else if (hour >= 6 && hour < 9) {
      return { title: "Kortizol Yükseliyor", desc: "Uyanış hormonları devrede. Gün ışığı görerek ritminizi senkronize edin.", color: "text-amber-500" };
    } else if (hour >= 9 && hour < 12) {
      return { title: "Kognitif Zirve", desc: "Mental berraklık ve mantıksal kavrayış en yüksek düzeyde. Öğrenmek için harika.", color: "text-emerald-400" };
    } else if (hour >= 12 && hour < 14) {
      return { title: "Post-Prandiyal Duraklama", desc: "Öğle yemeği sonrası sindirim odağı. Ağır işleri 14:00 sonrasına saklayın.", color: "text-orange-400" };
    } else if (hour >= 14 && hour < 17) {
      return { title: "Fiziksel Güç Zirvesi", desc: "Vücut ısısı ve refleks gücü maksimum. Kas kütlesi eklemek veya spor için en iyi zaman.", color: "text-rose-400" };
    } else if (hour >= 17 && hour < 19) {
      return { title: "Metabolik Yavaşlama", desc: "Akşam yemeğini hafif tutarak sindirim sisteminizin dinlenmesine izin verin.", color: "text-teal-400" };
    } else if (hour >= 19 && hour < 21) {
      return { title: "Rahatlama Modu", desc: "Sakinleştirici aktivitelere, kitap okumaya veya meditasyona yönelin.", color: "text-indigo-300" };
    } else {
      return { title: "Mavi Işık Filtresi", desc: "Ekranlardan uzaklaşın. Melatonin salgısının başlaması için oda ışıklarını azaltın.", color: "text-violet-400" };
    }
  };

  const activeAdvice = getBiorhythmAdvice(selectedHour);

  // SVG Hormone paths generator
  const getHormonePath = (data: number[]) => {
    const width = 440;
    const height = 90;
    const padding = 10;
    const pointsList = data.map((val, idx) => {
      const x = padding + (idx / 23) * (width - padding * 2);
      const y = height - padding - (val / 100) * (height - padding * 2);
      return { x, y };
    });

    let d = `M ${pointsList[0].x} ${pointsList[0].y}`;
    for (let i = 0; i < pointsList.length - 1; i++) {
      const curr = pointsList[i];
      const next = pointsList[i + 1];
      const cpX1 = curr.x + (next.x - curr.x) / 3;
      const cpY1 = curr.y;
      const cpX2 = curr.x + 2 * (next.x - curr.x) / 3;
      const cpY2 = next.y;
      d += ` C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${next.x} ${next.y}`;
    }
    return d;
  };

  const getHormonePointY = (data: number[], hour: number) => {
    const height = 90;
    const padding = 10;
    const val = data[hour];
    return height - padding - (val / 100) * (height - padding * 2);
  };

  const scaleHourX = (hour: number) => {
    const width = 440;
    const padding = 10;
    return padding + (hour / 23) * (width - padding * 2);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      
      {/* LEFT: CIRCADIAN CLOCK / HORMONE WAVE SIMULATOR */}
      <div className="lg:col-span-7 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl flex flex-col justify-between">
        <div className="absolute right-0 top-0 w-32 h-32 bg-indigo-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-4">
          <div>
            <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-1.5">
              <Moon className="w-5 h-5 text-indigo-400" /> Sirkadyen Uyku Ritmi
            </h3>
            <p className="text-[10px] text-gray-400">Genel biyolojik saat eğrisi; senin hormon ölçümün değildir</p>
          </div>

          <div className="flex bg-[#0A0C10] p-1.5 rounded-xl border border-white/5">
            <button
              onClick={() => setViewMode('circadian')}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-extrabold uppercase transition-all cursor-pointer ${
                viewMode === 'circadian' ? 'bg-indigo-500 text-black' : 'text-gray-400 hover:text-white'
              }`}
            >
              24S Saat
            </button>
            <button
              onClick={() => setViewMode('hormone')}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-extrabold uppercase transition-all cursor-pointer ${
                viewMode === 'hormone' ? 'bg-[#5b21b6] text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Hormon Dalgaları
            </button>
          </div>
        </div>

        {viewMode === 'circadian' ? (
          <div className="flex flex-col md:flex-row items-center gap-6 justify-center">
            {/* SVG Interactive Circular Clock */}
            <div className="relative w-48 h-48 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90">
                <defs>
                  <linearGradient id="circadianGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#6366F1" />
                    <stop offset="100%" stopColor="#14B8A6" />
                  </linearGradient>
                </defs>

                {/* Draw 7 slices dynamically with gap spacers using dasharray */}
                {CIRCADIAN_SEGMENTS.map((seg, idx) => {
                  const size = 100 / CIRCADIAN_SEGMENTS.length;
                  const strokeWidthValue = activeSegment.id === seg.id ? 10 : 6;
                  
                  return (
                    <circle
                      key={seg.id}
                      cx="100"
                      cy="100"
                      r="75"
                      fill="none"
                      stroke="currentColor"
                      strokeDasharray={`${(size / 100) * 471} 471`}
                      strokeDashoffset={`${-((idx * size) / 100) * 471}`}
                      strokeLinecap="round"
                      className={`cursor-pointer transition-all duration-300 ${seg.color} opacity-40 hover:opacity-100`}
                      style={{ strokeWidth: strokeWidthValue }}
                      onClick={() => setActiveSegment(seg)}
                    />
                  );
                })}
              </svg>

              <div className="absolute z-10 flex flex-col items-center justify-center text-center">
                <span className="text-3xl mt-1 select-none">{activeSegment.icon}</span>
                <span className="text-xs text-white font-black mt-1 font-mono">{activeSegment.time}</span>
              </div>
            </div>

            {/* Description Info box for active circadian segment */}
            <div className="space-y-2 flex-1">
              <h4 className="flex items-center gap-1.5 text-xs font-black text-indigo-400 uppercase tracking-widest">
                <span>{activeSegment.icon}</span> {activeSegment.label}
              </h4>
              <p className="text-xs text-gray-300 leading-relaxed font-sans">{activeSegment.desc}</p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Hormones Curves SVG (Melatonin vs Cortisol) */}
            <div className="relative w-full h-[90px] bg-[#0A0C10]/45 rounded-xl border border-white/5 p-1 mb-2 overflow-hidden">
              <svg viewBox="0 0 440 90" className="w-full h-full">
                {/* Indigo Glow Overlay for Sleep window (23:00 to 06:00) */}
                <rect x="0" y="0" width="115" height="90" fill="rgba(99,102,241,0.08)" />
                <rect x="420" y="0" width="20" height="90" fill="rgba(99,102,241,0.08)" />

                {/* Melatonin Graph */}
                <path 
                  d={getHormonePath(MELATONIN_CURVE)} 
                  fill="none" 
                  stroke="#6366F1" 
                  strokeWidth="3.5" 
                  strokeLinecap="round" 
                />

                {/* Cortisol Graph */}
                <path 
                  d={getHormonePath(CORTISOL_CURVE)} 
                  fill="none" 
                  stroke="#F59E0B" 
                  strokeWidth="3.5" 
                  strokeLinecap="round" 
                />

                {/* Interactive Dynamic Tracker Line on sweep hour */}
                <line 
                  x1={scaleHourX(selectedHour)} 
                  y1="5" 
                  x2={scaleHourX(selectedHour)} 
                  y2="85" 
                  stroke="rgba(255,255,255,0.25)" 
                  strokeDasharray="4 4" 
                />

                {/* Dynamic circles plotted on graphs at hover X coordinate */}
                <circle cx={scaleHourX(selectedHour)} cy={getHormonePointY(MELATONIN_CURVE, selectedHour)} r="5" fill="#FFFFFF" stroke="#6366F1" strokeWidth="2" />
                <circle cx={scaleHourX(selectedHour)} cy={getHormonePointY(CORTISOL_CURVE, selectedHour)} r="5" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="2" />
              </svg>
            </div>

            {/* Range slider for selected hours */}
            <div className="space-y-3">
              <div className="flex items-center justify-between font-mono">
                <span className="text-[10px] text-gray-500 uppercase font-bold">Zaman Çizelgesi</span>
                <span className="text-xs text-indigo-400 font-extrabold flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> {selectedHour.toString().padStart(2, '0')}:00 {selectedHour >= 22 || selectedHour < 6 ? '💤' : '☀️'}
                </span>
              </div>
              <input aria-label="Saat"
                type="range" 
                min="0" 
                max="23" 
                value={selectedHour}
                onChange={e => setSelectedHour(Number(e.target.value))}
                className="w-full accent-indigo-500 bg-[#0F1117] h-2 rounded-lg appearance-none cursor-pointer border border-white/5" 
              />

              {/* Dynamic stats & biological biorhythm advice */}
              <div className="grid grid-cols-2 gap-4 border-t border-white/5 pt-3">
                <div className="space-y-1">
                  <span className="text-[9px] text-gray-500 uppercase block font-bold font-mono">Melatonin (genel eğri)</span>
                  <span className="text-xs text-indigo-400 font-black flex items-center gap-1.5 font-mono">
                    🧠 {MELATONIN_CURVE[selectedHour]}%
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="text-[9px] text-gray-500 uppercase block font-bold font-mono">Kortizol (genel eğri)</span>
                  <span className="text-xs text-amber-500 font-black flex items-center gap-1.5 font-mono">
                    ⚡ {CORTISOL_CURVE[selectedHour]}%
                  </span>
                </div>
              </div>

              {/* Saate özel biyolojik tavsiye */}
              <div className="bg-[#0A0C10]/45 p-3 rounded-xl border border-white/5">
                <h5 className={`font-black text-xs uppercase flex items-center gap-1.5 ${activeAdvice.color}`}>
                  <Award className="w-4 h-4 shrink-0" /> {activeAdvice.title}
                </h5>
                <p className="text-[11px] text-gray-300 mt-1 leading-relaxed font-sans">{activeAdvice.desc}</p>
              </div>
            </div>
          </div>
        )}

        {/* STATS OVERVIEW HEADERS */}
        <div className="grid grid-cols-3 gap-2 mt-4 text-center font-mono">
          <div className="bg-[#0A0C10]/40 p-2.5 rounded-xl border border-white/5">
            <span className="text-[9px] text-gray-500 uppercase font-bold">Kayıtlı</span>
            <span className="text-xs text-white font-black block mt-1">{totalLogs} Gece</span>
          </div>
          <div className="bg-[#0A0C10]/40 p-2.5 rounded-xl border border-white/5">
            <span className="text-[9px] text-gray-500 uppercase font-bold text-indigo-400">Ort. Uykum</span>
            <span className="text-xs text-indigo-400 font-black block mt-1">{totalLogs ? avgDuration : '—'} saat</span>
          </div>
          <div className="bg-[#0A0C10]/40 p-2.5 rounded-xl border border-white/5">
            <span className="text-[9px] text-gray-500 uppercase font-bold text-amber-500">Kalite Skoru</span>
            <span className="text-xs text-amber-400 font-black block mt-1">⭐️ {rated.length ? avgQuality : '—'}/5</span>
          </div>
        </div>
      </div>

      {/* RIGHT: SLEEP LOG FORM & HISTORY LIST */}
      <div className="lg:col-span-5 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl flex flex-col justify-between">
        <div className="absolute right-0 top-0 w-32 h-32 bg-indigo-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="border-b border-white/5 pb-4 mb-4">
          <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-400" /> Uyku Günlüğü Kaydı
          </h3>
          <p className="text-[10px] text-gray-400">Yatış / Kalkış Saati Kaydedici</p>
        </div>

        <form onSubmit={handleAddSleepLog} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[9px] font-bold text-gray-400 uppercase tracking-widest block mb-2 font-mono">🌙 Yatış Saati</label>
              <input aria-label="Yatış saati"
                type="time" 
                value={bedTime}
                onChange={e => setBedTime(e.target.value)}
                className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono text-center" 
              />
            </div>
            <div>
              <label className="text-[9px] font-bold text-gray-400 uppercase tracking-widest block mb-2 font-mono">🌅 Kalkış Saati</label>
              <input aria-label="Kalkış saati"
                type="time" 
                value={wakeTime}
                onChange={e => setWakeTime(e.target.value)}
                className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono text-center" 
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest font-mono">🌙 Uyku Kalitesi</span>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map(stars => (
                <button aria-label={`${stars} yıldız`} aria-pressed={stars <= sleepQuality}
                  type="button"
                  key={stars}
                  onClick={() => setSleepQuality(stars)}
                  onMouseEnter={() => setHoveredQuality(stars)}
                  onMouseLeave={() => setHoveredQuality(null)}
                  className="p-0.5 group cursor-pointer transition-transform duration-100"
                >
                  <Star 
                    className={`w-4 h-4 transition-all ${
                      stars <= (hoveredQuality ?? sleepQuality) ? 'fill-indigo-400 text-indigo-400 scale-125' : 'text-gray-600'
                    }`} 
                  />
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 bg-indigo-500 hover:bg-indigo-455 text-black font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all"
          >
            Uyku Günlüğüne Kaydet
          </button>
        </form>

        {/* History List */}
        <div className="mt-4 border-t border-white/5 pt-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest font-mono">🕒 Geçmiş Uykular</span>
            {watchAvailable && (
              <button
                type="button"
                onClick={importFromWatch}
                disabled={importing}
                className="flex items-center gap-1 text-[10px] font-bold text-indigo-300 hover:text-indigo-200 cursor-pointer disabled:opacity-50"
              >
                <Watch className="w-3.5 h-3.5" /> {importing ? 'Aktarılıyor…' : 'Saatten aktar'}
              </button>
            )}
          </div>
          {sleepLogs.length === 0 && (
            <p className="text-[11px] text-gray-500 py-2">Henüz uyku kaydı yok. Yukarıdan ekleyebilir{watchAvailable ? ' ya da saatinden aktarabilirsin' : 'sin'}.</p>
          )}
          <div className="max-h-[140px] overflow-y-auto space-y-2 pr-1 scrollbar-thin scrollbar-thumb-white/5">
            {sleepLogs.map(log => (
              <div 
                key={log.id}
                className="flex items-center justify-between p-3 rounded-xl bg-[#0A0C10]/40 border border-white/5 text-xs text-gray-300 relative group"
              >
                <div className="flex items-center gap-2.5">
                  <Moon className="w-4 h-4 text-indigo-400 shrink-0" />
                  <div>
                    <span className="font-extrabold block text-white text-[11px] label-font">{log.date}</span>
                    <span className="text-[10px] text-gray-500 font-mono mt-0.5 block">{log.bedTime} - {log.wakeTime}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex flex-col items-end">
                    <span className="font-mono text-[11px] font-black">{log.duration} saat</span>
                    <div className="flex gap-0.5 mt-0.5">
                      {Array.from({ length: log.quality }).map((_, stIdx) => (
                        <Star key={stIdx} className="w-2.5 h-2.5 fill-indigo-400 text-indigo-400" />
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={() => handleRemoveLog(log.id)}
                    className="p-1.5 bg-white/5 hover:bg-red-500/10 rounded-lg text-gray-500 hover:text-red-400 cursor-pointer md:opacity-0 group-hover:opacity-100 transition-all shrink-0"
                    title="Sil"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
