import React, { useState } from 'react';
import { Sparkles, Plus, Trash2, CheckCircle2, Volume2, VolumeX, Flame, Clock, Apple, Eye, RefreshCw } from 'lucide-react';
import { Recipe } from '../types';

interface SmartFridgePlannerProps {
  onAddRecipeToSuggested: (recipe: Recipe) => void;
}

const PROTEINS = ['Tavuk Göğsü', 'Kırmızı Et', 'Somon/Balık', 'Yumurta', 'Süzme Yoğurt', 'Beyaz Peynir'];
const VEGGIES = ['Brokoli', 'Domates', 'Havuç', 'Ispanak', 'Mantar', 'Soğan'];
const CARBS_FATS = ['Patates', 'Yulaf Ezmesi', 'Esmer Pirinç', 'Avokado', 'Muz', 'Ceviz/Badem'];
const EMOJIS = ['🥬', '🥕', '🥩', '🍗', '🐟', '🥚', '🧀', '🥑', '🍌', '🍎', '🥦', '🧅', '🥔', '🥖', '🍄', '🥜'];

const INGREDIENT_EMOJIS: Record<string, { emoji: string; anim: string }> = {
  'Tavuk Göğsü': { emoji: '🍗', anim: 'animate-gif-jump' },
  'Kırmızı Et': { emoji: '🥩', anim: 'animate-gif-shake' },
  'Somon/Balık': { emoji: '🐟', anim: 'animate-gif-spin' },
  'Yumurta': { emoji: '🥚', anim: 'animate-gif-jelly' },
  'Süzme Yoğurt': { emoji: '🥛', anim: 'animate-gif-jump' },
  'Beyaz Peynir': { emoji: '🧀', anim: 'animate-gif-shake' },
  'Brokoli': { emoji: '🥦', anim: 'animate-gif-jelly' },
  'Domates': { emoji: '🍅', anim: 'animate-gif-spin' },
  'Havuç': { emoji: '🥕', anim: 'animate-gif-shake' },
  'Ispanak': { emoji: '🥬', anim: 'animate-gif-jelly' },
  'Mantar': { emoji: '🍄', anim: 'animate-gif-jump' },
  'Soğan': { emoji: '🧅', anim: 'animate-gif-shake' },
  'Patates': { emoji: '🥔', anim: 'animate-gif-jelly' },
  'Yulaf Ezmesi': { emoji: '🥣', anim: 'animate-gif-spin' },
  'Esmer Pirinç': { emoji: '🌾', anim: 'animate-gif-shake' },
  'Avokado': { emoji: '🥑', anim: 'animate-gif-jump' },
  'Muz': { emoji: '🍌', anim: 'animate-gif-jelly' },
  'Ceviz/Badem': { emoji: '🥜', anim: 'animate-gif-shake' },
};

