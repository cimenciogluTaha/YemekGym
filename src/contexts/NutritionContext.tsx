import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { DailyLog } from '../types';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../firebase';
import { mergeDay, pullLogs, pushLog, readLog } from '../utils/logStore';
import { dayString, emptyDay, msToNextDay } from '../utils/dayRollover';

// Tam geçmiş (60 gün) günde bir indirilir; diğer açılışlarda son 3 gün yeter (veri, pil ve ücretsiz kota)
const FULL_PULL_KEY = 'vitacore_logs_full_pull';

interface NutritionContextType {
  dailyLog: DailyLog;
  setDailyLog: React.Dispatch<React.SetStateAction<DailyLog>>;
  todayStr: string;
}

const NutritionContext = createContext<NutritionContextType | undefined>(undefined);

export function NutritionProvider({ children }: { children: ReactNode }) {
  const [todayStr, setTodayStr] = useState(() => dayString());

  const [dailyLog, setRaw] = useState<DailyLog>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(`vitacore_log_${todayStr}`);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed.waterConsumed === 1800 && parsed.foodLogs?.length === 2 && parsed.stepsCount === 6420) {
            parsed.waterConsumed = 0;
            parsed.stepsCount = 0;
            parsed.foodLogs = [];
            parsed.exerciseLogs = [];
          }
          return parsed;
        } catch (e) { }
      }
    }
    return emptyDay(todayStr);
  });

  const [uid, setUid] = useState<string | null>(null);
  const pulled = React.useRef(false);
  const [ready, setReady] = useState(0); // indirme bitti: bekleyen değişiklik varsa yazılsın

  // En son durum ve henüz yazılmamış değişiklik: arka plana geçişte ve gün dönümünde kaybolmasın
  const live = React.useRef({ log: dailyLog, day: todayStr, uid, local: false, cloud: false, synced: dailyLog });
  live.current.log = dailyLog; live.current.day = todayStr; live.current.uid = uid;

  const flush = React.useCallback(() => {
    const l = live.current;
    if (l.local) {
      l.local = false;
      try { localStorage.setItem(`vitacore_log_${l.day}`, JSON.stringify(l.log)); } catch { /* depolama dolu */ }
    }
    if (l.cloud && l.uid && pulled.current) {
      l.cloud = false;
      pushLog(l.uid, { ...l.log, date: l.day }).catch((e) => console.warn('[logs] yazılamadı', e));
    }
  }, []);

  /** Gün değiştiyse dünü kaydedip yeni günü açar (hedefler taşınır, kayıtlar taşınmaz). */
  const rollover = React.useCallback(() => {
    const now = dayString(), l = live.current;
    if (now === l.day) return;
    flush();
    const fresh = readLog(now) ?? emptyDay(now, l.log);
    // Yeni gün önce buluttan okunur; boş kayıt, başka telefonda girilmiş günün üstüne yazılmaz
    pulled.current = false;
    l.day = now; l.log = fresh; l.synced = fresh; l.cloud = false;
    setTodayStr(now);
    setRaw(fresh);
  }, [flush]);

  // Her değişiklik önce gün dönümünü denetler: sabahki ilk kayıt dünün üstüne eklenmesin
  const setDailyLog = React.useCallback<React.Dispatch<React.SetStateAction<DailyLog>>>((next) => { rollover(); setRaw(next); }, [rollover]);

  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'hidden') flush(); else rollover(); };
    document.addEventListener('visibilitychange', onVisible);
    const midnight = setTimeout(rollover, msToNextDay());
    return () => { document.removeEventListener('visibilitychange', onVisible); clearTimeout(midnight); };
  }, [flush, rollover, todayStr]);

  useEffect(() => {
    if (dailyLog !== live.current.synced) live.current.cloud = true;
    live.current.local = true;
    const timer = setTimeout(() => {
      live.current.local = false;
      localStorage.setItem(`vitacore_log_${todayStr}`, JSON.stringify(dailyLog));
    }, 500);
    return () => clearTimeout(timer);
  }, [dailyLog, todayStr]);

  // Giriş yapılınca kayıtları buluttan al (başka cihazda girilenler dahil)
  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined, tries = 0;
    const pull = async (u: User) => {
      // Bu hesabın kayıtları bu cihazda daha önce hiç okunmadıysa, okunmadan buluta yazılmaz:
      // zayıf internetle ilk girişte eklenen bir bardak su, buluttaki günün öğünlerini ezerdi
      const known = !!localStorage.getItem(FULL_PULL_KEY)?.startsWith(`${u.uid}|`);
      let open = true;
      try {
        const stamp = `${u.uid}|${todayStr}`, full = localStorage.getItem(FULL_PULL_KEY) !== stamp;
        const changed = await pullLogs(u.uid, full ? 60 : 3, !known);
        if (auth.currentUser?.uid !== u.uid) return;
        if (full) localStorage.setItem(FULL_PULL_KEY, stamp);
        if (changed.includes(todayStr)) {
          const fresh = readLog(todayStr);
          if (fresh) setDailyLog(prev => mergeDay(prev, fresh));
        }
      } catch (e) {
        console.warn('[logs] buluttan alınamadı', e);
        open = known;
      } finally {
        if (auth.currentUser?.uid === u.uid) {
          if (open) { pulled.current = true; setReady(n => n + 1); }
          else retry = setTimeout(() => pull(u), Math.min(60_000, 3000 * 2 ** tries++));
        }
      }
    };
    const unsub = onAuthStateChanged(auth, (u) => {
      setUid(u?.uid ?? null);
      pulled.current = false;
      clearTimeout(retry);
      tries = 0;
      if (u) pull(u);
    });
    return () => { unsub(); clearTimeout(retry); };
  }, [todayStr]);

  // Değişiklikleri buluta yaz (çevrimdışıysa Firestore sıraya alır)
  useEffect(() => {
    if (!uid || !pulled.current) return;
    const timer = setTimeout(() => {
      if (!live.current.cloud) return; // arka plana geçerken yazıldı
      live.current.cloud = false;
      pushLog(uid, { ...dailyLog, date: todayStr }).catch((e) => console.warn('[logs] yazılamadı', e));
    }, 2500);
    return () => clearTimeout(timer);
  }, [dailyLog, uid, todayStr, ready]);

  return (
    <NutritionContext.Provider value={{ dailyLog, setDailyLog, todayStr }}>
      {children}
    </NutritionContext.Provider>
  );
}

export function useNutrition() {
  const context = useContext(NutritionContext);
  if (context === undefined) {
    throw new Error('useNutrition must be used within a NutritionProvider');
  }
  return context;
}
