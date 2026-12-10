import { useState, useEffect } from 'react';
import { PremiumStatusCard } from './PremiumGate';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { Scale, Heart, Shield, Award, Save, Calculator, AlertTriangle, ArrowRightLeft, Sun, Moon } from 'lucide-react';
import LoginCalendar from './LoginCalendar';
import ThemeSwitch from './micro/ThemeSwitch';
import AccountPrivacyCard from './AccountPrivacyCard';
import Badges from './Badges';
import { PROFILE_STORAGE_KEY } from '../utils/aiClient';
import { LANG, setLang } from '../i18n';

interface ProfileTabProps {
  userId: string | null;
  userName: string;
  onProfileSynced: (userName: string, calorieGoal: number, waterLimit: number, macros?: any) => void;
  triggerNotification: (msg: string) => void;
  theme?: 'light' | 'dark';
  onThemeChange?: (theme: 'light' | 'dark') => void;
}

export default function ProfileTab({ userId, userName, onProfileSynced, triggerNotification, theme = 'dark', onThemeChange }: ProfileTabProps) {
  const [age, setAge] = useState<number | ''>(25);
  const [gender, setGender] = useState('Erkek');
  const [height, setHeight] = useState<number | ''>(175);
  const [weight, setWeight] = useState<number | ''>(75);
  const [targetWeight, setTargetWeight] = useState<number | ''>(70);
  const [activityLevel, setActivityLevel] = useState('Orta');
  const [name, setName] = useState(userName);

  // Computed results state
  const [bmi, setBmi] = useState(24.5);
  const [bmiClass, setBmiClass] = useState('Normal');
  const [tdee, setTdee] = useState(2450);
  const [calGoal, setCalGoal] = useState(2000);
  const [macros, setMacros] = useState({ protein: 150, carbs: 200, fat: 65, fiber: 30 });
  const [idealWeight, setIdealWeight] = useState(68);
  const [idealMin, setIdealMin] = useState(57);
  const [idealMax, setIdealMax] = useState(76);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Fetch Firestore details upon startup/login
  useEffect(() => {
    if (!userId) {
      // Load from local storage fallbacks
      const lName = localStorage.getItem('vitacore_username') || userName;
      setName(lName);
      recalculateStats();
      return;
    }

    const fetchProfile = async () => {
      setLoadingProfile(true);
      try {
        const uDoc = await getDoc(doc(db, 'users', userId));
        if (uDoc.exists()) {
          const data = uDoc.data();
          setName(data.displayName || data.name || userName);
          setAge(data.age || 25);
          setGender(data.gender || 'Erkek');
          setHeight(data.height || 175);
          setWeight(data.weight || 75);
          setTargetWeight(data.targetWeight || 70);
          setActivityLevel(data.activityLevel || 'Orta');
          // Yapay zekâ isteklerine bağlam olarak eklenir (src/utils/aiClient.ts)
          localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({
            uid: userId,
            age: data.age, gender: data.gender, height: data.height,
            weight: data.weight, targetWeight: data.targetWeight, activityLevel: data.activityLevel
          }));
        }
      } catch (err) {
        console.error('Error fetching firestore profile:', err);
      } finally {
        setLoadingProfile(false);
      }
    };

    fetchProfile();
  }, [userId]);

  // Recalculate computed factors locally when primary inputs change
  useEffect(() => {
    recalculateStats();
  }, [age, gender, height, weight, targetWeight, activityLevel]);

  const recalculateStats = () => {
    const aNum = typeof age === 'number' ? age : 25;
    const hNum = typeof height === 'number' ? height : 175;
    const wNum = typeof weight === 'number' ? weight : 75;
    const twNum = typeof targetWeight === 'number' ? targetWeight : 70;

    // 1. BMI (Kilo / BoyM2)
    const heightM = hNum / 100;
    const computedBmi = Number((wNum / (heightM * heightM)).toFixed(1));
    setBmi(computedBmi);

    let bClass = 'Normal';
    if (computedBmi < 18.5) {
      bClass = 'Zayıf';
    } else if (computedBmi >= 18.5 && computedBmi < 25) {
      bClass = 'Normal';
    } else if (computedBmi >= 25 && computedBmi < 30) {
      bClass = 'Fazla Kilolu';
    } else {
      bClass = 'Obez';
    }
    setBmiClass(bClass);

    // Calculate Ideal / Healthy weight bounds and average (BMI 18.5 - 24.9, with 21.7 as centroid ideal)
    const idealWMin = Number((18.5 * (heightM * heightM)).toFixed(1));
    const idealWMax = Number((24.9 * (heightM * heightM)).toFixed(1));
    const baseIdeal = Number((21.7 * (heightM * heightM)).toFixed(1));

    setIdealMin(idealWMin);
    setIdealMax(idealWMax);
    setIdealWeight(baseIdeal);

    // 2. BMR (Mifflin-Jeor)
    let bmr = 10 * wNum + 6.25 * hNum - 5 * aNum;
    if (gender === 'Erkek') {
      bmr += 5;
    } else {
      bmr -= 161;
    }

    // 3. TDEE
    let actMultiplier = 1.375;
    if (activityLevel === 'Düşük') actMultiplier = 1.2; // Sedentary
    else if (activityLevel === 'Az') actMultiplier = 1.375; // Light
    else if (activityLevel === 'Orta') actMultiplier = 1.55; // Moderate
    else if (activityLevel === 'Yüksek') actMultiplier = 1.725; // Very Active
    else if (activityLevel === 'Sporcu') actMultiplier = 1.9; // Professional

    const computedTdee = Math.round(bmr * actMultiplier);
    setTdee(computedTdee);

    // 4. Macro & Calorie Goals Allocation
    let dailyCal = computedTdee;
    let protGram = 130;
    let fatGram = 65;
    let fiberGram = 30;

    if (twNum < wNum) {
      // Cutting / Kilo Verme deficit
      dailyCal = Math.max(computedTdee - 500, 1200);
      protGram = Math.round(wNum * 2.0); // 2g per Kg
      fatGram = Math.round((dailyCal * 0.25) / 9); // 25% fats
      fiberGram = 28;
    } else if (twNum > wNum) {
      // Bulking / Kilo Alma surplus
      dailyCal = computedTdee + 400;
      protGram = Math.round(wNum * 1.8);
      fatGram = Math.round((dailyCal * 0.28) / 9); // 28% fats
      fiberGram = 35;
    } else {
      // Maintaining weight
      dailyCal = computedTdee;
      protGram = Math.round(wNum * 1.6);
      fatGram = Math.round((dailyCal * 0.25) / 9);
      fiberGram = 30;
    }

    // Carbs is remainder
    const proteinCal = protGram * 4;
    const fatCal = fatGram * 9;
    const carbCal = Math.max(dailyCal - (proteinCal + fatCal), 400);
    const carbGram = Math.round(carbCal / 4);

    setCalGoal(dailyCal);
    setMacros({
      protein: protGram,
      carbs: carbGram,
      fat: fatGram,
      fiber: fiberGram
    });
  };

  const saveProfileData = async () => {
    setSavingProfile(true);
    const profileObject = {
      uid: userId || 'local_user',
      email: auth.currentUser?.email || '',
      displayName: name.trim() || auth.currentUser?.displayName || 'Kullanıcı',
      age: typeof age === 'number' ? age : 25,
      gender,
      height: typeof height === 'number' ? height : 175,
      weight: typeof weight === 'number' ? weight : 75,
      targetWeight: typeof targetWeight === 'number' ? targetWeight : 70,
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

    // Save to LocalStorage
    localStorage.setItem('vitacore_username', profileObject.displayName);
    localStorage.setItem('vitacore_profile_macros', JSON.stringify(macros));
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({
      uid: userId ?? null,
      age: profileObject.age, gender, height: profileObject.height, weight: profileObject.weight,
      targetWeight: profileObject.targetWeight, activityLevel
    }));

    // Save to Firestore if user logged in
    if (userId) {
      try {
        await setDoc(doc(db, 'users', userId), profileObject, { merge: true });
        triggerNotification('🔒 Gelişmiş profil verileriniz Firestore bulutuna başarıyla yüklendi!');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `/users/${userId}`);
      }
    } else {
      triggerNotification('⚙️ Profil yerel depolama cihazına kaydedildi.');
    }

    // Sync back up to App parent state
    onProfileSynced(profileObject.displayName, calGoal, 3000, macros);
    setSavingProfile(false);
  };

  // Humanly, friendly health alerts depending on calculated BMI
  const getBmiHealthAdvice = () => {
    if (bmiClass === 'Zayıf') {
      return {
        color: 'border-blue-500/10 text-blue-400 bg-blue-500/5',
        tip: 'Zayıf: Yağsız kas inşasını arttırmak için protein oranınızı koruyarak kompleks karbonhidrat (basmati pirinç, yulaf, tatlı patates) ve çerez tüketiminizi arttırın.'
      };
    } else if (bmiClass === 'Normal') {
      return {
        color: 'border-emerald-500/10 text-emerald-400 bg-emerald-500/5',
        tip: 'Normal: Vücut dengeniz şahane! Kaslarınızı sıkılaştırmak ve form korumak adına günlük proteine ağırlık veren dengeli beslenme planına devam edin.'
      };
    } else if (bmiClass === 'Fazla Kilolu') {
      return {
        color: 'border-orange-500/10 text-orange-400 bg-orange-500/5',
        tip: 'Fazla Kilolu: Yağ yakımı ve metabolizmayı hızlandırmak için kalori açığı (Deficit) uygulayıp HIIT/Kardiyo antrenmanlarına ağırlık verin.'
      };
    } else {
      return {
        color: 'border-rose-500/10 text-rose-400 bg-rose-500/5',
        tip: 'Obezite Eğilimi: Eklem sağlığınızı korumak için hafif direnç sporları ve adımlama yapın. Beslenmede rafine şekerleri sıfırlayıp lif deryasını arttırın.'
      };
    }
  };

  const advice = getBmiHealthAdvice();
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

  // Ideal weight analysis
  const currentW = typeof weight === 'number' ? weight : 75;
  const targetW = typeof targetWeight === 'number' ? targetWeight : 70;
  const weightDiff = Number((currentW - idealWeight).toFixed(1));

  return (
    <div id="profile-panel" className={`rounded-3xl border p-6 lg:p-8 relative overflow-hidden animate-fade-in ${panelBg}`}>
      <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/5 blur-3xl rounded-full"></div>
      
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className={`text-2xl font-extrabold flex items-center gap-2 ${headingText}`}>
            <Calculator className="w-6 h-6 text-emerald-400" /> Makro Hesaplayıcı & Kişisellik
          </h2>
          <p className={`${paragraphText} text-xs mt-1`}>BMI ve TDEE bazlı karbonhidrat, protein, yağ dağılımınızı çıkartın</p>
        </div>

        <button
          onClick={saveProfileData}
          disabled={savingProfile || loadingProfile}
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
                onChange={(e) => setWeight(e.target.value === '' ? '' : parseInt(e.target.value))}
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
                onChange={(e) => setTargetWeight(e.target.value === '' ? '' : parseInt(e.target.value))}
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
                <span className={`text-2xl sm:text-3xl font-black block mt-2 ${isLight ? 'text-zinc-900' : 'text-white'}`}>{bmi}</span>
              </div>
              <div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded mt-3 inline-block ${
                  bmiClass === 'Normal' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'
                }`}>
                  {bmiClass}
                </span>
              </div>
            </div>

            {/* Ideal weight card */}
            <div className={`p-4 rounded-xl border text-center flex flex-col justify-between relative overflow-hidden group ${resultCardBg}`}>
              <div className="absolute top-0 right-0 w-16 h-16 bg-amber-500/5 blur-xl"></div>
              <div>
                <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Ortalama İdeal Kilo</span>
                <span className="text-2xl sm:text-3xl font-black text-amber-500 block mt-2">{idealWeight} kg</span>
              </div>
              <div className="mt-3">
                <span className="text-[9px] bg-amber-500/10 text-amber-500 font-mono font-bold px-1.5 py-0.5 rounded">
                  {idealMin} - {idealMax} kg
                </span>
                <p className="text-[8px] text-gray-500 mt-2 block font-medium leading-none">Sağlıklı Kilo Aralığı</p>
              </div>
            </div>

            {/* TDEE Card */}
            <div className={`p-4 rounded-xl border text-center flex flex-col justify-between ${resultCardBg}`}>
              <div>
                <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Günlük Kalori (TDEE)</span>
                <span className="text-2xl sm:text-3xl font-black text-sky-500 block mt-2">{tdee}</span>
              </div>
              <div>
                <span className="text-[9px] text-gray-400 mt-3 block font-medium">Korumak için gereken enerji</span>
              </div>
            </div>

            {/* Target Goal Card */}
            <div className={`p-4 rounded-xl border text-center flex flex-col justify-between ${resultCardBg}`}>
              <div>
                <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Önerilen Hedef</span>
                <span className="text-2xl sm:text-3xl font-black text-emerald-500 block mt-2">{calGoal} kCal</span>
              </div>
              <div>
                <span className="text-[9px] text-gray-500 mt-3 block font-bold uppercase tracking-wider scale-[0.9] origin-center leading-tight">
                  {targetW < currentW ? '📉 Kilo Verme' : targetW > currentW ? '📈 Kas Kazanımı' : '💎 Kilo Koruma'}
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
                Boyünüze Göre Ortalama Olması Gereken Kilo Analizi
              </span>
            </div>
            <div className={`text-xs leading-relaxed ${isLight ? 'text-zinc-800' : 'text-gray-300'}`}>
              Boyunuz (<span className="font-bold">{height} cm</span>) için ideal ortalama kilonuz <span className="font-bold text-amber-500">{idealWeight} kg</span> olarak hesaplanmıştır. 
              {weightDiff > 0 ? (
                <p className="mt-1">
                  Şu anki kilonuz ideal ortalamanın <span className="font-bold text-rose-500">{weightDiff} kg</span> üzerindedir. Sağlıklı bir kütleye ulaşmak için <span className="font-bold text-emerald-500">{weightDiff} kg</span> vermeniz önerilir.
                </p>
              ) : weightDiff < 0 ? (
                <p className="mt-1">
                  Şu anki kilonuz ideal ortalamanın <span className="font-bold text-sky-500">{Math.abs(weightDiff)} kg</span> altındadır. Sağlıklı bir kütleye ulaşmak için <span className="font-bold text-emerald-500">{Math.abs(weightDiff)} kg</span> almanız önerilir.
                </p>
              ) : (
                <p className="mt-1 text-emerald-500 font-extrabold">
                  Tebrikler! Tam olarak ideal olan ortalama kilonuzdasınız! Formunuzu harika koruyorsunuz.
                </p>
              )}
            </div>
          </div>

            <div className={`p-4 rounded-xl border ${advice.color} flex items-start gap-3 text-xs leading-relaxed`}>
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div>
                <p className="font-extrabold mb-1">Vücut Analiz Profil Raporu</p>
                <p className="opacity-90">{advice.tip}</p>
              </div>
            </div>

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
                <span className="text-lg font-black text-emerald-500 block mt-1">{macros.protein}g</span>
                <span className="text-[8px] text-gray-400 block">{macros.protein * 4} kcal</span>
              </div>

              <div className={`p-3 rounded-xl border ${
                isLight ? 'bg-amber-50/50 border-amber-200' : 'bg-gradient-to-br from-[#1c2230]/50 to-[#121620]/50 border-amber-500/10'
              }`}>
                <span className="text-[9px] text-gray-500 uppercase font-bold">Karb. (g)</span>
                <span className="text-lg font-black text-amber-500 block mt-1">{macros.carbs}g</span>
                <span className="text-[8px] text-gray-400 block">{macros.carbs * 4} kcal</span>
              </div>

              <div className={`p-3 rounded-xl border ${
                isLight ? 'bg-rose-50/50 border-rose-200' : 'bg-gradient-to-br from-[#1c2230]/50 to-[#121620]/50 border-rose-500/10'
              }`}>
                <span className="text-[9px] text-gray-500 uppercase font-bold">Yağ (g)</span>
                <span className="text-lg font-black text-rose-500 block mt-1">{macros.fat}g</span>
                <span className="text-[8px] text-gray-400 block">{macros.fat * 9} kcal</span>
              </div>

              <div className={`p-3 rounded-xl border ${
                isLight ? 'bg-blue-50/50 border-blue-200' : 'bg-gradient-to-br from-[#1c2230]/50 to-[#121620]/50 border-blue-500/10'
              }`}>
                <span className="text-[9px] text-gray-500 uppercase font-bold">Lif (g)</span>
                <span className="text-lg font-black text-blue-500 block mt-1">{macros.fiber}g</span>
                <span className="text-[8px] text-gray-400 block">Sıfır kcal</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <PremiumStatusCard />
      <AccountPrivacyCard />
    </div>
  );
}
