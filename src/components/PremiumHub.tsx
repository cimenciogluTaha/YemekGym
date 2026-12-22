import { useState, lazy, Suspense } from 'react';
import { Scale, Moon, Scan, ShoppingBag, FileText, Heart, Crown, Target, Dumbbell, Leaf, LayoutGrid, Camera, Ruler } from 'lucide-react';
import PremiumGate from './PremiumGate';
import { useDeepLink } from '../utils/deepLink';
import { PREMIUM_FEATURES, usePremium } from '../utils/premium';
const ProgressCharts = lazy(() => import('./ProgressCharts'));
const SleepCircadianTracker = lazy(() => import('./SleepCircadianTracker'));
const BarcodeScanner = lazy(() => import('./BarcodeScanner'));
const ShoppingListTab = lazy(() => import('./ShoppingListTab'));
const ReportGenerator = lazy(() => import('./ReportGenerator'));
const PeriodCycleTracker = lazy(() => import('./PeriodCycleTracker'));
const GoalProjection = lazy(() => import('./GoalProjection'));
const MicroNutrients = lazy(() => import('./MicroNutrients'));
const StrengthPRs = lazy(() => import('./StrengthPRs'));
const ProgressPhotos = lazy(() => import('./ProgressPhotos'));
const Measurements = lazy(() => import('./Measurements'));
import type { Micros } from '../utils/micros';
import { FoodLogItem, ExerciseLogItem } from '../types';

interface PremiumHubProps {
  currentWeight: number | null;
  onWeightUpdated: (w: number) => void;
  foodLogs: FoodLogItem[];
  exerciseLogs: ExerciseLogItem[];
  waterConsumed: number;
  waterLimit: number;
  calorieGoal: number;
  onApplyCalorieGoal?: (kcal: number) => void;
  onAddFoodFromBarcode: (food: { name: string; calories: number; protein: number; carbs: number; fat: number; micros?: Micros }) => void;
}

type PremiumSection = 'charts' | 'photos' | 'measure' | 'micros' | 'projection' | 'strength' | 'sleep' | 'barcode' | 'shopping' | 'report' | 'cycle';

