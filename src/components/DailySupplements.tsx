import { useState } from 'react';
import { Pill, CheckCircle2, Circle, Plus } from 'lucide-react';

type Supplement = {
  id: string;
  name: string;
  dose: string;
  taken: boolean;
  color: string;
};

export default function DailySupplements() {
  const [supplements, setSupplements] = useState<Supplement[]>([
    { id: '1', name: 'Omega-3 (Balık Yağı)', dose: '1000mg', taken: true, color: 'text-amber-500' },
    { id: '2', name: 'D3 Vitamini', dose: '1000 IU', taken: false, color: 'text-yellow-400' },
    { id: '3', name: 'Magnezyum Bisglisinat', dose: '200mg', taken: false, color: 'text-purple-400' },
    { id: '4', name: 'Kreatin Monohidrat', dose: '5g', taken: false, color: 'text-blue-400' },
  ]);

  const toggleSupplement = (id: string) => {
    setSupplements(prev => prev.map(s => s.id === id ? { ...s, taken: !s.taken } : s));
  };

  const progress = Math.round((supplements.filter(s => s.taken).length / supplements.length) * 100);

  return (
    <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 relative overflow-hidden flex flex-col min-h-[350px]">
      <div className="flex justify-between items-start mb-6 relative z-10">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Pill className="w-5 h-5 text-pink-400" /> Takviye & Vitaminler
        </h3>
        <span className="text-xs bg-pink-500/10 text-pink-400 px-3 py-1 rounded-full font-bold">
          %{progress} Tamamlandı
        </span>
      </div>

      <div className="space-y-3 flex-1 overflow-y-auto pr-1 custom-scrollbar relative z-10">
        {supplements.map((supp) => (
          <div 
            key={supp.id}
            onClick={() => toggleSupplement(supp.id)}
            className={`flex items-center justify-between p-3 rounded-2xl border transition-all cursor-pointer ${
              supp.taken 
                ? 'bg-emerald-500/5 border-emerald-500/20' 
                : 'bg-[#0E1116] border-white/5 hover:border-white/10'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${supp.taken ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-800 text-gray-500'}`}>
                <Pill className={`w-4 h-4 ${!supp.taken && supp.color}`} />
              </div>
              <div>
                <p className={`text-sm font-bold transition-colors ${supp.taken ? 'text-emerald-400 line-through opacity-70' : 'text-gray-200'}`}>
                  {supp.name}
                </p>
                <p className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold mt-0.5">
                  {supp.dose}
                </p>
              </div>
            </div>
            
            <div className="shrink-0">
              {supp.taken ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-400" />
              ) : (
                <Circle className="w-6 h-6 text-gray-700" />
              )}
            </div>
          </div>
        ))}
      </div>
      
      <button className="w-full mt-4 py-3 rounded-xl border border-dashed border-white/10 text-gray-400 hover:text-white hover:bg-white/5 transition-colors flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider relative z-10">
        <Plus className="w-4 h-4" /> Yeni Takviye Ekle
      </button>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.02);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.1);
          border-radius: 4px;
        }
      `}</style>
    </div>
  );
}
