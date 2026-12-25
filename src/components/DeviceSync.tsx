import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RefreshCw, Smartphone, Heart, Footprints, Flame, AlertTriangle, Moon, Scale, Route, Dumbbell, Settings2, Info,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  checkAvailability, requestPermissions, openHealthSettings, fetchToday, saveSnapshot, loadSnapshot, demoSnapshot, isEmptySnapshot,
  type Availability, type HealthSnapshot, type HealthMeta,
} from '../utils/health';
import { LOCALE } from '../i18n';
import CountUp from './CountUp';
import WatchFace from './WatchFace';

interface DeviceSyncProps {
  theme?: 'light' | 'dark';
  /** Saatten gelen bugünkü adım sayısı (günlüğe yazılır) */
  onSyncComplete: (steps: number | null) => void;
}

const AUTO_SYNC_AFTER_MS = 15 * 60 * 1000; // son senkron 15 dk'dan eskiyse otomatik yenile

const WORKOUT_TR: Record<string, string> = {
  walking: 'Yürüyüş', running: 'Koşu', runningTreadmill: 'Koşu bandı', cycling: 'Bisiklet', bikingStationary: 'Sabit bisiklet',
  swimming: 'Yüzme', swimmingPool: 'Havuz', hiking: 'Doğa yürüyüşü', yoga: 'Yoga', pilates: 'Pilates',
  strengthTraining: 'Ağırlık', traditionalStrengthTraining: 'Ağırlık', functionalStrengthTraining: 'Fonksiyonel',
  weightlifting: 'Ağırlık', highIntensityIntervalTraining: 'HIIT', elliptical: 'Eliptik', rowingMachine: 'Kürek',
  stairClimbing: 'Merdiven', soccer: 'Futbol', basketball: 'Basketbol', tennis: 'Tenis', dance: 'Dans', other: 'Antrenman',
};

