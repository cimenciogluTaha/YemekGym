import { useAuth } from '../contexts/AuthContext';
import VerifyEmailBanner from './VerifyEmailBanner';
import { useTheme } from '../contexts/ThemeContext';
import { useNotification } from '../contexts/NotificationContext';
import { useNutrition } from '../contexts/NutritionContext';
import { useRecipes } from '../contexts/RecipeContext';
import { useState, useEffect, useMemo, useRef, useCallback, FormEvent, lazy, Suspense, type ReactNode } from 'react';
import { Shield, Flame, Droplet, Dumbbell, Apple, Crown, Plus, Trash2, ChevronRight, Check, UtensilsCrossed, Footprints, Scale, TrendingUp, Zap, User, Clock, Settings, ChevronDown, Info, Clipboard, Mic, Camera, LogOut, Sun, Moon, LayoutGrid, CalendarDays, ChefHat, Trophy, Bell, MessageCircle, Search, MoreHorizontal, RotateCw, X, Target } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { tap, listenShortcuts, updateWidget, takeWidgetWater } from '../utils/native';
import { initPush, clearPushToken } from '../utils/push';
import { App as CapApp } from '@capacitor/app';
import { useMobileGestures } from '../hooks/useMobileGestures';
import { pullLogs, readLog, streak as logStreak } from '../utils/logStore';
import { PRELOADED_RECIPES, PRELOADED_WORKOUTS_LIST } from '../data';
import { Recipe, Workout, DailyLog, ActiveTab, MuscleGroup, FoodLogItem, ExerciseLogItem } from '../types';

// Real-time Firebase Authentication & Firestore doc sync endpoints
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc as fsDoc, getDoc as fsGetDoc, setDoc as fsSetDoc } from 'firebase/firestore';
import Onboarding, { onboardedKey } from './Onboarding';
import { useBackClose, listenBackButton } from '../utils/backButton';
import UpdateBanner from './UpdateBanner';
import toast from 'react-hot-toast';
import ConsentGate from './ConsentGate';
import LiquidNav from './LiquidNav';
import ThemeSwitch from './micro/ThemeSwitch';
import HoldToDelete from './micro/HoldToDelete';
import { hasValidConsent } from '../utils/account';

// Modular Healthy living child tabs
import ActiveWorkoutSession from './ActiveWorkoutSession';
import { recordSession, readLifts, readSetLog, STRENGTH_KEY, SET_LOG_KEY } from '../utils/training';
import { markWorked } from '../utils/bodyRegions';
import FastingTracker from './FastingTracker';
import DailySupplements from './DailySupplements';

// Ekstra modüller
import WaveWaterTracker from './WaveWaterTracker';
import DeviceSync from './DeviceSync';
import WeeklyPlanTab, { TodayPlanCard } from './WeeklyPlanTab';
import { QuickAddCard, WeeklyReportCard } from './HabitCards';
import RemindersCard from './RemindersCard';
import RamadanCard, { shouldShowRamadanCard } from './RamadanCard';
import { RAMADAN_EVENT } from '../utils/ramadan';
import { todayActiveCalories } from '../utils/health';
import { updateSmartReminders, scheduleCookReminder, scheduleExpiryReminder, scheduleRamadan, rescheduleAfterLanguageChange } from '../utils/reminders';
import { openPath } from '../utils/deepLink';
import { NotificationBanner } from './NotificationBanner';
import { cleanMicros, type Micros } from '../utils/micros';
import { callAI } from '../utils/aiClient';
import { LOCALE, SPEECH_LANG, t } from '../i18n';
import { PRIVACY_URL } from '../utils/account';

// Açılışta gerekmeyen ekranlar ilk açıldıklarında yüklenir (daha hızlı başlangıç, daha küçük ilk paket)
const Auth = lazy(() => import('./Auth'));
const ProfileTab = lazy(() => import('./ProfileTab'));
const LeaderboardTab = lazy(() => import('./LeaderboardTab'));
const PhotoAnalysisTab = lazy(() => import('./PhotoAnalysisTab'));
const FitnessTab = lazy(() => import('./FitnessTab'));
const InteractiveBody3D = lazy(() => import('./InteractiveBody3D'));
const CommunityRecipes = lazy(() => import('./CommunityRecipes'));
const DashboardStats = lazy(() => import('./DashboardStats'));
const BreathingZone = lazy(() => import('./BreathingZone'));
const SleepRecovery = lazy(() => import('./SleepRecovery'));
const SmartFridgePlanner = lazy(() => import('./SmartFridgePlanner'));
const VoiceCoach = lazy(() => import('./VoiceCoach'));
const PremiumHub = lazy(() => import('./PremiumHub'));
const WorkoutTracker = lazy(() => import('./WorkoutTracker'));
const TrendsPanel = lazy(() => import('./TrendsPanel'));
const AdminPanel = lazy(() => import('./AdminPanel'));

const VITACORE_LOGO = "/logo-128.webp";

const NAV_ITEMS: { id: ActiveTab; label: string; icon: any }[] = [
  { id: 'dashboard', label: 'Özet', icon: LayoutGrid },
  { id: 'plan', label: 'Haftalık program', icon: CalendarDays },
  { id: 'recipes', label: 'Yemek & Dolap', icon: ChefHat },
  { id: 'voice', label: 'Koç & Sesli kayıt', icon: Mic },
  { id: 'photos', label: 'Fotoğrafla kaydet', icon: Camera },
  { id: 'workouts', label: 'Antrenman', icon: Dumbbell },
  { id: 'social', label: 'Liderlik tablosu', icon: Trophy },
  { id: 'premium', label: 'Ekstralar', icon: Crown },
];

const TAB_TITLES: Partial<Record<ActiveTab, { title: string; subtitle: string }>> = {
  dashboard: { title: 'Özet', subtitle: 'Bugünkü beslenme, aktivite ve saat verilerine göz at' },
  plan: { title: 'Haftalık Program', subtitle: 'Sana özel diyet ve antrenman planı' },
  recipes: { title: 'Yemek & Dolap', subtitle: 'Tarifler, akıllı dolap ve topluluk' },
  voice: { title: 'Koç & Sesli Kayıt', subtitle: 'Koçunla konuş ya da yediklerini söyleyerek kaydet' },
  workouts: { title: 'Antrenman', subtitle: 'Bölgesel antrenmanlar ve kişisel plan' },
  profile: { title: 'Profil & Makro', subtitle: 'Vücut bilgilerin ve günlük hedeflerin' },
  social: { title: 'Liderlik Tablosu', subtitle: 'Arkadaşların ve haftalık sıralama' },
  premium: { title: 'Ekstralar', subtitle: 'Uyku, barkod, ilerleme, rapor ve daha fazlası' },
  photos: { title: 'Fotoğraf Analizi', subtitle: 'Tabağının fotoğrafından kalori' },
  fridge: { title: 'Akıllı Dolap', subtitle: 'Elindeki malzemelerle tarif' },
};

const MOBILE_NAV: { id: ActiveTab | 'more'; label: string; icon: any }[] = [
  { id: 'dashboard', label: 'Özet', icon: LayoutGrid },
  { id: 'plan', label: 'Program', icon: CalendarDays },
  { id: 'voice', label: 'Koç', icon: Mic },
  { id: 'workouts', label: 'Antrenman', icon: Dumbbell },
  { id: 'more', label: 'Daha fazla', icon: MoreHorizontal },
];

const SWIPE_ORDER: ActiveTab[] = ['dashboard', 'plan', 'voice', 'workouts'];
// Sekme geçişinde içeriğin hangi yönden kayacağı için sıra
const TAB_ORDER: string[] = ['dashboard', 'plan', 'voice', 'workouts', 'recipes', 'photos', 'social', 'premium', 'profile'];

const MORE_ITEMS: { id: ActiveTab; label: string; icon: any; tint: string }[] = [
  { id: 'recipes', label: 'Yemek & Dolap', icon: ChefHat, tint: 'bg-[#F6E7D4] text-[#B4641C]' },
  { id: 'social', label: 'Liderlik', icon: Trophy, tint: 'bg-[#F3EDC9] text-[#8A6E0C]' },
  { id: 'premium', label: 'Ekstralar', icon: Crown, tint: 'bg-[#E7E1F5] text-[#6D4FC2]' },
  { id: 'profile', label: 'Profil & Makro', icon: User, tint: 'bg-[#DCE8DE] text-[#2E5B43]' },
];

const SEARCH_TARGETS: { tab: ActiveTab; keys: string[] }[] = [
  { tab: 'plan', keys: ['program', 'plan', 'haftalık', 'diyet'] },
  { tab: 'recipes', keys: ['tarif', 'yemek', 'dolap', 'buzdolabı'] },
  { tab: 'voice', keys: ['koç', 'ses', 'sesli', 'kayıt', 'log', 'öğün'] },
  { tab: 'workouts', keys: ['antrenman', 'spor', 'fitness', 'egzersiz'] },
  { tab: 'profile', keys: ['profil', 'makro', 'kilo', 'boy'] },
  { tab: 'social', keys: ['lider', 'arkadaş', 'sıralama', 'düello'] },
  { tab: 'premium', keys: ['barkod', 'uyku', 'rapor', 'ilerleme', 'alışveriş', 'ekstra'] },
  { tab: 'dashboard', keys: ['özet', 'saat', 'adım', 'nabız', 'eğilim', 'hatırlat'] },
];

/**
 * Sekmeyi ilk açılıştan sonra DOM'da gizli tutar. Gizliyken aynı öğe referansı döndürülür,
 * React alt ağacı yeniden çizmez; geri dönüş anında görünür olur (yeniden kurulum yok).
 * Kamera/mikrofon kullanan sekmelerde KULLANMA (gizliyken açık kalırlar).
 */
function KeepAlive({ active, className, children }: { active: boolean; className?: string; children: ReactNode }) {
  const visited = useRef(false);
  const cached = useRef<ReactNode>(null);
  if (active) { visited.current = true; cached.current = children; }
  if (!visited.current) return null;
  return <div hidden={!active} className={active ? className : undefined}>{cached.current}</div>;
}

