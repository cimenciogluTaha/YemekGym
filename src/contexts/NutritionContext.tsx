import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { DailyLog } from '../types';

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

  useEffect(() => {
    const timer = setTimeout(() => {
      localStorage.setItem(`vitacore_log_${todayStr}`, JSON.stringify(dailyLog));
    }, 500);
    return () => clearTimeout(timer);
  }, [dailyLog, todayStr]);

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
