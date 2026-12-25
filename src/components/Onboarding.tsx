import { settle } from '../utils/settle';
import { useMemo, useState } from 'react';
import { m as motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Watch, Bell, Loader2, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { computeTargets, ACTIVITY_LEVELS } from '../utils/bodyCalc';
import { PROFILE_STORAGE_KEY } from '../utils/aiClient';
import { PROFILE_EVENT } from '../utils/figureSex';
import { checkAvailability, requestPermissions } from '../utils/health';
import { getReminderSettings, saveReminderSettings, requestReminderPermission } from '../utils/reminders';
import { tap, isNativeApp } from '../utils/native';
import { LOCALE } from '../i18n';

import { onboardedKey } from '../utils/onboarded';

interface Props {
  uid: string;
  initialName: string;
  onDone: (name: string, calGoal: number, macros: { protein: number; carbs: number; fat: number; fiber: number }, weight: number) => void;
  onSkip: () => void;
}

const field = 'w-full rounded-2xl px-4 py-3.5 text-base font-semibold outline-none bg-[#F4F6F5] text-[#1B1E19] focus:ring-2 focus:ring-[#2E5B43]/30';
const label = 'text-xs font-semibold text-[#555A52] mb-1.5 block';

export default function Onboarding({ uid, initialName, onDone, onSkip }: Props) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [name, setName] = useState(() => {
    const emailPrefix = auth.currentUser?.email?.split('@')[0] || '';
    const picks = [auth.currentUser?.displayName, localStorage.getItem('vitacore_username'), initialName];
    const good = picks.find((n) => n && n !== 'Kullanıcı' && n !== emailPrefix);
    return good || (initialName && initialName !== 'Kullanıcı' ? initialName : '');
  });
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [targetWeight, setTargetWeight] = useState('');
  const [activity, setActivity] = useState('Orta');
  const [watch, setWatch] = useState<'idle' | 'ok' | 'fail' | 'busy'>('idle');
  const [reminders, setReminders] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const n = (v: string) => Number(v.replace(',', '.'));
  const valid0 = name.trim().length >= 2 && !!gender && n(age) >= 13 && n(age) <= 100 && n(height) >= 120 && n(height) <= 230 && n(weight) >= 30 && n(weight) <= 300;
  const valid1 = n(targetWeight) >= 30 && n(targetWeight) <= 300;

  const t = useMemo(() => (valid0 && valid1 ? computeTargets({
    age: n(age), gender, height: n(height), weight: n(weight), targetWeight: n(targetWeight), activityLevel: activity,
  }) : null), [age, gender, height, weight, targetWeight, activity, valid0, valid1]);

  const go = (d: 1 | -1) => { setErr(''); setDir(d); setStep(s => s + d); tap('light'); };

  const connectWatch = async () => {
    setWatch('busy');
    try {
      const a = await checkAvailability();
      if (!a.ok) { setWatch('fail'); return; }
      const { granted } = await requestPermissions();
      setWatch(granted.length ? 'ok' : 'fail');
    } catch { setWatch('fail'); }
  };

  const finish = async () => {
    if (!t) return;
    setSaving(true);
    setErr('');
    const profile = {
      uid,
      email: auth.currentUser?.email || '',
      displayName: name.trim().slice(0, 100),
      age: n(age), gender, height: n(height), weight: n(weight), targetWeight: n(targetWeight),
      activityLevel: activity,
      goal: n(targetWeight) < n(weight) ? 'Kilo Verme' : n(targetWeight) > n(weight) ? 'Kilo Alma' : 'Koruma',
      bmi: t.bmi, tdee: t.tdee, calGoal: t.calGoal, calorieGoal: t.calGoal, macros: t.macros,
      idealWeight: t.idealWeight, idealMin: t.idealMin, idealMax: t.idealMax,
      profileConfirmed: true,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem('vitacore_username', profile.displayName);
    localStorage.setItem('vitacore_profile_macros', JSON.stringify(t.macros));
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({
      uid, age: profile.age, gender, height: profile.height, weight: profile.weight, targetWeight: profile.targetWeight, activityLevel: activity,
    }));
    window.dispatchEvent(new Event(PROFILE_EVENT));
    try {
      await settle(setDoc(doc(db, 'users', uid), profile, { merge: true })); // internetsizken sıraya alınır, rehber takılmaz
    } catch (e) {
      // Çevrimdışıysa Firestore sıraya alır; kural hatasında yerel kayıt yine de geçerli
      console.warn('[onboarding] profil buluta yazılamadı', e);
    }
    localStorage.setItem(onboardedKey(uid), '1');
    tap('success');
    setSaving(false);
    onDone(profile.displayName, t.calGoal, t.macros, profile.weight);
    // Hatırlatmalar arka planda kurulur; izin ekranı açılsa bile hedef çoktan uygulanmış olur
    if (reminders) {
      requestReminderPermission()
        .then((ok) => (ok ? saveReminderSettings({ ...getReminderSettings(), water: true, protein: true, move: true, weekly: true }) : undefined))
        .catch(() => { /* izin yok */ });
    }
  };

  const goalIcon = !valid0 || !valid1 ? Minus : n(targetWeight) < n(weight) ? TrendingDown : n(targetWeight) > n(weight) ? TrendingUp : Minus;
  const GoalIcon = goalIcon;

  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-[#18251D]/60 backdrop-blur-sm">
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="onb w-full sm:max-w-lg bg-[#FFFFFF] text-[#1B1E19] rounded-t-[32px] sm:rounded-[32px] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {/* İlerleme */}
        <div className="px-6 pt-6 flex items-center gap-2">
          {[0, 1, 2].map(i => (
            <div key={i} className="h-1.5 flex-1 rounded-full bg-[#EDF0EE] overflow-hidden">
              <motion.div className="h-full bg-[#2E5B43]" initial={false} animate={{ width: step >= i ? '100%' : '0%' }} transition={{ duration: 0.35 }} />
            </div>
          ))}
          <button onClick={onSkip} className="ml-2 text-xs font-semibold text-[#63675F] hover:text-[#4A4F47] cursor-pointer shrink-0">Şimdilik geç</button>
        </div>

        <div className="relative flex-1 overflow-y-auto overflow-x-hidden px-6 py-6">
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div
              key={step}
              custom={dir}
              initial={{ x: dir * 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: dir * -40, opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              {step === 0 && (
                <div className="space-y-4">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight">Seni tanıyalım 👋</h2>
                    <p className="text-sm text-[#555A52] mt-1">Kalori ve makro hedeflerin bu bilgilerle hesaplanır.</p>
                  </div>
                  <div>
                    <span className={label}>Adın</span>
                    <input className={field} value={name} onChange={e => setName(e.target.value)} placeholder="Adın" autoComplete="given-name" />
                  </div>
                  <div>
                    <span className={label}>Cinsiyet</span>
                    <div className="grid grid-cols-2 gap-2">
                      {['Erkek', 'Kadın'].map(g => (
                        <button key={g} onClick={() => { setGender(g); tap('light'); }}
                          className={`py-3.5 rounded-2xl font-semibold cursor-pointer transition-colors ${gender === g ? 'bg-[#1B1E19] text-[#FFFFFF]' : 'bg-[#F4F6F5] text-[#4A4F47]'}`}>{g}</button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div><span className={label}>Yaş</span><input className={field} inputMode="numeric" value={age} onChange={e => setAge(e.target.value)} placeholder="25" /></div>
                    <div><span className={label}>Boy (cm)</span><input className={field} inputMode="numeric" value={height} onChange={e => setHeight(e.target.value)} placeholder="175" /></div>
                    <div><span className={label}>Kilo (kg)</span><input className={field} inputMode="decimal" value={weight} onChange={e => setWeight(e.target.value)} placeholder="75" /></div>
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-4">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight">Hedefin ne? 🎯</h2>
                    <p className="text-sm text-[#555A52] mt-1">Hedef kilona ve hareket düzenine göre günlük hedefin çıkar.</p>
                  </div>
                  <div>
                    <span className={label}>Hedef kilo (kg)</span>
                    <input className={field} inputMode="decimal" value={targetWeight} onChange={e => setTargetWeight(e.target.value)} placeholder={weight || '70'} />
                  </div>
                  <div>
                    <span className={label}>Hareket düzeyin</span>
                    <div className="space-y-1.5">
                      {ACTIVITY_LEVELS.map(a => (
                        <button key={a.id} onClick={() => { setActivity(a.id); tap('light'); }}
                          className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-left cursor-pointer transition-colors ${activity === a.id ? 'bg-[#1B1E19] text-[#FFFFFF]' : 'bg-[#F4F6F5] text-[#2E322C]'}`}>
                          <span className="text-sm font-semibold">{a.label}</span>
                          <span className={`text-xs ${activity === a.id ? 'text-[#C9CCC5]' : 'text-[#63675F]'}`}>{a.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {t && (
                    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-[#DCE8DE] p-4">
                      <div className="flex items-center gap-2 text-[#2E5B43] text-xs font-bold"><GoalIcon className="w-4 h-4" /> Günlük hedefin</div>
                      <p className="text-3xl font-extrabold text-[#1B1E19] mt-1">{t.calGoal.toLocaleString(LOCALE)} <span className="text-base font-semibold text-[#4A4F47]">kcal</span></p>
                      <p className="text-xs text-[#4A4F47] mt-1">Protein {t.macros.protein} g · Karbonhidrat {t.macros.carbs} g · Yağ {t.macros.fat} g · VKİ {t.bmi}</p>
                    </motion.div>
                  )}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight">Son dokunuşlar</h2>
                    <p className="text-sm text-[#555A52] mt-1">İstersen şimdi, istersen sonra ayarlardan.</p>
                  </div>
                  <div className="rounded-2xl bg-[#F4F6F5] p-4 flex items-center gap-3">
                    <span className="w-10 h-10 rounded-full bg-[#E7E1F5] text-[#6D4FC2] flex items-center justify-center shrink-0"><Watch className="w-5 h-5" /></span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold">Akıllı saat</p>
                      <p className="text-xs text-[#555A52]">
                        {isNativeApp()
                          ? watch === 'ok' ? 'Bağlandı. Adım, uyku ve nabız okunacak.' : watch === 'fail' ? 'Bağlanamadı; sonra Özet ekranından deneyebilirsin.' : 'Adım, uyku, nabız ve antrenmanları oku'
                          : 'Saat verisi yalnızca mobil uygulamada okunur.'}
                      </p>
                    </div>
                    {isNativeApp() && watch !== 'ok' && (
                      <button onClick={connectWatch} disabled={watch === 'busy'} className="px-3.5 py-2 rounded-full bg-[#1B1E19] text-[#FFFFFF] text-xs font-bold cursor-pointer disabled:opacity-60">
                        {watch === 'busy' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Bağla'}
                      </button>
                    )}
                    {watch === 'ok' && <Check className="w-5 h-5 text-[#2E5B43]" />}
                  </div>
                  <button onClick={() => { setReminders(r => !r); tap('light'); }} className="w-full rounded-2xl bg-[#F4F6F5] p-4 flex items-center gap-3 text-left cursor-pointer">
                    <span className="w-10 h-10 rounded-full bg-[#DDEBF2] text-[#1F6E96] flex items-center justify-center shrink-0"><Bell className="w-5 h-5" /></span>
                    <span className="flex-1">
                      <span className="block text-sm font-bold">Akıllı hatırlatmalar</span>
                      <span className="block text-xs text-[#555A52]">Su, protein açığı ve hareketsizlik uyarıları</span>
                    </span>
                    <span className={`w-11 h-6 rounded-full p-0.5 transition-colors ${reminders ? 'bg-[#2E5B43]' : 'bg-[#CDD3CF]'}`}>
                      <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${reminders ? 'translate-x-5' : ''}`} />
                    </span>
                  </button>
                  {err && <p className="text-xs text-[#C23A50]">{err}</p>}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="px-6 pb-6 pt-2 flex items-center gap-2">
          {step > 0 && (
            <button onClick={() => go(-1)} aria-label="Geri" className="w-14 h-14 rounded-full bg-[#F4F6F5] text-[#2E322C] flex items-center justify-center cursor-pointer">
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <button
            onClick={() => (step < 2 ? go(1) : finish())}
            disabled={(step === 0 && !valid0) || (step === 1 && !valid1) || saving}
            className="flex-1 h-14 rounded-full bg-[#1B1E19] text-[#FFFFFF] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-35 transition-opacity"
          >
            {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : step < 2 ? <>Devam <ArrowRight className="w-5 h-5" /></> : <>Başlayalım <Check className="w-5 h-5" /></>}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
