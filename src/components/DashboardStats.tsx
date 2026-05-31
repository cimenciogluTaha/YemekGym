import { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Target, Trophy, Award, Crown, CheckCircle2 } from 'lucide-react';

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

  const isGoalReached = stepsCount >= 10000;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
      
      {/* Gamification / Badges */}
      <div className="bg-[#15181F] p-6 rounded-3xl border border-white/5 relative overflow-hidden flex flex-col">
        <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-6">
          <Trophy className="w-5 h-5 text-amber-500" /> Başarı Rozetleri & Hedefler
        </h3>

        <div className="space-y-4 flex-1">
          <div className={`p-4 rounded-2xl flex items-center gap-4 transition-all ${isGoalReached ? 'bg-emerald-500/10 border border-emerald-500/30' : 'bg-[#0E1116] border border-white/5'}`}>
            <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${isGoalReached ? 'bg-emerald-500 text-white' : 'bg-gray-800 text-gray-500'}`}>
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className={`text-sm font-bold ${isGoalReached ? 'text-emerald-400' : 'text-gray-300'}`}>10.000 Adım Kulübü</h4>
              <p className="text-xs text-gray-500 mt-1">
                {isGoalReached ? 'Tebrikler! Günlük adım hedefine ulaştın.' : 'Hedefe ulaşmak için hareket etmeye devam et!'}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#0E1116] border border-white/5 flex items-center gap-4 group hover:border-amber-500/30 transition-all">
            <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 bg-gray-800 text-amber-500 group-hover:bg-amber-500/20">
              <Crown className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-gray-300">Haftalık Kalori Şampiyonu</h4>
              <p className="text-xs text-gray-500 mt-1">Gelecek günlerde hedefleni tuttur ve ligi yükselt.</p>
            </div>
          </div>
          
          <div className="p-4 rounded-2xl bg-[#0E1116] border border-white/5 flex items-center gap-4 hover:border-blue-500/30 transition-all">
            <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 bg-blue-500/20 text-blue-500">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-blue-400">Su İçeceği (Erkenci Kuş)</h4>
              <p className="text-xs text-gray-500 mt-1">Güne su içerek başladın! İlk rozetin açık.</p>
            </div>
          </div>
        </div>
      </div>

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
              <Bar yAxisId="left" dataKey="kalori" fill="#F59E0B" radius={[4, 4, 0, 0]} name="Kalori Alımı" />
              <Bar yAxisId="right" dataKey="adim" fill="#10B981" radius={[4, 4, 0, 0]} name="Atılan Adım" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      
    </div>
  )
}
