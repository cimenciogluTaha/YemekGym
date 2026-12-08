import { useState, DragEvent, ChangeEvent } from 'react';
import { Camera, UploadCloud, AlertCircle, Plus, Check, Wand2, Info, Lightbulb } from 'lucide-react';
import { callAI } from '../utils/aiClient';
import { cleanMicros, scaleMicros, sumMicrosStrict, type Micros } from '../utils/micros';
import { tap } from '../utils/native';
import { downscale } from '../utils/image';
import MenuPicks, { type MenuResult } from './MenuPicks';

const PORTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

interface FoodAnalysis {
  mealName: string;
  estimatedWeight: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  identifiedIngredients: string[];
  suggestions: string[];
  /** Tabaktaki bileşenler; değerler USDA tablosundan ya da (yoksa) yapay zekâ tahmininden */
  components?: { name: string; grams: number; calories: number; protein: number; carbs: number; fat: number; source: 'usda' | 'recipe' | 'ai'; ref?: string; micros?: Micros }[];
  valueSource?: 'usda' | 'mixed' | 'ai';
}

interface PhotoAnalysisTabProps {
  fitnessGoal: string;
  onLogAnalyzedMeal: (mealName: string, calories: number, protein: number, carbs: number, fat: number, micros?: Micros) => void;
  triggerNotification: (msg: string) => void;
}

/** Tüm bileşenler tablodan geldiyse onların mikro besinleri; değilse yalnızca yapay zekânın lif tahmini. Porsiyonla çarpılır. */
function photoMicros(a: { components?: { micros?: Micros }[]; fiber?: number }, portion: number): Micros | undefined {
  const fromTable = a.components?.length ? sumMicrosStrict(a.components.map(c => cleanMicros(c.micros))) : undefined;
  const base: Micros = { ...(fromTable ?? {}) };
  if (base.fiber == null && typeof a.fiber === 'number' && a.fiber >= 0) base.fiber = a.fiber;
  return scaleMicros(base, 100 * portion);
}

