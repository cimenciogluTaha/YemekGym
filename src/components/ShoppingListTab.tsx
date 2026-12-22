import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, ShoppingBag, ListChecks, CheckSquare, Square, Tag, Flame, Beef, PackageCheck, RefreshCw, Utensils, Archive, Crown, AlertTriangle, Store, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { callAI } from '../utils/aiClient';
import { scheduleExpiryReminder, scheduleCookReminder } from '../utils/reminders';
import { useDeepLink } from '../utils/deepLink';
import {
  SHOPPING_KEY, PANTRY_KEY, LIST_ANALYSIS_KEY, readJSON, writeJSON, addToList, toPantry, capPantry, coverage,
  defaultProteinGoal, expiringSoon, type ShoppingItem, type PantryItem, type ListFood,
} from '../utils/pantry';
import PremiumGate from './PremiumGate';
import { card, btn } from './shopping/ui';
import { LOCALE } from '../i18n';
import { addShared, removeShared, toggleShared, useSharedLists } from '../utils/sharedList';
import { byAisle } from '../utils/aisles';
import SharedListBar from './shopping/SharedListBar';

const MenuPanel = lazy(() => import('./shopping/MenuPanel'));
const PantryPanel = lazy(() => import('./shopping/PantryPanel'));
const PricesPanel = lazy(() => import('./shopping/PricesPanel'));
const MarketMode = lazy(() => import('./shopping/MarketMode'));

type Section = 'list' | 'menu' | 'pantry' | 'prices';

interface ListAnalysis { signature: string; foods: ListFood[]; assumptions: string; at: number }


/** Analiz edilen listenin imzası: liste değişince "yeniden analiz et" gösterilir */
const signatureOf = (items: ShoppingItem[]) => items.map((i) => i.name.trim().toLocaleLowerCase('tr-TR')).sort().join('|');

function proteinGoalFor(calorieGoal: number): number {
  try {
    const p = Number(JSON.parse(localStorage.getItem('vitacore_profile_macros') || '{}').protein);
    if (p > 0) return p;
  } catch { /* yok say */ }
  return defaultProteinGoal(calorieGoal);
}

