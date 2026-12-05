import { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Target } from 'lucide-react';
import { StreaksCard } from './HabitCards';

export default function DashboardStats({ stepsCount, calorieGoal }: { stepsCount: number, calorieGoal: number }) {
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
        
        <div className="flex-1 mt-4 w-full h-[250px] min-h-[250px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <XAxis dataKey="name" tick={{fill: '#9CA3AF', fontSize: 12}} axisLine={false} tickLine={false} />
              <YAxis yAxisId="left" tick={{fill: '#9CA3AF', fontSize: 12}} axisLine={false} tickLine={false} />
              <YAxis yAxisId="right" orientation="right" tick={{fill: '#9CA3AF', fontSize: 12}} axisLine={false} tickLine={false} />
              <Tooltip 
                contentStyle={{ backgroundColor: '#1A1D25', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', color: '#fff' }}
                itemStyle={{ color: '#E5E7EB' }}
              />
              <Bar yAxisId="left" dataKey="kalori" fill="#C9DCCD" radius={[8, 8, 0, 0]} name="Kalori Alımı" />
              <Bar yAxisId="right" dataKey="adim" fill="#2E5B43" radius={[8, 8, 0, 0]} name="Atılan Adım" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      
    </div>
  )
}
