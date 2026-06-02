import { useState, useEffect, FormEvent } from 'react';
import { 
  Flame, 
  Droplet, 
  Dumbbell, 
  Apple, 
  Sparkles, 
  Crown,
  Plus, 
  Trash2, 
  ChevronRight, 
  Check, 
  UtensilsCrossed, 
  Footprints, 
  Scale, 
  TrendingUp, 
  Zap, 
  User, 
  Clock,
  Settings,
  ChevronDown,
  Info,
  Clipboard,
  Mic,
  Camera,
  LogOut,
  Sun,
  Moon
} from 'lucide-react';
import { PRELOADED_RECIPES, PRELOADED_WORKOUTS_LIST } from './data';
import { Recipe, Workout, DailyLog, ActiveTab, MuscleGroup, FoodLogItem, ExerciseLogItem } from './types';

// Real-time Firebase Authentication & Firestore doc sync endpoints
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { auth, db } from './firebase';

// Modular Healthy living child tabs
import Auth from './components/Auth';
import ProfileTab from './components/ProfileTab';
import LeaderboardTab from './components/LeaderboardTab';
import PhotoAnalysisTab from './components/PhotoAnalysisTab';
import FitnessTab from './components/FitnessTab';
import InteractiveBody3D from './components/InteractiveBody3D';
import ActiveWorkoutSession from './components/ActiveWorkoutSession';
import CommunityRecipes from './components/CommunityRecipes';
import DashboardStats from './components/DashboardStats';
import FastingTracker from './components/FastingTracker';
import BreathingZone from './components/BreathingZone';
import SleepRecovery from './components/SleepRecovery';
import DailySupplements from './components/DailySupplements';

// VitaCore 2.0 / Yemekçim 2.0 Premium Components
import WaveWaterTracker from './components/WaveWaterTracker';
import SmartFridgePlanner from './components/SmartFridgePlanner';
import VoiceCoach from './components/VoiceCoach';
import PremiumHub from './components/PremiumHub';
import WorkoutTracker from './components/WorkoutTracker';
import InteractiveBody3D from './components/InteractiveBody3D';
import DeviceSync from './components/DeviceSync';

const VITACORE_LOGO = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><defs><linearGradient id='g' x1='0%25' y1='0%25' x2='100%25' y2='100%25'><stop offset='0%25' stop-color='%2310B981'/><stop offset='100%25' stop-color='%23059669'/></linearGradient></defs><rect width='100' height='100' rx='28' fill='%230B0F17'/><circle cx='50' cy='50' r='42' fill='none' stroke='url(%23g)' stroke-width='2' stroke-opacity='0.2' /><path d='M30 40 L30 60 C30 65.5 34.5 70 40 70 L60 70 C65.5 70 70 65.5 70 60 L70 40 C70 34.5 65.5 30 60 30 L40 30 C34.5 30 30 34.5 30 40 Z' fill='none' stroke='url(%23g)' stroke-width='4' stroke-linejoin='round'/><path d='M20 50 L80 50' stroke='url(%23g)' stroke-width='6' stroke-linecap='round'/><path d='M35 35 L35 65 M65 35 L65 65' stroke='%23FFFFFF' stroke-opacity='0.9' stroke-width='8' stroke-linecap='round'/><path d='M25 40 L25 60 M75 40 L75 60' stroke='%23FFFFFF' stroke-opacity='0.6' stroke-width='6' stroke-linecap='round'/><circle cx='50' cy='50' r='6' fill='%23F59E0B'/><path d='M50 50 L50 30 C55 30, 60 35, 60 40 Z' fill='%2310B981'/></svg>";