export default function ShoppingListTab({ calorieGoal = 2000 }: { calorieGoal?: number }) {
  const [section, setSection] = useState<Section>('list');
  useDeepLink(1, true, (seg) => { if (seg === 'menu' || seg === 'pantry') setSection(seg); });
  const [own, setItems] = useState<ShoppingItem[]>(() => readJSON<ShoppingItem[]>(SHOPPING_KEY, []));
  const [pantry, setPantryState] = useState<PantryItem[]>(() => readJSON<PantryItem[]>(PANTRY_KEY, []));
  const [analysis, setAnalysis] = useState<ListAnalysis | null>(() => readJSON<ListAnalysis | null>(LIST_ANALYSIS_KEY, null));
  const [analyzing, setAnalyzing] = useState(false);
  // Ortak liste ayrı durur: telefondaki listeye ve yedeğe karışmaz
  const [together, setTogether] = useState(false);
  const [picked, setPicked] = useState('');
  const [market, setMarket] = useState(false);
  const shared = useSharedLists(section === 'list' || together);
  const sharedList = together ? shared.lists?.find((l) => l.id === picked) ?? shared.lists?.[0] ?? null : null;
  const items: ShoppingItem[] = together ? sharedList?.items ?? [] : own;
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Kişisel Eklemeler');

  const saveItems = (updated: ShoppingItem[]) => {
    setItems(updated);
    writeJSON(SHOPPING_KEY, updated);
  };
  const setPantry = (updated: PantryItem[]) => {
    const capped = capPantry(updated);
    setPantryState(capped);
    writeJSON(PANTRY_KEY, capped);
    scheduleExpiryReminder(capped).catch(() => {});
    scheduleCookReminder(capped).catch(() => {});
  };
  const addNames = (names: string[], group: string) => {
    if (together) return sharedList ? addShared(sharedList, names) : 0;
    const next = addToList(items, names, group);
    saveItems(next);
    return next.length - items.length;
  };

  // Başka ekrandan (haftalık program) eklenenleri yakala
  useEffect(() => {
    const sync = () => setItems(readJSON<ShoppingItem[]>(SHOPPING_KEY, []));
    window.addEventListener('focus', sync);
    return () => window.removeEventListener('focus', sync);
  }, []);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    // Birden çok satır ya da virgülle ayrılmış liste yapıştırılabilir
    const names = newItemName.split(/\n|,(?!\d)/).map((s) => s.trim()).filter(Boolean);
    if (!names.length) return;
    const added = addNames(names, newItemCategory.trim());
    if (!added) toast('Bu ürün zaten listende');
    setNewItemName('');
  };

  const toggleItem = (id: string) => (sharedList ? toggleShared(sharedList, id) : saveItems(items.map((i) => (i.id === id ? { ...i, completed: !i.completed } : i))));
  const deleteItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (sharedList) removeShared(sharedList, [id]);
    else saveItems(items.filter((i) => i.id !== id));
  };

  const moveBoughtToPantry = () => {
    const bought = items.filter((i) => i.completed);
    if (!bought.length) return;
    setPantry([...pantry, ...toPantry(bought.map((i) => i.name), analysis?.foods ?? [])]);
    if (sharedList) removeShared(sharedList, bought.map((i) => i.id));
    else saveItems(items.filter((i) => !i.completed));
    toast.success(`${bought.length} ürün kilere taşındı`);
  };

  const clearAll = () => {
    if (sharedList) {
      if (window.confirm('Ortak listedeki bütün ürünler herkes için silinsin mi?')) removeShared(sharedList, items.map((i) => i.id));
    } else if (window.confirm('Alışveriş listenizdeki TÜM ürünleri silmek istediğinize emin misiniz?')) saveItems([]);
  };

  // Listeden çıkarılırsan ya da liste silinirse market ekranı boş kalmaz
  useEffect(() => { if (market && !items.length) setMarket(false); }, [market, items.length]);

  const signature = useMemo(() => signatureOf(items), [items]);
  const stale = !!analysis && analysis.signature !== signature;
  const proteinGoal = proteinGoalFor(calorieGoal);
  const cov = analysis ? coverage(analysis.foods, calorieGoal, proteinGoal) : null;
  const expiring = expiringSoon(pantry);

  const analyze = async () => {
    if (!items.length) return;
    setAnalyzing(true);
    try {
      // Analiz zaten varken basılırsa bu açık bir "Yenile"dir: önbellek atlanır
      const data = await callAI<any>('analyze-shopping-list', { items: items.map((i) => i.name), ...(analysis ? { fresh: true } : {}) });
      if (!data.foods?.length) {
        toast.error(data.error || 'Listedeki gıdalar tanınamadı.');
        return;
      }
      const a: ListAnalysis = { signature, foods: data.foods.map((f: any) => ({ name: f.name, grams: f.grams, key: f.key, source: f.source, calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat })), assumptions: data.assumptions || '', at: Date.now() };
      setAnalysis(a);
      writeJSON(LIST_ANALYSIS_KEY, a);
    } catch (err: any) {
      toast.error(err?.message || 'Liste analiz edilemedi.');
    } finally {
      setAnalyzing(false);
    }
  };

  const grouped: Record<string, ShoppingItem[]> = {};
  if (together) for (const g of byAisle<ShoppingItem>(items)) grouped[g.aisle] = g.items;
  else for (const item of items) (grouped[item.recipeName] ??= []).push(item);
  const totalCount = items.length;
  const completedCount = items.filter((i) => i.completed).length;
  const progressPercent = totalCount ? Math.round((completedCount / totalCount) * 100) : 0;

  const tabs: { id: Section; label: string; icon: typeof ListChecks; badge?: number; premium?: boolean }[] = [
    { id: 'list', label: 'Liste', icon: ListChecks, badge: totalCount - completedCount },
    { id: 'menu', label: 'Menü', icon: Utensils },
    { id: 'pantry', label: 'Kiler', icon: Archive, badge: expiring.length || undefined },
    { id: 'prices', label: 'Fiyatlar', icon: Crown, premium: true },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-1.5 bg-[#0F1117] p-1.5 rounded-2xl border border-white/5" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={section === t.id}
            onClick={() => setSection(t.id)}
            className={`relative flex flex-col items-center gap-1 py-2 rounded-xl text-[11px] font-bold cursor-pointer transition-all ${
              section === t.id ? 'bg-emerald-500 text-black' : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <t.icon className={`w-4 h-4 ${t.premium && section !== t.id ? 'text-amber-400' : ''}`} />
            {t.label}
            {!!t.badge && (
              <span className={`absolute top-1 right-2 min-w-4 h-4 px-1 rounded-full text-[9px] leading-4 ${t.id === 'pantry' ? 'bg-red-500 text-white' : 'bg-white/10 text-gray-200'} ${section === t.id ? '!bg-[#fff] !text-[#14532d]' : ''}`}>
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      <Suspense fallback={<div className="h-64 rounded-3xl bg-white/[0.03] animate-pulse" aria-hidden="true" />}>
        {section === 'menu' && <MenuPanel items={items} pantry={pantry} onAddToList={addNames} />}
        {section === 'pantry' && <PantryPanel pantry={pantry} setPantry={setPantry} />}
        {section === 'prices' && (
          <PremiumGate feature="prices">
            <PricesPanel items={items} analysis={analysis?.foods ?? []} pantry={pantry} setPantry={setPantry} onAddToList={addNames} />
          </PremiumGate>
        )}
      </Suspense>

      {market && <Suspense fallback={null}><MarketMode items={items} onToggle={toggleItem} onClose={() => setMarket(false)} /></Suspense>}
      {section === 'list' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className={`lg:col-span-5 ${card} space-y-5`}>
            <div className="border-b border-white/5 pb-3">
              <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-emerald-400" /> Alışveriş Listesi
              </h3>
              <p className="text-[11px] text-gray-400 mt-1">Haftalık ya da aylık listeni yaz; kaç gün yettiğini ve bu listeyle neler yapabileceğini gösterelim.</p>
            </div>

            {expiring.length > 0 && (
              <button onClick={() => setSection('pantry')} className="w-full text-left flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-[11px] text-red-200 cursor-pointer">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span><b>{expiring.slice(0, 3).map((i) => i.name).join(', ')}</b> bozulmak üzere. Kilere bak.</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0F1117]" role="group" aria-label="Hangi liste">
              {[false, true].map((v) => (
                <button key={String(v)} type="button" aria-pressed={together === v} onClick={() => setTogether(v)} className={`relative ${btn} ${together === v ? 'bg-emerald-500 text-black' : 'text-gray-400'}`}>
                  {v ? <Users className="w-4 h-4" /> : <ListChecks className="w-4 h-4" />} {v ? 'Ortak liste' : 'Benim listem'}
                  {v && shared.invites.length > 0 && <span className="min-w-4 h-4 px-1 rounded-full text-[10px] leading-4 bg-red-500 text-white">{shared.invites.length}</span>}
                </button>
              ))}
            </div>
            {together && <SharedListBar {...shared} list={sharedList} onPick={setPicked} />}

            {(!together || sharedList) && <form onSubmit={handleAddItem} className="space-y-3">
              <div>
                <label htmlFor="shop-item" className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-2">Alınacak ürün</label>
                <textarea
                  id="shop-item"
                  rows={2}
                  placeholder={'Örn: 1 kg tavuk göğsü, 30 yumurta\nBirden çok ürünü virgülle ya da alt alta yazabilirsin'}
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAddItem(e as any); } }}
                  className="w-full resize-none bg-[#0F1117] border border-white/10 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex gap-2">
                {!together && <select
                  aria-label="Grup"
                  value={newItemCategory}
                  onChange={(e) => setNewItemCategory(e.target.value)}
                  className="flex-1 bg-[#0F1117] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="Kişisel Eklemeler">Kişisel Eklemeler</option>
                  <option value="Haftalık Alışveriş">Haftalık Alışveriş</option>
                  <option value="Aylık Alışveriş">Aylık Alışveriş</option>
                  <option value="Sağlıklı Atıştırmalıklar">Sağlıklı Atıştırmalıklar</option>
                </select>}
                <button type="submit" className={`${btn} bg-emerald-500 hover:bg-emerald-400 text-black px-4`}>
                  <Plus className="w-4 h-4" /> Ekle
                </button>
              </div>
            </form>}

            {/* Besin özeti */}
            <div className="p-4 rounded-2xl bg-[#0A0C10]/50 border border-white/5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-gray-300 uppercase tracking-widest">Listenin besin değeri</span>
                <button onClick={analyze} disabled={!totalCount || analyzing} className={`${btn} py-1.5 bg-white/5 hover:bg-white/10 text-emerald-300`}>
                  <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} /> {analysis ? (stale ? 'Yeniden hesapla' : 'Yenile') : 'Hesapla'}
                </button>
              </div>
              {cov ? (
                <>
                  {stale && <p className="text-[10px] text-amber-300">Liste değişti; güncel sonuç için yeniden hesapla.</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 rounded-xl bg-black/20">
                      <div className="flex items-center gap-1 text-[10px] text-gray-400"><Flame className="w-3.5 h-3.5 text-orange-400" /> Kalori</div>
                      <div className="text-lg font-black text-white">{cov.total.calories.toLocaleString(LOCALE)}</div>
                      <div className="text-[10px] text-gray-400">≈ <b className="text-white">{cov.calorieDays.toLocaleString(LOCALE)} gün</b> yeter</div>
                    </div>
                    <div className="p-3 rounded-xl bg-black/20">
                      <div className="flex items-center gap-1 text-[10px] text-gray-400"><Beef className="w-3.5 h-3.5 text-rose-400" /> Protein</div>
                      <div className="text-lg font-black text-white">{cov.total.protein.toLocaleString(LOCALE)} g</div>
                      <div className="text-[10px] text-gray-400">≈ <b className="text-white">{cov.proteinDays.toLocaleString(LOCALE)} gün</b> yeter</div>
                    </div>
                  </div>
                  <div className="text-[10px] text-gray-400">
                    Karbonhidrat {cov.total.carbs.toLocaleString(LOCALE)} g · Yağ {cov.total.fat.toLocaleString(LOCALE)} g · Günlük hedef {calorieGoal} kcal, {proteinGoal} g protein
                  </div>
                  {cov.weakest === 'protein' && (
                    <p className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2">
                      Protein, kaloriye göre erken bitiyor. Menü sekmesinde eksikleri tamamlama önerisi alabilirsin.
                    </p>
                  )}
                  {analysis?.assumptions && <p className="text-[10px] text-gray-500">{analysis.assumptions}</p>}
                </>
              ) : (
                <p className="text-[11px] text-gray-500">Listeni yazıp "Hesapla"ya dokun: toplam kalori, protein ve hedefine göre kaç gün yettiği çıkar.</p>
              )}
            </div>
          </div>

          <div className={`lg:col-span-7 ${card} min-h-[320px]`}>
            <div className="flex items-center justify-between border-b border-white/5 pb-3 mb-3">
              <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-1.5">
                <ListChecks className="w-5 h-5 text-emerald-400" /> Alınacaklar
              </h3>
              <span className="text-[11px] text-gray-400 font-mono">{completedCount} / {totalCount}</span>
            </div>
            <div className="w-full bg-[#0F1117] h-1.5 rounded-full overflow-hidden mb-4">
              <div className="bg-gradient-to-r from-emerald-500 to-teal-500 h-full rounded-full transition-all duration-300" style={{ width: `${progressPercent}%` }} />
            </div>

            {totalCount > 0 && (
              <button type="button" onClick={() => setMarket(true)} className={`${btn} w-full mb-4 bg-emerald-500 text-black`}>
                <Store className="w-4 h-4" /> Market modunu aç
              </button>
            )}
            {totalCount > 0 ? (
              <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
                {Object.keys(grouped).map((categoryName) => (
                  <div key={categoryName} className="space-y-1.5">
                    <h4 className="flex items-center gap-1 text-[10px] font-black text-emerald-400 uppercase tracking-widest">
                      <Tag className="w-3.5 h-3.5" /> {categoryName}
                    </h4>
                    {grouped[categoryName].map((item) => (
                      <div
                        key={item.id}
                        onClick={() => toggleItem(item.id)}
                        className={`flex items-center justify-between p-3 rounded-xl border border-white/5 transition-all text-xs cursor-pointer ${
                          item.completed ? 'bg-black/15 text-gray-500 line-through opacity-60' : 'bg-[#0A0C10]/40 text-gray-200 hover:bg-[#0A0C10]/60'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {item.completed ? <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" /> : <Square className="w-4 h-4 text-gray-600 shrink-0" />}
                          <span className="text-[12px] font-medium leading-tight">{item.name}</span>
                        </div>
                        <button onClick={(e) => deleteItem(item.id, e)} aria-label={`${item.name} sil`} className="p-1.5 bg-white/5 hover:bg-red-500/10 rounded-lg text-gray-500 hover:text-red-400 cursor-pointer shrink-0">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center text-center h-[240px] space-y-3">
                <div className="p-4 rounded-full bg-[#1A1E29] border border-white/5">
                  <ShoppingBag className="w-8 h-8 text-gray-500" />
                </div>
                <h4 className="font-bold text-white text-sm">Listen boş</h4>
                <p className="text-xs text-gray-400 max-w-[260px] leading-relaxed">
                  Ürün ekle ya da Haftalık Program'daki alışveriş listesini "Listeme ekle" ile buraya al.
                </p>
              </div>
            )}

            <div className="flex gap-2 mt-4">
              <button onClick={moveBoughtToPantry} disabled={!completedCount} className={`${btn} flex-1 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/20`}>
                <PackageCheck className="w-4 h-4" /> Alınanları kilere taşı
              </button>
              <button onClick={clearAll} disabled={!totalCount} className={`${btn} bg-[#1A1E29] hover:bg-[#202735] text-gray-400 hover:text-red-400 border border-white/5`}>
                Tümünü sil
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
