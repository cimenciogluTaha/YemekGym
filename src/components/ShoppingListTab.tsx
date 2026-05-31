import React, { useState, useEffect } from 'react';
import { Sparkles, Plus, Trash2, Check, ShoppingBag, ListChecks, CheckSquare, Square } from 'lucide-react';

interface ShoppingItem {
  id: string;
  recipeName: string; // Grouping category (e.g. "Kişisel Eklemeler" or "AI Fırında Tavuk")
  name: string;
  completed: boolean;
}

const DEFAULT_ITEMS: ShoppingItem[] = [
  { id: '1', recipeName: 'Kişisel Eklemeler', name: '200g Yulaf Ezmesi', completed: false },
  { id: '2', recipeName: 'Kişisel Eklemeler', name: '1 adet Olgun Muz', completed: false },
  { id: '3', recipeName: 'Kişisel Eklemeler', name: '1 su bardağı Yarım Yağlı Süt', completed: false }
];

export default function ShoppingListTab() {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Kişisel Eklemeler');

  useEffect(() => {
    const stored = localStorage.getItem('vitacore_shopping_list');
    if (stored) {
      try {
        setItems(JSON.parse(stored));
      } catch (e) {
        setItems(DEFAULT_ITEMS);
      }
    } else {
      setItems(DEFAULT_ITEMS);
      localStorage.setItem('vitacore_shopping_list', JSON.stringify(DEFAULT_ITEMS));
    }
  }, []);

  const saveItems = (updated: ShoppingItem[]) => {
    setItems(updated);
    localStorage.setItem('vitacore_shopping_list', JSON.stringify(updated));
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;

    const added: ShoppingItem = {
      id: Date.now().toString(),
      recipeName: newItemCategory.trim(),
      name: newItemName.trim(),
      completed: false
    };

    saveItems([...items, added]);
    setNewItemName('');
  };

  const toggleItem = (id: string) => {
    const updated = items.map(item => {
      if (item.id === id) {
        return { ...item, completed: !item.completed };
      }
      return item;
    });
    saveItems(updated);
  };

  const deleteItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // prevent checkboxes click bubbles trigger
    const updated = items.filter(item => item.id !== id);
    saveItems(updated);
  };

  const clearCompleted = () => {
    const updated = items.filter(item => !item.completed);
    saveItems(updated);
  };

  const clearAll = () => {
    if (window.confirm("Alışveriş listenizdeki TÜM malzemeleri silmek istediğinize emin misiniz?")) {
      saveItems([]);
    }
  };

  // Group items helper
  const groupedItems: { [key: string]: ShoppingItem[] } = {};
  items.forEach(item => {
    if (!groupedItems[item.recipeName]) {
      groupedItems[item.recipeName] = [];
    }
    groupedItems[item.recipeName].push(item);
  });

  const totalCount = items.length;
  const completedCount = items.filter(i => i.completed).length;
  const progressPercent = totalCount ? Math.round((completedCount / totalCount) * 105) : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      
      {/* ADD ITEM & STATS LEFT SIDE PANEL */}
      <div className="lg:col-span-4 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl space-y-6">
        <div className="absolute right-0 top-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="border-b border-white/5 pb-4">
          <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-emerald-400" /> Alışveriş Bölgesi
          </h3>
          <p className="text-[10px] text-gray-400">Diyet Malzemeleri & Gıda Takipçisi</p>
        </div>

        {/* Progress Tracker bar */}
        <div className="bg-[#0A0C10]/45 p-4 rounded-xl border border-white/5 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-gray-400 font-bold">Tamamlanan:</span>
            <span className="text-emerald-450 text-emerald-405 text-emerald-400 font-extrabold">{completedCount} / {totalCount}</span>
          </div>

          <div className="w-full bg-[#0F1117] h-2 rounded-full overflow-hidden border border-white/5">
            <div 
              className="bg-gradient-to-r from-emerald-500 to-teal-500 h-full rounded-full transition-all duration-300" 
              style={{ width: `${Math.min(progressPercent, 100)}%` }}
            />
          </div>
        </div>

        {/* Form to submit custom item */}
        <form onSubmit={handleAddItem} className="space-y-3">
          <div>
            <label className="text-[9px] font-bold text-gray-400 uppercase tracking-widest block mb-2 font-mono">🛒 Alınacak Malzeme</label>
            <input
              type="text"
              placeholder="Örn: 200g Yulaf Ezmesi, Somon Dilimi"
              value={newItemName}
              onChange={e => setNewItemName(e.target.value)}
              className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-emerald-555"
            />
          </div>

          <div>
            <label className="text-[9px] font-bold text-gray-400 uppercase tracking-widest block mb-2 font-mono">🍴 Kategori / Tarif</label>
            <select
              value={newItemCategory}
              onChange={e => setNewItemCategory(e.target.value)}
              className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-3 py-3 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="Kişisel Eklemeler">Kişisel Eklemeler</option>
              <option value="Diyet Ana Öğünleri">Diyet Ana Öğünleri</option>
              <option value="Sağlıklı Atıştırmalıklar">Sağlıklı Atıştırmalıklar</option>
            </select>
          </div>

          <button
            type="submit"
            className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Alışveriş Listesine Ekle
          </button>
        </form>

        {/* Action button toggles */}
        <div className="flex gap-2 text-center text-[10px]">
          <button
            onClick={clearCompleted}
            disabled={completedCount === 0}
            className="flex-1 py-2 bg-[#1A1E29] hover:bg-[#202735] text-red-400 border border-white/5 hover:border-red-500/10 rounded-xl font-bold cursor-pointer transition-all disabled:opacity-40"
          >
            Alınanları Temizle
          </button>
          <button
            onClick={clearAll}
            disabled={totalCount === 0}
            className="flex-1 py-2 bg-[#1A1E29] hover:bg-[#202735] text-gray-450 hover:text-red-400 border border-white/5 hover:border-red-500/10 rounded-xl font-bold cursor-pointer transition-all disabled:opacity-40"
          >
            Tümünü Sil
          </button>
        </div>
      </div>

      {/* CHECKLIST VIEW RIGHT PANEL */}
      <div className="lg:col-span-8 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl min-h-[400px]">
        {/* Background neon blob */}
        <div className="absolute left-0 bottom-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none" />

        <div className="border-b border-white/5 pb-4 mb-4">
          <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-1.5">
            <ListChecks className="w-5 h-5 text-emerald-400" /> Alınacaklar Listem
          </h3>
          <p className="text-[10px] text-gray-400">Tariflerden Gruplanmış Akıllı Alışveriş Listesi</p>
        </div>

        {totalCount > 0 ? (
          <div className="space-y-5 max-h-[300px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-white/5">
            {Object.keys(groupedItems).map(categoryName => (
              <div key={categoryName} className="space-y-2">
                <h4 className="flex items-center gap-1 text-[10px] font-black text-emerald-400 uppercase tracking-widest font-mono">
                  <Sparkles className="w-3.5 h-3.5" /> {categoryName}
                </h4>

                <div className="space-y-1.5 pl-1.5">
                  {groupedItems[categoryName].map(item => (
                    <div
                      key={item.id}
                      onClick={() => toggleItem(item.id)}
                      className={`flex items-center justify-between p-3 rounded-xl border border-white/5 transition-all text-xs cursor-pointer ${
                        item.completed 
                          ? 'bg-black/15 text-gray-550 line-through opacity-55 hover:bg-black/20' 
                          : 'bg-[#0A0C10]/40 text-gray-200 hover:bg-[#0A0C10]/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {item.completed ? (
                          <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-gray-600 shrink-0" />
                        )}
                        <span className="label-font text-[11px] font-medium leading-none">{item.name}</span>
                      </div>

                      <button
                        onClick={(e) => deleteItem(item.id, e)}
                        className="p-1.5 bg-white/5 hover:bg-red-500/10 rounded-lg text-gray-500 hover:text-red-400 transition-all cursor-pointer shrink-0"
                        title="Malzemeyi Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center h-[260px] space-y-3">
            <div className="p-4 rounded-full bg-[#1A1E29] border border-white/5">
              <ShoppingBag className="w-8 h-8 text-gray-550" />
            </div>
            <h4 className="font-bold text-white text-sm label-font">Listeniz Boş</h4>
            <p className="text-xs text-gray-450 max-w-[240px] leading-relaxed">
              Buzdolabınızda veya tarif tasıyıcınızda eksik olan gıdaları ekleyerek listenizi doldurmaya başlayın!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
