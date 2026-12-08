import { useState, useEffect, memo } from 'react';
import { BarChartLite } from './MiniCharts';
import { Target } from 'lucide-react';
import { StreaksCard } from './HabitCards';
import { LOCALE } from '../i18n';

function DashboardStats({ stepsCount, calorieGoal }: { stepsCount: number, calorieGoal: number }) {
  const [weeklyData, setWeeklyData] = useState<any[]>([]);

  useEffect(() => {
    const data = [];
    const days = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      
      const saved = localStorage.getItem(`vitacore_log_${dateStr}`);
      let kalori = 0;
      let adim = 0;
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          kalori = parsed.foodLogs?.reduce((sum: number, item: any) => sum + item.calories, 0) || 0;
          adim = parsed.stepsCount || 0;
        } catch(e) {}
      }

      data.push({
        name: days[d.getDay()],
        kalori,
        adim
      });
    }
    setWeeklyData(data);
  }, [stepsCount]);


  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
      
      <StreaksCard />

      {/* Weekly Progress Chart */}
      <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 flex flex-col">
        <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-6">
          <Target className="w-5 h-5 text-indigo-400" /> Haftalık Performans (Adım & Kalori)
        </h3>
        
        <div className="flex-1 mt-2 w-full">
          <BarChartLite
            ariaLabel="Son 7 günün kalori alımı ve adım sayısı"
            labels={weeklyData.map((d) => d.name)}
            values={[weeklyData.map((d) => d.kalori || null), weeklyData.map((d) => d.adim || null)]}
            series={[
              { name: 'Kalori', color: '#C9DCCD', format: (v) => `${Math.round(v).toLocaleString(LOCALE)} kcal` },
              { name: 'Adım', color: '#2E5B43', format: (v) => Math.round(v).toLocaleString(LOCALE) },
            ]}
            height={200}
          />
        </div>
      </div>
      
    </div>
  )
}

// Ana ekranda su/adım eklenince yeniden çizilmesin: prop'ları değişmedikçe atlanır
export default memo(DashboardStats);