const fmtSleep = (m: number | null) => (m ? `${Math.floor(m / 60)}s ${m % 60}dk` : '—');
const fmtTime = (iso?: string) =>
  iso ? new Date(iso).toLocaleString(LOCALE, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' }) : '';

export default function DeviceSync({ theme = 'dark', onSyncComplete }: DeviceSyncProps) {
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [data, setData] = useState<HealthSnapshot | null>(() => loadSnapshot().data);
  const [meta, setMeta] = useState<HealthMeta | null>(() => loadSnapshot().meta);
  const autoSynced = useRef(false);
  const onSyncRef = useRef(onSyncComplete);
  onSyncRef.current = onSyncComplete;

  const light = theme === 'light';
  const muted = light ? 'text-zinc-500' : 'text-gray-400';
  const strong = light ? 'text-zinc-900' : 'text-white';
  const tile = light ? 'bg-white border-indigo-100' : 'bg-black/30 border-white/5';

  const sync = useCallback(async (opts: { askPermission: boolean; silent?: boolean }) => {
    setSyncing(true);
    try {
      if (opts.askPermission) {
        const { granted } = await requestPermissions();
        if (granted.length === 0) {
          setNeedsPermission(true);
          if (!opts.silent) toast.error('Sağlık verisi izni verilmedi. Ayarlar düğmesinden açabilirsiniz.');
          return;
        }
      }
      const snapshot = await fetchToday();
      saveSnapshot(snapshot, false);
      setData(snapshot);
      setMeta(loadSnapshot().meta);
      setNeedsPermission(false);
      onSyncRef.current(snapshot.steps);
      if (!opts.silent && isEmptySnapshot(snapshot)) {
        toast('Bağlantı kuruldu ama saatten henüz kayıt gelmemiş. Saatinin uygulamasında sağlık verisi paylaşımını aç.', { id: 'saat-bos', icon: '⌚', duration: 6000 });
      } else if (!opts.silent) {
        const src = snapshot.sources.length ? ` (${snapshot.sources.join(', ')})` : '';
        toast.success(`Saat verileri alındı${src}`);
      }
    } catch (err: any) {
      setNeedsPermission(true);
      if (err?.name === 'NoHealthPermissionError') return; // izin düğmesi gösterilir, hata yazdırma
      console.error('Sağlık senkronu hatası:', err);
      if (!opts.silent) toast.error('Senkronizasyon başarısız: ' + (err?.message || 'bilinmeyen hata'));
    } finally {
      setSyncing(false);
    }
  }, []);

  // Açılışta: kullanılabilirlik kontrolü + daha önce bağlandıysa otomatik senkron
  useEffect(() => {
    let cancelled = false;
    checkAvailability().then((a) => {
      if (cancelled) return;
      setAvailability(a);
      const { meta: m } = loadSnapshot();
      const stale = !m || Date.now() - new Date(m.syncedAt).getTime() > AUTO_SYNC_AFTER_MS;
      if (a.ok && m && !m.simulated && stale && !autoSynced.current) {
        autoSynced.current = true;
        sync({ askPermission: false, silent: true });
      }
    });
    return () => { cancelled = true; };
  }, [sync]);

  // Uygulamaya geri dönülünce eskiyse yenile
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !availability?.ok) return;
      const { meta: m } = loadSnapshot();
      if (m && !m.simulated && Date.now() - new Date(m.syncedAt).getTime() > AUTO_SYNC_AFTER_MS) {
        sync({ askPermission: false, silent: true });
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [availability, sync]);

  // Aşağı çekip yenileme: saat verisini hemen yeniden oku
  useEffect(() => {
    const onRefresh = () => { if (availability?.ok) sync({ askPermission: false, silent: true }); };
    window.addEventListener('yemekgym:refresh', onRefresh);
    return () => window.removeEventListener('yemekgym:refresh', onRefresh);
  }, [availability, sync]);

  const showDemo = () => {
    const demo = demoSnapshot();
    saveSnapshot(demo, true);
    setData(demo);
    setMeta(loadSnapshot().meta);
    toast('Demo veriler gösteriliyor (gerçek değil).', { id: 'saat-demo', icon: 'ℹ️' });
  };

  const handleManage = async () => {
    if (availability?.platform === 'ios') { // Apple, uygulamaların Sağlık izin ekranını açmasına izin vermiyor: yolu söyle
      toast('İzinler iPhone ayarlarında: Ayarlar > Gizlilik ve Güvenlik > Sağlık > YemekGym', { id: 'saat-izin', icon: '⌚', duration: 8000 });
      return;
    }
    try {
      await openHealthSettings();
    } catch {
      toast.error('Sağlık ayarları açılamadı.');
    }
  };

  const isNativeOk = availability?.ok === true;
  const platformName = availability?.platform === 'ios' ? 'Apple Sağlık' : 'Health Connect';
  const isDemo = meta?.simulated === true;

  const statusLine = (() => {
    if (!availability) return <span className={muted}>Kontrol ediliyor…</span>;
    if (availability.ok) {
      return needsPermission
        ? <span className="text-amber-400">{platformName}: izin gerekli</span>
        : meta && !isDemo
          ? <span className="text-emerald-400">{platformName} bağlı ✓</span>
          : <span className={muted}>{platformName} var, henüz bağlanmadı</span>;
    }
    if (availability.reason === 'web') return <span className="text-amber-400">Web sürümü: saat verisi yalnızca mobil uygulamada</span>;
    return <span className="text-amber-400">{platformName} kullanılamıyor</span>;
  })();

  const metrics = data ? [
    { icon: Footprints, label: 'Adım', value: data.steps !== null ? <CountUp value={data.steps} /> : '—', color: 'text-emerald-400' },
    { icon: Flame, label: 'Aktif kcal', value: data.calories !== null ? <CountUp value={data.calories} /> : '—', color: 'text-orange-400' },
    { icon: Route, label: 'Mesafe', value: data.distance !== null ? `${data.distance} km` : '—', color: 'text-sky-400' },
    { icon: Heart, label: 'Nabız', value: data.heartRate ? <><CountUp value={data.heartRate} /> bpm</> : '—', color: 'text-rose-400' },
    { icon: Heart, label: 'Dinlenik nabız', value: data.restingHeartRate ? <><CountUp value={data.restingHeartRate} /> bpm</> : '—', color: 'text-pink-400' },
    { icon: Moon, label: 'Uyku', value: fmtSleep(data.sleepMinutes), color: 'text-indigo-400' },
    { icon: Scale, label: 'Kilo', value: data.weight ? `${data.weight} kg` : '—', color: 'text-amber-400' },
    { icon: Dumbbell, label: 'Antrenman', value: data.workouts.length ? `${data.workouts.reduce((a, w) => a + w.minutes, 0)} dk` : '—', color: 'text-violet-400' },
  ] : [];

  return (
    <div className={`w-full relative overflow-clip rounded-3xl p-5 transition-all group ${
      light ? 'bg-gradient-to-br from-indigo-50 to-white border border-indigo-100 shadow-sm' : 'bg-gradient-to-br from-indigo-900/20 to-black/40 border border-indigo-500/10'
    }`}>
      <div className="absolute -top-10 -right-10 w-32 h-32 bg-indigo-500/20 rounded-full blur-3xl group-hover:bg-indigo-500/30 transition-all"></div>

      <div className="relative z-10 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <WatchFace connected={!!meta && !isDemo && !needsPermission && isNativeOk} syncing={syncing} failed={needsPermission} bpm={data?.heartRate ?? null} />
            <div>
              <h4 className={`font-black text-lg ${strong}`}>Akıllı Saat & Sağlık</h4>
              <p className={`text-xs mt-0.5 flex items-center gap-1.5 ${muted}`}>
                <Smartphone className="w-3 h-3 shrink-0" />
                {statusLine}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isNativeOk && (
              <button
                onClick={handleManage}
                title="İzinleri yönet"
                className={`p-2.5 rounded-xl border transition-all ${light ? 'border-indigo-100 text-indigo-600 hover:bg-indigo-50' : 'border-white/10 text-gray-300 hover:bg-white/5'}`}
              >
                <Settings2 className="w-4 h-4" />
              </button>
            )}
            {isNativeOk ? (
              <button
                onClick={() => sync({ askPermission: true })}
                disabled={syncing}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold transition-all bg-indigo-500 text-white hover:bg-indigo-600 shadow-lg shadow-indigo-500/25 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Alınıyor…' : meta && !isDemo ? 'Yenile' : 'Saati Bağla'}
              </button>
            ) : availability?.reason === 'not-installed' ? (
              <button
                onClick={handleManage}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold bg-amber-500 text-black hover:bg-amber-400"
              >
                Health Connect'i Kur
              </button>
            ) : availability?.reason === 'web' ? (
              <button
                onClick={showDemo}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold border ${light ? 'border-indigo-200 text-indigo-600' : 'border-white/10 text-gray-300 hover:bg-white/5'}`}
              >
                Demo göster
              </button>
            ) : null}
          </div>
        </div>

        {availability && !availability.ok && (
          <div className={`flex items-start gap-2 p-3 rounded-xl text-xs ${light ? 'bg-amber-50 text-amber-700' : 'bg-amber-500/10 text-amber-300'}`}>
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p>{availability.message}</p>
              {availability.reason === 'web' && (
                <p className="opacity-80">
                  Android: Galaxy Watch, Pixel/Fitbit, Xiaomi, Amazfit, Garmin gibi saatler, kendi uygulamalarında Health Connect senkronu açıkken okunur.
                  iPhone: Apple Watch verileri Apple Sağlık üzerinden okunur.
                </p>
              )}
            </div>
          </div>
        )}

        {isNativeOk && needsPermission && (
          <div className={`flex items-start gap-2 p-3 rounded-xl text-xs ${light ? 'bg-amber-50 text-amber-700' : 'bg-amber-500/10 text-amber-300'}`}>
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>
              Veriler okunamadı. {platformName} izinlerini açın ve saatinizin uygulamasında (Samsung Health, Fitbit, Zepp, Garmin Connect…)
              {availability?.platform === 'android' ? ' Health Connect senkronunun' : ' Apple Sağlık paylaşımının'} açık olduğundan emin olun.
              <button
                type="button"
                onClick={() => sync({ askPermission: true })}
                className="mt-2 block px-3 py-1.5 rounded-lg bg-amber-500 text-white font-bold cursor-pointer"
              >
                İzin ver
              </button>
            </p>
          </div>
        )}

        {data && (
          <>
            {isDemo && (
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-400">Demo veri: gerçek ölçüm değildir, yapay zekâya gönderilmez</p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {metrics.map((m, i) => (
                <div key={`${m.label}-${meta?.syncedAt ?? ''}`} style={{ animationDelay: `${i * 45}ms` }} className={`metric-in p-3 rounded-2xl border ${tile}`}>
                  <div className="flex items-center gap-1.5">
                    <m.icon className={`w-3.5 h-3.5 ${m.color}`} />
                    <span className={`text-[10px] font-bold uppercase ${muted}`}>{m.label}</span>
                  </div>
                  <p className={`mt-1 text-base font-black ${strong}`}>{m.value}</p>
                </div>
              ))}
            </div>

            {data.workouts.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {data.workouts.map((w, i) => (
                  <span key={i} className={`text-[11px] px-2 py-1 rounded-lg border ${tile} ${strong}`}>
                    {WORKOUT_TR[w.type] || w.type} · {w.minutes} dk{w.calories ? ` · ${w.calories} kcal` : ''}
                  </span>
                ))}
              </div>
            )}

            <p className={`text-[10px] ${muted}`}>
              Son senkron: {fmtTime(meta?.syncedAt)}
              {data.sources.length > 0 && !isDemo ? ` · Kaynak: ${data.sources.join(', ')}` : ''}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
