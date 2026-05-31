import { useState } from 'react';
import { Rotate3d, Sparkles, Activity, ShieldCheck, Flame } from 'lucide-react';
import { MuscleGroup } from '../types';

interface InteractiveBody3DProps {
  onRegionSelect: (region: MuscleGroup | 'all') => void;
  selectedRegion: MuscleGroup | 'all';
}

export default function InteractiveBody3D({ onRegionSelect, selectedRegion }: InteractiveBody3DProps) {
  const [view, setView] = useState<'front' | 'back'>('front');
  const [hoveredRegion, setHoveredRegion] = useState<MuscleGroup | null>(null);

  const regionDetails: Record<MuscleGroup, { title: string; desc: string; focus: string }> = {
    gogus: { title: 'Göğüs & İtiş', desc: 'Pectoral kasları sıkılaştırma ve kuvvet.', focus: 'Şınav, Bench Press, Dumbbell Fly' },
    sirt: { title: 'Sırt & Postür', desc: 'Daha düzgün omurga ve kanat kasları.', focus: 'Barfiks, Lat Pulldown, Row' },
    bacak: { title: 'Bacak & Kalça', desc: 'Güçlü alt vücut, kalça ve bacak direnci.', focus: 'Squat, Lunge, Plie' },
    omuz: { title: 'Omuz & Kol', desc: 'Omuz başları, biceps ve triceps gücü.', focus: 'Military Press, Lateral Raise, Curl' },
    karin: { title: 'Karın & Core', desc: 'Karın kası netleşmesi ve sıkı stabilite.', focus: 'Plank, Mekik, Leg Raise' },
  };

  const selectRegion = (region: MuscleGroup) => {
    onRegionSelect(region);
  };

  // Helper classes for active states
  const getRegionClass = (region: MuscleGroup) => {
    const isSelected = selectedRegion === region;
    const isHovered = hoveredRegion === region;
    if (isSelected) return 'fill-emerald-500/35 stroke-emerald-400 stroke-[2px] filter drop-shadow-[0_0_8px_rgba(16,185,129,0.5)] cursor-pointer transition-all duration-300';
    if (isHovered) return 'fill-emerald-500/15 stroke-emerald-500/60 stroke-[1.5px] cursor-pointer transition-all duration-300';
    return 'fill-white/10 stroke-white/20 stroke-[1px] cursor-pointer hover:fill-emerald-500/10 transition-all duration-300';
  };

  return (
    <div className="bg-[#15181F] rounded-3xl border border-white/5 p-6 relative overflow-hidden shadow-xl animate-fade-in">
      <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full"></div>
      
      {/* Visual Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-base font-extrabold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-400" /> 3D İnteraktif Anatomik Atlet Modeli
          </h3>
          <p className="text-gray-500 text-xs mt-0.5">Vücut bölgesine dokunarak ilgili egzersizleri anında süzün.</p>
        </div>
        
        {/* Toggle front/back view */}
        <button
          onClick={() => setView(v => v === 'front' ? 'back' : 'front')}
          className="px-3.5 py-1.5 bg-[#0E1116] hover:bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
        >
          <Rotate3d className="w-4 h-4 animate-spin-slow text-emerald-400" />
          {view === 'front' ? 'Ön Görünüm' : 'Arka Görünüm'} (3D Çevir)
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* Athletic SVG model panel */}
        <div className="md:col-span-6 flex justify-center bg-[#0E1116] p-4 rounded-2xl border border-white/5 relative min-h-[360px]">
          <div className="absolute top-2 left-2 text-[9px] font-bold font-mono uppercase bg-white/5 px-2 py-0.5 rounded text-gray-400">
            {view === 'prev' ? '3D Hologram Objesi' : 'İnteraktif Anatomik Alan'}
          </div>

          <svg viewBox="0 0 200 340" className="w-64 h-80 transition-all duration-500 select-none">
            {/* Ambient Background Grid lines */}
            <line x1="100" y1="0" x2="100" y2="340" stroke="rgba(255,255,255,0.02)" strokeDasharray="5,5" />
            <line x1="50" y1="0" x2="50" y2="340" stroke="rgba(255,255,255,0.02)" strokeDasharray="5,5" />
            <line x1="150" y1="0" x2="150" y2="340" stroke="rgba(255,255,255,0.02)" strokeDasharray="5,5" />

            {/* Glowing Floor Platform */}
            <ellipse cx="100" cy="320" rx="60" ry="15" className="fill-emerald-500/5 stroke-emerald-500/10 stroke-[2px]" />
            <ellipse cx="100" cy="320" rx="40" ry="10" className="fill-transparent stroke-emerald-400/20 stroke-[1px] animate-pulse" />

            {/* Common Anatomical Head (Unavailable/Placeholder for UX) */}
            <circle cx="100" cy="40" r="16" className="fill-white/5 stroke-white/10" />
            <path d="M100,56 C90,56 85,64 85,74 C90,80 100,80 100,80 C100,80 110,80 115,74 C115,64 110,56 100,56" className="fill-white/5 stroke-white/10" />

            {view === 'front' ? (
              /* ================= FRONT VIEW MUSCLE PATHS ================= */
              <>
                {/* Left Shoulder (Omuz) */}
                <path
                  d="M72,78 C65,80 58,88 56,98 C61,102 67,98 72,94 Z"
                  className={getRegionClass('omuz')}
                  onMouseEnter={() => setHoveredRegion('omuz')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('omuz')}
                />
                {/* Right Shoulder (Omuz) */}
                <path
                  d="M128,78 C135,80 142,88 144,98 C139,102 133,98 128,94 Z"
                  className={getRegionClass('omuz')}
                  onMouseEnter={() => setHoveredRegion('omuz')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('omuz')}
                />

                {/* Chest (Göğüs) */}
                <path
                  d="M74,84 C85,82 100,86 100,86 C100,86 115,82 126,84 C128,105 116,115 100,115 C84,115 72,105 74,84 Z"
                  className={getRegionClass('gogus')}
                  onMouseEnter={() => setHoveredRegion('gogus')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('gogus')}
                />

                {/* Abdominals (Karın / Core) */}
                <path
                  d="M78,118 C88,117 100,118 100,118 C100,118 112,117 122,118 C120,135 118,155 115,165 C100,169 100,169 100,169 C100,169 100,169 85,165 C82,155 80,135 78,118 Z"
                  className={getRegionClass('karin')}
                  onMouseEnter={() => setHoveredRegion('karin')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('karin')}
                />

                {/* Left Arm / Forearm (Omuz & Kol Grubu) */}
                <path
                  d="M55,100 C48,110 44,125 42,142 C46,145 50,138 52,130 C55,115 56,105 55,100 Z"
                  className={getRegionClass('omuz')}
                  onMouseEnter={() => setHoveredRegion('omuz')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('omuz')}
                />
                {/* Right Arm / Forearm */}
                <path
                  d="M145,100 C152,110 156,125 158,142 C154,145 150,138 148,130 C145,115 144,105 145,100 Z"
                  className={getRegionClass('omuz')}
                  onMouseEnter={() => setHoveredRegion('omuz')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('omuz')}
                />

                {/* Left Leg Quadricep (Bacak) */}
                <path
                  d="M78,172 C88,171 97,175 97,175 C97,175 95,215 92,245 C86,245 78,235 75,215 Z"
                  className={getRegionClass('bacak')}
                  onMouseEnter={() => setHoveredRegion('bacak')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('bacak')}
                />
                {/* Right Leg Quadricep (Bacak) */}
                <path
                  d="M122,172 C112,171 103,175 103,175 C103,175 105,215 108,245 C114,245 122,235 125,215 Z"
                  className={getRegionClass('bacak')}
                  onMouseEnter={() => setHoveredRegion('bacak')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('bacak')}
                />

                {/* Lower Legs (Balp / Calf) */}
                <path
                  d="M73,248 C81,248 89,252 89,252 L83,305 C78,305 73,295 71,275 Z"
                  className={getRegionClass('bacak')}
                  onMouseEnter={() => setHoveredRegion('bacak')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('bacak')}
                />
                <path
                  d="M127,248 C119,248 111,252 111,252 L117,305 C122,305 127,295 129,275 Z"
                  className={getRegionClass('bacak')}
                  onMouseEnter={() => setHoveredRegion('bacak')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('bacak')}
                />
              </>
            ) : (
              /* ================= REAR VIEW MUSCLE PATHS ================= */
              <>
                {/* Neck Upper Back */}
                <path d="M85,74 C90,68 100,68 100,68 C100,68 110,68 115,74" className="stroke-white/10 fill-none" />

                {/* Left Back Shoulder (Omuz) */}
                <path
                  d="M72,78 C65,80 58,88 56,98 C61,102 67,98 72,94 Z"
                  className={getRegionClass('omuz')}
                  onMouseEnter={() => setHoveredRegion('omuz')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('omuz')}
                />
                {/* Right Back Shoulder (Omuz) */}
                <path
                  d="M128,78 C135,80 142,88 144,98 C139,102 133,98 128,94 Z"
                  className={getRegionClass('omuz')}
                  onMouseEnter={() => setHoveredRegion('omuz')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('omuz')}
                />

                {/* Back / Posture Lats (Sırt) */}
                <path
                  d="M74,84 C85,82 100,85 100,85 C100,85 115,82 126,84 C128,105 120,135 115,155 C100,160 100,160 100,160 C100,160 100,160 85,155 C80,135 72,105 74,84 Z"
                  className={getRegionClass('sirt')}
                  onMouseEnter={() => setHoveredRegion('sirt')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('sirt')}
                />

                {/* Hamstrings/Lower Back Glutes (Bacak) */}
                <path
                  d="M78,160 C88,158 100,161 100,161 C100,161 112,158 122,160 C125,185 122,230 118,245 C110,245 101,235 101,235 C101,235 90,245 82,245 C78,230 75,185 78,160 Z"
                  className={getRegionClass('bacak')}
                  onMouseEnter={() => setHoveredRegion('bacak')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('bacak')}
                />

                {/* Back Calves (Bacak) */}
                <path
                  d="M73,248 C81,248 89,252 89,252 L83,305 C78,305 73,295 71,275 Z"
                  className={getRegionClass('bacak')}
                  onMouseEnter={() => setHoveredRegion('bacak')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('bacak')}
                />
                <path
                  d="M127,248 C119,248 111,252 111,252 L117,305 C122,305 127,295 129,275 Z"
                  className={getRegionClass('bacak')}
                  onMouseEnter={() => setHoveredRegion('bacak')}
                  onMouseLeave={() => setHoveredRegion(null)}
                  onClick={() => selectRegion('bacak')}
                />
              </>
            )}

            {/* Pulsing Target Pointers with interactive hover feedback */}
            {view === 'front' && (
              <>
                {/* Omuz (Shoulder) Circle Indicator */}
                <circle cx="64" cy="88" r="4" className="fill-emerald-400 stroke-[#15181F] stroke-[1px] animate-ping pointer-events-none" />
                <circle cx="64" cy="88" r="3" className="fill-emerald-400 stroke-white/20 pointer-events-none" />

                {/* Göğüs (Chest) Circle Indicator */}
                <circle cx="100" cy="100" r="4" className="fill-emerald-400 stroke-[#15181F] stroke-[1px] animate-ping pointer-events-none" />
                <circle cx="100" cy="100" r="3" className="fill-emerald-400 stroke-white/20 pointer-events-none" />

                {/* Karın (Abs) Circle Indicator */}
                <circle cx="100" cy="138" r="4" className="fill-emerald-400 stroke-[#15181F] stroke-[1px] animate-ping pointer-events-none" />
                <circle cx="100" cy="138" r="3" className="fill-emerald-400 stroke-white/20 pointer-events-none" />

                {/* Bacak (Leg) Circle Indicator */}
                <circle cx="86" cy="200" r="4" className="fill-emerald-400 stroke-[#15181F] stroke-[1px] animate-ping pointer-events-none" />
                <circle cx="86" cy="200" r="3" className="fill-emerald-400 stroke-white/20 pointer-events-none" />
              </>
            )}

            {view === 'back' && (
              <>
                {/* Sırt (Back) Circle Indicator */}
                <circle cx="100" cy="115" r="4" className="fill-emerald-400 stroke-[#15181F] stroke-[1px] animate-ping pointer-events-none" />
                <circle cx="100" cy="115" r="3" className="fill-emerald-400 stroke-white/20 pointer-events-none" />

                {/* Arka Bacak/Glute Indicator */}
                <circle cx="100" cy="190" r="4" className="fill-emerald-400 stroke-[#15181F] stroke-[1px] animate-ping pointer-events-none" />
                <circle cx="100" cy="190" r="3" className="fill-emerald-400 stroke-white/20 pointer-events-none" />
              </>
            )}
          </svg>
        </div>

        {/* Selected or Hovered Details Panel */}
        <div className="md:col-span-6 flex flex-col justify-center gap-4">
          <div className="bg-[#0E1116] p-5 rounded-2xl border border-white/5 space-y-4">
            <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider font-mono">
              Seçilen Bölge Bilgisi
            </span>

            {hoveredRegion || (selectedRegion !== 'all' ? selectedRegion : null) ? (
              (() => {
                const active = hoveredRegion || (selectedRegion !== 'all' ? selectedRegion : null);
                if (!active) return null;
                const info = regionDetails[active as MuscleGroup];
                const isUserSelected = selectedRegion === active;
                return (
                  <div className="space-y-3 animate-fade-in">
                    <h4 className="text-lg font-extrabold text-white flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                      {info.title}
                    </h4>
                    <p className="text-xs text-gray-400 leading-relaxed">{info.desc}</p>
                    
                    <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                      <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider font-mono mb-1">Popüler Egzersizler</p>
                      <p className="text-xs text-emerald-300 font-semibold italic">{info.focus}</p>
                    </div>

                    {!isUserSelected && (
                      <button
                        onClick={() => selectRegion(active as MuscleGroup)}
                        className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer mt-2"
                      >
                        Bölgeyi Seç & Egzersizleri Listele
                      </button>
                    )}
                  </div>
                );
              })()
            ) : (
              <div className="py-6 text-center text-gray-500 space-y-2">
                <Flame className="w-8 h-8 text-gray-600 mx-auto animate-pulse" />
                <p className="text-xs font-semibold">Tıklayarak Bölge Filtreleyin</p>
                <p className="text-[11px] leading-relaxed max-w-[200px] mx-auto text-gray-600">Model üzerindeki kas gruplarına veya pointerlara dokunun.</p>
              </div>
            )}
          </div>

          {/* Quick reset */}
          {selectedRegion !== 'all' && (
            <button
              onClick={() => onRegionSelect('all')}
              className="w-full py-2.5 bg-white/5 hover:bg-white/10 text-gray-300 border border-white/5 rounded-xl text-xs font-bold transition-all cursor-pointer text-center"
            >
              Filtreyi Temizle (Tüm Bölgeleri Göster)
            </button>
          )}

          <div className="p-4 bg-emerald-500/5 rounded-2xl border border-emerald-500/10 flex items-start gap-2.5 text-[11px] text-emerald-400 leading-relaxed">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
            <span><strong>Uzman Önerisi:</strong> Antrenman öncesi 5-10 dk eklem rotasyonları ısınması yapıp, seçili egzersizlerde zorluğu kendi vücut kondisyonunuza göre planlayın.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
