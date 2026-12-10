import { useState, useEffect } from 'react';
import { Calendar as CalendarIcon, CheckCircle2 } from 'lucide-react';

export default function LoginCalendar({ theme = 'dark' }: { theme?: 'light' | 'dark' }) {
  const [loginDays, setLoginDays] = useState<string[]>([]);
  const todayDate = new Date();
  const currentMonth = todayDate.getMonth();
  const currentYear = todayDate.getFullYear();
  const todayStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(todayDate.getDate()).padStart(2, '0')}`;

  useEffect(() => {
    // Determine login history from local storage
    const stored = localStorage.getItem('vitacore_login_history');
    let history: string[] = [];
    if (stored) {
      try {
        history = JSON.parse(stored);
      } catch (e) {}
    }
    
    if (!history.includes(todayStr)) {
      history.push(todayStr);
      localStorage.setItem('vitacore_login_history', JSON.stringify(history));
    }
    setLoginDays(history);
  }, []);

  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year: number, month: number) => {
    const day = new Date(year, month, 1).getDay();
    // Adjust to Monday = 0
    return day === 0 ? 6 : day - 1;
  };

  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const startingDay = getFirstDayOfMonth(currentYear, currentMonth);

  const monthNames = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  const dayNames = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

  return (
    <div className={`p-6 rounded-3xl border transition-colors ${
      theme === 'light' ? 'bg-white border-zinc-200' : 'bg-[#15181F] border-white/5'
    }`}>
      <div className="flex items-center gap-2 mb-6">
        <CalendarIcon className={`w-5 h-5 ${theme === 'light' ? 'text-emerald-500' : 'text-emerald-400'}`} />
        <h4 className={`text-base font-bold ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>Giriş Takvimi</h4>
      </div>
      
      <div className="mb-4 flex justify-between items-end">
        <div>
          <p className={`text-sm font-bold ${theme === 'light' ? 'text-zinc-600' : 'text-gray-300'}`}>{monthNames[currentMonth]} {currentYear}</p>
          <p className="text-[10px] text-gray-500 font-mono mt-1 uppercase tracking-widest">
            Giriş yapılan gün: {loginDays.length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center mb-2">
        {dayNames.map(d => (
          <div key={d} className={`text-[10px] font-bold ${theme === 'light' ? 'text-zinc-400' : 'text-gray-500'}`}>{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {Array.from({ length: startingDay }).map((_, i) => (
          <div key={`empty-${i}`} className="aspect-square"></div>
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const dayNum = i + 1;
          const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
          const isLogged = loginDays.includes(dateStr);
          const isToday = dateStr === todayStr;

          return (
            <div 
              key={dayNum} 
              className={`aspect-square flex flex-col items-center justify-center rounded-xl relative transition-all ${
                isLogged 
                  ? (theme === 'light' ? 'bg-emerald-100 text-emerald-700 font-bold' : 'bg-emerald-500/20 text-emerald-400 font-bold')
                  : (theme === 'light' ? 'bg-zinc-50 text-zinc-400' : 'bg-white/5 text-gray-400')
              } ${isToday ? 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-[#15181F]' : ''}`}
            >
              <span className="text-xs">{dayNum}</span>
              {isLogged && (
                <CheckCircle2 className="w-3 h-3 absolute bottom-1 mx-auto hidden sm:block opacity-50" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