export default function App() {
  // Use today's date formatted as YYYY-MM-DD
  const getTodayDateString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const todayStr = getTodayDateString();

  // --- LOCAL PERSISTENCE STATE ---
  const [currentWeight, setCurrentWeight] = useState<number>(() => {
    return Number(localStorage.getItem('vitacore_current_weight')) || 72.5;
  });

  const handleWeightUpdated = (newW: number) => {
    setCurrentWeight(newW);
    localStorage.setItem('vitacore_current_weight', newW.toString());
  };

  const [userName, setUserName] = useState<string>(() => {
    return localStorage.getItem('vitacore_username') || 'Taha Çimencioğlu';
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('vitacore_theme') as 'light' | 'dark') || 'dark';
  });

  const handleThemeChange = (newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
    localStorage.setItem('vitacore_theme', newTheme);
    // If we want a document-level class for broader support:
    if (newTheme === 'light') {
      document.documentElement.classList.add('light');
    } else {
      document.documentElement.classList.remove('light');
    }
  };

  useEffect(() => {
    // Initial sync
    if (theme === 'light') {
      document.documentElement.classList.add('light');
    } else {
      document.documentElement.classList.remove('light');
    }
  }, [theme]);

  // --- FIREBASE AUTHENTICATION LIFECYCLE ---
  const [logoError, setLogoError] = useState(false);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setCurrentUser(fbUser);
      setCheckingAuth(false);
      if (fbUser) {
        console.log("Premium User Authenticated with VitaCore Auth:", fbUser.email);
        if (fbUser.displayName) {
          setUserName(fbUser.displayName);
          localStorage.setItem('vitacore_username', fbUser.displayName);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const [recipesList, setRecipesList] = useState<Recipe[]>(() => {
    const saved = localStorage.getItem('vitacore_custom_recipes');
    if (saved) {
      try { return [...PRELOADED_RECIPES, ...JSON.parse(saved)]; } catch (e) { }
    }
    return PRELOADED_RECIPES;
  });

  // Track user-added custom workouts
  const [customWorkouts, setCustomWorkouts] = useState<Workout[]>([]);

  // Selected Tab
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [workoutSubTab, setWorkoutSubTab] = useState<'trainer' | 'library'>('trainer');
  const [recipesSubTab, setRecipesSubTab] = useState<'catalog' | 'fridge' | 'community' | 'photo'>('catalog');

  // Daily log tracker state
  const [dailyLog, setDailyLog] = useState<DailyLog>(() => {
    const saved = localStorage.getItem(`vitacore_log_${todayStr}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // User feedback: previous hardcoded 1800 water was annoying, reset if it's exactly 1800 and empty lists (old template)
        if (parsed.waterConsumed === 1800 && parsed.foodLogs?.length === 2 && parsed.stepsCount === 6420) {
          parsed.waterConsumed = 0;
          parsed.stepsCount = 0;
          parsed.foodLogs = [];
          parsed.exerciseLogs = [];
        }
        return parsed;
      } catch (e) { }
    }
    return {
      date: todayStr,
      waterLimit: 3000, // in ml
      waterConsumed: 0, // start empty
      calorieGoal: 2500, // kcal target
      stepsGoal: 10000,
      stepsCount: 0, // start empty
      foodLogs: [], // start empty
      exerciseLogs: [] // start empty
    };
  });

  // Save state back to localStorage
  useEffect(() => {
    localStorage.setItem('vitacore_username', userName);
  }, [userName]);

  useEffect(() => {
    localStorage.setItem(`vitacore_log_${todayStr}`, JSON.stringify(dailyLog));
  }, [dailyLog, todayStr]);

  // Save only new generated recipes (filter out starting preloaded items)
  useEffect(() => {
    const customOnly = recipesList.filter(
      r => !PRELOADED_RECIPES.some(pr => pr.recipeName === r.recipeName)
    );
    localStorage.setItem('vitacore_custom_recipes', JSON.stringify(customOnly));
  }, [recipesList]);

  // --- SUBMISSION FORMS STATE ---
  // Food intake manual logging
  const [showAddFoodModal, setShowAddFoodModal] = useState(false);
  const [foodForm, setFoodForm] = useState({
    name: '',
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
    time: '12:00'
  });

  // Exercise manual logging
  const [showAddExerciseModal, setShowAddExerciseModal] = useState(false);
  const [exerciseForm, setExerciseForm] = useState({
    name: '',
    duration: '',
    caloriesBurned: '',
    time: '18:30'
  });

  // Custom Goal Adjustment Panel
  const [showSettings, setShowSettings] = useState(false);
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
      recognition.lang = 'tr-TR';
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
      triggerNotification("📸 Görsel yüklendi! Gemini malzemeleri görsel üzerinden de analiz edecek.");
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
  const [notification, setNotification] = useState<string | null>(null);

  const triggerNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => {
      setNotification(prev => prev === msg ? null : prev);
    }, 5500);
  };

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

  // Manual Food Submission
  const handleFoodSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!foodForm.name || !foodForm.calories) {
      alert("Lütfen besin adı ve kalori miktarını giriniz.");
      return;
    }

    const newItem: FoodLogItem = {
      id: Date.now().toString(),
      name: foodForm.name,
      calories: parseInt(foodForm.calories) || 0,
      protein: parseInt(foodForm.protein) || 0,
      carbs: parseInt(foodForm.carbs) || 0,
      fat: parseInt(foodForm.fat) || 0,
      time: foodForm.time || '12:00'
    };

    setDailyLog(prev => ({
      ...prev,
      foodLogs: [newItem, ...prev.foodLogs]
    }));

    // Reset Form & close
    setFoodForm({ name: '', calories: '', protein: '', carbs: '', fat: '', time: '12:00' });
    setShowAddFoodModal(false);
    triggerNotification(`🍳 "${newItem.name}" günlüğe başarıyla kaydedildi!`);
  };

  // Manual Exercise Submission
  const handleExerciseSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!exerciseForm.name || !exerciseForm.duration || !exerciseForm.caloriesBurned) {
      alert("Lütfen tüm alanları doldurunuz.");
      return;
    }

    const newItem: ExerciseLogItem = {
      id: Date.now().toString(),
      name: exerciseForm.name,
      duration: parseInt(exerciseForm.duration) || 0,
      caloriesBurned: parseInt(exerciseForm.caloriesBurned) || 0,
      time: exerciseForm.time || '18:30'
    };

    setDailyLog(prev => ({
      ...prev,
      exerciseLogs: [newItem, ...prev.exerciseLogs]
    }));

    // Reset & Close
    setExerciseForm({ name: '', duration: '', caloriesBurned: '', time: '18:30' });
    setShowAddExerciseModal(false);
    triggerNotification(`💪 Antrenman "${newItem.name}" günlüğe eklendi ve kaloriler yakıldı!`);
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

  // Save Settings panel
  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault();
    setDailyLog(prev => ({
      ...prev,
      calorieGoal: Number(settingsForm.calorieGoal) || 2500,
      waterLimit: Number(settingsForm.waterLimit) || 3000,
      stepsGoal: Number(settingsForm.stepsGoal) || 10000
    }));
    setUserName(settingsForm.userName || 'Kullanıcı');
    setShowSettings(false);
    triggerNotification("⚙️ Günlük hedefleriniz ve profil ayarlarınız başarıyla güncellendi!");
  };

  const handleProfileSynced = (name: string, calLimit: number, waterGoal: number) => {
    setUserName(name);
    setDailyLog(prev => ({
      ...prev,
      calorieGoal: calLimit,
      waterLimit: waterGoal
    }));
  };

  const handleSignOut = async () => {
    try {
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

  const handleLogAnalyzedMeal = (mealName: string, calories: number, protein: number, carbs: number, fat: number) => {
    const timeNow = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    const logItem: FoodLogItem = {
      id: `photo-${Date.now()}`,
      name: mealName,
      calories: calories,
      protein: protein,
      carbs: carbs,
      fat: fat,
      time: timeNow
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
      time: f.time || new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    }));

    setDailyLog(prev => ({
      ...prev,
      foodLogs: [...cleanFoods, ...prev.foodLogs]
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
      const response = await fetch('/api/gemini/generate-recipe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ingredients: aiRecipeIngredients,
          mealType: aiRecipeMealType,
          fitnessGoal: aiRecipeGoal,
          dietType: aiRecipeDietType,
          image: recipeImageBase64
        })
      });

      const data = await response.json();
      if (data.recipe) {
        const recipe: Recipe = data.recipe;
        
        // Auto trigger high priority Imagen picture painter
        try {
          const imgResponse = await fetch('/api/gemini/generate-recipe-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ recipeName: recipe.recipeName })
          });
          const imgData = await imgResponse.json();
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
        triggerNotification(`✨ Gemini AI mutfakta! Özel "${recipe.recipeName}" tarifi ve resmi hazır.`);
      } else {
        setAiRecipeError('Tarif türetilemedi. Lütfen daha belirgin malzemeler yazıp veya başka bir görsel yükleyip tekrar deneyiniz.');
      }
    } catch (e: any) {
      setAiRecipeError('Bağlantı hatası oluştu. Çevrimdışı akıllı şablon oluşturuluyor...');
      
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
          tips: "Gemini API anahtarı girildiğinde çok daha spesifik diyetisyen onaylı tarifler üretilir."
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
      const response = await fetch('/api/gemini/generate-workout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRegion: aiWorkoutRegion,
          duration: aiWorkoutDuration,
          difficulty: aiWorkoutLevel
        })
      });

      const data = await response.json();
      if (data.workout) {
        const workout: Workout = data.workout;
        setCustomWorkouts(prev => [workout, ...prev]);
        setSelectedWorkout(workout);
        triggerNotification(`✨ Trainer asistanı devrede! "${workout.workoutName}" geliştirildi.`);
      } else {
        setAiWorkoutError('Egzersiz programı oluşturulamadı.');
      }
    } catch (e: any) {
      setAiWorkoutError('Bağlantı hatası. Çevrimdışı kütüphane yüklendi.');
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

  // COMBINE AND RECALCULATE LOGS
  const totalCaloriesEarned = dailyLog.foodLogs.reduce((sum, item) => sum + item.calories, 0);
  const totalCaloriesBurned = dailyLog.exerciseLogs.reduce((sum, item) => sum + item.caloriesBurned, 0);
  
  // Custom baseline metabolic rate (e.g. BMR is 1800 kcal) plus active calories burned
  // Net balance budget remaining = Goal - consumed + burned
  const caloriesRemaining = Math.max(0, dailyLog.calorieGoal - totalCaloriesEarned);
  const calorieProgressPercentage = Math.min(100, Math.round((totalCaloriesEarned / dailyLog.calorieGoal) * 100));

  // Macronutrients summary inside food tracker logs
  const totalProtein = dailyLog.foodLogs.reduce((sum, item) => sum + item.protein, 0);
  const totalCarbs = dailyLog.foodLogs.reduce((sum, item) => sum + item.carbs, 0);
  const totalFat = dailyLog.foodLogs.reduce((sum, item) => sum + item.fat, 0);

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
         {notification && (
          <div id="toast-banner" className="fixed top-0 left-0 right-0 z-[60] bg-gradient-to-r from-emerald-600 to-teal-800 text-white py-3 px-6 text-sm flex items-center justify-between shadow-2xl transition-all duration-500 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-3 mx-auto">
              <Sparkles className="w-5 h-5 text-yellow-300 shrink-0" />
              <span className="font-semibold tracking-wide font-display">{notification}</span>
            </div>
            <button type="button" onClick={() => setNotification(null)} className="text-white/80 hover:text-white font-bold text-xs bg-black/20 hover:bg-black/40 px-2.5 py-1 rounded-lg">Kapat</button>
          </div>
        )}
        <Auth 
          onAuthSuccess={(userFromAuth) => {
            triggerNotification(`⚡ Giriş onaylandı! Hoş geldin, ${userFromAuth.displayName || userName}`);
          }} 
          triggerNotification={triggerNotification} 
        />
      </div>
    );
  }

  return (
    <div className={`min-h-screen font-sans flex flex-col antialiased transition-colors duration-200 ${
      theme === 'light' ? 'bg-[#F3F4F6] text-[#1F2937]' : 'bg-[#0A0B0E] text-[#E0E2E6]'
    }`}>
      
      {/* GLOBAL TOAST BANNER */}
      {notification && (
        <div id="toast-banner" className="bg-gradient-to-r from-emerald-600 to-teal-800 text-white py-3 px-6 text-sm flex items-center justify-between shadow-2xl transition-all duration-500 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 mx-auto">
            <Sparkles className="w-5 h-5 text-yellow-300 shrink-0" />
            <span className="font-semibold tracking-wide font-display">{notification}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-white/80 hover:text-white font-bold text-xs bg-black/20 hover:bg-black/40 px-2.5 py-1 rounded-lg">Kapat</button>
        </div>
      )}

      {/* HEADER / NAVIGATION */}
      <header className={`h-20 border-b flex items-center justify-between px-6 sm:px-10 shrink-0 sticky top-0 z-40 transition-colors duration-200 ${
        theme === 'light' ? 'bg-white border-zinc-200 shadow-sm' : 'bg-[#0F1117] border-white/5'
      }`}>
        <div className="flex items-center gap-3">
          {!logoError ? (
            <img 
              src={VITACORE_LOGO} 
              onError={() => setLogoError(true)} 
              alt="YemekGym Logo" 
              className="w-9 h-9 object-contain rounded-xl shadow-lg border border-white/10"
            />
          ) : (
            <div className="w-9 h-9 bg-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/10">
              <div className="w-4 h-4 border-[3px] border-black rounded-lg"></div>
            </div>
          )}
          <span className={`text-xl font-bold tracking-tight font-display transition-colors duration-200 ${
            theme === 'light' ? 'text-zinc-900' : 'text-white'
          }`}>
            Yemek<span className="text-emerald-500 font-extrabold tracking-tight">Gym</span>
          </span>
          <span className={`text-[10px] px-2 py-0.5 rounded font-mono uppercase ml-2 hidden sm:inline-block ${
            theme === 'light' ? 'bg-zinc-100 text-emerald-600 border border-zinc-200 font-bold' : 'bg-white/5 text-emerald-400'
          }`}>
            Yemek & Yaşam
          </span>
        </div>

        {/* Navigation Tabs */}
        <nav className="hidden md:flex gap-1 sm:gap-4 text-xs sm:text-sm font-medium overflow-x-auto max-w-full scrollbar-hidden">
          <button id="nav-tab-dashboard" onClick={() => setActiveTab('dashboard')} className={getNavTabClass('dashboard')}>
            Özet Ekranı
          </button>
          <button id="nav-tab-recipes" onClick={() => setActiveTab('recipes')} className={getNavTabClass('recipes')}>
            🍳 Yemek & Dolap
          </button>

          <button id="nav-tab-voice" onClick={() => setActiveTab('voice')} className={getNavTabClass('voice')}>
            🎙️ AI Sesli Koç & Log
          </button>
          <button id="nav-tab-workouts" onClick={() => setActiveTab('workouts')} className={getNavTabClass('workouts')}>
            Kişisel Fitness
          </button>
          <button id="nav-tab-profile" onClick={() => setActiveTab('profile')} className={getNavTabClass('profile')}>
            👤 Profil & Makro
          </button>
          <button id="nav-tab-social" onClick={() => setActiveTab('social')} className={getNavTabClass('social')}>
            🏆 Liderlik Tablosu
          </button>
        </nav>

        {/* User Info & Settings triggers */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          {currentUser && (
            <button 
              onClick={handleSignOut}
              className="w-9 h-9 items-center justify-center bg-rose-500/10 hover:bg-rose-500/20 rounded-lg text-rose-400 transition-colors flex cursor-pointer"
              title="Çıkış Yap"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}

          {/* Top header theme toggle */}
          <button 
            onClick={() => handleThemeChange(theme === 'light' ? 'dark' : 'light')}
            className={`w-9 h-9 items-center justify-center rounded-lg transition-colors flex cursor-pointer ${
              theme === 'light' 
                ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700' 
                : 'bg-white/5 hover:bg-white/10 text-gray-300'
            }`}
            title={theme === 'light' ? 'Koyu Temaya Geç' : 'Açık Temaya Geç'}
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          <button 
            onClick={() => setActiveTab('premium')}
            className={`w-9 h-9 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
              theme === 'light' ? 'bg-amber-100 hover:bg-amber-200 text-amber-700' : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-500'
            }`}
            title="VIP Hub"
          >
            <Crown className="w-5 h-5" />
          </button>

          <button 
            onClick={() => {
              setSettingsForm({
                calorieGoal: dailyLog.calorieGoal,
                waterLimit: dailyLog.waterLimit,
                stepsGoal: dailyLog.stepsGoal,
                userName: userName
              });
              setShowSettings(true);
            }}
            className={`w-9 h-9 items-center justify-center rounded-lg transition-colors cursor-pointer hidden sm:flex ${
              theme === 'light' ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700' : 'bg-white/5 hover:bg-white/10 text-gray-300'
            }`}
            title="Hedef Ayarları"
          >
            <Settings className="w-4 h-4" />
          </button>

          <div className="text-right hidden md:block">
            <p className="text-[10px] text-gray-500 font-bold uppercase font-mono">{currentUser ? "YemekGym Üye" : "Misafir"}</p>
            <p className={`text-xs font-semibold leading-tight ${theme === 'light' ? 'text-zinc-800' : 'text-white'}`}>{userName}</p>
          </div>

          <div 
            className="w-10 h-10 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-700 p-[2px] cursor-pointer" 
            onClick={() => setActiveTab('profile')}
          >
            <div className="w-full h-full rounded-full bg-[#0A0B0E] flex items-center justify-center text-xs font-bold text-white uppercase tracking-wider font-mono">
              {userName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
            </div>
          </div>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 pb-24 md:pb-8 sm:p-6 md:p-8 flex flex-col gap-6 overflow-x-hidden">
        
        {/* TAB 1: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            
            <DeviceSync 
              theme={theme} 
              onSyncComplete={(steps) => setDailyLog(prev => ({ ...prev, stepsCount: steps }))} 
            />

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
                    <span className="text-sm font-bold text-white">{dailyLog.calorieGoal}</span>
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
              <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 flex-1 flex flex-col justify-center">
                <h3 className="text-xs uppercase tracking-widest text-gray-400 font-semibold mb-6 flex items-center justify-between">
                  <span>Mevcut Makrolar</span>
                  <span className="text-[9px] text-gray-600 bg-gray-900 px-2 py-1 rounded-full">GÜNLÜK HEDEF</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Protein */}
                  <div className="bg-[#0A0B0E] py-6 px-4 rounded-2xl flex flex-col items-center justify-center relative overflow-hidden group border border-white/[0.02] hover:border-emerald-500/20 transition-colors">
                    <div className="absolute inset-0 bg-emerald-500/5 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    <svg className="w-[100px] h-[100px] transform -rotate-90">
                      <circle cx="50" cy="50" r="42" className="stroke-gray-900" strokeWidth="8" fill="none" />
                      <circle cx="50" cy="50" r="42" className="stroke-emerald-500 transition-all duration-1000 ease-out" strokeWidth="8" fill="none" strokeDasharray="263.89" strokeDashoffset={263.89 - (Math.min(100, (totalProtein / 140) * 100) / 100) * 263.89} strokeLinecap="round" />
                    </svg>
                    <div className="absolute flex flex-col items-center justify-center" style={{ top: '60px' }}>
                      <span className="text-white font-black text-2xl leading-none">{totalProtein}</span>
                      <span className="text-[10px] text-gray-500 font-bold uppercase mt-1">/ 140g</span>
                    </div>
                    <div className="mt-5 text-center relative z-10 w-full pt-4 border-t border-white/5">
                      <span className="text-xs text-emerald-400 font-bold uppercase tracking-wider block">Protein</span>
                      <span className="text-[10px] text-gray-500 leading-tight block mt-1 whitespace-nowrap">Kas Onarımı</span>
                    </div>
                  </div>
                  {/* Carbs */}
                  <div className="bg-[#0A0B0E] py-6 px-4 rounded-2xl flex flex-col items-center justify-center relative overflow-hidden group border border-white/[0.02] hover:border-amber-500/20 transition-colors">
                    <div className="absolute inset-0 bg-amber-500/5 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    <svg className="w-[100px] h-[100px] transform -rotate-90">
                      <circle cx="50" cy="50" r="42" className="stroke-gray-900" strokeWidth="8" fill="none" />
                      <circle cx="50" cy="50" r="42" className="stroke-amber-500 transition-all duration-1000 ease-out" strokeWidth="8" fill="none" strokeDasharray="263.89" strokeDashoffset={263.89 - (Math.min(100, (totalCarbs / 260) * 100) / 100) * 263.89} strokeLinecap="round" />
                    </svg>
                    <div className="absolute flex flex-col items-center justify-center" style={{ top: '60px' }}>
                      <span className="text-white font-black text-2xl leading-none">{totalCarbs}</span>
                      <span className="text-[10px] text-gray-500 font-bold uppercase mt-1">/ 260g</span>
                    </div>
                    <div className="mt-5 text-center relative z-10 w-full pt-4 border-t border-white/5">
                      <span className="text-xs text-amber-500 font-bold uppercase tracking-wider block">Karb</span>
                      <span className="text-[10px] text-gray-500 leading-tight block mt-1 whitespace-nowrap">Enerji</span>
                    </div>
                  </div>
                  {/* Fat */}
                  <div className="bg-[#0A0B0E] py-6 px-4 rounded-2xl flex flex-col items-center justify-center relative overflow-hidden group border border-white/[0.02] hover:border-rose-500/20 transition-colors">
                    <div className="absolute inset-0 bg-rose-500/5 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    <svg className="w-[100px] h-[100px] transform -rotate-90">
                      <circle cx="50" cy="50" r="42" className="stroke-gray-900" strokeWidth="8" fill="none" />
                      <circle cx="50" cy="50" r="42" className="stroke-rose-500 transition-all duration-1000 ease-out" strokeWidth="8" fill="none" strokeDasharray="263.89" strokeDashoffset={263.89 - (Math.min(100, (totalFat / 80) * 100) / 100) * 263.89} strokeLinecap="round" />
                    </svg>
                    <div className="absolute flex flex-col items-center justify-center" style={{ top: '60px' }}>
                      <span className="text-white font-black text-2xl leading-none">{totalFat}</span>
                      <span className="text-[10px] text-gray-500 font-bold uppercase mt-1">/ 80g</span>
                    </div>
                    <div className="mt-5 text-center relative z-10 w-full pt-4 border-t border-white/5">
                      <span className="text-xs text-rose-500 font-bold uppercase tracking-wider block">Yağ</span>
                      <span className="text-[10px] text-gray-500 leading-tight block mt-1 whitespace-nowrap">Hormon</span>
                    </div>
                  </div>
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
                <SleepRecovery />
                <BreathingZone />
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
                            <button 
                              onClick={() => handleDeleteFoodLog(item.id)}
                              className="text-gray-500 hover:text-red-400 p-1"
                              title="Sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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
                            <button 
                              onClick={() => handleDeleteExerciseLog(item.id)}
                              className="text-gray-500 hover:text-red-400 p-1"
                              title="Sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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
              <FastingTracker />
              <DailySupplements />
            </div>

            <DashboardStats 
              stepsCount={dailyLog.stepsCount}
              calorieGoal={dailyLog.calorieGoal}
            />
          </div>
        )}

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
                    fitnessGoal="Kilo Verme"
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
                          <Sparkles className="w-6 h-6" />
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
                onComplete={(elapsedMin, caloriesBurned) => {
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
                  <InteractiveBody3D theme={theme} />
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
                <Zap className="w-3.5 h-3.5 fill-current text-current" /> 🤖 AI Egzersiz Antrenörü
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

              {/* 3D Anatomical interactive character widget */}
              <InteractiveBody3D 
                onRegionSelect={setActiveWorkoutMuscleFilter} 
                selectedRegion={activeWorkoutMuscleFilter as any} 
              />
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
                    <h3 className="text-xl font-bold text-white">AI Personal Trainer</h3>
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
                        Gemini Antrenman Programı Üret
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
              onAddFoodFromBarcode={(food) => {
                const newItem = {
                  id: Date.now().toString(),
                  name: food.name,
                  calories: food.calories,
                  protein: food.protein,
                  carbs: food.carbs,
                  fat: food.fat,
                  time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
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

      </main>

      {/* MOBILE BOTTOM NAVIGATION */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0E1015]/90 backdrop-blur-xl border-t border-white/5 pb-safe rounded-t-3xl shadow-[0_-10px_40px_-10px_rgba(0,0,0,0.5)]">
        <div className="flex justify-around items-center h-20 px-4">
          <button 
            onClick={() => setActiveTab('dashboard')} 
            className={`flex flex-col items-center justify-center w-16 gap-1 transition-colors ${activeTab === 'dashboard' ? 'text-emerald-400' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <div className={`p-1.5 rounded-xl transition-all ${activeTab === 'dashboard' ? 'bg-emerald-500/10' : ''}`}>
              <Clipboard className="w-5 h-5" />
            </div>
            <span className="text-[9px] font-bold tracking-wider">Özet</span>
          </button>
          
          <button 
            onClick={() => setActiveTab('recipes')} 
            className={`flex flex-col items-center justify-center w-16 gap-1 transition-colors ${activeTab === 'recipes' ? 'text-emerald-400' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <div className={`p-1.5 rounded-xl transition-all ${activeTab === 'recipes' ? 'bg-emerald-500/10' : ''}`}>
              <Apple className="w-5 h-5" />
            </div>
            <span className="text-[9px] font-bold tracking-wider">Yemek</span>
          </button>

          {/* Center Voice/Log FAB */}
          <button 
            onClick={() => setActiveTab('voice')} 
            className="flex flex-col items-center justify-center -mt-8 relative group"
          >
            <div className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg shadow-emerald-500/20 transition-transform group-hover:-translate-y-1 ${activeTab === 'voice' ? 'bg-emerald-400 text-black' : 'bg-gradient-to-tr from-emerald-500 to-teal-400 text-black'}`}>
              <Mic className="w-6 h-6" />
            </div>
            <span className={`text-[10px] font-bold tracking-wider mt-2 ${activeTab === 'voice' ? 'text-emerald-400' : 'text-gray-400'}`}>Log</span>
          </button>

          <button 
            onClick={() => setActiveTab('workouts')} 
            className={`flex flex-col items-center justify-center w-16 gap-1 transition-colors ${activeTab === 'workouts' ? 'text-emerald-400' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <div className={`p-1.5 rounded-xl transition-all ${activeTab === 'workouts' ? 'bg-emerald-500/10' : ''}`}>
              <Dumbbell className="w-5 h-5" />
            </div>
            <span className="text-[9px] font-bold tracking-wider">Fitness</span>
          </button>

          <button 
            onClick={() => setActiveTab('profile')} 
            className={`flex flex-col items-center justify-center w-16 gap-1 transition-colors ${activeTab === 'profile' || activeTab === 'premium' ? 'text-emerald-400' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <div className={`p-1.5 rounded-xl transition-all ${activeTab === 'profile' || activeTab === 'premium' ? 'bg-emerald-500/10' : ''}`}>
              <User className="w-5 h-5" />
            </div>
            <span className="text-[9px] font-bold tracking-wider">Profil</span>
          </button>
        </div>
      </div>

      {/* FOOTER */}
      <footer className="hidden md:block mt-auto border-t border-white/5 py-6 bg-[#0E1015] text-center text-xs text-gray-500 tracking-wide shrink-0">
        <div className="max-w-7xl mx-auto px-10 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p>© 2026 YemekGym - Her Hakkı Saklıdır. Sağlıklı yaşam ve diyet asistanı.</p>
          <div className="flex gap-4">
            <a href="#" className="hover:text-white" onClick={() => triggerNotification("Gizlilik Sözleşmesi henüz taslak aşamasındadır.")}>Gizlilik</a>
            <span>•</span>
            <a href="#" className="hover:text-white" onClick={() => triggerNotification("Kullanım Şartları: Bu uygulama tıbbi tavsiye yerine geçmez.")}>Kullanım Şartları</a>
          </div>
        </div>
      </footer>

      {/* SETTINGS ADJUSTMENT MODAL */}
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
