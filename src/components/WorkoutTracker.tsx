import React, { useState, useEffect } from 'react';
import { Dumbbell, Activity, CheckCircle2, Circle } from 'lucide-react';
import toast from 'react-hot-toast';

interface WorkoutDay {
  date: string;
  completed: boolean;
  type: string | null; // e.g., "Kardiyo", "Ağırlık", "Yoga"
}

export default function WorkoutTracker({ theme = 'dark' }: { theme?: 'light' | 'dark' }) {
  const [weeklyData, setWeeklyData] = useState<WorkoutDay[]>([]);
  const [selectedType, setSelectedType] = useState<string>('Ağırlık');

  const workoutTypes = ['Ağırlık', 'Kardiyo', 'Yoga/Esneme', 'Dinlenme'];

  // Initialize week (Mon-Sun)
  useEffect(() => {
    const saved = localStorage.getItem('vitacore_workout_tracker');
    if (saved) {
      setWeeklyData(JSON.parse(saved));
    } else {
      const days = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
      const initial = days.map(d => ({ date: d, completed: false, type: null }));
      setWeeklyData(initial);
    }
  }, []);

  const toggleDay = (index: number) => {
    const updated = [...weeklyData];
    const day = updated[index];
    
    if (day.completed) {
      day.completed = false;
      day.type = null;
    } else {
      day.completed = true;
      day.type = selectedType;
      toast.success(`${day.date} Günü ${selectedType} Olarak İşaretlendi! 💪`);
    }
    
    setWeeklyData(updated);
    localStorage.setItem('vitacore_workout_tracker', JSON.stringify(updated));
  };

  const getPercentage = () => {
    const completedDays = weeklyData.filter(d => d.completed && d.type !== 'Dinlenme').length;
    return Math.round((completedDays / 7) * 100) || 0;
  };

  return (
    <div className={`p-6 rounded-3xl border transition-colors flex flex-col h-full ${
      theme === 'light' ? 'bg-white border-zinc-200' : 'bg-[#15181F] border-white/5'
    }`}>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Dumbbell className={`w-5 h-5 ${theme === 'light' ? 'text-indigo-500' : 'text-indigo-400'}`} />
          <h4 className={`text-base font-bold ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>Haftalık Antrenman</h4>
        </div>
        <div className="flex gap-2">
          <span className="text-xs font-bold text-indigo-400 bg-indigo-500/10 px-2 py-1 rounded-lg">
            Haftalık Hedef: {getPercentage()}%
          </span>
        </div>
      </div>

      {/* Workout Type Selector */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
        {workoutTypes.map(type => (
          <button
            key={type}
            onClick={() => setSelectedType(type)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
              selectedType === type
                ? 'bg-indigo-500 text-white'
                : 'bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20'
            }`}
          >
            {type}
          </button>
        ))}
      </div>

      {/* Weekly Tracker Bubbles */}
      <div className="flex justify-between items-center mt-auto">
        {weeklyData.map((day, idx) => (
          <div key={day.date} className="flex flex-col items-center gap-2">
            <button
              onClick={() => toggleDay(idx)}
              className="group flex flex-col items-center gap-1 transition-transform hover:scale-110"
              title={day.completed ? `${day.date} - ${day.type}` : `${day.date} İşaretle`}
            >
              {day.completed ? (
                <CheckCircle2 className={`w-8 h-8 ${day.type === 'Dinlenme' ? 'text-gray-400' : 'text-indigo-400 drop-shadow-[0_0_8px_rgba(99,102,241,0.5)]'}`} />
              ) : (
                <Circle className="w-8 h-8 text-gray-600 group-hover:text-indigo-400/50" />
              )}
            </button>
            <span className={`text-[10px] font-bold ${
              theme === 'light' ? 'text-zinc-500' : 'text-gray-400'
            }`}>
              {day.date}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
