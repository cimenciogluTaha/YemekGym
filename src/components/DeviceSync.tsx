import { useState, useEffect } from 'react';
import { Watch, RefreshCw, CheckCircle2, Smartphone, Heart, Footprints, Flame, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Capacitor } from '@capacitor/core';
import { HEALTH_META_KEY } from '../utils/aiClient';

// Dynamically import health plugin only on native
let Health: any = null;
const loadHealthPlugin = async () => {
  if (Capacitor.isNativePlatform()) {
    try {
      const mod = await import('@capgo/capacitor-health');
      Health = mod.Health;
    } catch (e) {
      console.warn('Health plugin not available:', e);
    }
  }
};

interface HealthData {
  steps: number;
  calories: number;
  heartRate: number;
  distance: number; // in km
}

export default function DeviceSync({ theme = 'dark', onSyncComplete }: { theme?: 'light' | 'dark', onSyncComplete: (steps: number) => void }) {
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(() => localStorage.getItem('vitacore_last_sync'));
  const [healthData, setHealthData] = useState<HealthData | null>(() => {
    const saved = localStorage.getItem('vitacore_health_data');
    return saved ? JSON.parse(saved) : null;
  });
  const [isNative, setIsNative] = useState(false);
  const [healthAvailable, setHealthAvailable] = useState(false);

  useEffect(() => {
    const init = async () => {
      const native = Capacitor.isNativePlatform();
      setIsNative(native);
      if (native) {
        await loadHealthPlugin();
        if (Health) {
          try {
            const result = await Health.isAvailable();
            setHealthAvailable(result.available);
          } catch {
            setHealthAvailable(false);
          }
        }
      }
    };
    init();
  }, []);

  const getTodayRange = () => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return {
      startDate: startOfDay.toISOString(),
      endDate: now.toISOString()
    };
  };

  const syncFromHealthConnect = async (): Promise<HealthData> => {
    if (!Health) throw new Error('Health plugin not loaded');

    // Request permissions
    await Health.requestAuthorization({
      read: ['steps', 'calories', 'heart_rate', 'distance'],
      write: []
    });

    const { startDate, endDate } = getTodayRange();

    // Query aggregated steps
    const stepsResult = await Health.queryAggregated({
      startDate, endDate, dataType: 'steps'
    });

    // Query aggregated calories
    const caloriesResult = await Health.queryAggregated({
      startDate, endDate, dataType: 'calories'
    });

    // Query heart rate (latest sample)
    let heartRate = 0;
    try {
      const hrSamples = await Health.query({
        startDate, endDate, dataType: 'heart_rate', limit: 1
      });
      if (hrSamples?.resultData?.length > 0) {
        heartRate = Math.round(hrSamples.resultData[0].value);
      }
    } catch { /* Heart rate may not be available */ }

    // Query distance
    const distanceResult = await Health.queryAggregated({
      startDate, endDate, dataType: 'distance'
    });

    return {
      steps: stepsResult?.value || 0,
      calories: Math.round(caloriesResult?.value || 0),
      heartRate,
      distance: Number(((distanceResult?.value || 0) / 1000).toFixed(2))
    };
  };

  const syncSimulated = (): HealthData => {
    // Fallback: generate realistic simulated data for web testing
    return {
      steps: Math.floor(Math.random() * 4000) + 3000,
      calories: Math.floor(Math.random() * 300) + 150,
      heartRate: Math.floor(Math.random() * 30) + 65,
      distance: Number((Math.random() * 3 + 1.5).toFixed(2))
    };
  };

  const handleSync = async () => {
    setSyncing(true);

    try {
      let data: HealthData;
      const simulated = !(isNative && healthAvailable && Health);

      if (!simulated) {
        // Real data from Health Connect / HealthKit
        data = await syncFromHealthConnect();
        toast.success("Sağlık verileri cihazdan alındı!");
      } else {
        // Web fallback - simulated with delay for UX
        await new Promise(r => setTimeout(r, 2000));
        data = syncSimulated();
        toast.success("Simülasyon verileri yüklendi (Web modu)");
      }

      setHealthData(data);
      localStorage.setItem('vitacore_health_data', JSON.stringify(data));
      // Yapay zekâ bağlamı için tam zaman damgası ve simülasyon bilgisi (src/utils/aiClient.ts)
      localStorage.setItem(HEALTH_META_KEY, JSON.stringify({ syncedAt: new Date().toISOString(), simulated }));
      onSyncComplete(data.steps);

      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setLastSync(now);
      localStorage.setItem('vitacore_last_sync', now);
    } catch (err: any) {
      console.error('Sync error:', err);
      toast.error("Senkronizasyon başarısız: " + (err?.message || 'Bilinmeyen hata'));
    } finally {
      setSyncing(false);
    }
  };

  const openHealthSettings = async () => {
    if (Health) {
      try {
        await Health.openHealthConnectSettings();
      } catch {
        toast.error("Ayarlar açılamadı");
      }
    }
  };

  return (
    <div className={`w-full relative overflow-hidden rounded-3xl p-5 transition-all group ${
      theme === 'light' 
        ? 'bg-gradient-to-br from-indigo-50 to-white border border-indigo-100 shadow-sm' 
        : 'bg-gradient-to-br from-indigo-900/20 to-black/40 border border-indigo-500/10'
    }`}>
      {/* Decorative background blur */}
      <div className="absolute -top-10 -right-10 w-32 h-32 bg-indigo-500/20 rounded-full blur-3xl group-hover:bg-indigo-500/30 transition-all"></div>
      
      <div className="relative z-10 flex flex-col gap-4">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-2xl ${theme === 'light' ? 'bg-indigo-100 text-indigo-600' : 'bg-indigo-500/20 text-indigo-400'}`}>
              <Watch className="w-6 h-6" />
            </div>
            <div>
              <h4 className={`font-black text-lg ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>Cihaz Senkronizasyonu</h4>
              <p className={`text-xs mt-0.5 flex items-center gap-1.5 ${theme === 'light' ? 'text-zinc-500' : 'text-gray-400'}`}>
                <Smartphone className="w-3 h-3" />
                {isNative ? (
                  healthAvailable ? 
                    <span className="text-emerald-400">Health Connect Bağlı ✓</span> : 
                    <span className="text-amber-400">Health Connect Bulunamadı</span>
                ) : (
                  'Web Modu (Simülasyon)'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 w-full sm:w-auto">
            {lastSync && (
              <div className={`text-xs text-right hidden sm:block ${theme === 'light' ? 'text-zinc-500' : 'text-gray-500'}`}>
                Son Eşitleme: <br/> <strong className={theme === 'light' ? 'text-zinc-800' : 'text-gray-300'}>{lastSync}</strong>
              </div>
            )}
            
            <button
              onClick={handleSync}
              disabled={syncing}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold transition-all ${
                syncing 
                  ? 'bg-indigo-500/50 cursor-not-allowed text-white' 
                  : 'bg-indigo-500 hover:bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 hover:-translate-y-0.5'
              }`}
            >
              {syncing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Eşitleniyor...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Verileri Çek
                </>
              )}
            </button>
          </div>
        </div>

        {/* Health Data Cards */}
        {healthData && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-2">
            <div className={`rounded-2xl p-3 text-center ${theme === 'light' ? 'bg-emerald-50 border border-emerald-100' : 'bg-emerald-900/20 border border-emerald-500/10'}`}>
              <Footprints className={`w-5 h-5 mx-auto mb-1 ${theme === 'light' ? 'text-emerald-600' : 'text-emerald-400'}`} />
              <p className={`text-lg font-black ${theme === 'light' ? 'text-emerald-700' : 'text-emerald-300'}`}>
                {healthData.steps.toLocaleString()}
              </p>
              <p className={`text-[10px] uppercase tracking-wider font-bold ${theme === 'light' ? 'text-emerald-500' : 'text-emerald-500/70'}`}>Adım</p>
            </div>

            <div className={`rounded-2xl p-3 text-center ${theme === 'light' ? 'bg-orange-50 border border-orange-100' : 'bg-orange-900/20 border border-orange-500/10'}`}>
              <Flame className={`w-5 h-5 mx-auto mb-1 ${theme === 'light' ? 'text-orange-600' : 'text-orange-400'}`} />
              <p className={`text-lg font-black ${theme === 'light' ? 'text-orange-700' : 'text-orange-300'}`}>
                {healthData.calories}
              </p>
              <p className={`text-[10px] uppercase tracking-wider font-bold ${theme === 'light' ? 'text-orange-500' : 'text-orange-500/70'}`}>Kalori</p>
            </div>

            <div className={`rounded-2xl p-3 text-center ${theme === 'light' ? 'bg-red-50 border border-red-100' : 'bg-red-900/20 border border-red-500/10'}`}>
              <Heart className={`w-5 h-5 mx-auto mb-1 ${theme === 'light' ? 'text-red-600' : 'text-red-400'}`} />
              <p className={`text-lg font-black ${theme === 'light' ? 'text-red-700' : 'text-red-300'}`}>
                {healthData.heartRate > 0 ? healthData.heartRate : '—'}
              </p>
              <p className={`text-[10px] uppercase tracking-wider font-bold ${theme === 'light' ? 'text-red-500' : 'text-red-500/70'}`}>Nabız</p>
            </div>

            <div className={`rounded-2xl p-3 text-center ${theme === 'light' ? 'bg-blue-50 border border-blue-100' : 'bg-blue-900/20 border border-blue-500/10'}`}>
              <Footprints className={`w-5 h-5 mx-auto mb-1 ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />
              <p className={`text-lg font-black ${theme === 'light' ? 'text-blue-700' : 'text-blue-300'}`}>
                {healthData.distance} km
              </p>
              <p className={`text-[10px] uppercase tracking-wider font-bold ${theme === 'light' ? 'text-blue-500' : 'text-blue-500/70'}`}>Mesafe</p>
            </div>
          </div>
        )}

        {/* Native-only: Health Connect settings link */}
        {isNative && !healthAvailable && (
          <button
            onClick={openHealthSettings}
            className="flex items-center justify-center gap-2 text-xs text-amber-400 hover:text-amber-300 transition-colors mt-1"
          >
            <AlertTriangle className="w-3 h-3" />
            Health Connect uygulamasını aç ve izinleri ver
          </button>
        )}
      </div>
    </div>
  );
}
