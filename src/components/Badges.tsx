import React, { useState, useEffect } from 'react';
import { Award, Flame, Droplets, Target, Star } from 'lucide-react';

interface Badge {
  id: string;
  name: string;
  description: string;
  icon: React.ElementType;
  unlocked: boolean;
  color: string;
}

export default function Badges({ theme = 'dark' }: { theme?: 'light' | 'dark' }) {
  const [badges, setBadges] = useState<Badge[]>([
    {
      id: 'first_login',
      name: 'İlk Adım',
      description: 'Uygulamaya ilk giriş.',
      icon: Star,
      unlocked: true,
      color: 'text-amber-500 bg-amber-500/10 border-amber-500/20'
    },
    {
      id: 'streak_3',
      name: 'İstikrarlı',
      description: '3 gün üst üste giriş.',
      icon: Flame,
      unlocked: false,
      color: 'text-rose-500 bg-rose-500/10 border-rose-500/20'
    },
    {
      id: 'water_goal',
      name: 'Hidrasyon Ustası',
      description: 'Günlük su hedefine ulaştın.',
      icon: Droplets,
      unlocked: false,
      color: 'text-sky-500 bg-sky-500/10 border-sky-500/20'
    },
    {
      id: 'calorie_master',
      name: 'Kalori Ustası',
      description: 'Günlük hedefine ulaştın.',
      icon: Target,
      unlocked: false,
      color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20'
    }
  ]);

  useEffect(() => {
    // Basic unlock logic checks based on localStorage could go here
    const history = JSON.parse(localStorage.getItem('vitacore_login_history') || '[]');
    if (history.length >= 3) {
      setBadges(prev => prev.map(b => b.id === 'streak_3' ? { ...b, unlocked: true } : b));
    }
  }, []);

  return (
    <div className={`p-6 rounded-3xl border transition-colors flex flex-col h-full ${
      theme === 'light' ? 'bg-white border-zinc-200' : 'bg-[#15181F] border-white/5'
    }`}>
      <div className="flex items-center gap-2 mb-6">
        <Award className={`w-5 h-5 ${theme === 'light' ? 'text-amber-500' : 'text-amber-400'}`} />
        <h4 className={`text-base font-bold ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>Başarı Rozetleri</h4>
      </div>
      
      <div className="grid grid-cols-2 gap-3 flex-1">
        {badges.map(badge => {
          const Icon = badge.icon;
          return (
            <div 
              key={badge.id}
              className={`p-3 rounded-2xl border flex flex-col items-center justify-center text-center transition-all ${
                badge.unlocked 
                  ? badge.color 
                  : (theme === 'light' ? 'bg-zinc-50 border-zinc-100 opacity-50 grayscale' : 'bg-white/5 border-white/5 opacity-50 grayscale')
              }`}
            >
              <Icon className="w-6 h-6 mb-2" />
              <p className={`text-xs font-bold leading-tight mb-1 ${theme === 'light' && !badge.unlocked ? 'text-zinc-500' : ''}`}>
                {badge.name}
              </p>
              <p className="text-[9px] opacity-80 leading-tight">
                {badge.description}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  );
}