export default function MainLayout() {
  const { theme, setTheme } = useTheme();
  const { currentUser, checkingAuth, userName, setUserName, logout } = useAuth();
  const { notification, triggerNotification, clearNotification } = useNotification();
  const { dailyLog, setDailyLog, todayStr } = useNutrition();
  const { recipesList, setRecipesList } = useRecipes();

  // --- LOCAL PERSISTENCE STATE ---
  const [currentWeight, setCurrentWeight] = useState<number>(() => {
    // Hiç tartı kaydı yoksa profilde girilen kilo kullanılır
    let profileWeight = 0;
    try { profileWeight = Number(JSON.parse(localStorage.getItem('vitacore_user_profile') || '{}').weight) || 0; } catch { /* yok say */ }
    return Number(localStorage.getItem('vitacore_current_weight')) || profileWeight || 72.5;
  });

  const handleWeightUpdated = (newW: number) => {
    setCurrentWeight(newW);
    localStorage.setItem('vitacore_current_weight', newW.toString());
  };

  const handleThemeChange = (newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
  };

  const [logoError, setLogoError] = useState(false);
  // Eski ikinci logo ekranı (1,9 sn) kapalı: açılış animasyonu SplashIntro'da; bu, açılışı uzatıyordu
  const [showSplash, setShowSplash] = useState(false);
  useEffect(() => {
    if (!showSplash) return;
    try { sessionStorage.setItem('vitacore_splash_seen', '1'); } catch { /* yok say */ }
    const t = setTimeout(() => setShowSplash(false), 1900);
    return () => clearTimeout(t);
  }, [showSplash]);
  const [navQuery, setNavQuery] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const goTab = (t: ActiveTab) => {
    tap('light');
    setMoreOpen(false);
    if (t === 'photos') { setActiveTab('recipes'); setRecipesSubTab('photo'); }
    else setActiveTab(t);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Track user-added custom workouts
  const [customWorkouts, setCustomWorkouts] = useState<Workout[]>([]);

  // Selected Tab
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [workoutSubTab, setWorkoutSubTab] = useState<'trainer' | 'library'>('trainer');
  const [recipesSubTab, setRecipesSubTab] = useState<'catalog' | 'fridge' | 'community' | 'photo'>('catalog');

  // Telefon: kaydırarak sekme değiştir, en üstte aşağı çekip yenile
  const { pull, refreshing } = useMobileGestures({
    enabled: true,
    onSwipe: (dir) => {
      const i = SWIPE_ORDER.indexOf(activeTab);
      if (i < 0) return;
      const next = SWIPE_ORDER[i + dir];
      if (next) goTab(next);
    },
    onRefresh: async () => {
      tap('medium');
      window.dispatchEvent(new Event('yemekgym:refresh'));
      const uid = auth.currentUser?.uid;
      if (uid) {
        try {
          const changed = await pullLogs(uid, 14);
          const today = dailyLog.date;
          if (changed.includes(today)) { const f = readLog(today); if (f) setDailyLog(prev => ({ ...prev, ...f })); }
        } catch { /* çevrimdışı */ }
      }
      await new Promise(r => setTimeout(r, 600));
    },
  });

  // Widget'ın "+su" düğmesiyle uygulama kapalıyken eklenen suyu günlüğe aktar (açılışta ve öne gelince)
  const logDateRef = useRef(dailyLog.date);
  logDateRef.current = dailyLog.date;
  useEffect(() => {
    const apply = async () => {
      const items = await takeWidgetWater();
      let total = 0;
      for (const { date, ml } of items) {
        if (date === logDateRef.current) {
          total += ml;
          setDailyLog(prev => ({ ...prev, waterConsumed: Math.min(prev.waterConsumed + ml, 7500) }));
        } else {
          // Başka güne ait (widget dün kullanıldı): o günün kaydına yaz
          try {
            const k = `vitacore_log_${date}`;
            const old = JSON.parse(localStorage.getItem(k) || 'null');
            if (old) localStorage.setItem(k, JSON.stringify({ ...old, waterConsumed: Math.min((old.waterConsumed || 0) + ml, 7500) }));
          } catch { /* yok say */ }
        }
      }
      if (total > 0) triggerNotification(`💧 Widget'tan eklenen ${total} ml su kaydedildi.`);
    };
    apply();
    let h: { remove: () => void } | null = null;
    CapApp.addListener('appStateChange', ({ isActive }) => { if (isActive) apply(); }).then(x => { h = x; }).catch(() => {});
    return () => h?.remove();
  }, []);

  // Yönetici paneli düğmesi yalnızca admins/{uid} belgesi olan, e-postası doğrulanmış hesapta görünür.
  // Gerçek yetki denetimi Firestore kurallarındadır.
  useEffect(() => {
    setIsAdmin(false);
    if (!currentUser?.uid || !currentUser.emailVerified) return;
    if (!currentUser.providerData.some(p => p.providerId === 'google.com')) return;
    let alive = true;
    import('../utils/admin').then(m => m.checkIsAdmin(currentUser.uid)).then(ok => { if (alive) setIsAdmin(ok); });
    return () => { alive = false; };
  }, [currentUser?.uid, currentUser?.emailVerified]);

  // Anlık bildirimler: izin zaten verilmişse kaydol; bildirime dokununca ilgili sekmeyi aç
  useEffect(() => {
    if (!currentUser?.uid) return;
    initPush(
      currentUser.uid,
      (tab) => setActiveTab((TAB_ORDER.includes(tab) ? tab : 'social') as ActiveTab),
      (title, body) => toast(`${title}${body ? ` — ${body}` : ''}`, { icon: '🔔', duration: 5000 }),
    );
  }, [currentUser?.uid]);

  // Uygulama kısayolları / widget / ?action= bağlantıları
  useEffect(() => listenShortcuts((a, source) => {
    if (a === 'water') {
      setDailyLog(prev => ({ ...prev, waterConsumed: Math.min(prev.waterConsumed + 250, 7500) }));
      tap('success');
      setActiveTab('dashboard');
      if (source === 'notification') { triggerNotification('💦 +250 ml su eklendi.'); return; }
      // Bağlantı/kısayol başka bir uygulamadan da açılabilir: onay yerine "Geri al" sun
      toast((tt) => (
        <span className="flex items-center gap-3">
          💦 +250 ml su eklendi
          <button
            type="button"
            className="font-bold text-emerald-600 underline"
            onClick={() => {
              setDailyLog(prev => ({ ...prev, waterConsumed: Math.max(prev.waterConsumed - 250, 0) }));
              toast.dismiss(tt.id);
            }}
          >Geri al</button>
        </span>
      ), { duration: 6000, id: 'water-undo' });
    } else if (a === 'photo') { setActiveTab('recipes'); setRecipesSubTab('photo'); }
    else if (a === 'log' || a === 'coach') setActiveTab('voice');
    else if (a === 'cook') { openPath('shopping/menu'); setActiveTab('premium'); }
    else setActiveTab('dashboard');
  }), []);


  // Custom Goal Adjustment Panel
  const [showSettings, setShowSettings] = useState(false);

  // Android geri tuşu: pencereler → Özet → "tekrar bas" ile çıkış
  useBackClose(moreOpen, () => setMoreOpen(false));
  useBackClose(showAdmin, () => setShowAdmin(false));
  useBackClose(showSettings, () => setShowSettings(false));
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  useEffect(() => listenBackButton(
    () => { if (activeTabRef.current !== 'dashboard') { setActiveTab('dashboard'); return true; } return false; },
    () => toast('Çıkmak için tekrar geri bas', { id: 'exit-hint', duration: 2000 }),
  ), []);

  const [settingsForm, setSettingsForm] = useState({
    calorieGoal: dailyLog.calorieGoal,
    waterLimit: dailyLog.waterLimit,
    stepsGoal: dailyLog.stepsGoal,
    userName: userName
  });

  // AI Chef Generator Form
  const [aiRecipeIngredients, setAiRecipeIngredients] = useState('');
  const [aiRecipeMealType, setAiRecipeMealType] = useState('Herhangi');
  const [aiRecipeGoal, setAiRecipeGoal] = useState('Kas Kazanımı');
  const [aiRecipeDietType, setAiRecipeDietType] = useState('Dengeli');
  const [isGeneratingRecipe, setIsGeneratingRecipe] = useState(false);
  const [aiRecipeError, setAiRecipeError] = useState('');

  // Voice Recognition & Image Upload states for Recipe Tab
  const [recipeImageBase64, setRecipeImageBase64] = useState<string | null>(null);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [isListeningIngredients, setIsListeningIngredients] = useState(false);

  const startListeningIngredients = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      triggerNotification("🎙️ Tarayıcınız ses tanıma özelliğini desteklemiyor. Güncel Chrome veya Safari kullanabilirsiniz.");
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = SPEECH_LANG;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListeningIngredients(true);
        triggerNotification("🎙️ Dinleme başladı, mutfaktaki malzemeleri söyleyebilirsiniz...");
      };

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error);
        setIsListeningIngredients(false);
        if (event.error === 'not-allowed') {
          triggerNotification("🎙️ Mikrofon izni her zaman açık olmalı. Adres çubuğundan izin verin.");
        } else {
          triggerNotification(`🎙️ Hata oluştu: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListeningIngredients(false);
      };

      recognition.onresult = (event: any) => {
        const text = event.results[0][0].transcript;
        if (text) {
          setAiRecipeIngredients(prev => prev ? `${prev}, ${text}` : text);
          triggerNotification(`🎙️ Dinlenen: "${text}" ekledim!`);
        }
      };

      recognition.start();
    } catch (err) {
      console.error(err);
      setIsListeningIngredients(false);
    }
  };

  const handleRecipeImageUpload = (file: File) => {
    if (!file.type.startsWith('image/')) {
      triggerNotification("Lütfen geçerli bir resim dosyası yükleyin.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      triggerNotification("Seçilen resim çok büyük. Lütfen 5MB'dan küçük bir resim seçin.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setRecipeImageBase64(reader.result as string);
      triggerNotification("📸 Görsel yüklendi! Malzemeler görselden de tanınacak.");
    };
    reader.onerror = () => {
      triggerNotification("Dosya okunurken bir hata oluştu.");
    };
    reader.readAsDataURL(file);
  };

  // AI Personal Trainer Form
  const [aiWorkoutRegion, setAiWorkoutRegion] = useState<MuscleGroup>('karin');
  const [aiWorkoutDuration, setAiWorkoutDuration] = useState('20');
  const [aiWorkoutLevel, setAiWorkoutLevel] = useState('Orta Seviye');
  const [isGeneratingWorkout, setIsGeneratingWorkout] = useState(false);
  const [aiWorkoutError, setAiWorkoutError] = useState('');

  // Active / Selected details modal
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(recipesList[0] || null);
  const [selectedWorkout, setSelectedWorkout] = useState<Workout | null>(PRELOADED_WORKOUTS_LIST[0] || null);
  const [activeWorkoutSession, setActiveWorkoutSession] = useState<Workout | null>(null);

  // Active custom filtered muscle group for preset workouts browser
  const [activeWorkoutMuscleFilter, setActiveWorkoutMuscleFilter] = useState<string>('all');

  // Sparkle active notification messages
  // Using notification context instead of local state

  // --- HANDLERS ---
  // Hydrator Adders
  const handleAddWater = (amountMl: number) => {
    setDailyLog(prev => ({
      ...prev,
      waterConsumed: Math.max(0, Math.min(prev.waterConsumed + amountMl, 7500))
    }));
    if (amountMl > 0) {
      triggerNotification(`💦 +${amountMl} ml Su eklendi! Harika gidiyorsun.`);
    } else if (amountMl < 0) {
      triggerNotification(`💧 ${Math.abs(amountMl)} ml Su azaltıldı.`);
    }
  };

  const handleResetWater = () => {
    setDailyLog(prev => ({ ...prev, waterConsumed: 0 }));
    triggerNotification(`💧 Su tüketimi sıfırlandı. Yeni bardaklar doldurulsun!`);
  };

  // Step Incrementer
  const handleAddSteps = (amount: number) => {
    setDailyLog(prev => ({
      ...prev,
      stepsCount: Math.max(0, prev.stepsCount + amount)
    }));
  };

  // Delete log items
  const handleDeleteFoodLog = (id: string) => {
    const deleted = dailyLog.foodLogs.find(f => f.id === id);
    setDailyLog(prev => ({
      ...prev,
      foodLogs: prev.foodLogs.filter(item => item.id !== id)
    }));
    if (deleted) triggerNotification(`🗑️ "${deleted.name}" besin kaydı silindi.`);
  };

  const handleDeleteExerciseLog = (id: string) => {
    const deleted = dailyLog.exerciseLogs.find(e => e.id === id);
    setDailyLog(prev => ({
      ...prev,
      exerciseLogs: prev.exerciseLogs.filter(item => item.id !== id)
    }));
    if (deleted) triggerNotification(`🗑️ "${deleted.name}" egzersiz kaydı silindi.`);
  };

  // Kalori hedefi değişince buluttaki profile de yaz: profili onaylı hesaplarda açılışta
  // buluttaki calGoal yerel hedefin üzerine yazılır; yazılmazsa değişiklik bir sonraki açılışta geri döner.
  const saveCalorieGoalToCloud = (kcal: number) => {
    const uid = currentUser?.uid;
    if (!uid || goalUnset || !(kcal >= 1000 && kcal <= 6000)) return;
    fsSetDoc(fsDoc(db, 'users', uid), { calGoal: kcal, calorieGoal: kcal, updatedAt: new Date().toISOString() }, { merge: true })
      .catch(() => { /* çevrimdışı: yerel hedef yine geçerli */ });
  };

  // Save Settings panel
  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault();
    const kcal = Number(settingsForm.calorieGoal) || 2500;
    setDailyLog(prev => ({
      ...prev,
      calorieGoal: kcal,
      waterLimit: Number(settingsForm.waterLimit) || 3000,
      stepsGoal: Number(settingsForm.stepsGoal) || 10000
    }));
    if (kcal !== dailyLog.calorieGoal) saveCalorieGoalToCloud(kcal);
    setUserName(settingsForm.userName || 'Kullanıcı');
    setShowSettings(false);
    triggerNotification("⚙️ Günlük hedefleriniz ve profil ayarlarınız başarıyla güncellendi!");
  };

  const handleProfileSynced = (name: string, calLimit: number, waterGoal: number) => {
    setUserName(name);
    setGoalUnset(false);
    setDailyLog(prev => ({
      ...prev,
      calorieGoal: calLimit,
      waterLimit: waterGoal
    }));
  };

  // İlk açılış rehberi: profil hiç onaylanmadıysa göster
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [needsConsent, setNeedsConsent] = useState(false);
  // İçerik kayma yönü: önceki sekmeye göre sağdan mı soldan mı
  const prevTabRef = useRef<string>(activeTab);
  const slideDir = useMemo(() => {
    const prev = prevTabRef.current;
    prevTabRef.current = activeTab;
    if (prev === activeTab) return 0;
    return TAB_ORDER.indexOf(activeTab) >= TAB_ORDER.indexOf(prev) ? 1 : -1;
  }, [activeTab]);
  const [goalUnset, setGoalUnset] = useState(false);
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid) { setShowOnboarding(false); setNeedsConsent(false); return; }
    const snoozeUntil = Number(localStorage.getItem(`yemekgym_onboarding_snooze_${uid}`) || 0);
    const skipped = !!localStorage.getItem(onboardedKey(uid)) || !!sessionStorage.getItem('vitacore_onboarding_skipped') || snoozeUntil > Date.now();
    let cancelled = false;
    fsGetDoc(fsDoc(db, 'users', uid))
      .then((snap) => {
        if (cancelled) return;
        const data = snap.exists() ? snap.data() : null;
        // Kayıt formunda rıza verildiyse belge henüz yazılmamış olabilir
        const justSignedUp = !!sessionStorage.getItem('vitacore_pending_consent');
        setNeedsConsent(!hasValidConsent(data) && !justSignedUp);
        setGoalUnset(!data?.profileConfirmed);
        if (data?.profileConfirmed) {
          localStorage.setItem(onboardedKey(uid), '1');
          // Kayıtlı kalori hedefini ve makroları bu cihaza uygula
          const goal = Number(data.calGoal || data.calorieGoal);
          if (goal >= 1000 && goal <= 6000) setDailyLog(prev => (prev.calorieGoal === goal ? prev : { ...prev, calorieGoal: goal }));
          if (data.macros) localStorage.setItem('vitacore_profile_macros', JSON.stringify(data.macros));
        } else if (!skipped) setShowOnboarding(true);
      })
      .catch(() => { /* çevrimdışı: sonra tekrar denenir */ });
    return () => { cancelled = true; };
  }, [currentUser?.uid]);

  const handleSignOut = async () => {
    try {
      await clearPushToken(auth.currentUser?.uid);
      await signOut(auth);
      triggerNotification("🚪 Güvenli çıkış yapıldı.");
    } catch (err: any) {
      console.error("Sign out error:", err);
    }
  };

  // Complete a whole preset workout & log immediately
  const handleLogWholeWorkout = (workout: Workout) => {
    const timeNow = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    const logItem: ExerciseLogItem = {
      id: Date.now().toString(),
      name: `${workout.workoutName} (${workout.targetRegion})`,
      duration: workout.totalDuration,
      caloriesBurned: workout.caloriesBurned,
      time: timeNow
    };

    setDailyLog(prev => ({
      ...prev,
      exerciseLogs: [logItem, ...prev.exerciseLogs]
    }));

    triggerNotification(`🔥 Müthiş! "${workout.workoutName}" bitti ve ${workout.caloriesBurned} kcal yakılan haneye işlendi.`);
  };

  const handleLogAnalyzedMeal = (mealName: string, calories: number, protein: number, carbs: number, fat: number, micros?: Micros) => {
    const timeNow = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    const logItem: FoodLogItem = {
      id: `photo-${Date.now()}`,
      name: mealName,
      calories: calories,
      protein: protein,
      carbs: carbs,
      fat: fat,
      time: timeNow,
      ...(cleanMicros(micros) ? { micros: cleanMicros(micros) } : {}),
    };

    setDailyLog(prev => ({
      ...prev,
      foodLogs: [logItem, ...prev.foodLogs]
    }));
  };

  const handleAddParsedFoods = (foods: any[]) => {
    const cleanFoods: FoodLogItem[] = foods.map((f, idx) => ({
      id: f.id || `voice-${Date.now()}-${idx}`,
      name: f.name,
      calories: f.calories,
      protein: f.protein,
      carbs: f.carbs,
      fat: f.fat,
      time: f.time || new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
      ...(cleanMicros(f.micros) ? { micros: cleanMicros(f.micros) } : {}),
    }));

    setDailyLog(prev => ({
      ...prev,
      foodLogs: [...cleanFoods, ...prev.foodLogs]
    }));
  };

  const handleRemoveFoods = (ids: string[]) => {
    setDailyLog(prev => ({
      ...prev,
      foodLogs: prev.foodLogs.filter(f => !ids.includes(f.id))
    }));
  };

  const handleLogWorkout = (workoutName: string, durationMin: number, caloriesBurn: number) => {
    const timeNow = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    const logItem: ExerciseLogItem = {
      id: `fit-${Date.now()}`,
      name: workoutName,
      duration: durationMin,
      caloriesBurned: caloriesBurn,
      time: timeNow
    };

    setDailyLog(prev => ({
      ...prev,
      exerciseLogs: [logItem, ...prev.exerciseLogs]
    }));
  };

  // Add custom recipe to tracker (log calories)
  const handleLogRecipeAsMeal = (recipe: Recipe) => {
    const timeNow = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    const logItem: FoodLogItem = {
      id: Date.now().toString(),
      name: recipe.recipeName,
      calories: recipe.calories,
      protein: recipe.protein,
      carbs: recipe.carbs,
      fat: recipe.fat,
      time: timeNow
    };

    setDailyLog(prev => ({
      ...prev,
      foodLogs: [logItem, ...prev.foodLogs]
    }));

    triggerNotification(`🍽️ Tabak hazır! "${recipe.recipeName}" (${recipe.calories} kcal) günlüğe kaydedildi.`);
  };

  // --- GEMINI AI INTEGRATION API CALLS ---
  // 1. Generate Smart Healthy Recipe
  const generateAiRecipe = async () => {
    setIsGeneratingRecipe(true);
    setAiRecipeError('');
    try {
      const data = await callAI('generate-recipe', {
        ingredients: aiRecipeIngredients,
        mealType: aiRecipeMealType,
        fitnessGoal: aiRecipeGoal,
        dietType: aiRecipeDietType,
        image: recipeImageBase64
      });
      if (data.recipe) {
        const recipe: Recipe = data.recipe;
        
        // Auto trigger high priority Imagen picture painter
        try {
          const imgData = await callAI('generate-recipe-image', { recipeName: recipe.recipeName });
          if (imgData.imageUrl) {
            recipe.imageUrl = imgData.imageUrl;
          }
        } catch (imgErr) {
          console.error("Auto recipe photo painting failure:", imgErr);
        }

        // Append to current recipe list
        setRecipesList(prev => [recipe, ...prev]);
        setSelectedRecipe(recipe);
        setAiRecipeIngredients('');
        setRecipeImageBase64(null);
        triggerNotification(`🍽️ Özel "${recipe.recipeName}" tarifin hazır!`);
      } else {
        setAiRecipeError('Tarif türetilemedi. Lütfen daha belirgin malzemeler yazıp veya başka bir görsel yükleyip tekrar deneyiniz.');
      }
    } catch (e: any) {
      setAiRecipeError(`${e?.message || 'Yapay zekâya ulaşılamadı.'} Yerine hazır bir şablon gösteriliyor.`);
      
      // Fallback manual trigger depending on whether they uploaded an image or typed text
      if (recipeImageBase64) {
        const fallbackRecipe: Recipe = {
          recipeName: `Fotoğraftan Sote Edilmiş Fit Tavuk Tabağı (Çevrimdışı)`,
          prepTime: "25 dk",
          calories: 390,
          protein: 36,
          carbs: 18,
          fat: 11,
          ingredients: [
            "Fotoğrafta görülen taze tavuk göğsü",
            "Fotoğraftaki taze biber ve sebzeler",
            "1 yemek kaşığı Hakiki Sızma Zeytinyağı",
            "Kaya tuzu, taze kekik ve pul biber"
          ],
          steps: [
            "Fotoğraftaki tavukları ve taze sebzeleri jülyen şeklinde doğrayın.",
            "Zeytinyağı ile harlı bir tavada tavukları soteleyin, ortasında sebzeleri ekleyip çevirin.",
            "Baharatları ekleyerek servis tabağına alın. Yanına süzme yoğurt ekleyebilirsiniz."
          ],
          tips: "Fotoğraftaki malzemeler kas inşası için harika ve yüksek proteinli, az yağlı bir alternatif sunuyor."
        };
        setRecipesList(prev => [fallbackRecipe, ...prev]);
        setSelectedRecipe(fallbackRecipe);
        setRecipeImageBase64(null);
      } else {
        const mockName = `${aiRecipeIngredients.split(',')[0] || 'Pratik'} Sebze Sote`;
        const fallbackRecipe: Recipe = {
          recipeName: `${mockName} (Akıllı Alternatif)`,
          prepTime: "15 dk",
          calories: 310,
          protein: 16,
          carbs: 22,
          fat: 8,
          ingredients: aiRecipeIngredients ? aiRecipeIngredients.split(',').map(i => `1 porsiyon ${i.trim()}`) : ["Mevsim sebzeleri", "Zeytinyağı"],
          steps: [
            "Tüm malzemeleri dilimleyin.",
            "Yapışmaz teflon tavada zeytinyağı ile hafifçe soteleyin.",
            "Renklendirmek için taze baharat ve limon suyu sıkın."
          ],
          tips: "İnternet bağlantısı varken sana çok daha özel tarifler oluşturulur."
        };
        setRecipesList(prev => [fallbackRecipe, ...prev]);
        setSelectedRecipe(fallbackRecipe);
      }
    } finally {
      setIsGeneratingRecipe(false);
    }
  };

  // 2. Generate customized focus workouts
  const generateAiWorkout = async () => {
    setIsGeneratingWorkout(true);
    setAiWorkoutError('');
    try {
      const data = await callAI('generate-workout', {
        targetRegion: aiWorkoutRegion,
        duration: aiWorkoutDuration,
        difficulty: aiWorkoutLevel
      });
      if (data.workout) {
        const workout: Workout = data.workout;
        setCustomWorkouts(prev => [workout, ...prev]);
        setSelectedWorkout(workout);
        triggerNotification(`💪 "${workout.workoutName}" antrenmanın hazır!`);
      } else {
        setAiWorkoutError('Egzersiz programı oluşturulamadı.');
      }
    } catch (e: any) {
      setAiWorkoutError(`${e?.message || 'Yapay zekâya ulaşılamadı.'} Yerine hazır bir program gösteriliyor.`);
      // pick randomized default
      const musclesNameTurkishMap: Record<string, string> = {
        karin: 'Karın Bölgesi Core Devre',
        bacak: 'Güçlü Bacak ve Kalça Sıkılaştırma',
        gogus: 'Etkili İtiş ve Göğüs Presi',
        sirt: 'Sağlıklı Dik Duruş & Sırt postürü',
        omuz: 'Omuz Başları ve Güçlü Kollar'
      };
      const fallbackWorkout: Workout = {
        workoutName: `Ev Yapımı ${musclesNameTurkishMap[aiWorkoutRegion] || 'Tüm Vücut Formu'}`,
        totalDuration: Number(aiWorkoutDuration) || 20,
        targetRegion: aiWorkoutRegion,
        difficulty: aiWorkoutLevel,
        caloriesBurned: Math.round((Number(aiWorkoutDuration) || 20) * 7.5),
        exercises: [
          { name: "Sırtüstü Kısa Mekik", setsReps: "3 Set x 15 Tekrar", instructions: "Nefes vererek karın kaslarını sıkıştırın." },
          { name: "Statik Plank Duruşu", setsReps: "3 Set x 45 Saniye", instructions: "Vücudu çökertmeden düz çizgi halinde sabitleyin." }
        ]
      };
      setCustomWorkouts(prev => [fallbackWorkout, ...prev]);
      setSelectedWorkout(fallbackWorkout);
    } finally {
      setIsGeneratingWorkout(false);
    }
  };

  // COMBINE AND RECALCULATE LOGS (memoized — only recalculates when logs change)
  const { totalCaloriesEarned, totalCaloriesBurned, totalProtein, totalCarbs, totalFat } = useMemo(() => {
    let cal = 0, protein = 0, carbs = 0, fat = 0;
    for (const f of dailyLog.foodLogs) {
      cal += f.calories; protein += f.protein; carbs += f.carbs; fat += f.fat;
    }
    let burned = 0;
    for (const e of dailyLog.exerciseLogs) burned += e.caloriesBurned;
    return { totalCaloriesEarned: cal, totalCaloriesBurned: burned, totalProtein: protein, totalCarbs: carbs, totalFat: fat };
  }, [dailyLog.foodLogs, dailyLog.exerciseLogs]);

  // Profildeki makro hedefleri (yoksa genel varsayılan)
  const macroGoal = useMemo(() => {
    try {
      const m = JSON.parse(localStorage.getItem('vitacore_profile_macros') || 'null');
      if (m && Number(m.protein) > 0) return { protein: Number(m.protein), carbs: Number(m.carbs) || 250, fat: Number(m.fat) || 70 };
    } catch { /* yok say */ }
    return { protein: 140, carbs: 280, fat: 80 };
  }, [dailyLog.calorieGoal, userName]);

  // Akıllı kalori hedefi: saatin ölçtüğü aktif kalori (yoksa elle girilen egzersiz) kadar hedef artar.
  // İkisi aynı hareketi ölçtüğü için toplanmaz, büyük olan alınır.
  const [wearableActive, setWearableActive] = useState(() => todayActiveCalories());
  const activityBonus = Math.min(1200, Math.max(wearableActive, totalCaloriesBurned));
  const effectiveCalorieGoal = dailyLog.calorieGoal + activityBonus;

  // Ramazan kartı: mod açıkken ya da Ramazan'a 45 günden az kalmışken ana ekranda
  const [showRamadan, setShowRamadan] = useState(() => shouldShowRamadanCard());
  useEffect(() => {
    const on = () => setShowRamadan(shouldShowRamadanCard());
    window.addEventListener(RAMADAN_EVENT, on);
    return () => window.removeEventListener(RAMADAN_EVENT, on);
  }, []);
  const caloriesRemaining = Math.max(0, effectiveCalorieGoal - totalCaloriesEarned);
  const calorieProgressPercentage = Math.min(100, Math.round((totalCaloriesEarned / effectiveCalorieGoal) * 100));

  // Akıllı hatırlatmalar: protein açığı ve adım durumuna göre akşam bildirimlerini güncelle
  const [remindersVersion, setRemindersVersion] = useState(0);
  const bumpReminders = useCallback(() => setRemindersVersion(v => v + 1), []);
  useEffect(() => {
    const run = () => {
      let proteinGoal = 0;
      try { proteinGoal = Number(JSON.parse(localStorage.getItem('vitacore_profile_macros') || '{}').protein) || 0; } catch { /* yok say */ }
      updateSmartReminders({ protein: totalProtein, proteinGoal, steps: dailyLog.stepsCount || 0, mealTimes: dailyLog.foodLogs.map(f => f.time), ...(() => { const st = logStreak('logged'); return { streakDays: st.count, loggedToday: st.today || dailyLog.foodLogs.length > 0 }; })() }).catch(() => {});
    };
    const t = setTimeout(run, 1500);
    // Akşam pişirme hatırlatması: kiler ekranı hiç açılmasa da güncel kalsın
    setTimeout(() => { try { const pantry = JSON.parse(localStorage.getItem('yemekgym_pantry') || '[]'); scheduleCookReminder(pantry).catch(() => {}); scheduleExpiryReminder(pantry).catch(() => {}); } catch { /* yok say */ } }, 3000);
    const iv = setInterval(run, 10 * 60 * 1000);
    return () => { clearTimeout(t); clearInterval(iv); };
  }, [totalProtein, dailyLog.stepsCount, dailyLog.foodLogs.length, remindersVersion]);

  // Ramazan planı (sahur/iftar/su) açılışta bir kez önümüzdeki 7 güne göre yenilenir;
  // mod kapalı ya da Ramazan uzaksa her günkü su hatırlatmaları olduğu gibi kalır
  useEffect(() => {
    const t = setTimeout(() => { rescheduleAfterLanguageChange().then(() => scheduleRamadan()).catch(() => {}); }, 3500);
    return () => clearTimeout(t);
  }, []);

  // Android ana ekran widget'ını güncel tut
  useEffect(() => {
    const t = setTimeout(() => {
      let proteinGoal = 0;
      try { proteinGoal = Number(JSON.parse(localStorage.getItem('vitacore_profile_macros') || '{}').protein) || 0; } catch { /* yok say */ }
      let watchSteps = 0;
      try { const sn = JSON.parse(localStorage.getItem('vitacore_health_data') || 'null'); watchSteps = Number(sn?.steps) || 0; } catch { /* yok say */ }
      updateWidget({
        date: dailyLog.date, kcalEaten: Math.round(totalCaloriesEarned), kcalGoal: Math.round(effectiveCalorieGoal),
        water: dailyLog.waterConsumed, waterGoal: dailyLog.waterLimit,
        steps: Math.max(dailyLog.stepsCount || 0, watchSteps), stepsGoal: dailyLog.stepsGoal,
        protein: Math.round(totalProtein), proteinGoal, streak: logStreak('logged').count,
      });
    }, 800);
    return () => clearTimeout(t);
  }, [dailyLog, totalCaloriesEarned, totalProtein, effectiveCalorieGoal, wearableActive]);

  // Liderlik tablosu: bugünkü adım + kayıt serisi herkese açık profile yazılır (yalnızca isim/puan)
  useEffect(() => {
    const t = setTimeout(() => {
      const u = auth.currentUser;
      if (!u) return;
      let watchSteps = 0;
      try { const sn = JSON.parse(localStorage.getItem('vitacore_health_data') || 'null'); watchSteps = Number(sn?.steps) || 0; } catch { /* yok say */ }
      const steps = Math.max(dailyLog.stepsCount || 0, watchSteps);
      const seri = logStreak('logged').count;
      const score = Math.round(steps * 0.15 + seri * 50);
      const sig = `${u.uid}|${dailyLog.date}|${steps}|${seri}`;
      if (sessionStorage.getItem('vitacore_lb_sig') === sig) return;
      sessionStorage.setItem('vitacore_lb_sig', sig);
      fsSetDoc(fsDoc(db, 'publicProfiles', u.uid), {
        displayName: (userName || u.displayName || 'Kullanıcı').slice(0, 100),
        stepsCount: steps, streak: seri, score, updatedAt: new Date().toISOString(),
      }, { merge: true }).catch(() => sessionStorage.removeItem('vitacore_lb_sig'));
    }, 4000);
    return () => clearTimeout(t);
  }, [dailyLog, userName, wearableActive]);

  // SVG dash offset calculation
  const circleRadius = 58;
  const circumference = 2 * Math.PI * circleRadius; // approx 364
  const strokeDashoffset = circumference - (calorieProgressPercentage / 100) * circumference;

  const getNavTabClass = (tabId: ActiveTab) => {
    const isActive = activeTab === tabId;
    if (theme === 'light') {
      return `px-3 py-2 rounded-lg transition-all shrink-0 text-xs sm:text-sm font-semibold ${
        isActive 
          ? 'text-emerald-600 bg-emerald-500/10 border-b-2 border-emerald-500 rounded-b-none font-bold' 
          : 'text-zinc-500 hover:text-zinc-950'
      }`;
    } else {
      return `px-3 py-2 rounded-lg transition-all shrink-0 text-xs sm:text-sm font-medium ${
        isActive 
          ? 'text-emerald-400 bg-white/5 border-b-2 border-emerald-500 rounded-b-none font-bold' 
          : 'text-gray-400 hover:text-white'
      }`;
    }
  };

  if (checkingAuth) {
    return (
      <div className={`min-h-screen font-sans flex items-center justify-center p-8 transition-colors duration-200 ${
        theme === 'light' ? 'bg-[#F3F4F6] text-[#1F2937]' : 'bg-[#0A0B0E] text-[#E0E2E6]'
      }`}>
        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className={`min-h-screen font-sans flex flex-col antialiased transition-colors duration-200 ${
        theme === 'light' ? 'bg-[#F3F4F6] text-[#1F2937]' : 'bg-[#0A0B0E] text-[#E0E2E6]'
      }`}>
         {/* GLOBAL TOAST BANNER */}
         <NotificationBanner 
           message={notification} 
           onClose={clearNotification} 
           isFixed={true} 
         />
        <Suspense fallback={null}>
        <Auth 
          onAuthSuccess={(userFromAuth) => {
            triggerNotification(`⚡ Giriş onaylandı! Hoş geldin, ${userFromAuth.displayName || userName}`);
          }} 
          triggerNotification={triggerNotification} 
        />
        </Suspense>
      </div>
    );
  }

  return (
    <div className={`min-h-screen font-sans flex flex-col antialiased transition-colors duration-200 ${
      theme === 'light' ? 'bg-[#F3F4F6] text-[#1F2937]' : 'bg-[#0A0B0E] text-[#E0E2E6]'
    }`}>
      
      {/* GLOBAL TOAST BANNER */}
      <NotificationBanner 
        message={notification} 
        onClose={clearNotification} 
        isFixed={false} 
      />

      {needsConsent && currentUser && !showSplash && (
        <ConsentGate onAccepted={() => setNeedsConsent(false)} onSignOut={handleSignOut} />
      )}

      {showOnboarding && !needsConsent && currentUser && !showSplash && (
        <Onboarding
          uid={currentUser.uid}
          initialName={userName}
          onDone={(name, cal, _macros, weight) => {
            handleWeightUpdated(weight);
            handleProfileSynced(name, cal, dailyLog.waterLimit || 3000);
            setShowOnboarding(false);
            setGoalUnset(false);
            triggerNotification(`🎯 Hazırsın ${name.split(' ')[0]}! Günlük hedefin ${cal} kcal.`);
          }}
          onSkip={() => {
            // 3 gün tekrar sorma (her açılışta çıkması telefonda can sıkıcı); Özet'teki "Hedefini ayarla" kartı hatırlatmaya devam eder
            sessionStorage.setItem('vitacore_onboarding_skipped', '1');
            localStorage.setItem(`yemekgym_onboarding_snooze_${currentUser.uid}`, String(Date.now() + 3 * 86_400_000));
            setShowOnboarding(false);
          }}
        />
      )}

      {showSplash && (
        <div className="sage-splash" aria-hidden="true">
          <img src={VITACORE_LOGO} alt="" />
        </div>
      )}

      {/* SOL İKON MENÜSÜ (masaüstü) */}
      <aside
        style={{ left: 'max(20px, calc(50% - 680px))' }}
        className={`hidden md:flex fixed top-1/2 -translate-y-1/2 z-50 flex-col items-center gap-1.5 p-2 rounded-full border ${
          theme === 'light' ? 'bg-[#FFFFFF]/95 border-black/5 shadow-[0_18px_50px_-24px_rgba(27,30,25,0.35)]' : 'bg-[#0F1117]/95 border-white/5'
        }`}
      >
        <button onClick={() => setActiveTab('dashboard')} className="w-10 h-10 mb-1 rounded-full overflow-hidden cursor-pointer" title="YemekGym">
          {!logoError ? (
            <img src={VITACORE_LOGO} onError={() => setLogoError(true)} alt="YemekGym" className="w-full h-full object-contain" />
          ) : (
            <div className="w-full h-full bg-emerald-500" />
          )}
        </button>
        {NAV_ITEMS.map((item) => {
          const active = item.id === 'photos' ? (activeTab === 'recipes' && recipesSubTab === 'photo') : item.id === 'recipes' ? (activeTab === 'recipes' && recipesSubTab !== 'photo') : activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => goTab(item.id)}
              aria-label={item.label}
              className={`sage-rail-btn cursor-pointer ${
                active
                  ? theme === 'light' ? 'bg-[#1B1E19] text-[#FFFFFF] shadow-md' : 'bg-emerald-500 text-black'
                  : theme === 'light' ? 'text-[#4A4F47] hover:bg-black/5' : 'text-gray-400 hover:bg-white/5'
              }`}
            >
              <item.icon className="w-[18px] h-[18px]" />
              <span className="sage-tip">{item.label}</span>
            </button>
          );
        })}
        <div className={`w-6 h-px my-1 ${theme === 'light' ? 'bg-black/10' : 'bg-white/10'}`} />
        <button
          onClick={() => {
            setSettingsForm({ calorieGoal: dailyLog.calorieGoal, waterLimit: dailyLog.waterLimit, stepsGoal: dailyLog.stepsGoal, userName: userName });
            setShowSettings(true);
          }}
          aria-label="Hedef ayarları"
          className={`sage-rail-btn cursor-pointer ${theme === 'light' ? 'text-[#4A4F47] hover:bg-black/5' : 'text-gray-400 hover:bg-white/5'}`}
        >
          <Settings className="w-[18px] h-[18px]" />
          <span className="sage-tip">Hedef ayarları</span>
        </button>
        <div className="sage-rail-btn !w-auto !h-auto my-1" title={theme === 'light' ? 'Koyu tema' : 'Açık tema'}>
          <ThemeSwitch theme={theme} onChange={handleThemeChange} size="sm" />
        </div>
        <button
          onClick={handleSignOut}
          aria-label="Çıkış yap"
          className={`sage-rail-btn cursor-pointer ${theme === 'light' ? 'text-[#4A4F47] hover:bg-black/5' : 'text-gray-400 hover:bg-white/5'}`}
        >
          <LogOut className="w-[18px] h-[18px]" />
          <span className="sage-tip">Çıkış yap</span>
        </button>
        <button onClick={() => setActiveTab('profile')} aria-label="Profil" className="sage-rail-btn cursor-pointer mt-1">
          <span className={`w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-bold ${theme === 'light' ? 'bg-[#DCE8DE] text-[#2E5B43]' : 'bg-emerald-500/20 text-emerald-300'}`}>
            {userName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
          </span>
          <span className="sage-tip">Profil & Makro</span>
        </button>
      </aside>

      {/* ÜST BAŞLIK */}
      <header
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 16px)' }}
        className={`yg-header sticky top-0 z-40 shrink-0 pb-3 backdrop-blur-xl transition-colors duration-200 ${
          theme === 'light' ? 'bg-[#EDF0EE]/80' : 'bg-[#0A0B0E]/80 border-b border-white/5'
        }`}
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 md:pl-28 md:pr-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src={VITACORE_LOGO} alt="YemekGym" className="w-9 h-9 rounded-xl md:hidden shrink-0" />
            <div key={activeTab} className="min-w-0 sage-title">
              <h1 className={`text-lg sm:text-2xl md:text-[28px] font-bold tracking-tight font-display truncate ${theme === 'light' ? 'text-[#1B1E19]' : 'text-[#F3F4F6]'}`}>
                {activeTab === 'dashboard' ? `Merhaba, ${userName.split(' ')[0]}!` : TAB_TITLES[activeTab]?.title}
              </h1>
              <p className={`text-xs sm:text-sm truncate ${theme === 'light' ? 'text-[#555A52]' : 'text-[#9CA3AF]'}`}>
                {TAB_TITLES[activeTab]?.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = navQuery.toLocaleLowerCase(LOCALE).trim();
                const hit = SEARCH_TARGETS.find(s => s.keys.flatMap(k => [k, t(k).toLowerCase()]).some(k => q && (k.includes(q) || q.includes(k))));
                if (hit) { setActiveTab(hit.tab); setNavQuery(''); }
                else if (q) triggerNotification('Aradığın bölüm bulunamadı. Örn: program, tarif, koç, antrenman, barkod.');
              }}
              className={`hidden lg:flex items-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full w-[300px] ${
                theme === 'light' ? 'bg-[#FFFFFF] shadow-[0_1px_2px_rgba(27,30,25,0.05)]' : 'bg-[#15181F] border border-white/5'
              }`}
            >
              <input
                value={navQuery}
                onChange={(e) => setNavQuery(e.target.value)}
                placeholder="Ara: program, tarif, koç…"
                className={`flex-1 bg-transparent text-sm outline-none ${theme === 'light' ? 'text-[#1B1E19]' : 'text-[#E5E7EB]'}`}
              />
              <button type="submit" aria-label="Ara" className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${theme === 'light' ? 'bg-[#1B1E19] text-[#FFFFFF]' : 'bg-emerald-500 text-black'}`}>
                <Search className="w-4 h-4" />
              </button>
            </form>

            <button
              onClick={() => setActiveTab('voice')}
              aria-label="Koça yaz"
              title="Koça yaz"
              className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                theme === 'light' ? 'bg-[#FFFFFF] text-[#2E322C] hover:shadow-md' : 'bg-[#15181F] text-gray-300 border border-white/5'
              }`}
            >
              <MessageCircle className="w-[18px] h-[18px]" />
            </button>
            <button
              onClick={() => setActiveTab('premium')}
              aria-label="Ekstralar"
              title="Ekstralar"
              className={`hidden md:flex w-10 h-10 rounded-full items-center justify-center cursor-pointer transition-all ${
                theme === 'light' ? 'bg-[#FFFFFF] text-[#9A6A0F] hover:shadow-md' : 'bg-[#15181F] text-amber-400 border border-white/5'
              }`}
            >
              <Crown className="w-[18px] h-[18px]" />
            </button>
            <button
              onClick={() => goTab('profile')}
              aria-label="Profil"
              className={`md:hidden w-10 h-10 rounded-full flex items-center justify-center text-[11px] font-bold cursor-pointer ${
                theme === 'light' ? 'bg-[#DCE8DE] text-[#2E5B43]' : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {userName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
            </button>
          </div>
        </div>
      </header>

      {/* Aşağı çekip yenileme göstergesi (telefon) */}
      {(pull > 0 || refreshing) && (
        <div className="md:hidden fixed left-1/2 z-50 -translate-x-1/2 pointer-events-none" style={{ top: `calc(env(safe-area-inset-top, 0px) + ${12 + (refreshing ? 1 : pull) * 56}px)` }}>
          <div className={`w-10 h-10 rounded-full flex items-center justify-center shadow-lg ${theme === 'light' ? 'bg-[#FFFFFF] text-[#2E5B43]' : 'bg-[#15181F] text-emerald-400'}`}>
            <RotateCw className={`w-5 h-5 ${refreshing ? 'animate-spin' : ''}`} style={refreshing ? undefined : { transform: `rotate(${pull * 270}deg)`, opacity: 0.4 + pull * 0.6 }} />
          </div>
        </div>
      )}

      {/* MAIN CONTAINER */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto p-4 pb-28 md:pb-10 sm:px-6 md:pl-28 md:pr-8 md:pt-4 flex flex-col gap-6 overflow-x-hidden">
        <VerifyEmailBanner />
        <UpdateBanner />
        <Suspense fallback={<TabFallback />}>
        <Suspense fallback={
          <div className="flex-1 flex items-center justify-center p-24">
            <div className="w-10 h-10 border-4 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin"></div>
          </div>
        }>
          {/* TAB 1: DASHBOARD — bir kez açıldıktan sonra gizli tutulur, dönüşte yeniden kurulmaz */}
        <KeepAlive active={activeTab === 'dashboard'} className={`sage-tab ${slideDir > 0 ? 'sage-slide-r' : slideDir < 0 ? 'sage-slide-l' : ''}`}>
          <div className="space-y-6">
            
            <DeviceSync 
              theme={theme} 
              onSyncComplete={(steps) => {
                setDailyLog(prev => ({ ...prev, stepsCount: steps }));
                setWearableActive(todayActiveCalories());
              }} 
            />

            {goalUnset && !showOnboarding && (
              <button
                type="button"
                onClick={() => setShowOnboarding(true)}
                className="w-full text-left bg-[#15181F] border border-amber-500/30 rounded-3xl p-4 flex items-center gap-3 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                  <Target className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white">Hedefini ayarla</p>
                  <p className="text-xs text-gray-400">Şu an genel bir hedef ({dailyLog.calorieGoal} kcal) kullanılıyor. 1 dakikada sana özel hesaplayalım.</p>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
              </button>
            )}

            <TodayPlanCard onOpen={() => setActiveTab('plan')} />
            <QuickAddCard />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* LEFT SIDE: CALORIES, MACROS, FASTING, SUPPLEMENTS */}
              <div className="lg:col-span-4 flex flex-col gap-6">
              
              {/* calories ring */}
              <div id="calorie-ring-card" className="bg-[#15181F] p-6 rounded-3xl border border-white/5 flex flex-col items-center relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 blur-2xl"></div>
                
                <h3 className="text-xs uppercase tracking-widest text-gray-400 font-semibold mb-6 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-orange-500" /> Günlük Kalori Durumu
                </h3>

                <div className="relative flex items-center justify-center">
                  <svg className="w-40 h-40 transform -rotate-90">
                    <circle cx="80" cy="80" r="74" stroke="currentColor" strokeWidth="6" fill="transparent" className="text-gray-800" />
                    <circle cx="80" cy="80" r="74" stroke="currentColor" strokeWidth="8" fill="transparent" strokeDasharray={circumference * 1.3} strokeDashoffset={strokeDashoffset * 1.3} className="text-emerald-500 transition-all duration-700" />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-3xl font-extrabold tracking-tight text-white">{caloriesRemaining}</span>
                    <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Kcal Kaldı</span>
                  </div>
                </div>

                <div className="w-full mt-6 grid grid-cols-3 gap-2 text-center bg-black/20 p-3 rounded-2xl">
                  <div>
                    <span className="text-[10px] text-gray-500 block uppercase font-bold">Hedef</span>
                    <span className="text-sm font-bold text-white">{effectiveCalorieGoal}</span>
                    {activityBonus > 0 && (
                      <span className="block text-[9px] text-sky-400 font-bold" title="Aktivite kadar hedef artırıldı">
                        {dailyLog.calorieGoal} + {activityBonus} {wearableActive >= totalCaloriesBurned ? 'saat' : 'egzersiz'}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-500 block uppercase font-bold">Alınan</span>
                    <span className="text-sm font-semibold text-emerald-400">{totalCaloriesEarned}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-500 block uppercase font-bold">Yakılan</span>
                    <span className="text-sm font-semibold text-orange-400">-{totalCaloriesBurned}</span>
                  </div>
                </div>
              </div>

              {/* macros distribution summary */}
              <div className="bg-[#15181F] p-4 sm:p-6 rounded-3xl border border-white/5 flex-1 flex flex-col justify-center">
                <h3 className="text-xs uppercase tracking-widest text-gray-400 font-semibold mb-4 sm:mb-6 flex items-center justify-between">
                  <span>Mevcut Makrolar</span>
                  <span className="text-[9px] text-gray-600 bg-gray-900 px-2 py-1 rounded-full">GÜNLÜK HEDEF</span>
                </h3>
                <div className="grid grid-cols-3 gap-2 sm:gap-4">
                  {([
                    { key: 'protein', label: 'Protein', sub: 'Kas onarımı', val: totalProtein, goal: macroGoal.protein, ring: 'stroke-emerald-500', text: 'text-emerald-400' },
                    { key: 'carbs', label: 'Karb', sub: 'Enerji', val: totalCarbs, goal: macroGoal.carbs, ring: 'stroke-amber-500', text: 'text-amber-500' },
                    { key: 'fat', label: 'Yağ', sub: 'Hormon', val: totalFat, goal: macroGoal.fat, ring: 'stroke-rose-500', text: 'text-rose-500' },
                  ] as const).map((m) => {
                    const pct = Math.min(100, m.goal > 0 ? (m.val / m.goal) * 100 : 0);
                    return (
                      <div key={m.key} className="bg-[#0A0B0E] py-4 px-2 sm:py-6 sm:px-4 rounded-2xl flex flex-col items-center justify-center border border-white/[0.02]">
                        <div className="relative w-[72px] h-[72px] sm:w-[100px] sm:h-[100px]">
                          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                            <circle cx="50" cy="50" r="42" className="stroke-gray-900" strokeWidth="9" fill="none" />
                            <circle cx="50" cy="50" r="42" className={`${m.ring} transition-all duration-1000 ease-out`} strokeWidth="9" fill="none" strokeDasharray="263.89" strokeDashoffset={263.89 - (pct / 100) * 263.89} strokeLinecap="round" />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-white font-black text-lg sm:text-2xl leading-none">{Math.round(m.val)}</span>
                            <span className="text-[9px] sm:text-[10px] text-gray-500 font-bold mt-0.5">/ {m.goal}g</span>
                          </div>
                        </div>
                        <span className={`mt-3 text-[11px] sm:text-xs ${m.text} font-bold uppercase tracking-wider`}>{m.label}</span>
                        <span className="text-[10px] text-gray-500 leading-tight hidden sm:block mt-0.5">{m.sub}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>

            {/* RIGHT SIDE: TRACKERS, LOGS, RECOVERY */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              
              {/* Hydration & steps quick trigger cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Hydration with WaveWaterTracker */}
                <WaveWaterTracker 
                  waterConsumed={dailyLog.waterConsumed}
                  waterLimit={dailyLog.waterLimit}
                  onAddWater={handleAddWater}
                />

                {/* Steps Counter */}
                <div id="steps-tracker-card" className="bg-[#15181F] p-6 rounded-3xl border border-white/5 flex flex-col justify-between relative overflow-hidden">
                  <div className="flex justify-between items-center mb-3">
                    <div className="flex items-center gap-2">
                      <Footprints className="w-5 h-5 text-emerald-400" />
                      <span className="text-sm font-bold text-white">Günlük Adım Sayısı</span>
                    </div>
                    <span className="text-xs bg-emerald-500/10 text-emerald-400 px-3 py-1 rounded-full font-bold">
                      Hedef: {dailyLog.stepsGoal}
                    </span>
                  </div>

                  <div className="py-2 text-center">
                    <span className="text-4xl font-extrabold tracking-tight text-white block">
                      {dailyLog.stepsCount.toLocaleString()}
                    </span>
                    <span className="text-xs text-gray-500 uppercase font-semibold">Adım Atıldı</span>

                    {/* Progress Bar */}
                    <div className="w-full bg-gray-800 h-2.5 rounded-full mt-4 overflow-hidden">
                      <div 
                        className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-500" 
                        style={{ width: `${Math.min(100, (dailyLog.stepsCount / dailyLog.stepsGoal) * 100)}%` }}
                      ></div>
                    </div>

                    <div className="flex justify-center items-center h-20 mt-4 bg-[#0A0C10]/40 rounded-2xl border border-white/5 p-3 gap-3 overflow-hidden relative">
                      <div className="w-12 h-12 bg-emerald-500/10 rounded-full flex items-center justify-center animate-pulse">
                        <Footprints className="w-6 h-6 text-emerald-400" />
                      </div>
                      <div className="text-left leading-none">
                        <span className="text-xs text-emerald-400 font-black tracking-widest uppercase block">
                          AKTİF HAREKET
                        </span>
                        <span className="text-[10px] text-gray-400 font-mono block mt-1">Sirkadyen Ritm Açık</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button 
                      onClick={() => handleAddSteps(500)}
                      className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-gray-300 font-semibold transition-all cursor-pointer"
                    >
                      +500 Adım
                    </button>
                    <button 
                      onClick={() => handleAddSteps(2000)}
                      className="flex-1 py-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-xs font-semibold transition-all cursor-pointer"
                    >
                      +2000 Adım (Koşu)
                    </button>
                  </div>
                </div>

              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Suspense fallback={<CardFallback />}><SleepRecovery /></Suspense>
                <Suspense fallback={<CardFallback />}><BreathingZone /></Suspense>
              </div>

              {/* Today's log records visualizer list */}
              <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center mb-4">
                    <h4 className="text-base font-bold text-white flex items-center gap-2">
                      <Clipboard className="w-5 h-5 text-emerald-400" /> Günlük Aktivite & Besin Kaydı
                    </h4>
                    <span className="text-xs text-gray-500 tracking-wider font-mono">{dailyLog.date}</span>
                  </div>

                  {/* Empty state conditional renderer */}
                  {dailyLog.foodLogs.length === 0 && dailyLog.exerciseLogs.length === 0 ? (
                    <div className="text-center py-10 border border-dashed border-white/5 rounded-2xl">
                      <p className="text-sm text-gray-500">Bugün henüz hiçbir besin veya egzersiz kaydetmediniz.</p>
                      <button 
                        onClick={() => setActiveTab('voice')}
                        className="mt-3 text-xs bg-emerald-500 hover:bg-emerald-600 text-black px-4 py-2 rounded-xl font-bold transition-all"
                      >
                        Hemen İlk Kaydını Giriş Yap
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[250px] overflow-y-auto pr-1">
                      {/* Food logs list */}
                      {dailyLog.foodLogs.map((item) => (
                        <div key={item.id} className="bg-[#1A1D25] p-3 rounded-xl border border-white/5 flex items-center justify-between hover:border-emerald-500/20 transition-all">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400 shrink-0">
                              <Apple className="w-4 h-4" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-white">{item.name}</p>
                              <div className="flex gap-2 text-[10px] text-gray-500">
                                <span>{item.time}</span>
                                <span>•</span>
                                <span>P: {item.protein}g</span>
                                <span>•</span>
                                <span>K: {item.carbs}g</span>
                                <span>•</span>
                                <span>Y: {item.fat}g</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-bold text-emerald-400">+{item.calories} Kcal</span>
                            <HoldToDelete onDelete={() => handleDeleteFoodLog(item.id)} />
                          </div>
                        </div>
                      ))}

                      {/* Exercise logs list */}
                      {dailyLog.exerciseLogs.map((item) => (
                        <div key={item.id} className="bg-[#1A1D25] p-3 rounded-xl border border-white/5 flex items-center justify-between hover:border-orange-500/20 transition-all">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center text-orange-400 shrink-0">
                              <Dumbbell className="w-4 h-4" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-white">{item.name}</p>
                              <div className="flex gap-2 text-[10px] text-gray-500">
                                <span>{item.time}</span>
                                <span>•</span>
                                <span>Süre: {item.duration} dk</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-bold text-orange-400">-{item.caloriesBurned} Kcal</span>
                            <HoldToDelete onDelete={() => handleDeleteExerciseLog(item.id)} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap gap-3 items-center justify-between bg-emerald-500/5 p-4 rounded-2xl border border-emerald-500/10">
                  <div className="flex items-center gap-2">
                    <Info className="w-4 h-4 text-emerald-400 shrink-0" />
                    <p className="text-xs text-gray-300">Net Kalori Dengesi: <b className="text-white">{(totalCaloriesEarned - totalCaloriesBurned)} Kcal</b></p>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      setActiveTab('voice');
                    }}
                    className="text-xs bg-emerald-500 hover:bg-emerald-600 text-black px-4 py-3 rounded-xl font-bold transition-all cursor-pointer"
                  >
                    + Log Yemek / Egzersiz
                  </button>
                </div>

              </div>
              
            </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
              {showRamadan && <RamadanCard calorieGoal={dailyLog.calorieGoal} />}
              <FastingTracker />
              <DailySupplements />
            </div>

            <Suspense fallback={<CardFallback tall />}>
              <DashboardStats 
                stepsCount={dailyLog.stepsCount}
                calorieGoal={dailyLog.calorieGoal}
              />
            </Suspense>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2"><Suspense fallback={<CardFallback tall />}><TrendsPanel /></Suspense></div>
              <RemindersCard onChange={bumpReminders} calorieGoal={dailyLog.calorieGoal} />
            </div>

            <WeeklyReportCard />
          </div>
        </KeepAlive>

        {/* HAFTALIK PROGRAM */}
        <KeepAlive active={activeTab === 'plan'} className={`sage-tab ${slideDir > 0 ? 'sage-slide-r' : slideDir < 0 ? 'sage-slide-l' : ''}`}>
          <div><WeeklyPlanTab onAddFoods={handleAddParsedFoods} onLogWorkout={handleLogWorkout} /></div>
        </KeepAlive>

        <div key={activeTab} className={`sage-tab ${slideDir > 0 ? 'sage-slide-r' : slideDir < 0 ? 'sage-slide-l' : ''}`}>

        {/* TAB 2: RECIPES (YEMEK TARİFLERİ & AKILLI DOLAP BİRLEŞİK SEAMLESS) */}
        {activeTab === 'recipes' && (
          <div className="space-y-6 animate-fade-in">
            {/* Elegant Sub-tab Navigation Selector */}
            <div id="recipes-sub-nav" className="grid grid-cols-2 lg:grid-cols-4 gap-2 bg-gradient-to-r from-[#111622] to-[#0D101A] p-2 rounded-2xl border border-white/5 shadow-lg w-full max-w-4xl mx-auto">
              <button
                type="button"
                onClick={() => setRecipesSubTab('catalog')}
                className={`flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] sm:text-xs font-black tracking-wider uppercase transition-all duration-300 cursor-pointer ${
                  recipesSubTab === 'catalog'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-[#090C12] shadow-md shadow-emerald-500/10'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                📖 Tarifler
              </button>
              <button
                type="button"
                onClick={() => setRecipesSubTab('fridge')}
                className={`flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] sm:text-xs font-black tracking-wider uppercase transition-all duration-300 cursor-pointer ${
                  recipesSubTab === 'fridge'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-[#090C12] shadow-md shadow-emerald-500/10'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                🍳 Akıllı Dolap
              </button>
              <button
                type="button"
                onClick={() => setRecipesSubTab('photo')}
                className={`flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] sm:text-xs font-black tracking-wider uppercase transition-all duration-300 cursor-pointer ${
                  recipesSubTab === 'photo'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-[#090C12] shadow-md shadow-emerald-500/10'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                📸 Fotoğraf Analizi
              </button>
              <button
                type="button"
                onClick={() => setRecipesSubTab('community')}
                className={`flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] sm:text-xs font-black tracking-wider uppercase transition-all duration-300 cursor-pointer ${
                  recipesSubTab === 'community'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-[#090C12] shadow-md shadow-emerald-500/10'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                👥 Topluluk
              </button>
            </div>

            {/* Transition workspace */}
            <div id="recipes-transition-workspace" className="transition-all duration-300">
              {recipesSubTab === 'fridge' && (
                <div className="w-full max-w-4xl mx-auto animate-fade-in">
                  <SmartFridgePlanner 
                    onAddRecipeToSuggested={(recipe) => {
                      setRecipesList(prev => {
                        const exists = prev.some(r => r.recipeName === recipe.recipeName);
                        if (exists) return prev;
                        return [recipe, ...prev];
                      });
                      setSelectedRecipe(recipe);
                      setRecipesSubTab('catalog');
                      triggerNotification(`🍳 "${recipe.recipeName}" başarıyla yemek kataloğunuza kaydedildi ve detayları açıldı!`);
                    }}
                  />
                </div>
              )}
              
              {recipesSubTab === 'photo' && (
                <div className="w-full max-w-4xl mx-auto animate-fade-in">
                  <PhotoAnalysisTab 
                    fitnessGoal={(() => {
                      try {
                        const pr = JSON.parse(localStorage.getItem('vitacore_user_profile') || 'null');
                        if (pr?.targetWeight && pr?.weight) return pr.targetWeight < pr.weight ? 'Kilo Verme' : pr.targetWeight > pr.weight ? 'Kas Kazanma' : 'Form Koruma';
                      } catch { /* yok say */ }
                      return 'Dengeli Beslenme';
                    })()}
                    onLogAnalyzedMeal={handleLogAnalyzedMeal} 
                    triggerNotification={triggerNotification} 
                  />
                </div>
              )}

              {recipesSubTab === 'community' && (
                <CommunityRecipes theme={theme} currentUserId={currentUser?.uid} />
              )}

              {recipesSubTab === 'catalog' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fade-in">
                  
                  {/* LEFT AREA: ACTIVE RECIPE VIEW (7 Columns) */}
                  <div className="lg:col-span-7 flex flex-col gap-6">
                    {selectedRecipe ? (
                      <div className="bg-[#15181F] p-6 rounded-3xl border border-emerald-500/20 shadow-xl shadow-emerald-500/2 relative overflow-hidden animate-fade-in">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-3xl pointer-events-none"></div>
                        
                        <div className="flex justify-between items-start gap-4">
                          <div>
                            <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider font-mono">Aktif Seçilen Tarif</span>
                            <h4 className="text-xl font-bold text-white mt-1.5 font-display">{selectedRecipe.recipeName}</h4>
                            <div className="flex items-center gap-2 text-xs text-gray-400 mt-1">
                              <Clock className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Süre: {selectedRecipe.prepTime}</span>
                            </div>
                          </div>
                          
                          {/* Add to daily food log button */}
                          <button 
                            type="button"
                            onClick={() => handleLogRecipeAsMeal(selectedRecipe)}
                            className="px-3 py-2 bg-emerald-500 hover:bg-emerald-600 text-black text-xs font-bold rounded-xl flex items-center gap-1.5 shadow transition-all shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" /> Günlüğe Ekle
                          </button>
                        </div>

                        {selectedRecipe.imageUrl && (
                          <div className="w-full h-48 rounded-2xl overflow-hidden my-5 border border-white/5 relative shadow-inner">
                            <img src={selectedRecipe.imageUrl} alt={selectedRecipe.recipeName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          </div>
                        )}

                        {/* Macros stats */}
                        <div className="grid grid-cols-4 gap-2 text-center my-5 bg-black/15 p-3 rounded-2xl border border-white/5">
                          <div>
                            <span className="text-[10px] text-gray-500 block">Kcal</span>
                            <span className="text-sm font-bold text-white">{selectedRecipe.calories}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-[#10B981] block">Protein</span>
                            <span className="text-sm font-bold text-emerald-400">{selectedRecipe.protein}g</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-amber-500 block">Karbonhidrat</span>
                            <span className="text-sm font-semibold text-amber-400">{selectedRecipe.carbs}g</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-rose-500 block">Yağ</span>
                            <span className="text-sm font-semibold text-rose-400">{selectedRecipe.fat}g</span>
                          </div>
                        </div>

                        {/* Ingredients */}
                        <div className="mb-4">
                          <span className="text-xs font-bold text-gray-300 block mb-2 uppercase tracking-widest font-mono text-emerald-400">Malzemeler</span>
                          <ul className="space-y-1 text-sm text-gray-400 bg-white/5 p-3 rounded-xl border border-white/5">
                            {selectedRecipe.ingredients.map((ing, k) => (
                              <li key={k} className="flex items-center gap-2">
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span>{ing}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Steps */}
                        <div>
                          <span className="text-xs font-bold text-gray-300 block mb-2 uppercase tracking-widest font-mono text-emerald-400">Hazırlanış Aşamaları</span>
                          <ol className="space-y-2 text-xs text-gray-400">
                            {selectedRecipe.steps.map((st, sId) => (
                              <li key={sId} className="flex items-start gap-2 bg-[#0F1117] p-2.5 rounded-lg border border-white/5">
                                <span className="w-5 h-5 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0 font-bold font-mono">{sId + 1}</span>
                                <span className="leading-relaxed">{st}</span>
                              </li>
                            ))}
                          </ol>
                        </div>

                        {selectedRecipe.tips && (
                          <div className="mt-4 p-3.5 bg-gradient-to-tr from-emerald-600/15 to-teal-800/15 border border-emerald-500/20 rounded-2xl">
                            <p className="text-xs font-bold text-emerald-400 uppercase tracking-widest mb-1 font-mono">Şefin Sağlık İpucu</p>
                            <p className="text-xs text-gray-300 italic">{selectedRecipe.tips}</p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="bg-[#15181F]/40 p-10 rounded-3xl border border-white/5 text-center flex flex-col items-center justify-center py-20">
                        <div className="w-12 h-12 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-400 mb-3 animate-pulse">
                          <ChefHat className="w-6 h-6" />
                        </div>
                        <h4 className="text-sm font-bold text-white font-display">Yemek Seçilmedi veya Üretilmedi</h4>
                        <p className="text-xs text-gray-400 max-w-xs mt-1.5 leading-relaxed">
                          Yukarıdaki <span className="text-emerald-400 font-bold">Akıllı Sanal Dolap</span> sekmesinden malzemelerinizi seçip tarifi üreterek veya sağdaki katalogdan hazır tariflerden birini seçerek detayları inceleyebilirsiniz.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* RIGHT AREA: SAVED RECIPES list (5 Columns) */}
                  <div className="lg:col-span-5 flex flex-col gap-6">
                    {/* RECIPES SAVED CATALOG GRID */}
                    <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 flex flex-col gap-4">
                      <div className="flex justify-between items-center border-b border-white/5 pb-3">
                        <div>
                          <h4 className="text-sm font-bold text-white uppercase tracking-wider font-mono flex items-center gap-2">
                            <UtensilsCrossed className="w-4 h-4 text-emerald-400" /> Tarif Kataloğu
                          </h4>
                          <p className="text-[11px] text-gray-500">Kayıtlı ve hazır sağlıklı tarifleriniz</p>
                        </div>
                        <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full font-bold font-mono">{recipesList.length} TARİF</span>
                      </div>

                      <div className="grid grid-cols-1 gap-3 max-h-[420px] overflow-y-auto pr-1 scrollbar-thin">
                        {recipesList.map((recipe, index) => {
                          const isCurViewing = selectedRecipe?.recipeName === recipe.recipeName;
                          return (
                            <div 
                              key={index}
                              onClick={() => setSelectedRecipe(recipe)}
                              className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-1.5 ${
                                isCurViewing 
                                  ? 'bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border-emerald-500/30' 
                                  : 'bg-[#101319] border-white/5 hover:border-white/10 hover:bg-[#15181F]/70'
                              }`}
                            >
                              <div className="flex justify-between items-start gap-2">
                                <span className="text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-mono tracking-wider">
                                  Diyet Dostu
                                </span>
                                <div className="flex items-center gap-1 text-[10px] text-gray-500">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>{recipe.prepTime}</span>
                                </div>
                              </div>

                              <h5 className="text-xs font-black text-white truncate">{recipe.recipeName}</h5>
                              
                              <div className="flex items-center justify-between text-[11px] text-gray-400">
                                <p className="flex items-center gap-1">
                                  <Flame className="w-3.5 h-3.5 text-orange-400" /> {recipe.calories} Kcal • 
                                  <span className="text-emerald-400 font-bold">{recipe.protein}g P</span>
                                </p>
                                <span className="text-[10px] text-gray-500 font-mono">C: {recipe.carbs}g • F: {recipe.fat}g</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="bg-[#101319] p-4 rounded-2xl border border-white/5 mt-2">
                        <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-1 font-mono">Şefin Tavsiyesi</p>
                        <p className="text-[11.5px] text-gray-400 leading-relaxed">
                          Kas kütlesini artırmak veya form korumak için öğünlerinizde protein oranını yüksek tutun. Tariflerin üzerine tıklayarak makro değerlerini görebilir, tek dokunuşla kalori kaydınızı tamamlayabilirsiniz.
                        </p>
                      </div>
                    </div>
                  </div>

                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: WORKOUTS (BÖLGESEL SPOR & EGZERSİZLER) */}
        {activeTab === 'workouts' && (
          <div className="space-y-6 animate-fade-in">
            {activeWorkoutSession ? (
              <ActiveWorkoutSession
                workout={activeWorkoutSession}
                onComplete={(elapsedMin, caloriesBurned, sets) => {
                  // Setler → güç kaydı + set günlüğü; çalışılan kaslar → 3D harita; yeni rekorlar kutlanır
                  const res = recordSession(sets, readLifts(), readSetLog());
                  try {
                    localStorage.setItem(STRENGTH_KEY, JSON.stringify(res.lifts));
                    localStorage.setItem(SET_LOG_KEY, JSON.stringify(res.setLog));
                  } catch { /* depolama dolu: seans süresi yine de kaydedilir */ }
                  if (res.regions.length) markWorked(res.regions);
                  res.prs.forEach((pr) => toast.success(`🏆 Yeni rekor: ${pr.exercise} ${pr.kg} kg × ${pr.reps}`, { duration: 5000 }));
                  const timeNow = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
                  const logItem: ExerciseLogItem = {
                    id: Date.now().toString(),
                    name: `${activeWorkoutSession.workoutName} (${activeWorkoutSession.targetRegion})`,
                    duration: elapsedMin,
                    caloriesBurned: caloriesBurned,
                    time: timeNow
                  };
                  setDailyLog(prev => ({
                    ...prev,
                    exerciseLogs: [logItem, ...prev.exerciseLogs]
                  }));
                  setActiveWorkoutSession(null);
                  triggerNotification(`🎉 Harika! Spor antrenmanınız kaydedildi: ${elapsedMin} dk, ${caloriesBurned} Kcal.`);
                }}
                onCancel={() => {
                  setActiveWorkoutSession(null);
                }}
                triggerNotification={triggerNotification}
              />
            ) : (
              <>
                <div className="space-y-6">
                  <WorkoutTracker theme={theme} />
                  <InteractiveBody3D theme={theme} onRegionSelect={setActiveWorkoutMuscleFilter}
                    onStartWorkout={(w) => { setActiveWorkoutSession(w); window.scrollTo({ top: 0 }); }} />
                </div>
                {/* Toggles */}
                <div className="flex gap-3 border-b border-white/5 pb-4 overflow-x-auto">
              <button 
                onClick={() => setWorkoutSubTab('trainer')}
                className={`py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                  workoutSubTab === 'trainer' 
                    ? 'bg-amber-500 text-black shadow-md font-extrabold' 
                    : 'bg-[#15181F] text-gray-400 hover:text-white border border-white/5'
                }`}
              >
                <Zap className="w-3.5 h-3.5 fill-current text-current" /> Antrenman Oluştur
              </button>
              <button 
                onClick={() => setWorkoutSubTab('library')}
                className={`py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                  workoutSubTab === 'library' 
                    ? 'bg-emerald-500 text-black shadow-md font-extrabold' 
                    : 'bg-[#15181F] text-gray-400 hover:text-white border border-white/5'
                }`}
              >
                <Dumbbell className="w-3.5 h-3.5" /> 💪 Bölgesel Kütüphane
              </button>
            </div>

            {workoutSubTab === 'trainer' ? (
              <FitnessTab 
                onLogWorkout={handleLogWorkout} 
                onStartWorkout={(w) => {
                  setActiveWorkoutSession(w);
                  triggerNotification(`⚡ AI Antrenman Seansı başlatıldı! Süre ölçülüyor.`);
                }}
                triggerNotification={triggerNotification} 
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* SPOR BÖLGE KATALOGLARI */}
            <div className="lg:col-span-12 flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-white flex items-center gap-2 font-display">
                    <Dumbbell className="w-6 h-6 text-emerald-500" /> Bölgesel Kas Egzersizleri & 3D Atlet
                  </h2>
                  <p className="text-sm text-gray-500">Formda kalmak istediğiniz vücut bölgesini 3D modelden seçin veya sekmelerden süzün</p>
                </div>
                
                {/* Muscle region selector filter triggers */}
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'all', label: 'Tüm Bölgeler', color: 'bg-white/5 text-gray-300' },
                    { id: 'karin', label: 'Karın (Abs Core)', color: 'bg-emerald-500/10 text-emerald-400' },
                    { id: 'bacak', label: 'Bacak & Kalça', color: 'bg-orange-500/10 text-orange-400' },
                    { id: 'gogus', label: 'Göğüs & İtiş', color: 'bg-blue-500/10 text-blue-400' },
                    { id: 'sirt', label: 'Sırt & Postür', color: 'bg-purple-500/10 text-purple-400' },
                    { id: 'omuz', label: 'Omuz & Kol', color: 'bg-rose-500/10 text-rose-400' }
                  ].map((btn) => (
                    <button
                      key={btn.id}
                      onClick={() => setActiveWorkoutMuscleFilter(btn.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                        activeWorkoutMuscleFilter === btn.id 
                          ? 'bg-emerald-500 text-black border-emerald-500' 
                          : 'bg-[#15181F] text-gray-400 border-white/5 hover:border-white/10'
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

            </div>

            {/* AI WORKOUT ROUTINE GENERATOR */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              
              <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 blur-3xl"></div>
                
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center font-bold">
                    <Zap className="w-5 h-5 text-yellow-400" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">Antrenman Oluştur</h3>
                    <p className="text-xs text-gray-500">Antrenörü bölgenize göre özelleştirin</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wider text-gray-400 block mb-1.5">Hedef Kas Bölgesi</label>
                    <select 
                      className="w-full bg-[#0F1117] border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                      value={aiWorkoutRegion}
                      onChange={(e) => setAiWorkoutRegion(e.target.value as MuscleGroup)}
                    >
                      <option value="karin">Karın Kasları (Abs / Core)</option>
                      <option value="bacak">Bacak & Kalça (Plie, Lunge, Squat)</option>
                      <option value="gogus">Göğüs ve İtiş Kuvvetleri</option>
                      <option value="sirt">Sırt & Omurga Duruş Sağlığı</option>
                      <option value="omuz">Omuz Başları ve Kol Gelişimi</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold uppercase tracking-wider text-gray-400 block mb-1.5">Süre (Dk)</label>
                      <select 
                        className="w-full bg-[#0F1117] border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                        value={aiWorkoutDuration}
                        onChange={(e) => setAiWorkoutDuration(e.target.value)}
                      >
                        <option value="15">15 Dakika</option>
                        <option value="20">20 Dakika</option>
                        <option value="30">30 Dakika</option>
                        <option value="45">45 Dakika</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold uppercase tracking-wider text-gray-400 block mb-1.5">Zorluk</label>
                      <select 
                        className="w-full bg-[#0F1117] border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                        value={aiWorkoutLevel}
                        onChange={(e) => setAiWorkoutLevel(e.target.value)}
                      >
                        <option value="Başlangıç Seviye">Başlangıç Seviye</option>
                        <option value="Orta Seviye">Orta Seviye</option>
                        <option value="İleri Seviye">İleri Seviye</option>
                      </select>
                    </div>
                  </div>

                  {aiWorkoutError && (
                    <p className="text-xs text-rose-400 bg-rose-500/10 p-3 rounded-lg border border-rose-500/20">{aiWorkoutError}</p>
                  )}

                  <button 
                    onClick={generateAiWorkout}
                    disabled={isGeneratingWorkout}
                    className="w-full py-3.5 bg-gradient-to-r from-yellow-500 to-amber-600 hover:from-yellow-400 hover:to-amber-500 text-black font-extrabold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
                  >
                    {isGeneratingWorkout ? (
                      <>
                        <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                        Antrenör Hesaplıyor...
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4 text-black fill-black" />
                        Antrenman Oluştur
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* CURRENTLY SELECTED WORKOUT DETAILED ROUTINE */}
              {selectedWorkout && (
                <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 min-h-[300px]">
                  <div className="flex flex-col gap-4">
                    <div>
                      <span className="text-[9px] bg-amber-500/10 text-amber-400 px-2.5 py-1 rounded-full font-bold uppercase font-mono">
                        Aktif Plan: {selectedWorkout.difficulty}
                      </span>
                      <h4 className="text-lg font-bold text-white mt-2 font-display">{selectedWorkout.workoutName}</h4>
                      <p className="text-xs text-emerald-400 font-bold mt-1 uppercase tracking-widest">{selectedWorkout.targetRegion}</p>
                    </div>
                    
                    <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-white/5">
                      <button
                        onClick={() => {
                          setActiveWorkoutSession(selectedWorkout);
                          triggerNotification(`⚡ "${selectedWorkout.workoutName}" antrenman seansı başlatıldı! Canlı süre sayacı çalışıyor.`);
                        }}
                        className="flex-1 py-3 bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-400 hover:to-amber-450 text-black font-extrabold text-xs rounded-xl shadow cursor-pointer transition-all flex items-center justify-center gap-1 shrink-0"
                      >
                        ⚡ Antrenmanı Başlat
                      </button>

                      <button
                        onClick={() => handleLogWholeWorkout(selectedWorkout)}
                        className="flex-1 py-3 bg-[#212630] hover:bg-emerald-500 hover:text-black hover:bg-opacity-100 text-gray-300 font-bold text-xs rounded-xl shadow transition-all shrink-0 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Hemen Tamamla
                      </button>
                    </div>
                  </div>

                  {/* Summary micro stats */}
                  <div className="grid grid-cols-2 gap-4 text-center my-5 bg-[#1A1D25] p-3 rounded-2xl border border-white/5">
                    <div>
                      <span className="text-[10px] text-gray-500 uppercase font-bold block">Toplam Süre</span>
                      <span className="text-base font-extrabold text-white">{selectedWorkout.totalDuration} dakika</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-500 uppercase font-bold block">Tahmini Yakım</span>
                      <span className="text-base font-extrabold text-orange-400">{selectedWorkout.caloriesBurned} Kcal</span>
                    </div>
                  </div>

                  {/* Exercises list inside current routine */}
                  <div className="space-y-4">
                    <span className="text-xs font-semibold uppercase tracking-wider text-gray-400 block">Egzersiz Sıralaması ({selectedWorkout.exercises.length} Hareket)</span>
                    <div className="space-y-3">
                      {selectedWorkout.exercises.map((ex, exIdx) => (
                        <div key={exIdx} className="bg-black/10 p-3 rounded-xl border border-white/5 flex gap-3">
                          <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0">
                            {exIdx + 1}
                          </span>
                          <div className="flex-1">
                            <div className="flex justify-between items-start gap-2">
                              <h6 className="text-sm font-bold text-white leading-tight">{ex.name}</h6>
                              <span className="text-xs bg-white/5 text-gray-400 px-2 py-0.5 rounded font-bold font-mono shrink-0">{ex.setsReps}</span>
                            </div>
                            <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">{ex.instructions}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

            </div>

            {/* ROUTINES BROWSER GRID */}
            <div className="lg:col-span-7 flex flex-col gap-6">
              
              <div className="flex justify-between items-center">
                <span className="text-sm font-semibold uppercase tracking-widest text-gray-400">Rutin Listesi</span>
                <span className="text-xs text-gray-500">Antrenmanı seçip egzersiz ayrıntılarını görün</span>
              </div>

              {/* Combined lists of preset templates and AI generated outputs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* AI generated routines listing on top */}
                {customWorkouts.map((workout, index) => (
                  <div 
                    key={`ai-${index}`}
                    onClick={() => setSelectedWorkout(workout)}
                    className="p-4 rounded-3xl bg-gradient-to-br from-[#1d1b11] to-[#15181f] border border-yellow-500/25 cursor-pointer hover:border-yellow-500/50 transition-all shadow"
                  >
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded bg-yellow-500/20 text-yellow-300">
                        Yapay Zeka
                      </span>
                      <span className="text-[10px] text-gray-500">{workout.totalDuration} dk</span>
                    </div>

                    <h5 className="text-sm font-bold text-white">{workout.workoutName}</h5>
                    <p className="text-xs text-gray-500 mt-1">{workout.targetRegion} • {workout.exercises.length} Hareket</p>

                    <div className="mt-3 pt-3 border-t border-white/5 flex justify-between items-center">
                      <span className="text-xs font-bold text-orange-400">🔥 {workout.caloriesBurned} Kcal</span>
                      <span className="text-xs text-yellow-400 hover:underline">Görüntüle →</span>
                    </div>
                  </div>
                ))}

                {/* Standard presets templates filtered optionally */}
                {PRELOADED_WORKOUTS_LIST.filter(w => {
                  if (activeWorkoutMuscleFilter === 'all') return true;
                  const filterValue = activeWorkoutMuscleFilter.toLowerCase();
                  
                  // match target region keys or description keys
                  const regionLower = w.targetRegion.toLowerCase();
                  const nameLower = w.workoutName.toLowerCase();
                  
                  if (filterValue === 'gogus' && (regionLower.includes('göğüs') || regionLower.includes('gogus') || nameLower.includes('göğüs'))) return true;
                  if (filterValue === 'sirt' && (regionLower.includes('sırt') || regionLower.includes('sirt') || nameLower.includes('sırt'))) return true;
                  if (filterValue === 'bacak' && (regionLower.includes('bacak') || regionLower.includes('kalça') || regionLower.includes('alt vücut'))) return true;
                  if (filterValue === 'omuz' && (regionLower.includes('omuz') || regionLower.includes('kol') || regionLower.includes('biceps'))) return true;
                  if (filterValue === 'karin' && (regionLower.includes('karın') || regionLower.includes('core') || regionLower.includes('abs'))) return true;

                  return false;
                }).map((workout, index) => {
                  const isCur = selectedWorkout?.workoutName === workout.workoutName;
                  return (
                    <div 
                      key={index}
                      onClick={() => setSelectedWorkout(workout)}
                      className={`p-4 rounded-3xl border cursor-pointer transition-all ${
                        isCur 
                          ? 'bg-[#15181F] border-emerald-500/40 shadow shadow-emerald-500/5' 
                          : 'bg-[#15181F]/60 border-white/5 hover:border-white/10 hover:bg-[#15181F]'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded bg-white/5 text-gray-400 font-mono">
                          Egzersiz Programı
                        </span>
                        <span className="text-[10px] text-gray-500 font-semibold">{workout.totalDuration} dk</span>
                      </div>

                      <h5 className="text-sm font-bold text-white transition-colors group-hover:text-emerald-400">{workout.workoutName}</h5>
                      <p className="text-xs text-gray-500 mt-1">{workout.targetRegion} • {workout.exercises.length} Hareket</p>

                      <div className="mt-3 pt-3 border-t border-white/5 flex justify-between items-center">
                        <span className="text-xs font-bold text-emerald-400">🔥 {workout.caloriesBurned} Kcal</span>
                        <span className="text-xs text-gray-400 group-hover:text-white flex items-center gap-1">Göster <ChevronRight className="w-3.5 h-3.5" /></span>
                      </div>
                    </div>
                  );
                })}

              </div>

              {/* POSTURE TIPS BANNER */}
              <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 flex gap-4 items-start mt-auto">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0 font-bold text-lg">💡</div>
                <div>
                  <h6 className="text-sm font-bold text-white">Güvenli Çalışma Kuralları</h6>
                  <p className="text-xs text-gray-400 leading-relaxed mt-1">
                    Egzersizleri yaparken nefesinizi asla tutmayın. Bel bölgesini desteklemek için karın kaslarınızı her harekette aktif ve sıkı tutun. Egzersiz bitiminde "Antrenmanı Tamamladım" düğmesine dokunarak yaktığınız kaloriyi günlük günlüğünüze tek dokunuşla ekleyebilirsiniz.
                  </p>
                </div>
              </div>

            </div>
          </div>
          )}
        </>
        )}
      </div>
      )}

        {/* TAB 4: TRACKER / RECORD KEEPER - VOICE/BATCH SMART LOGGING */}
        {/* TAB 4.2: AI VOICE COACH */}
        {activeTab === 'voice' && (
          <div className="space-y-6">
            <VoiceCoach 
              onAddParsedFoods={handleAddParsedFoods}
              onRemoveFoods={handleRemoveFoods}
              triggerNotification={triggerNotification}
            />
          </div>
        )}

        {/* TAB 4.3: VIP PREMIUM HUB */}
        {activeTab === 'premium' && (
          <div className="space-y-6">
            <PremiumHub 
              currentWeight={currentWeight}
              onWeightUpdated={handleWeightUpdated}
              foodLogs={dailyLog.foodLogs}
              exerciseLogs={dailyLog.exerciseLogs}
              waterConsumed={dailyLog.waterConsumed}
              waterLimit={dailyLog.waterLimit}
              calorieGoal={dailyLog.calorieGoal}
              onApplyCalorieGoal={(kcal) => {
                setDailyLog(prev => ({ ...prev, calorieGoal: kcal }));
                saveCalorieGoalToCloud(kcal);
                triggerNotification(`Günlük kalori hedefin ${kcal.toLocaleString(LOCALE)} kcal olarak güncellendi.`);
              }}
              onAddFoodFromBarcode={(food) => {
                const newItem = {
                  id: Date.now().toString(),
                  name: food.name,
                  calories: food.calories,
                  protein: food.protein,
                  carbs: food.carbs,
                  fat: food.fat,
                  time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
                  ...(cleanMicros(food.micros) ? { micros: cleanMicros(food.micros) } : {}),
                };
                setDailyLog(prev => ({
                  ...prev,
                  foodLogs: [...prev.foodLogs, newItem]
                }));
                triggerNotification(`🟢 Barkodlu gıda başarıyla eklendi: ${food.name}`);
              }}
            />
          </div>
        )}

        {/* TAB 6: PROFILE & SECURE FIREBASE AUTH & FIRESTORE SYNCHRONIZATION */}
        {activeTab === 'profile' && (
          <div className="space-y-6">
            <ProfileTab 
              userId={currentUser.uid}
              userName={userName}
              onProfileSynced={handleProfileSynced} 
              triggerNotification={triggerNotification} 
              theme={theme}
              onThemeChange={handleThemeChange}
            />
          </div>
        )}

        {/* TAB 7: LEADERBOARD / SOCIAL COMMUNITY */}
        {activeTab === 'social' && (
          <div className="space-y-6">
            <LeaderboardTab 
              theme={theme}
              currentUserId={currentUser?.uid}
              triggerNotification={triggerNotification}
            />
          </div>
        )}

        </div>
        </Suspense>
        </Suspense>
      </main>

      {/* MOBİL ALT MENÜ: yüzen hap, sıvı cam gösterge (kayar, esner, sürüklenir) */}
      <nav
        className="yg-bottom-nav md:hidden fixed left-0 right-0 z-40 flex justify-center px-3 pointer-events-none"
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 10px)' }}
      >
        <LiquidNav
          items={MOBILE_NAV}
          activeId={moreOpen || !MOBILE_NAV.some(n => n.id === activeTab) ? 'more' : activeTab}
          onSelect={(id) => {
            if (id === 'more') { tap('light'); setMoreOpen(o => !o); }
            else { setMoreOpen(false); goTab(id as ActiveTab); }
          }}
        />
      </nav>

      {/* MOBİL "DAHA FAZLA" ALT SAYFASI */}
      <AnimatePresence>
        {moreOpen && (
          <>
            <motion.div
              key="more-backdrop"
              className="md:hidden fixed inset-0 z-30 bg-black/25 backdrop-blur-[2px]"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setMoreOpen(false)}
            />
            <motion.div
              key="more-sheet"
              className={`md:hidden fixed left-3 right-3 z-30 rounded-[28px] p-4 ${
                theme === 'light' ? 'bg-[#FFFFFF] shadow-[0_24px_60px_-20px_rgba(27,30,25,0.45)]' : 'bg-[#15181F] border border-white/10'
              }`}
              style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 84px)' }}
              initial={{ y: 40, opacity: 0, scale: 0.97 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 30, opacity: 0, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => { if (info.offset.y > 60) setMoreOpen(false); }}
            >
              <div className={`w-10 h-1 rounded-full mx-auto mb-3 ${theme === 'light' ? 'bg-black/10' : 'bg-white/15'}`} />
              <button
                onClick={() => goTab('photos')}
                className={`w-full mb-2 flex items-center gap-3 p-3 rounded-2xl cursor-pointer active:scale-[0.98] transition-transform ${theme === 'light' ? 'bg-[#2E5B43] text-[#FFFFFF]' : 'bg-emerald-500 text-black'}`}
              >
                <span className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center"><Camera className="w-5 h-5" /></span>
                <span className="text-left">
                  <span className="block text-sm font-bold">Fotoğrafla öğün kaydet</span>
                  <span className="block text-[11px] opacity-80">Tabağını çek, kalorisi hesaplansın</span>
                </span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                {MORE_ITEMS.map((it, i) => (
                  <motion.button
                    key={it.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.03 * i }}
                    onClick={() => goTab(it.id)}
                    className={`flex flex-col items-center gap-2 py-3.5 rounded-2xl cursor-pointer active:scale-95 transition-transform ${
                      activeTab === it.id
                        ? theme === 'light' ? 'bg-[#DCE8DE]' : 'bg-emerald-500/15'
                        : theme === 'light' ? 'bg-[#F4F6F5]' : 'bg-white/5'
                    }`}
                  >
                    <span className={`w-10 h-10 rounded-full flex items-center justify-center ${it.tint}`}>
                      <it.icon className="w-5 h-5" />
                    </span>
                    <span className={`text-[11px] font-semibold ${theme === 'light' ? 'text-[#2E322C]' : 'text-gray-200'}`}>{it.label}</span>
                  </motion.button>
                ))}
              </div>
              <div className={`flex items-center justify-between gap-3 mt-2 pl-4 pr-1.5 py-1.5 rounded-[26px] ${theme === 'light' ? 'bg-[#F4F6F5]' : 'bg-white/5'}`}>
                <span className={`text-[12px] font-semibold ${theme === 'light' ? 'text-[#2E322C]' : 'text-gray-200'}`}>Görünüm</span>
                <ThemeSwitch theme={theme} onChange={handleThemeChange} />
              </div>
              {isAdmin && (
                <button
                  onClick={() => { setMoreOpen(false); setShowAdmin(true); }}
                  className={`w-full mt-2 flex items-center justify-center gap-1.5 py-3 rounded-2xl text-[11px] font-semibold cursor-pointer ${theme === 'light' ? 'bg-[#F4F6F5] text-[#2E322C]' : 'bg-white/5 text-gray-200'}`}
                >
                  <Shield className="w-4 h-4" /> Yönetici paneli
                </button>
              )}
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button
                  onClick={() => { setMoreOpen(false); setSettingsForm({ calorieGoal: dailyLog.calorieGoal, waterLimit: dailyLog.waterLimit, stepsGoal: dailyLog.stepsGoal, userName: userName }); setShowSettings(true); }}
                  className={`flex items-center justify-center gap-1.5 py-3 rounded-2xl text-[11px] font-semibold cursor-pointer ${theme === 'light' ? 'bg-[#F4F6F5] text-[#2E322C]' : 'bg-white/5 text-gray-200'}`}
                >
                  <Settings className="w-4 h-4" /> Hedefler
                </button>
                <button
                  onClick={() => { setMoreOpen(false); handleSignOut(); }}
                  className={`flex items-center justify-center gap-1.5 py-3 rounded-2xl text-[11px] font-semibold cursor-pointer ${theme === 'light' ? 'bg-[#F7E6E8] text-[#C23A50]' : 'bg-rose-500/10 text-rose-400'}`}
                >
                  <LogOut className="w-4 h-4" /> Çıkış
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* FOOTER */}
      <footer className="hidden md:block mt-auto border-t border-white/5 py-6 bg-[#0E1015] text-center text-xs text-gray-500 tracking-wide shrink-0">
        <div className="max-w-7xl mx-auto px-10 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p>© 2026 YemekGym - Her Hakkı Saklıdır. Sağlıklı yaşam ve diyet asistanı.</p>
          <div className="flex gap-4">
            <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="hover:text-white">Gizlilik</a>
            <span>•</span>
            <a href="#" className="hover:text-white" onClick={() => triggerNotification("Kullanım Şartları: Bu uygulama tıbbi tavsiye yerine geçmez.")}>Kullanım Şartları</a>
          </div>
        </div>
      </footer>

      {/* SETTINGS ADJUSTMENT MODAL */}
      {showAdmin && isAdmin && (
        <Suspense fallback={null}>
          <AdminPanel onClose={() => setShowAdmin(false)} />
        </Suspense>
      )}

      {showSettings && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-[#15181F] w-full max-w-md rounded-3xl border border-white/10 p-6 overflow-hidden relative shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
              <Settings className="w-5 h-5 text-emerald-400 animate-spin" /> Profil & Günlük Hedefler
            </h3>

            <p className="text-xs text-gray-500 mb-4 bg-white/5 p-3 rounded-xl border border-white/5">
              Uygulamadaki günlük takibin daha verimli olması için kişisel hedeflerinizi aşağıdan eşik değerlerine göre ayarlayabilirsiniz.
            </p>

            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-400 block mb-1">Kullanıcı İsmi</label>
                <input 
                  type="text" 
                  className="w-full bg-[#0F1117] border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-emerald-500"
                  value={settingsForm.userName}
                  onChange={(e) => setSettingsForm(p => ({ ...p, userName: e.target.value }))}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-400 block mb-1">Günlük Kalori Hedefi (Kcal)</label>
                <input 
                  type="number" 
                  className="w-full bg-[#0F1117] border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-emerald-500"
                  value={settingsForm.calorieGoal}
                  onChange={(e) => setSettingsForm(p => ({ ...p, calorieGoal: Number(e.target.value) || 2500 }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-400 block mb-1">Günlük Su (ml)</label>
                  <input 
                    type="number" 
                    step="250"
                    className="w-full bg-[#0F1117] border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-emerald-500"
                    value={settingsForm.waterLimit}
                    onChange={(e) => setSettingsForm(p => ({ ...p, waterLimit: Number(e.target.value) || 3000 }))}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-400 block mb-1">Adım Hedefi</label>
                  <input 
                    type="number" 
                    step="1000"
                    className="w-full bg-[#0F1117] border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-emerald-500"
                    value={settingsForm.stepsGoal}
                    onChange={(e) => setSettingsForm(p => ({ ...p, stepsGoal: Number(e.target.value) || 10000 }))}
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button 
                  type="button" 
                  onClick={() => setShowSettings(false)}
                  className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-gray-400 transition-colors"
                >
                  Vazgeç
                </button>
                <button 
                  type="submit" 
                  className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-black font-extrabold text-xs transition-colors"
                >
                  Değişiklikleri Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

function TabFallback() {
  return (
    <div className="flex items-center justify-center py-16" role="status" aria-label="Yükleniyor">
      <div className="w-6 h-6 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function CardFallback({ tall = false }: { tall?: boolean }) {
  return <div className={`rounded-2xl bg-white/[0.03] animate-pulse ${tall ? 'h-72' : 'h-40'}`} aria-hidden="true" />;
}
