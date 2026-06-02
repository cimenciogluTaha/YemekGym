import { useState, DragEvent, ChangeEvent } from 'react';
import { Camera, UploadCloud, AlertCircle, Plus, Check, Sparkles, Wand2, Info } from 'lucide-react';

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
}

interface PhotoAnalysisTabProps {
  fitnessGoal: string;
  onLogAnalyzedMeal: (mealName: string, calories: number, protein: number, carbs: number, fat: number) => void;
  triggerNotification: (msg: string) => void;
}

export default function PhotoAnalysisTab({ fitnessGoal, onLogAnalyzedMeal, triggerNotification }: PhotoAnalysisTabProps) {
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<FoodAnalysis | null>(null);
  const [error, setError] = useState('');
  const [isDragActive, setIsDragActive] = useState(false);
  const [logged, setLogged] = useState(false);

  // File validator
  const processImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Lütfen biçimi uyan geçerli bir resim dosyası seçin.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Öğün resim dosyası 5 Megabayttan küçük olmalıdır.');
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
      // Read file to base64 just-in-time
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(selectedFile);
      });
      const base64Image = await base64Promise;

      const response = await fetch('/api/gemini/analyze-meal-photo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          image: base64Image,
          fitnessGoal: fitnessGoal
        })
      });

      const data = await response.json();
      if (data.analysis) {
        setAnalysis(data.analysis);
        triggerNotification('✨ Görsel başarıyla süzüldü ve besin makroları hesaplandı!');
      } else {
        setError(data.error || 'Görsel süzülürken bir sorun oluştu. Lütfen tekrar deneyin.');
      }
    } catch (err) {
      setError('Sunucu bağlantısı koptu. Çevrimdışı süzme mekanizması başlatılıyor...');
    } finally {
      setAnalyzing(false);
    }
  };

  const logMeal = () => {
    if (!analysis) return;
    onLogAnalyzedMeal(
      analysis.mealName,
      analysis.calories,
      analysis.protein,
      analysis.carbs,
      analysis.fat
    );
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
        <p className="text-xs text-gray-500 mt-1">Yemek tabağınızın fotoğrafını yükleyin, Gemini malzemeleri tespit etsin ve porsiyona göre kalori çıkarsın</p>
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
                <p className="text-xs text-gray-500 mt-1.5 max-w-[200px] mx-auto leading-relaxed">Öğün tabağınızın veya kasesinin net bir fotoğrafı</p>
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

          <button
            onClick={analyzeMealPhoto}
            disabled={!imagePreview || analyzing}
            className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
          >
            {analyzing ? (
              <>
                <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                Görsel Yapay Zeka Süzüyor...
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4 text-black fill-black" />
                Öğünü Fotoğraftan Analiz Et
              </>
            )}
          </button>
        </div>

        {/* ANALYSIS RESULT DETAILS */}
        <div className="xl:col-span-7 flex flex-col justify-center">
          {analysis ? (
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

              {/* ESTIMATED DIALS */}
              <div className="grid grid-cols-5 gap-2 text-center bg-[#15181F] p-4 rounded-xl border border-white/5 relative">
                <div>
                  <span className="text-[9px] text-gray-500 uppercase font-bold">Kcal</span>
                  <p className="text-xl font-black text-white mt-1">{analysis.calories}</p>
                </div>
                <div>
                  <span className="text-[9px] text-gray-500 uppercase font-bold">Protein</span>
                  <p className="text-xl font-black text-emerald-400 mt-1">{analysis.protein}g</p>
                </div>
                <div>
                  <span className="text-[9px] text-gray-500 uppercase font-bold">Karbonhidrat</span>
                  <p className="text-xl font-black text-amber-500 mt-1">{analysis.carbs}g</p>
                </div>
                <div>
                  <span className="text-[9px] text-gray-500 uppercase font-bold">Yağ</span>
                  <p className="text-xl font-black text-rose-500 mt-1">{analysis.fat}g</p>
                </div>
                <div>
                  <span className="text-[9px] text-gray-500 uppercase font-bold">Lif</span>
                  <p className="text-xl font-black text-blue-400 mt-1">{analysis.fiber}g</p>
                </div>
              </div>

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

              {/* HEALT-SUGGESTIONS ACCORDING TO USER WEIGHT GOAL */}
              <div className="p-4 bg-gradient-to-tr from-[#162230]/50 to-[#121620]/50 border border-blue-500/10 rounded-xl relative">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400 uppercase tracking-widest mb-2 font-mono">
                  <Sparkles className="w-4 h-4 text-sky-400" /> Hedefe Göre Ekleme Önerileri ({fitnessGoal})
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
              <p className="text-xs text-gray-500 mt-1 max-w-[280px] mx-auto leading-relaxed">Öğünün fotoğrafını yükleyip analiz ettikten sonra toplam besin makroları ve malzeme dökümleri burada listelenecektir.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