export default function SmartFridgePlanner({ onAddRecipeToSuggested }: SmartFridgePlannerProps) {
  const [selectedIngredients, setSelectedIngredients] = useState<string[]>([]);
  const [customIngredient, setCustomIngredient] = useState('');
  const [customList, setCustomList] = useState<{ name: string; emoji: string }[]>([]);
  
  const [mealType, setMealType] = useState('Akşam Yemeği');
  const [dietType, setDietType] = useState('Hepçil');
  const [target, setTarget] = useState('Formu Korumak');

  const [loading, setLoading] = useState(false);
  const [recipeResult, setRecipeResult] = useState<Recipe | null>(null);
  const [nutritionTip, setNutritionTip] = useState('');
  
  // TTS State
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [synth, setSynth] = useState<SpeechSynthesis | null>(typeof window !== 'undefined' ? window.speechSynthesis : null);

  // Web Audio API Sound Effect
  const playPopSound = (isAdded: boolean) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(isAdded ? 600 : 300, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(isAdded ? 750 : 250, ctx.currentTime + 0.1);

      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } catch (e) {
      console.warn(e);
    }
  };

  const toggleIngredient = (name: string) => {
    if (selectedIngredients.includes(name)) {
      setSelectedIngredients(prev => prev.filter(i => i !== name));
      playPopSound(false);
    } else {
      setSelectedIngredients(prev => [...prev, name]);
      playPopSound(true);
    }
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customIngredient.trim()) return;
    const name = customIngredient.trim();
    if (selectedIngredients.includes(name)) return;

    const randomEmoji = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
    setCustomList(prev => [...prev, { name, emoji: randomEmoji }]);
    setSelectedIngredients(prev => [...prev, name]);
    setCustomIngredient('');
    playPopSound(true);
  };

  const removeCustom = (name: string) => {
    setCustomList(prev => prev.filter(item => item.name !== name));
    setSelectedIngredients(prev => prev.filter(i => i !== name));
    playPopSound(false);
  };

  // Generate Recipe via Express API
  const generateRecipe = async () => {
    if (selectedIngredients.length === 0) {
      alert("Lütfen önce buzdolabınızdan en az bir malzeme seçin!");
      return;
    }
    setLoading(true);
    setRecipeResult(null);
    stopSpeaking();

    try {
      const response = await fetch('/api/gemini/generate-recipe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ingredients: selectedIngredients,
          mealType,
          dietType,
          target
        }),
      });

      if (!response.ok) {
        throw new Error('API request failed');
      }

      const data = await response.json();
      if (data.recipe) {
        const generatedRecipe: Recipe = {
          recipeName: data.recipe.recipeName || 'AI Sağlıklı Yemek',
          prepTime: data.recipe.prepTime || '20 Dakika',
          calories: Number(data.recipe.calories) || 350,
          protein: Number(data.recipe.protein) || 20,
          carbs: Number(data.recipe.carbs) || 30,
          fat: Number(data.recipe.fat) || 12,
          ingredients: data.recipe.ingredients || selectedIngredients,
          steps: data.recipe.steps || ['Malzemeleri karıştırın ve pişirin.'],
          tips: data.recipe.tips || 'Yavaş yiyerek sindirimi kolaylaştırın.'
        };

        // Try to generate an image via Imagen (safely proxying backend)
        try {
          const imgRes = await fetch('/api/gemini/generate-recipe-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ recipeName: generatedRecipe.recipeName }),
          });
          const imgData = await imgRes.json();
          if (imgData?.imageUrl) {
            generatedRecipe.imageUrl = imgData.imageUrl;
          }
        } catch (imgError) {
          console.warn("Could not load image:", imgError);
        }

        setRecipeResult(generatedRecipe);
        setNutritionTip(data.recipe.tips || 'Öğününüzün yanında bir bardak su içmeyi unutmayın.');
        onAddRecipeToSuggested(generatedRecipe);
      }
    } catch (e) {
      console.error(e);
      // Fallback
      const fallback: Recipe = {
        recipeName: `Sote ${selectedIngredients[0]} Tabağı`,
        prepTime: '15 Dakika',
        calories: 320,
        protein: 18,
        carbs: 25,
        fat: 10,
        ingredients: [...selectedIngredients, 'Zeytinyağı', 'Tuz ve Karabiber'],
        steps: [
          'Tavayı zeytinyağı ile orta ateşte ısıtın.',
          'Seçtiğiniz malzemeleri doğrayıp tavaya ilave edin.',
          'Baharatları ekleyerek 10-12 dakika soteleyin.',
          'Sıcak servis edin.'
        ],
        tips: 'Buzdolabındaki diğer yeşilliklerle zenginleştirebilirsiniz.'
      };
      setRecipeResult(fallback);
      setNutritionTip(fallback.tips || '');
      onAddRecipeToSuggested(fallback);
    } finally {
      setLoading(false);
    }
  };

  // TTS Voice Synthesis Play/Stop
  const speakRecipe = () => {
    if (!synth || !recipeResult) return;

    if (isSpeaking) {
      stopSpeaking();
      return;
    }

    const text = `
      Bulunan Tarifimiz: ${recipeResult.recipeName}. 
      Hazırlama süresi: ${recipeResult.prepTime}. 
      Besin Değeri: ${recipeResult.calories} kalori. 
      ${recipeResult.protein} gram protein, 
      ${recipeResult.carbs} gram karbonhidrat ve 
      ${recipeResult.fat} gram yağ içeriyor. 
      Gerekli malzemeler sırasıyla: ${recipeResult.ingredients.join(', ')}. 
      Hazırlanış adımları: ${recipeResult.steps.join('. ')}. 
      Diyetisyenimizin tavsiyesi: ${recipeResult.tips || ''}
    `;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'tr-TR';
    utterance.rate = 1.0;
    utterance.pitch = 1.05;

    utterance.onend = () => {
      setIsSpeaking(false);
    };

    setIsSpeaking(true);
    synth.speak(utterance);
  };

  const stopSpeaking = () => {
    if (synth) {
      synth.cancel();
      setIsSpeaking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* BUZDOLABI SOL TARAF PANEL */}
        <div className="lg:col-span-7 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl space-y-6">
          <div className="absolute right-0 top-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none" />
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-4">
            <div>
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-400" /> Akıllı Buzdolabım
              </h2>
              <p className="text-xs text-gray-400 mt-1">
                Buzdolabınızda kalan malzemeleri seçin, Gemini size özel mükemmel bir diyet tarifi üretsin.
              </p>
            </div>
          </div>

          {/* RAFLAR */}
          <div className="space-y-4">
            {/* Protein grubu */}
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1.5 font-mono">🥚 Protein Rafları</span>
              <div className="flex flex-wrap gap-2">
                {PROTEINS.map(item => {
                  const active = selectedIngredients.includes(item);
                  return (
                    <button
                      key={item}
                      onClick={() => toggleIngredient(item)}
                      className={`pl-2 pr-4 py-2 rounded-2xl text-xs font-bold border transition-all duration-300 hover:scale-102 active:scale-97 cursor-pointer flex items-center gap-2.5 shadow-md ${
                        active 
                          ? 'bg-gradient-to-r from-emerald-500/25 to-teal-500/25 text-emerald-300 border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.15)] scale-103'
                          : 'bg-[#151924] border-white/5 text-gray-300 hover:border-white/10 hover:bg-[#1A2131]'
                      }`}
                    >
                      {INGREDIENT_EMOJIS[item] && (
                        <div className="w-8 h-8 rounded-full bg-black/50 border border-emerald-500/30 flex items-center justify-center relative overflow-hidden shrink-0 shadow-[inset_0_1px_6px_rgba(0,0,0,0.6)]">
                          {/* Inner soft cyan scanner scanlines */}
                          <div className="absolute top-0 bottom-0 left-0 right-0 bg-gradient-to-b from-transparent via-emerald-500/10 to-transparent animate-pulse pointer-events-none" />
                          <span className={`inline-block text-base ${INGREDIENT_EMOJIS[item].anim} font-normal`}>
                            {INGREDIENT_EMOJIS[item].emoji}
                          </span>
                        </div>
                      )}
                      <span>{item}</span>
                    </button>
                  );
                })}
              </div>
            </div>
 
            {/* Sebzeler */}
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1.5 font-mono">🥬 Sebze Rafları</span>
              <div className="flex flex-wrap gap-2">
                {VEGGIES.map(item => {
                  const active = selectedIngredients.includes(item);
                  return (
                    <button
                      key={item}
                      onClick={() => toggleIngredient(item)}
                      className={`pl-2 pr-4 py-2 rounded-2xl text-xs font-bold border transition-all duration-300 hover:scale-102 active:scale-97 cursor-pointer flex items-center gap-2.5 shadow-md ${
                        active 
                          ? 'bg-gradient-to-r from-emerald-500/25 to-teal-500/25 text-emerald-300 border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.15)] scale-103'
                          : 'bg-[#151924] border-white/5 text-gray-300 hover:border-white/10 hover:bg-[#1A2131]'
                      }`}
                    >
                      {INGREDIENT_EMOJIS[item] && (
                        <div className="w-8 h-8 rounded-full bg-black/50 border border-emerald-500/30 flex items-center justify-center relative overflow-hidden shrink-0 shadow-[inset_0_1px_6px_rgba(0,0,0,0.6)]">
                          {/* Inner soft cyan scanner scanlines */}
                          <div className="absolute top-0 bottom-0 left-0 right-0 bg-gradient-to-b from-transparent via-emerald-500/10 to-transparent animate-pulse pointer-events-none" />
                          <span className={`inline-block text-base ${INGREDIENT_EMOJIS[item].anim} font-normal`}>
                            {INGREDIENT_EMOJIS[item].emoji}
                          </span>
                        </div>
                      )}
                      <span>{item}</span>
                    </button>
                  );
                })}
              </div>
            </div>
 
            {/* Karb & Yağlar */}
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1.5 font-mono">🥔 Sağlıklı Karbonhidratlar & Sağlıklı Yağlar</span>
              <div className="flex flex-wrap gap-2">
                {CARBS_FATS.map(item => {
                  const active = selectedIngredients.includes(item);
                  return (
                    <button
                      key={item}
                      onClick={() => toggleIngredient(item)}
                      className={`pl-2 pr-4 py-2 rounded-2xl text-xs font-bold border transition-all duration-300 hover:scale-102 active:scale-97 cursor-pointer flex items-center gap-2.5 shadow-md ${
                        active 
                          ? 'bg-gradient-to-r from-emerald-500/25 to-teal-500/25 text-emerald-300 border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.15)] scale-103'
                          : 'bg-[#151924] border-white/5 text-gray-300 hover:border-white/10 hover:bg-[#1A2131]'
                      }`}
                    >
                      {INGREDIENT_EMOJIS[item] && (
                        <div className="w-8 h-8 rounded-full bg-black/50 border border-emerald-500/30 flex items-center justify-center relative overflow-hidden shrink-0 shadow-[inset_0_1px_6px_rgba(0,0,0,0.6)]">
                          {/* Inner soft cyan scanner scanlines */}
                          <div className="absolute top-0 bottom-0 left-0 right-0 bg-gradient-to-b from-transparent via-emerald-500/10 to-transparent animate-pulse pointer-events-none" />
                          <span className={`inline-block text-base ${INGREDIENT_EMOJIS[item].anim} font-normal`}>
                            {INGREDIENT_EMOJIS[item].emoji}
                          </span>
                        </div>
                      )}
                      <span>{item}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Kişisel Malzemeler */}
            {customList.length > 0 && (
              <div>
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1 font-mono">🛒 Diğer Ekledikleriniz</span>
                <div className="flex flex-wrap gap-2">
                  {customList.map(item => (
                    <div
                      key={item.name}
                      className="flex items-center gap-1.5 bg-gradient-to-r from-emerald-500/10 to-teal-500/10 text-emerald-300 border border-emerald-500/20 pl-2.5 pr-1.5 py-1 rounded-xl text-xs font-semibold scale-105"
                    >
                      <span>{item.emoji} {item.name}</span>
                      <button 
                        onClick={() => removeCustom(item.name)}
                        className="p-1 hover:bg-white/5 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3 text-emerald-400 hover:text-red-400" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* MALZEME EKLE FORM */}
          <form onSubmit={handleAddCustom} className="flex gap-2">
            <input
              type="text"
              placeholder="Farklı bir malzeme yazın... (Örn: Sarımsak)"
              value={customIngredient}
              onChange={e => setCustomIngredient(e.target.value)}
              className="flex-1 bg-[#0F1117] border border-white/10 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-emerald-500 tracking-wide"
            />
            <button
              type="submit"
              className="px-4 bg-[#1A1E29] hover:bg-[#202735] text-emerald-400 border border-emerald-500/20 text-xs font-bold rounded-xl transition-all flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Ekle
            </button>
          </form>

          {/* BAĞLAM SEÇENEKLERİ */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-2 font-mono">☕ Öğün Tipi</label>
              <select
                value={mealType}
                onChange={e => setMealType(e.target.value)}
                className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-3 py-3 text-xs text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="Kahvaltı">Kahvaltı</option>
                <option value="Öğle Yemeği">Öğle Yemeği</option>
                <option value="Akşam Yemeği">Akşam Yemeği</option>
                <option value="Atıştırmalık">Atıştırmalık</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-2 font-mono">🥗 Beslenme Türü</label>
              <select
                value={dietType}
                onChange={e => setDietType(e.target.value)}
                className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-3 py-3 text-xs text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="Hepçil">Hepçil (Her Şey)</option>
                <option value="Vejetaryen">Vejetaryen</option>
                <option value="Vegan">Vegan</option>
                <option value="Ketojenik">Ketojenik</option>
                <option value="Glütensiz">Glütensiz</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-2 font-mono">🎯 Fitness Hedefiniz</label>
              <select
                value={target}
                onChange={e => setTarget(e.target.value)}
                className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-3 py-3 text-xs text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="Yağ Yakımı">Yağ Yakımı</option>
                <option value="Kas Kazanımı">Kas Kazanımı</option>
                <option value="Formu Korumak">Formu Korumak</option>
              </select>
            </div>
          </div>
          
          <div className="pt-4">
            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-2 font-mono">🤖 Yapay Zeka Şef'e Serbest Komut Ver</label>
            <textarea
              placeholder="Örn: Evde sadece 2 yumurta ve yulaf var, tatlı krizindeyim bana fit bir kek yap..."
              className="w-full bg-[#0F1117] border border-white/10 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-emerald-500 tracking-wide min-h-[80px]"
              onChange={e => {
                const val = e.target.value;
                if(val && !selectedIngredients.includes(val)) {
                  setSelectedIngredients([val]);
                } else if (!val) {
                  setSelectedIngredients([]);
                }
              }}
            />
          </div>

          {/* GÖNDER BUTONU */}
          <button
            onClick={generateRecipe}
            disabled={loading}
            className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-sm rounded-2xl shadow-lg shadow-emerald-950/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> Mutfak Analizi Yapılıyor...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" /> Gemini ile Diyetisyen Tarifi Üret
              </>
            )}
          </button>
        </div>

        {/* AI TARİF SONUÇ SAĞ TARAF PANEL */}
        <div className="lg:col-span-12 xl:col-span-5 bg-[#121620] border border-white/5 rounded-3xl p-6 flex flex-col justify-between min-h-[400px] relative overflow-hidden shadow-xl">
          {loading && (
            <div className="absolute inset-0 z-10 bg-[#121620]/95 flex flex-col items-center justify-center p-6 space-y-4">
              <div 
                className="absolute left-0 right-0 h-0.5 bg-emerald-500/50 shadow-[0_0_8px_#10b981]"
                style={{
                  top: '10px',
                  animation: 'scanlineBouncing 2.5s ease-in-out infinite'
                }}
              />
              <div className="relative p-4 rounded-full bg-emerald-500/10 border border-emerald-500/20 animate-pulse">
                <Apple className="w-10 h-10 text-emerald-400 animate-bounce" />
              </div>
              <div className="flex items-center gap-2 text-white font-black text-sm">
                <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                <span>Gemini Mutfak Şefi Hazırlanıyor...</span>
              </div>
              <p className="text-xs text-gray-400 text-center max-w-[280px]">
                Seçtiğiniz malzemeler besin makrolarına göre analiz ediliyor, en sağlıklı diyet tarifi formüle ediliyor.
              </p>
            </div>
          )}

          {recipeResult ? (
            <div className="flex flex-col h-full justify-between space-y-5">
              
              {/* Image Preview & Header */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider font-mono">
                    🍴 DİYETİSYEN TARİFİ
                  </span>
                  
                  {/* Speech Button */}
                  <button 
                    onClick={speakRecipe}
                    className={`p-2 rounded-xl border border-white/5 bg-[#1A1E29] hover:bg-[#202735] ${isSpeaking ? 'text-rose-400 border-rose-500/20' : 'text-emerald-400 hover:text-emerald-300'} transition-all cursor-pointer`}
                    title={isSpeaking ? "Seslendirmeyi Durdur" : "Tarifi Sesli Dinle"}
                  >
                    {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>

                {recipeResult.imageUrl && (
                  <div className="w-full h-40 rounded-2xl overflow-hidden border border-white/10 relative group">
                    <img 
                      src={recipeResult.imageUrl} 
                      alt={recipeResult.recipeName}
                      className="w-full h-full object-cover group-hover:scale-105 transition-all duration-500"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#121620] via-transparent to-transparent opacity-80" />
                  </div>
                )}

                <h3 className="text-xl font-black text-white leading-tight">
                  {recipeResult.recipeName}
                </h3>

                {/* Macromedia metrics */}
                <div className="grid grid-cols-4 gap-2 bg-[#0A0C10] p-3 rounded-2xl border border-white/5 text-center font-mono">
                  <div>
                    <span className="text-[9px] text-gray-500 uppercase block font-bold">Hazırlama</span>
                    <span className="text-xs text-white font-extrabold flex items-center justify-center gap-0.5 mt-0.5">
                      <Clock className="w-3 h-3 text-indigo-400" /> {recipeResult.prepTime}
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] text-gray-500 uppercase block font-bold">Kalori</span>
                    <span className="text-xs text-white font-extrabold flex items-center justify-center gap-0.5 mt-0.5">
                      <Flame className="w-3 h-3 text-amber-500" /> {recipeResult.calories} kcal
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] text-gray-500 uppercase block font-bold font-sans text-emerald-400 font-bold">PROTEİN</span>
                    <span className="text-xs text-emerald-400 font-extrabold block mt-0.5">{recipeResult.protein}g</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-gray-500 uppercase block font-bold font-sans text-indigo-400 font-extrabold">KARB</span>
                    <span className="text-xs text-indigo-400 font-extrabold block mt-0.5">{recipeResult.carbs}g</span>
                  </div>
                </div>
              </div>

              {/* Ingredients & Steps */}
              <div className="space-y-4 flex-1 overflow-y-auto max-h-[220px] scrollbar-thin scrollbar-thumb-white/5 pr-2">
                <div>
                  <h4 className="text-xs font-bold text-gray-300 uppercase tracking-wider mb-2 font-mono">Malzemeler</h4>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-gray-400">
                    {recipeResult.ingredients.map((ing, i) => (
                      <li key={i} className="flex items-start gap-1.5 py-0.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                        <span>{ing}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-gray-300 uppercase tracking-wider mb-2 font-mono">Yapılışı</h4>
                  <ol className="space-y-1.5 text-xs text-gray-400">
                    {recipeResult.steps.map((step, i) => (
                      <li key={i} className="flex gap-2 items-start py-0.5">
                        <span className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500/10 text-emerald-400 font-bold font-mono text-[10px] shrink-0 mt-0.5">{i+1}</span>
                        <p>{step}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              {/* Footnote (Tips) */}
              {nutritionTip && (
                <div className="bg-amber-950/10 border border-amber-500/10 p-4 rounded-xl text-xs text-amber-200 leading-relaxed flex items-start gap-2.5">
                  <span className="text-lg mt-[-2px]">💡</span>
                  <div>
                    <strong className="font-bold text-amber-400">Diyetisyen Notu: </strong>
                    {nutritionTip}
                  </div>
                </div>
              )}

            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-center h-full space-y-3 py-10">
              <div className="p-4 rounded-full bg-[#1A1E29] border border-white/5">
                <Apple className="w-8 h-8 text-gray-500" />
              </div>
              <h3 className="font-bold text-white text-sm">Yemek Tarifi Bulunamadı</h3>
              <p className="text-xs text-gray-400 max-w-[240px] leading-relaxed">
                Soldaki buzdolabından elinizdeki malzemeleri seçin ve diyetinize uygun yapay zeka tarifini anında hazırlayın!
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Styled animation logic in CSS */}
      <style>{`
        @keyframes scanlineBouncing {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(380px); }
        }
        @keyframes customJelly {
          0%, 100% { transform: scale(1, 1); }
          25% { transform: scale(1.3, 0.7); }
          50% { transform: scale(0.7, 1.3); }
          75% { transform: scale(1.2, 0.82); }
        }
        @keyframes customSpin3D {
          0% { transform: rotateY(0deg); }
          100% { transform: rotateY(360deg); }
        }
        @keyframes customJump {
          0%, 100% { transform: translateY(0) scale(1); }
          50% { transform: translateY(-12px) scale(1.2); }
        }
        @keyframes customShake {
          0%, 100% { transform: rotate(0) translate(0); }
          20% { transform: rotate(-10deg) translate(-2px, -1px); }
          40% { transform: rotate(10deg) translate(2px, 0); }
          60% { transform: rotate(-10deg) translate(-1px, 2px); }
          80% { transform: rotate(10deg) translate(1px, -1px); }
        }
        .animate-gif-jelly {
          display: inline-block;
          animation: customJelly 0.9s ease-in-out infinite;
          transform-origin: bottom center;
        }
        .animate-gif-spin {
          display: inline-block;
          animation: customSpin3D 1.6s linear infinite;
        }
        .animate-gif-jump {
          display: inline-block;
          animation: customJump 0.8s ease-in-out infinite;
          transform-origin: bottom center;
        }
        .animate-gif-shake {
          display: inline-block;
          animation: customShake 0.45s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}
