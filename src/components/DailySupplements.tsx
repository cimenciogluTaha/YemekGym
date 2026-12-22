import { pct } from '../i18n';
import React, { useEffect, useState , memo } from 'react';
import toast from 'react-hot-toast';
import { Pill, CheckCircle2, Circle, Plus, X } from 'lucide-react';

type Supplement = {
  id: string;
  name: string;
  dose: string;
  taken: boolean;
  color: string;
};

// Kullanıcının kendi takviye listesi kalıcıdır; "alındı" işaretleri her gün sıfırlanır.
const LIST_KEY = 'vitacore_supplements';
const takenKey = () => `vitacore_supp_taken_${new Date().toLocaleDateString('sv-SE')}`;
const COLORS = ['text-amber-500', 'text-yellow-400', 'text-purple-400', 'text-blue-400', 'text-rose-400', 'text-teal-400'];

function loadList(): Omit<Supplement, 'taken'>[] {
  try { return JSON.parse(localStorage.getItem(LIST_KEY) || '[]'); } catch { return []; }
}
function loadTaken(): string[] {
  try { return JSON.parse(localStorage.getItem(takenKey()) || '[]'); } catch { return []; }
}

function DailySupplements() {
  const [list, setList] = useState(loadList);
  const [taken, setTaken] = useState<string[]>(loadTaken);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDose, setNewDose] = useState('');

  useEffect(() => { localStorage.setItem(LIST_KEY, JSON.stringify(list)); }, [list]);
  useEffect(() => { localStorage.setItem(takenKey(), JSON.stringify(taken)); }, [taken]);

  const supplements: Supplement[] = list.map(s => ({ ...s, taken: taken.includes(s.id) }));

  const toggleSupplement = (id: string) => {
    setTaken(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };
  const addSupplement = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) { toast.error('Önce takviyenin adını yaz.'); return; }
    setList(prev => [...prev, { id: Date.now().toString(36), name: name.slice(0, 60), dose: newDose.trim().slice(0, 30), color: COLORS[prev.length % COLORS.length] }]);
    setNewName(''); setNewDose(''); setAdding(false);
  };
  const removeSupplement = (id: string) => {
    setList(prev => prev.filter(s => s.id !== id));
    setTaken(prev => prev.filter(x => x !== id));
  };

  const progress = supplements.length ? Math.round((supplements.filter(s => s.taken).length / supplements.length) * 100) : 0;

  return (
    <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 relative overflow-hidden flex flex-col min-h-[350px]">
      <div className="flex justify-between items-start mb-6 relative z-10">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Pill className="w-5 h-5 text-pink-400" /> Takviye & Vitaminler
        </h3>
        <span className="text-xs bg-pink-500/10 text-pink-400 px-3 py-1 rounded-full font-bold">
          {pct(progress)} Tamamlandı
        </span>
      </div>

      <div className="space-y-3 flex-1 overflow-y-auto pr-1 custom-scrollbar relative z-10">
        {supplements.length === 0 && !adding && (
          <p className="text-xs text-gray-500 text-center py-8 leading-relaxed">Henüz takviye eklemedin.<br />Kullandıklarını ekle, her gün işaretle.</p>
        )}
        {supplements.map((supp) => (
          <div 
            key={supp.id}
            onClick={() => toggleSupplement(supp.id)}
            role="checkbox" aria-checked={supp.taken} aria-label={supp.name} tabIndex={0}
            onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); toggleSupplement(supp.id); } }}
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
            
            <div className="shrink-0 flex items-center gap-2">
              <button
                type="button"
                aria-label={`${supp.name} sil`}
                onClick={(e) => { e.stopPropagation(); removeSupplement(supp.id); }}
                className="p-2 rounded-full text-gray-500 hover:text-rose-400 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <button type="button" role="checkbox" aria-checked={supp.taken} aria-label={supp.name} onClick={(e) => { e.stopPropagation(); toggleSupplement(supp.id); }} className="rounded-full cursor-pointer">
              {supp.taken ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-400" />
              ) : (
                <Circle className="w-6 h-6 text-gray-700" />
              )}
              </button>
            </div>
          </div>
        ))}
      </div>
      
      {adding ? (
        <form onSubmit={addSupplement} className="mt-4 flex gap-2 relative z-10">
          <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder="Takviye adı" className="flex-1 min-w-0 bg-[#0E1116] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none" />
          <input value={newDose} onChange={e => setNewDose(e.target.value)} placeholder="Doz" className="w-20 bg-[#0E1116] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none" />
          <button type="submit" className="px-3 rounded-xl bg-emerald-500 text-black text-xs font-bold cursor-pointer">Ekle</button>
        </form>
      ) : (
        <button onClick={() => setAdding(true)} className="w-full mt-4 py-3 rounded-xl border border-dashed border-white/10 text-gray-400 hover:text-white hover:bg-white/5 transition-colors flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider relative z-10 cursor-pointer">
          <Plus className="w-4 h-4" /> Yeni Takviye Ekle
        </button>
      )}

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

// Ana ekranda su/adım eklenince yeniden çizilmesin: prop'ları değişmedikçe atlanır
export default memo(DailySupplements);