export default function PhotoAnalysisTab({ fitnessGoal, onLogAnalyzedMeal, triggerNotification }: PhotoAnalysisTabProps) {
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<FoodAnalysis | null>(null);
  const [error, setError] = useState('');
  const [isDragActive, setIsDragActive] = useState(false);
  const [logged, setLogged] = useState(false);
  const [portion, setPortion] = useState(1);
  // Dışarıda yemek: restoran menüsü fotoğrafından seçim
  const [mode, setMode] = useState<'meal' | 'menu'>('meal');
  const [menu, setMenu] = useState<MenuResult | null>(null);
  const m = (v: number) => Math.round(v * portion);

  const switchMode = (next: 'meal' | 'menu') => {
    if (next === mode) return;
    setMode(next);
    setAnalysis(null);
    setMenu(null);
    setError('');
  };

  const analyzeMenu = async () => {
    if (!selectedFile) return;
    setAnalyzing(true);
    setError('');
    setMenu(null);
    try {
      const image = await downscale(selectedFile, 1600);
      const data = await callAI<any>('analyze-menu', { image, fitnessGoal });
      if (data?.picks?.length) {
        setMenu({ picks: data.picks, avoid: data.avoid || [], remaining: data.remaining ?? null });
        triggerNotification('✅ Menü okundu — değerler tahmini');
      } else {
        setError(data?.error || 'Menü okunamadı. Daha net bir fotoğrafla tekrar dene.');
      }
    } catch (err: any) {
      setError(err?.message || 'Sunucu bağlantısı koptu. Lütfen tekrar deneyin.');
    } finally {
      setAnalyzing(false);
    }
  };

  // File validator
  const processImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Lütfen biçimi uyan geçerli bir resim dosyası seçin.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError('Fotoğraf çok büyük (25 MB üstü).');
      return;
    }

    setError('');
    setLogged(false);
    setSelectedFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleDrag = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragActive(true);
    } else if (e.type === 'dragleave') {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processImageFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processImageFile(e.target.files[0]);
    }
  };

  const analyzeMealPhoto = async () => {
    if (!selectedFile) return;
    setAnalyzing(true);
    setError('');
    setAnalysis(null);

    try {
      const base64Image = await downscale(selectedFile);
      setPortion(1);

      const data = await callAI('analyze-meal-photo', {
        image: base64Image,
        fitnessGoal: fitnessGoal
      });
      if (data.analysis) {
        setAnalysis(data.analysis);
        triggerNotification(data.analysis.valueSource === 'ai'
          ? '✅ Analiz edildi — değerler tahmini'
          : '✅ Analiz edildi — değerler USDA tablosundan, porsiyon fotoğraftan tahmini');
      } else {
        setError(data.error || 'Görsel süzülürken bir sorun oluştu. Lütfen tekrar deneyin.');
      }
    } catch (err: any) {
      setError(err?.message || 'Sunucu bağlantısı koptu. Lütfen tekrar deneyin.');
    } finally {
      setAnalyzing(false);
    }
  };

  const logMeal = () => {
    if (!analysis) return;
    onLogAnalyzedMeal(
      portion === 1 ? analysis.mealName : `${analysis.mealName} (${portion} porsiyon)`,
      m(analysis.calories),
      m(analysis.protein),
      m(analysis.carbs),
      m(analysis.fat),
      photoMicros(analysis, portion),
    );
    tap('success');
    setLogged(true);
    triggerNotification(`🍳 "${analysis.mealName}" tüketilen öğünlerinize anında eklendi.`);
  };

  return (
    <div id="photo-analysis-panel" className="bg-[#15181F] rounded-3xl border border-white/5 p-6 relative overflow-hidden animate-fade-in shadow-xl">
      <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full"></div>

      <div className="mb-6">
        <h2 className="text-2xl font-extrabold text-white flex items-center gap-2">
          <Camera className="w-6 h-6 text-emerald-400" /> Görsel Öğün & Fotoğraf Analizi
        </h2>
        <p className="text-xs text-gray-500 mt-1">
          {mode === 'meal'
            ? 'Yemek tabağınızın fotoğrafını yükleyin, malzemeler tespit edilsin ve porsiyona göre kalori çıkarsın'
            : 'Dışarıdasın: restoranın menüsünü çek, bugün kalan hedefine en uygun yemekleri seçelim'}
        </p>
        <div className="mt-3 inline-flex p-1 rounded-xl bg-black/30 border border-white/5" role="tablist" aria-label="Fotoğraf türü">
          {([['meal', 'Tabağım'], ['menu', 'Restoran menüsü']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => switchMode(id)}
              className={`px-3.5 min-h-[36px] rounded-lg text-xs font-bold ${mode === id ? 'bg-emerald-500 text-black' : 'text-gray-300'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mb-5 p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
        {/* IMAGE PREVIEW AND FILES AREA */}
        <div className="xl:col-span-5 flex flex-col gap-4">
          <div
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
            onClick={() => document.getElementById('meal-photo-input')?.click()}
            className={`aspect-square rounded-2xl border-2 border-dashed flex flex-col items-center justify-center p-4 cursor-pointer transition-all overflow-hidden bg-black/15 group relative ${
              isDragActive ? 'border-emerald-500 bg-emerald-500/5' : 'border-white/10 hover:border-emerald-500/50'
            }`}
          >
            {imagePreview ? (
              <>
                <img
                  src={imagePreview}
                  alt="Seçilen Öğün"
                  className="w-full h-full object-cover rounded-xl transition-transform group-hover:scale-105"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all">
                  <p className="text-xs font-bold text-white uppercase bg-black/75 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                    <UploadCloud className="w-3.5 h-3.5 text-emerald-400" /> Resim Değiştir
                  </p>
                </div>
              </>
            ) : (
              <div className="text-center py-6">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto mb-3.5 group-hover:scale-110 transition-transform">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <p className="text-sm text-gray-300 font-semibold">Fotoğraf Sürükleyin veya Tıklayın</p>
                <p className="text-xs text-gray-500 mt-1.5 max-w-[200px] mx-auto leading-relaxed">{mode === 'menu' ? 'Menü sayfasının düz ve okunur bir fotoğrafı' : 'Öğün tabağınızın veya kasesinin net bir fotoğrafı'}</p>
              </div>
            )}
            <input
              id="meal-photo-input"
              type="file"
              accept="image/*"
              onChange={handleFileInput}
              className="hidden"
            />
          </div>

          {/* Telefonda: kamerayla çek ya da galeriden seç (Android'in fotoğraf seçicisi kamerayı göstermez) */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => document.getElementById('meal-photo-camera')?.click()}
              className="py-3 rounded-xl bg-white/5 hover:bg-white/10 text-gray-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Camera className="w-4 h-4" /> Fotoğraf çek
            </button>
            <button
              type="button"
              onClick={() => document.getElementById('meal-photo-input')?.click()}
              className="py-3 rounded-xl bg-white/5 hover:bg-white/10 text-gray-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <UploadCloud className="w-4 h-4" /> Galeriden seç
            </button>
            <input id="meal-photo-camera" type="file" accept="image/*" capture="environment" onChange={handleFileInput} className="hidden" />
          </div>

          <button
            onClick={mode === 'menu' ? analyzeMenu : analyzeMealPhoto}
            disabled={!imagePreview || analyzing}
            className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
          >
            {analyzing ? (
              <>
                <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                {mode === 'menu' ? 'Menü okunuyor...' : 'Görsel Yapay Zeka Süzüyor...'}
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4 text-black fill-black" />
                {mode === 'menu' ? 'Menüden bana uygun olanı seç' : 'Öğünü Fotoğraftan Analiz Et'}
              </>
            )}
          </button>
        </div>

        {/* ANALYSIS RESULT DETAILS */}
        <div className="xl:col-span-7 flex flex-col justify-center">
          {mode === 'menu' && menu ? (
            <MenuPicks
              result={menu}
              onLog={(p) => {
                onLogAnalyzedMeal(p.name, p.calories, p.protein, p.carbs, p.fat);
                tap('success');
                triggerNotification(`🍽️ "${p.name}" öğünlerine eklendi (tahmini değerler).`);
              }}
            />
          ) : analysis ? (
            <div className="bg-[#0E1116] p-6 rounded-2xl border border-white/5 space-y-6 relative animate-fade-in shadow-inner">
              <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full"></div>
              
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-4">
                <div>
                  <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider font-mono">Fotoğraftan Çıkarıldı</span>
                  <h3 className="text-lg font-black text-white mt-2 font-display">{analysis.mealName}</h3>
                  <p className="text-xs text-gray-500 mt-1">Tahmini Gramaj: <strong className="text-gray-300">{analysis.estimatedWeight}</strong></p>
                </div>

                <button
                  onClick={logMeal}
                  disabled={logged}
                  className={`px-4.5 py-2.5 rounded-xl font-extrabold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md ${
                    logged 
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                      : 'bg-emerald-500 text-black hover:bg-emerald-400'
                  }`}
                >
                  {logged ? (
                    <>
                      <Check className="w-4 h-4" /> Günlüğe Kaydedildi
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 text-black" /> Günlüğüme Kaydet
                    </>
                  )}
                </button>
              </div>

              {/* PORSİYON: tahmin yanlışsa kullanıcı düzeltir */}
              <div>
                <p className="text-[11px] text-gray-400 font-semibold mb-2">Porsiyon (tahmini değerleri düzelt)</p>
                <div className="flex flex-wrap gap-1.5">
                  {PORTIONS.map(p => (
                    <button
                      key={p}
                      onClick={() => { setPortion(p); setLogged(false); tap('light'); }}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${portion === p ? 'bg-emerald-500 text-black' : 'bg-white/5 text-gray-400 hover:bg-white/10'}`}
                    >
                      {p}×
                    </button>
                  ))}
                </div>
              </div>

              {/* ESTIMATED DIALS */}
              <div className="grid grid-cols-5 gap-2 text-center bg-[#15181F] p-4 rounded-xl border border-white/5 relative">
                <div>
                  <span className="text-[9px] text-gray-500 uppercase font-bold">Kcal</span>
                  <p className="text-xl font-black text-white mt-1">{m(analysis.calories)}</p>
                </div>
                <div>
                  <span className="text-[9px] text-gray-500 uppercase font-bold">Protein</span>
                  <p className="text-xl font-black text-emerald-400 mt-1">{m(analysis.protein)}g</p>
                </div>
                <div>
                  <span className="text-[9px] text-gray-500 uppercase font-bold">Karb.</span>
                  <p className="text-xl font-black text-amber-500 mt-1">{m(analysis.carbs)}g</p>
                </div>
                <div>
                  <span className="text-[9px] text-gray-500 uppercase font-bold">Yağ</span>
                  <p className="text-xl font-black text-rose-500 mt-1">{m(analysis.fat)}g</p>
                </div>
                <div>
                  <span className="text-[9px] text-gray-500 uppercase font-bold">Lif</span>
                  <p className="text-xl font-black text-blue-400 mt-1">{m(analysis.fiber)}g</p>
                </div>
              </div>

              {/* BİLEŞENLER: gram + kaynak */}
              {analysis.components && analysis.components.length > 0 ? (
                <div>
                  <h4 className="text-xs font-bold text-gray-300 uppercase tracking-widest block mb-2 font-mono">📸 Tabaktakiler</h4>
                  <div className="space-y-1.5">
                    {analysis.components.map((c, i) => (
                      <div key={i} className="flex items-center justify-between gap-3 px-3 py-2 bg-[#15181F] border border-white/5 rounded-lg">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-gray-200 truncate">{c.name}</p>
                          <span className="flex items-center gap-1.5 mt-0.5">
                            <span title={c.ref || ''} className={`text-[8px] font-bold uppercase tracking-wide px-1.5 py-[1px] rounded-full border ${
                              c.source === 'ai' ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                : c.source === 'recipe' ? 'bg-sky-500/15 text-sky-300 border-sky-500/25'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                            }`}>{c.source === 'ai' ? 'Tahmini' : c.source === 'recipe' ? 'Tarif' : 'USDA'}</span>
                            {c.grams > 0 && <span className="text-[10px] text-gray-500 font-mono">≈{Math.round(c.grams * portion)} g</span>}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-emerald-400 shrink-0">{m(c.calories)} kcal</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[10px] text-gray-500 mt-2 leading-snug">
                    Porsiyonlar fotoğraftan tahmin edilir (±%20-30 sapabilir); besin değerleri <b className="text-emerald-400/90">USDA FoodData Central</b> tablosundan hesaplanır.
                    {analysis.valueSource !== 'usda' && <> <b className="text-amber-300/90">Tahmini</b> etiketliler tabloda olmadığı için yapay zekâ tahminidir.</>}
                  </p>
                </div>
              ) : (
              <>
              {/* INGREDIENTS DETECTED */}
              <div>
                <h4 className="text-xs font-bold text-gray-300 uppercase tracking-widest block mb-2 font-mono">📸 Tespit Edilen Malzemeler</h4>
                <div className="flex flex-wrap gap-2.5">
                  {analysis.identifiedIngredients.map((ing, i) => (
                    <span key={i} className="px-3 py-1.5 bg-[#15181F] border border-white/5 rounded-lg text-xs font-semibold text-gray-400 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                      {ing}
                    </span>
                  ))}
                </div>
              </div>
              </>
              )}

              {/* HEALT-SUGGESTIONS ACCORDING TO USER WEIGHT GOAL */}
              <div className="p-4 bg-gradient-to-tr from-[#162230]/50 to-[#121620]/50 border border-blue-500/10 rounded-xl relative">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400 uppercase tracking-widest mb-2 font-mono">
                  <Lightbulb className="w-4 h-4 text-sky-400" /> Hedefe Göre Ekleme Önerileri ({fitnessGoal})
                </div>
                <ul className="space-y-2 text-xs text-gray-400">
                  {analysis.suggestions.map((sug, sId) => (
                    <li key={sId} className="flex items-start gap-2">
                      <span className="text-[10px] bg-sky-500/10 text-sky-400 px-1.5 py-0.5 rounded font-bold font-mono mt-0.5 shrink-0">+{sId + 1}</span>
                      <span>{sug}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 border border-dashed border-white/5 bg-[#0F1117] rounded-2xl p-6">
              <Camera className="w-10 h-10 text-gray-600 mx-auto mb-3 animate-pulse" />
              <p className="text-sm font-semibold text-gray-400">Sonuç Rapor Ekranı</p>
              <p className="text-xs text-gray-500 mt-1 max-w-[280px] mx-auto leading-relaxed">
                {mode === 'menu'
                  ? 'Menünün fotoğrafını yükleyince sana en uygun 3 yemek ve uzak durman gerekenler burada listelenecek.'
                  : 'Öğünün fotoğrafını yükleyip analiz ettikten sonra toplam besin makroları ve malzeme dökümleri burada listelenecektir.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
