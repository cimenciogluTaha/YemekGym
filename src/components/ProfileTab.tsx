import { settle } from '../utils/settle';
import { useState, useEffect, useRef } from 'react';
import { PremiumStatusCard } from './PremiumGate';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { Scale, Heart, Shield, Award, Save, Calculator, AlertTriangle, ArrowRightLeft, Sun, Moon } from 'lucide-react';
import LoginCalendar from './LoginCalendar';
import ThemeSwitch from './micro/ThemeSwitch';
import AccountPrivacyCard from './AccountPrivacyCard';
import Badges from './Badges';
import FilizCard from './FilizCard';
import { PROFILE_STORAGE_KEY } from '../utils/aiClient';
import { PROFILE_EVENT } from '../utils/figureSex';
import { computeTargets } from '../utils/bodyCalc';
import { looksLikeOldDefaults } from '../utils/profileDefaults';
import { LANG, setLang } from '../i18n';

interface ProfileTabProps {
  userId: string | null;
  userName: string;
  onProfileSynced: (userName: string, calorieGoal: number) => void;
  onWeightChanged: (weight: number) => void;
  triggerNotification: (msg: string) => void;
  theme?: 'light' | 'dark';
  onThemeChange?: (theme: 'light' | 'dark') => void;
}

export default function ProfileTab({ userId, userName, onProfileSynced, onWeightChanged, triggerNotification, theme = 'dark', onThemeChange }: ProfileTabProps) {
  const [age, setAge] = useState<number | ''>('');
  const [gender, setGender] = useState('');
  const [height, setHeight] = useState<number | ''>('');
  const [weight, setWeight] = useState<number | ''>('');
  const [targetWeight, setTargetWeight] = useState<number | ''>('');
  const [activityLevel, setActivityLevel] = useState('');
  const [oldDefaults, setOldDefaults] = useState(false);
  const [name, setName] = useState(userName);

  // Sonuçlar yalnızca kullanıcının girdiği değerlerden hesaplanır; eksik varsa hiçbir şey varsayılmaz
  const ok = (v: number | '', min: number, max: number): v is number => typeof v === 'number' && v >= min && v <= max;
  const stats = ok(age, 10, 100) && ok(height, 100, 250) && ok(weight, 25, 350) && ok(targetWeight, 25, 350) && gender && activityLevel
    ? computeTargets({ age, gender, height, weight, targetWeight, activityLevel })
    : null;
  // BMI sınıfları ve aralıkları yetişkinler içindir
  const adult = typeof age === 'number' && age >= 18;
  const bmiClass = !stats || !adult ? null : stats.bmi < 18.5 ? 'Zayıf' : stats.bmi < 25 ? 'Normal' : stats.bmi < 30 ? 'Fazla Kilolu' : 'Obez';
  const [loadingProfile, setLoadingProfile] = useState(false);
  const touched = useRef(false); // bulut geç gelirse kullanıcının o arada yazdıkları ezilmez
  const [savingProfile, setSavingProfile] = useState(false);

  // Fetch Firestore details upon startup/login
  useEffect(() => {
    if (!userId) {
      // Load from local storage fallbacks
      const lName = localStorage.getItem('vitacore_username') || userName;
      setName(lName);
      return;
    }

    const fetchProfile = async () => {
      setLoadingProfile(true);
      try {
        const uDoc = await getDoc(doc(db, 'users', userId));
        if (uDoc.exists() && !touched.current) {
          const data = uDoc.data();
          setName(data.displayName || data.name || userName);
          setAge(data.age || '');
          setGender(data.gender || '');
          setHeight(data.height || '');
          setWeight(data.weight || '');
          setTargetWeight(data.targetWeight || '');
          setActivityLevel(data.activityLevel || '');
          setOldDefaults(looksLikeOldDefaults(data));
          // Yapay zekâ isteklerine bağlam olarak eklenir (src/utils/aiClient.ts)
          localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({
            uid: userId,
            age: data.age, gender: data.gender, height: data.height,
            weight: data.weight, targetWeight: data.targetWeight, activityLevel: data.activityLevel
          }));
          window.dispatchEvent(new Event(PROFILE_EVENT));
        }
      } catch (err) {
        console.error('Error fetching firestore profile:', err);
      } finally {
        setLoadingProfile(false);
      }
    };

    fetchProfile();
  }, [userId]);

  const saveProfileData = async () => {
    if (!stats) {
      triggerNotification('Önce cinsiyet, yaş, boy, kilo, hedef kilo ve hareketliliğini gir.');
      return;
    }
    const { bmi, tdee, calGoal, macros, idealWeight, idealMin, idealMax } = stats;
    setOldDefaults(false);
    setSavingProfile(true);
    const profileObject = {
      uid: userId || 'local_user',
      email: auth.currentUser?.email || '',
      displayName: name.trim() || auth.currentUser?.displayName || 'Kullanıcı',
      age: Number(age),
      gender,
      height: Number(height),
      weight: Number(weight),
      targetWeight: Number(targetWeight),
      activityLevel,
      bmi,
      tdee,
      calGoal,
      macros,
      idealWeight,
      idealMin,
      idealMax,
      profileConfirmed: true,
      updatedAt: new Date().toISOString()
    };

    // Kilo değiştiyse antrenman kalorisi ve grafikler de yeni kiloyu kullansın; değişmediyse son tartı korunur
    let before: number | null = null;
    try { before = Number(JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) || '{}').weight) || null; } catch { /* yok say */ }
    if (before !== profileObject.weight) onWeightChanged(profileObject.weight);

    // Save to LocalStorage
    localStorage.setItem('vitacore_username', profileObject.displayName);
    localStorage.setItem('vitacore_profile_macros', JSON.stringify(macros));
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({
      uid: userId ?? null,
      age: profileObject.age, gender, height: profileObject.height, weight: profileObject.weight,
      targetWeight: profileObject.targetWeight, activityLevel
    }));
    window.dispatchEvent(new Event(PROFILE_EVENT));

    // Save to Firestore if user logged in
    if (userId) {
      try {
        const saved = await settle(setDoc(doc(db, 'users', userId), profileObject, { merge: true }));
        triggerNotification(saved ? '🔒 Gelişmiş profil verileriniz Firestore bulutuna başarıyla yüklendi!' : 'Profilin bu telefona kaydedildi. İnternet gelince hesabına da yazılacak.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `/users/${userId}`);
      }
    } else {
      triggerNotification('⚙️ Profil yerel depolama cihazına kaydedildi.');
    }

    // Sync back up to App parent state
    onProfileSynced(profileObject.displayName, calGoal);
    setSavingProfile(false);
  };

  const advice = bmiClass === null ? null : {
    'Zayıf': { color: 'border-blue-500/10 text-blue-400 bg-blue-500/5', tip: 'Kilon boyuna göre düşük. Protein ve tam tahılları artırmak yardımcı olabilir. İstemeden kilo verdiysen doktora danış.' },
    'Normal': { color: 'border-emerald-500/10 text-emerald-400 bg-emerald-500/5', tip: 'Kilon boyuna göre önerilen aralıkta. BMI kas ve yağ oranını ayırmaz; tek başına sağlıklı olduğunu göstermez.' },
    'Fazla Kilolu': { color: 'border-orange-500/10 text-orange-400 bg-orange-500/5', tip: 'Kilon boyuna göre önerilen aralığın üstünde. BMI kas ve yağı ayırmaz; kaslıysan yanıltıcı olabilir. Küçük bir kalori açığı ve düzenli hareket iyi bir başlangıçtır.' },
    'Obez': { color: 'border-rose-500/10 text-rose-400 bg-rose-500/5', tip: 'Kilon boyuna göre önerilen aralığın belirgin üstünde. Sana özel bir plan için doktora ya da diyetisyene danış.' },
  }[bmiClass];
  const isLight = theme === 'light';

  // Dynamic Theme Styling Helpers
  const panelBg = isLight ? 'bg-white border-zinc-200 shadow-lg' : 'bg-[#15181F] border-white/5 shadow-xl';
  const headingText = isLight ? 'text-zinc-900' : 'text-white';
  const paragraphText = isLight ? 'text-zinc-500' : 'text-gray-500';
  const subHeadingText = isLight ? 'text-zinc-800 border-zinc-200 pb-2' : 'text-gray-300 border-white/5 pb-2';
  const labelText = isLight ? 'text-zinc-600' : 'text-gray-400';
  const inputBg = isLight ? 'bg-zinc-50 border-zinc-200 text-zinc-900 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-500' : 'bg-[#0F1117] border-white/10 text-white focus:border-emerald-500';
  const resultPanelBg = isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-[#0E1116] border-white/5';
  const resultCardBg = isLight ? 'bg-white border-zinc-200 shadow-sm' : 'bg-[#15181F] border-white/5';

  const n = (v: number | undefined, unit = '') => (v === undefined ? '—' : `${v}${unit}`);

  return (
    <div id="profile-panel" onInputCapture={() => { touched.current = true; }} className={`rounded-3xl border p-6 lg:p-8 relative overflow-hidden animate-fade-in ${panelBg}`}>
      <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/5 blur-3xl rounded-full"></div>
      
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className={`text-2xl font-extrabold flex items-center gap-2 ${headingText}`}>
            <Calculator className="w-6 h-6 text-emerald-400" /> Makro Hesaplayıcı & Kişisellik
          </h2>
          <p className={`${paragraphText} text-xs mt-1`}>BMI ve TDEE bazlı karbonhidrat, protein, yağ dağılımınızı çıkartın</p>
          {oldDefaults && (
            <p role="status" className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-500">
              Bu bilgiler uygulamanın eski sürümünün hazır değerleriyle aynı (25 yaş, Erkek, 175 cm, 75 kg, hedef 70 kg). Sen girmediysen düzelt; doğruysa olduğu gibi kaydet.
            </p>
          )}
        </div>

        <button
          onClick={saveProfileData}
          disabled={savingProfile || (loadingProfile && !stats)}
          className="w-full md:w-auto px-8 py-4 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-sm rounded-xl flex items-center justify-center gap-2.5 transition-all shadow-md shrink-0 cursor-pointer disabled:opacity-50"
        >
          {savingProfile ? (
            <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
          ) : (
            <Save className="w-5 h-5 text-black" />
          )}
          Profil ve Makroları Kaydet
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
        {/* INPUTS PANEL */}
        <div className="xl:col-span-5 space-y-5">
          <h3 className={`text-sm font-bold uppercase tracking-widest border-b ${subHeadingText}`}>Kişisel Bilgiler</h3>
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-f1" className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${labelText}`}>Adınız / Rumuz</label>
              <input id="prof-f1"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={`w-full rounded-xl p-3 text-sm focus:outline-none ${inputBg}`}
              />
            </div>

            <div>
              <label htmlFor="prof-f2" className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${labelText}`}>Cinsiyet</label>
              <select id="prof-f2"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className={`w-full rounded-xl p-3 text-sm focus:outline-none cursor-pointer ${inputBg}`}
              >
                {!gender && <option value="">Seç</option>}
                <option value="Erkek">Erkek</option>
                <option value="Kadın">Kadın</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="prof-f3" className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${labelText}`}>Yaş (Yıl)</label>
              <input id="prof-f3"
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value === '' ? '' : parseInt(e.target.value))}
                className={`w-full rounded-xl p-3 text-sm focus:outline-none ${inputBg}`}
              />
            </div>

            <div>
              <label htmlFor="prof-f4" className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${labelText}`}>Boy (Cm)</label>
              <input id="prof-f4"
                type="number"
                value={height}
                onChange={(e) => setHeight(e.target.value === '' ? '' : parseInt(e.target.value))}
                className={`w-full rounded-xl p-3 text-sm focus:outline-none ${inputBg}`}
              />
            </div>

            <div>
              <label htmlFor="prof-f5" className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${labelText}`}>Kilo (Kg)</label>
              <input id="prof-f5"
                type="number"
                value={weight}
                onChange={(e) => setWeight(e.target.value === '' ? '' : Number(e.target.value))}
                className={`w-full rounded-xl p-3 text-sm focus:outline-none ${inputBg}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-f6" className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${labelText}`}>Hedef Kilo (Kg)</label>
              <input id="prof-f6"
                type="number"
                value={targetWeight}
                onChange={(e) => setTargetWeight(e.target.value === '' ? '' : Number(e.target.value))}
                className={`w-full rounded-xl p-3 text-sm focus:outline-none ${inputBg}`}
              />
            </div>

            <div>
              <label htmlFor="prof-f7" className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${labelText}`}>Günlük Hareketlilik</label>
              <select id="prof-f7"
                value={activityLevel}
                onChange={(e) => setActivityLevel(e.target.value)}
                className={`w-full rounded-xl p-3 text-sm focus:outline-none cursor-pointer ${inputBg}`}
              >
                {!activityLevel && <option value="">Seç</option>}
                <option value="Düşük">Masa Başı İş (Sedanter)</option>
                <option value="Az">Az Hareketli (Hafif antrenman)</option>
                <option value="Orta">Orta Derece (Haftada 3-4 gün spor)</option>
                <option value="Yüksek">Oldukça Aktif (Her gün ağır spor)</option>
                <option value="Sporcu">Profesyonel Sporcu (Çift idman)</option>
              </select>
            </div>
          </div>

          {/* THEME TOGGLE CARD */}
          <div className={`p-4 rounded-xl border ${isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-white/5 border-white/5'} space-y-3`}>
            <span className={`text-[10px] font-bold uppercase tracking-wider block ${labelText}`}>Görünüm Teması</span>
            <div className="flex items-center justify-between gap-3">
              <span className={`text-xs ${labelText}`}>{isLight ? 'Açık tema kullanılıyor' : 'Koyu tema kullanılıyor'}</span>
              <ThemeSwitch theme={isLight ? 'light' : 'dark'} onChange={(t) => onThemeChange && onThemeChange(t)} />
            </div>
          </div>

          {/* DİL: iki dilde yazılı, dili bilmeyen de bulabilsin */}
          <div data-i18n-skip className={`p-4 rounded-xl border ${isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-white/5 border-white/5'} space-y-2`}>
            <span id="yg-lang" className={`text-[10px] font-bold uppercase tracking-wider block ${labelText}`}>Dil · Language</span>
            <div role="group" aria-labelledby="yg-lang" className={`grid grid-cols-2 gap-1 p-1 rounded-xl ${isLight ? 'bg-zinc-200/70' : 'bg-black/30'}`}>
              {([['tr', 'Türkçe'], ['en', 'English']] as const).map(([code, name]) => (
                <button
                  key={code}
                  type="button"
                  lang={code}
                  aria-pressed={LANG === code}
                  onClick={() => setLang(code)}
                  className={`min-h-11 rounded-lg text-sm font-semibold cursor-pointer transition-colors ${LANG === code
                    ? isLight ? 'bg-white text-zinc-900 shadow-sm' : 'bg-white/15 text-white'
                    : isLight ? 'text-zinc-600' : 'text-gray-400'}`}
                >
                  {name}
                </button>
              ))}
            </div>
            <p className={`text-[11px] ${labelText}`}>
              {LANG === 'tr' ? 'Dili değiştirince uygulama yeniden açılır.' : 'The app reloads when you change the language.'}
            </p>
          </div>
        </div>

        {/* RESULTS METRICS PANEL */}
        <div className={`xl:col-span-7 flex flex-col justify-between gap-6 p-6 rounded-2xl border relative ${resultPanelBg}`}>
          <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 blur-3xl rounded-full"></div>
          
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {/* BMI Card */}
            <div className={`p-4 rounded-xl border text-center flex flex-col justify-between ${resultCardBg}`}>
              <div>
                <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Vücut Kitle (BMI)</span>
                <span className={`text-2xl sm:text-3xl font-black block mt-2 ${isLight ? 'text-zinc-900' : 'text-white'}`}>{n(stats?.bmi)}</span>
              </div>
              <div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded mt-3 inline-block ${
                  bmiClass === 'Normal' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'
                }`}>
                  {bmiClass ?? (stats ? '18 yaş altı' : 'Bilgi eksik')}
                </span>
              </div>
            </div>

            {/* Ideal weight card */}
            <div className={`p-4 rounded-xl border text-center flex flex-col justify-between relative overflow-hidden group ${resultCardBg}`}>
              <div className="absolute top-0 right-0 w-16 h-16 bg-amber-500/5 blur-xl"></div>
              <div>
                <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Önerilen Kilo Aralığı</span>
                <span className="text-2xl sm:text-3xl font-black text-amber-500 block mt-2">{stats && adult ? `${stats.idealMin}–${stats.idealMax}` : '—'}</span>
              </div>
              <div className="mt-3">
                <span className="text-[9px] text-gray-400 block font-medium">kg · yetişkinler için BMI 18,5–24,9</span>
              </div>
            </div>

            {/* TDEE Card */}
            <div className={`p-4 rounded-xl border text-center flex flex-col justify-between ${resultCardBg}`}>
              <div>
                <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Günlük Kalori (TDEE)</span>
                <span className="text-2xl sm:text-3xl font-black text-sky-500 block mt-2">{n(stats?.tdee)}</span>
              </div>
              <div>
                <span className="text-[9px] text-gray-400 mt-3 block font-medium">Kilonu korumak için tahmini enerji</span>
              </div>
            </div>

            {/* Target Goal Card */}
            <div className={`p-4 rounded-xl border text-center flex flex-col justify-between ${resultCardBg}`}>
              <div>
                <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Önerilen Hedef</span>
                <span className="text-2xl sm:text-3xl font-black text-emerald-500 block mt-2">{n(stats?.calGoal, ' kCal')}</span>
              </div>
              <div>
                <span className="text-[9px] text-gray-500 mt-3 block font-bold uppercase tracking-wider scale-[0.9] origin-center leading-tight">
                  {!stats ? 'Bilgi eksik' : Number(targetWeight) < Number(weight) ? '📉 Kilo Verme' : Number(targetWeight) > Number(weight) ? '📈 Kas Kazanımı' : '💎 Kilo Koruma'}
                </span>
              </div>
            </div>
          </div>

          {/* IDEAL WEIGHT COMPARISON STATUS CARD */}
          <div className={`p-4 rounded-xl border flex flex-col gap-2 shadow-sm ${
            isLight ? 'bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200' : 'bg-gradient-to-r from-amber-950/10 to-orange-950/10 border-amber-500/10'
          }`}>
            <div className="flex items-center gap-2">
              <Scale className="w-5 h-5 text-amber-500 shrink-0" />
              <span className={`text-xs font-extrabold uppercase tracking-wider ${isLight ? 'text-amber-800' : 'text-amber-400'}`}>
                Boyuna göre kilo aralığı
              </span>
            </div>
            <div className={`text-xs leading-relaxed ${isLight ? 'text-zinc-800' : 'text-gray-300'}`}>
              {!stats ? (
                <p>Cinsiyet, yaş, boy, kilo, hedef kilo ve hareketliliğini girince burada hesaplanır.</p>
              ) : !adult ? (
                <p>Bu aralıklar yetişkinler içindir. 18 yaşından küçükler için doktor ya da diyetisyen değerlendirmesi gerekir.</p>
              ) : Number(weight) > stats.idealMax ? (
                <p>{`Boyun için önerilen aralık ${stats.idealMin}–${stats.idealMax} kg. Kilon bu aralığın ${(Number(weight) - stats.idealMax).toFixed(1)} kg üstünde.`}</p>
              ) : Number(weight) < stats.idealMin ? (
                <p>{`Boyun için önerilen aralık ${stats.idealMin}–${stats.idealMax} kg. Kilon bu aralığın ${(stats.idealMin - Number(weight)).toFixed(1)} kg altında.`}</p>
              ) : (
                <p>{`Boyun için önerilen aralık ${stats.idealMin}–${stats.idealMax} kg. Kilon bu aralıkta.`}</p>
              )}
            </div>
          </div>

            {advice && <div className={`p-4 rounded-xl border ${advice.color} flex items-start gap-3 text-xs leading-relaxed`}>
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div>
                <p className="font-extrabold mb-1">BMI ne söylüyor?</p>
                <p className="opacity-90">{advice.tip}</p>
              </div>
            </div>}

            {/* Calendars & Badges Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Login Calendar Component */}
              <LoginCalendar theme={theme} />
              {/* Achievements Badges Component */}
              <Badges theme={theme} />
            </div>

            {/* Macros split display */}
            <div className="space-y-3.5">
            <h4 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${isLight ? 'text-zinc-700' : 'text-gray-300'}`}>
              <Award className="w-4 h-4 text-emerald-400" /> Otomatik Hesaplanan Hedef Makrolar
            </h4>
            
            <div className="grid grid-cols-4 gap-3 text-center">
              <div className={`p-3 rounded-xl border ${
                isLight ? 'bg-emerald-50/50 border-emerald-200' : 'bg-gradient-to-br from-[#1c2230]/50 to-[#121620]/50 border-emerald-500/10'
              }`}>
                <span className="text-[9px] text-gray-500 uppercase font-bold">Protein (g)</span>
                <span className="text-lg font-black text-emerald-500 block mt-1">{n(stats?.macros.protein, 'g')}</span>
                <span className="text-[8px] text-gray-400 block">{stats ? stats.macros.protein * 4 : '—'} kcal</span>
              </div>

              <div className={`p-3 rounded-xl border ${
                isLight ? 'bg-amber-50/50 border-amber-200' : 'bg-gradient-to-br from-[#1c2230]/50 to-[#121620]/50 border-amber-500/10'
              }`}>
                <span className="text-[9px] text-gray-500 uppercase font-bold">Karb. (g)</span>
                <span className="text-lg font-black text-amber-500 block mt-1">{n(stats?.macros.carbs, 'g')}</span>
                <span className="text-[8px] text-gray-400 block">{stats ? stats.macros.carbs * 4 : '—'} kcal</span>
              </div>

              <div className={`p-3 rounded-xl border ${
                isLight ? 'bg-rose-50/50 border-rose-200' : 'bg-gradient-to-br from-[#1c2230]/50 to-[#121620]/50 border-rose-500/10'
              }`}>
                <span className="text-[9px] text-gray-500 uppercase font-bold">Yağ (g)</span>
                <span className="text-lg font-black text-rose-500 block mt-1">{n(stats?.macros.fat, 'g')}</span>
                <span className="text-[8px] text-gray-400 block">{stats ? stats.macros.fat * 9 : '—'} kcal</span>
              </div>

              <div className={`p-3 rounded-xl border ${
                isLight ? 'bg-blue-50/50 border-blue-200' : 'bg-gradient-to-br from-[#1c2230]/50 to-[#121620]/50 border-blue-500/10'
              }`}>
                <span className="text-[9px] text-gray-500 uppercase font-bold">Lif (g)</span>
                <span className="text-lg font-black text-blue-500 block mt-1">{n(stats?.macros.fiber, 'g')}</span>
                <span className="text-[8px] text-gray-400 block">Günlük hedef</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <FilizCard />
      <PremiumStatusCard />
      <AccountPrivacyCard />
    </div>
  );
}
