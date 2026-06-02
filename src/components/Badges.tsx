import React, { useState, useEffect } from 'react';
import { Award, Flame, Droplets, Target, Star, BellRing, CheckCircle2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import toast from 'react-hot-toast';
import { useNotifications } from '../hooks/useNotifications';

interface Badge {
  id: string;
  name: string;
  description: string;
  icon: React.ElementType;
  unlocked: boolean;
  color: string;
}

export default function Badges({ theme = 'dark' }: { theme?: 'light' | 'dark' }) {
  const { permission, requestPermission, sendNotification } = useNotifications();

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
    // History check
    const history = JSON.parse(localStorage.getItem('vitacore_login_history') || '[]');
    if (history.length >= 3) {
      setBadges(prev => prev.map(b => b.id === 'streak_3' ? { ...b, unlocked: true } : b));
    }
  }, []);

  // Oyunlaştırma: Konfeti Patlatma ve Rozet Açma Testi
  const triggerConfetti = (badgeName: string) => {
    // Ekranın ortasından patlayan konfeti
    const duration = 3 * 1000;
    const animationEnd = Date.now() + duration;
    const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 9999 };

    const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

    const interval: any = setInterval(function() {
      const timeLeft = animationEnd - Date.now();

      if (timeLeft <= 0) {
        return clearInterval(interval);
      }

      const particleCount = 50 * (timeLeft / duration);
      confetti({
        ...defaults, particleCount,
        origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 }
      });
      confetti({
        ...defaults, particleCount,
        origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 }
      });
    }, 250);

    toast.custom((t) => (
      <div className={`${t.visible ? 'animate-enter' : 'animate-leave'} max-w-md w-full bg-white dark:bg-[#1A1D25] shadow-2xl rounded-2xl pointer-events-auto flex flex-col items-center p-6 border-4 border-amber-400`}>
        <div className="w-16 h-16 bg-amber-100 dark:bg-amber-500/20 rounded-full flex items-center justify-center mb-4 animate-bounce">
          <Award className="w-8 h-8 text-amber-500" />
        </div>
        <h3 className="text-xl font-black text-gray-900 dark:text-white text-center mb-1">
          YENİ ROZET AÇILDI!
        </h3>
        <p className="text-emerald-500 font-bold text-center text-lg">{badgeName}</p>
        <p className="text-sm text-gray-500 text-center mt-2">Tebrikler, muhteşem gidiyorsun!</p>
      </div>
    ), { duration: 4000 });
  };

  const handleTestBadgeUnlock = () => {
    // Rastgele bir rozet açma simülasyonu
    setBadges(prev => {
      const lockedBadges = prev.filter(b => !b.unlocked);
      if (lockedBadges.length === 0) {
        toast("Tüm rozetleri zaten kazandın! 🏆");
        return prev;
      }
      
      const badgeToUnlock = lockedBadges[0];
      triggerConfetti(badgeToUnlock.name);
      sendNotification('YENİ ROZET: ' + badgeToUnlock.name, 'Tebrikler, hedefine ulaştın!');
      
      return prev.map(b => b.id === badgeToUnlock.id ? { ...b, unlocked: true } : b);
    });
  };

  const handleNotificationTest = () => {
    if (permission !== 'granted') {
      requestPermission();
    } else {
      sendNotification('Hatırlatma 💧', 'Günde en az 2 litre su içmeyi unutma! Şimdi bir bardak su iç.');
    }
  };

  return (
    <div className={`p-6 rounded-3xl border transition-colors flex flex-col h-full relative ${
      theme === 'light' ? 'bg-white border-zinc-200' : 'bg-[#15181F] border-white/5'
    }`}>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Award className={`w-5 h-5 ${theme === 'light' ? 'text-amber-500' : 'text-amber-400'}`} />
          <h4 className={`text-base font-bold ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>Başarı Rozetleri</h4>
        </div>

        {/* Akıllı Bildirimler & Test Butonları */}
        <div className="flex gap-2">
          <button 
            onClick={handleNotificationTest}
            className={`p-2 rounded-xl transition-colors relative group ${
              permission === 'granted' 
                ? 'bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20' 
                : 'bg-zinc-500/10 text-zinc-500 hover:text-white'
            }`}
            title="Akıllı Bildirimleri Test Et"
          >
            {permission === 'granted' ? <CheckCircle2 className="w-4 h-4" /> : <BellRing className="w-4 h-4" />}
          </button>
          <button 
            onClick={handleTestBadgeUnlock}
            className="p-2 bg-amber-500/10 text-amber-500 hover:bg-amber-500 hover:text-white rounded-xl transition-colors font-bold text-xs flex items-center gap-1"
          >
            <Star className="w-4 h-4" /> Rozet Kazan
          </button>
        </div>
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
