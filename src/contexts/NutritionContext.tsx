import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { DailyLog } from '../types';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { pullLogs, pushLog, readLog } from '../utils/logStore';

interface NutritionContextType {
  dailyLog: DailyLog;
  setDailyLog: React.Dispatch<React.SetStateAction<DailyLog>>;
  todayStr: string;
}

const NutritionContext = createContext<NutritionContextType | undefined>(undefined);

export function NutritionProvider({ children }: { children: ReactNode }) {
  const getTodayDateString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const todayStr = getTodayDateString();

  const [dailyLog, setDailyLog] = useState<DailyLog>(() => {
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
    return {
      date: todayStr,
      waterLimit: 3000,
      waterConsumed: 0,
      calorieGoal: 2500,
      stepsGoal: 10000,
      stepsCount: 0,
      foodLogs: [],
      exerciseLogs: []
    };
  });

  const [uid, setUid] = useState<string | null>(null);
  const pulled = React.useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      localStorage.setItem(`vitacore_log_${todayStr}`, JSON.stringify(dailyLog));
    }, 500);
    return () => clearTimeout(timer);
  }, [dailyLog, todayStr]);

  // Giriş yapılınca son 60 günü buluttan al (başka cihazda girilenler dahil)
  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setUid(u?.uid ?? null);
    pulled.current = false;
    if (!u) return;
    try {
      const changed = await pullLogs(u.uid, 60);
      if (changed.includes(todayStr)) {
        const fresh = readLog(todayStr);
        if (fresh) setDailyLog(prev => ({ ...prev, ...fresh }));
      }
    } catch (e) {
      console.warn('[logs] buluttan alınamadı', e);
    } finally {
      pulled.current = true;
    }
  }), [todayStr]);

  // Değişiklikleri buluta yaz (çevrimdışıysa Firestore sıraya alır)
  useEffect(() => {
    if (!uid || !pulled.current) return;
    const timer = setTimeout(() => {
      pushLog(uid, { ...dailyLog, date: todayStr }).catch((e) => console.warn('[logs] yazılamadı', e));
    }, 2500);
    return () => clearTimeout(timer);
  }, [dailyLog, uid, todayStr]);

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