export default function PremiumHub({
  currentWeight,
  onWeightUpdated,
  foodLogs,
  exerciseLogs,
  waterConsumed,
  waterLimit,
  calorieGoal,
  onApplyCalorieGoal,
  onAddFoodFromBarcode
}: PremiumHubProps) {
  const [activeSection, setActiveSection] = useState<PremiumSection>('charts');
  // Bildirimden gelen "shopping/menu" gibi yollar
  useDeepLink(0, false, (seg) => { if (seg === 'shopping') setActiveSection('shopping'); });
  const premium = usePremium();
  const locked = (id: string) => !premium.isPremium && id in PREMIUM_FEATURES;

  const SECTIONS = [
    { id: 'charts', label: 'Biyometrik Grafikler', desc: 'Ağırlık & Kalori Dengesi', icon: Scale, color: 'text-emerald-400 border-emerald-500/10' },
    { id: 'photos', label: 'Gelişim Fotoğrafları', desc: 'Önce/sonra, yalnızca telefonda', icon: Camera, color: 'text-emerald-400 border-emerald-500/10' },
    { id: 'measure', label: 'Vücut Ölçüleri', desc: 'Bel, kalça, göğüs, kol, bacak', icon: Ruler, color: 'text-emerald-400 border-emerald-500/10' },
    { id: 'micros', label: 'Mikro Besinler', desc: 'Lif, tuz, vitamin, mineral', icon: Leaf, color: 'text-lime-400 border-lime-500/10' },
    { id: 'projection', label: 'Hedef Tahmini', desc: 'Hedef kiloya varış tarihi', icon: Target, color: 'text-emerald-400 border-emerald-500/10' },
    { id: 'strength', label: 'Güç Rekorları', desc: 'Tahmini 1RM & rekorlar', icon: Dumbbell, color: 'text-violet-400 border-violet-500/10' },
    { id: 'sleep', label: 'Sirkadyen Saat & Uyku', desc: 'Biyolojik Uyum Raporu', icon: Moon, color: 'text-indigo-400 border-indigo-500/10' },
    { id: 'barcode', label: 'Barkod Tarayıcı', desc: 'Canlı Kamera Gıda Analizi', icon: Scan, color: 'text-violet-400 border-violet-500/10' },
    { id: 'shopping', label: 'Alışveriş & Kiler', desc: 'Liste, Menü, Fiyat', icon: ShoppingBag, color: 'text-teal-400 border-teal-500/10' },
    { id: 'report', label: 'Sağlık Özeti', desc: 'Diyetisyen PDF raporu ve özet', icon: FileText, color: 'text-purple-400 border-purple-500/10' },
    { id: 'cycle', label: 'Regl Döngüsü Takibi', desc: 'Kadın Sağlığı & Diyet', icon: Heart, color: 'text-rose-400 border-rose-500/10' }
  ];

  const totalCaloriesConsumed = foodLogs.reduce((acc, curr) => acc + curr.calories, 0);
  const totalCaloriesBurned = exerciseLogs.reduce((acc, curr) => acc + curr.caloriesBurned, 0);

  return (
    <div className="space-y-6">
      
      {/* BAŞLIK */}
      <div className="bg-gradient-to-r from-purple-900/35 via-violet-900/15 to-transparent border border-purple-500/20 p-6 rounded-3xl relative overflow-hidden">
        <div className="space-y-1">
          <span className="text-[10px] bg-purple-500/20 text-purple-300 px-3 py-1 rounded-full font-bold uppercase tracking-widest font-mono flex items-center gap-1.5 w-max">
            <LayoutGrid className="w-3.5 h-3.5" /> Ekstra araçlar
          </span>
          <h2 className="text-xl md:text-2xl font-black text-white leading-tight font-sans tracking-wide">
            Takibini derinleştir
          </h2>
          <p className="text-xs text-violet-200/70 font-sans max-w-[480px]">
            Kilo ve kalori grafikleri, gelişim fotoğrafları, mikro besinler, hedef tarihi tahmini, güç rekorları, uyku ritmi, barkod okuyucu, alışveriş listesi ve yapay zekâ ile sağlık özeti.
          </p>
        </div>
      </div>

      {/* HORIZONTAL SECTIONS NAVIGATION SELECTOR */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 no-print">
        {SECTIONS.map(sec => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              onClick={() => setActiveSection(sec.id as PremiumSection)}
              className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between min-h-[90px] cursor-pointer hover:border-purple-500/20 ${
                active 
                  ? 'bg-gradient-to-br from-purple-500/15 to-[#1A1E29] border-purple-500/40 shadow-inner scale-102' 
                  : 'bg-[#121620] border-white/5 hover:bg-[#1A1E29]'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <Icon className={`w-5 h-5 ${active ? 'text-purple-400' : 'text-gray-400'} transition-all`} />
                {locked(sec.id) && <Crown className="w-3.5 h-3.5 text-amber-500" aria-label="Premium" />}
              </div>
              <div>
                <span className={`text-xs block font-black leading-tight ${active ? 'text-white' : 'text-gray-300'}`}>{sec.label}</span>
                <span className="text-[9px] text-gray-400 mt-0.5 block line-clamp-1">{sec.desc}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* RENDER ACTIVE MODULAR WORKSPACE */}
      {/* Her araç ayrı yüklenir: sayfa açılışında yalnızca seçili araç iner */}
      <Suspense fallback={<div className="h-64 rounded-3xl bg-white/[0.03] animate-pulse" aria-hidden="true" />}>
      <div className="transition-all duration-300">
        {activeSection === 'charts' && (
          <PremiumGate feature="charts">
            <ProgressCharts
              currentWeight={currentWeight}
              onWeightUpdated={onWeightUpdated}
              dailyLogCalConsumed={totalCaloriesConsumed}
              dailyLogCalBurned={totalCaloriesBurned}
            />
          </PremiumGate>
        )}

        {activeSection === 'photos' && <ProgressPhotos />}
        {activeSection === 'measure' && <Measurements />}

        {activeSection === 'micros' && (
          <PremiumGate feature="micros"><MicroNutrients foodLogs={foodLogs} calorieGoal={calorieGoal} /></PremiumGate>
        )}

        {activeSection === 'projection' && (
          <PremiumGate feature="projection"><GoalProjection currentWeight={currentWeight} calorieGoal={calorieGoal} onApplyGoal={onApplyCalorieGoal} /></PremiumGate>
        )}

        {activeSection === 'strength' && (
          <PremiumGate feature="strength"><StrengthPRs /></PremiumGate>
        )}

        {activeSection === 'sleep' && (
          <PremiumGate feature="sleep"><SleepCircadianTracker /></PremiumGate>
        )}

        {activeSection === 'barcode' && (
          <BarcodeScanner 
            onAddFoodFromBarcode={onAddFoodFromBarcode}
          />
        )}

        {activeSection === 'shopping' && (
          <ShoppingListTab calorieGoal={calorieGoal} />
        )}

        {activeSection === 'report' && (
          <PremiumGate feature="report">
            <ReportGenerator 
              currentWeight={currentWeight}
              foodLogs={foodLogs}
              exerciseLogs={exerciseLogs}
              waterConsumed={waterConsumed}
              waterLimit={waterLimit}
            />
          </PremiumGate>
        )}

        {activeSection === 'cycle' && (
          <PeriodCycleTracker />
        )}
      </div>
      </Suspense>

    </div>
  );
}
