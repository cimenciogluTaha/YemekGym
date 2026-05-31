import { useState, useEffect } from 'react';
import { Trophy, Star, Crown, ChevronUp, ChevronDown, Activity, Flame, UserPlus } from 'lucide-react';
import { collection, query, orderBy, limit, getDocs } from 'firebase/firestore';
import { db } from '../firebase';

interface LeaderboardUser {
  uid: string;
  displayName: string;
  stepsCount: number;
  streak: number;
  score: number;
  rank?: number;
}

export default function LeaderboardTab({ theme = 'dark', currentUserId, triggerNotification }: { theme?: 'light' | 'dark', currentUserId?: string, triggerNotification?: (msg: string) => void }) {
  const [users, setUsers] = useState<LeaderboardUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestedUsers, setRequestedUsers] = useState<string[]>([]);

  useEffect(() => {
    // Generate dummy users combined with the current user for demonstration
    // Since we don't have everyone's steps in the users collection yet.
    
    // Attempting to simulate a fetch...
    const fetchLeaderboard = async () => {
      try {
        setLoading(true);
        // We'd ideally fetch real steps here from a `users` or `dailyLogs` collection
        // Since it's a mock leaderboard showing functionality:
        const generatedUsers: LeaderboardUser[] = [
          { uid: '1', displayName: 'Ahmet Y.', stepsCount: 14500, streak: 12, score: 2450 },
          { uid: '2', displayName: 'Elif K.', stepsCount: 12300, streak: 8, score: 2100 },
          { uid: '3', displayName: 'Caner O.', stepsCount: 11200, streak: 15, score: 1950 },
          { uid: '4', displayName: 'Zeynep S.', stepsCount: 9800, streak: 4, score: 1600 },
          { uid: '5', displayName: 'Murat B.', stepsCount: 8400, streak: 2, score: 1200 },
        ];

        // Add current logged-in user with their current steps if we wanted to
        const currentUserSteps = Number(localStorage.getItem('vitacore_log_' + new Date().toISOString().split('T')[0])) 
          ? JSON.parse(localStorage.getItem('vitacore_log_' + new Date().toISOString().split('T')[0])!).stepsCount 
          : 0;

        const currentName = localStorage.getItem('vitacore_username') || 'Siz';

        if(currentUserId) {
           generatedUsers.push({
             uid: currentUserId,
             displayName: currentName,
             stepsCount: currentUserSteps || 5200,
             streak: 3,
             score: (currentUserSteps || 5200) * 0.15 + (3 * 50)
           });
        }

        generatedUsers.sort((a, b) => b.score - a.score);
        
        const rankedUsers = generatedUsers.map((u, i) => ({ ...u, rank: i + 1 }));
        setUsers(rankedUsers);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    
    fetchLeaderboard();
  }, [currentUserId]);

  if (loading) {
     return (
       <div className="flex-1 flex items-center justify-center min-h-[400px]">
         <div className="animate-spin text-emerald-500">
           <Activity className="w-8 h-8" />
         </div>
       </div>
     );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="text-center mb-10">
        <div className={`w-16 h-16 mx-auto rounded-3xl flex items-center justify-center mb-4 ${theme === 'light' ? 'bg-indigo-100 text-indigo-600' : 'bg-indigo-500/10 text-indigo-400'}`}>
          <Trophy className="w-8 h-8" />
        </div>
        <h2 className={`text-3xl font-extrabold tracking-tight ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>Topluluk & Lider Tablosu</h2>
        <p className={`text-sm mt-2 ${theme === 'light' ? 'text-zinc-600' : 'text-gray-400'}`}>Her adımın seni zirveye taşır. Diğer VitaCore üyelerine karşı antrenman rekabetine gir.</p>
      </div>

      <div className={`rounded-3xl border overflow-hidden ${theme === 'light' ? 'bg-white border-zinc-200' : 'bg-[#15181F] border-white/5'}`}>
        <div className={`p-4 border-b flex items-center font-bold text-xs uppercase tracking-widest ${theme === 'light' ? 'border-zinc-200 text-zinc-500' : 'border-white/5 text-gray-500'}`}>
          <div className="w-16 text-center">Sıra</div>
          <div className="flex-1">Kullanıcı</div>
          <div className="w-32 text-right">Adım (Bugün)</div>
          <div className="w-24 text-right">Seri</div>
          <div className="w-32 text-right">Skor</div>
        </div>
        
        <div className="divide-y divide-zinc-200 dark:divide-white/5">
          {users.map((user) => {
            const isCurrentUser = user.uid === currentUserId;
            const isTop3 = user.rank! <= 3;
            
            return (
              <div 
                key={user.uid} 
                className={`flex items-center p-4 transition-colors ${
                  isCurrentUser 
                    ? (theme === 'light' ? 'bg-emerald-50' : 'bg-emerald-500/10') 
                    : (theme === 'light' ? 'hover:bg-zinc-50' : 'hover:bg-[#1A1D25]')
                }`}
              >
                <div className="w-16 text-center font-black flex justify-center">
                  {user.rank === 1 ? <Crown className="w-6 h-6 text-yellow-500" /> : 
                   user.rank === 2 ? <Crown className="w-6 h-6 text-gray-400" /> : 
                   user.rank === 3 ? <Crown className="w-6 h-6 text-amber-700" /> : 
                   <span className={theme === 'light' ? 'text-zinc-400' : 'text-gray-500'}>#{user.rank}</span>}
                </div>
                
                <div className="flex-1 flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg ${
                    isCurrentUser ? 'bg-emerald-500 text-white' : 'bg-indigo-500/20 text-indigo-500'
                  }`}>
                    {user.displayName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className={`font-bold ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>
                      {user.displayName} {isCurrentUser && <span className="text-xs text-emerald-500 ml-1">(Sen)</span>}
                    </p>
                    <div className="flex gap-1 text-[10px] text-gray-500">
                      {isTop3 && <Star className="w-3 h-3 text-yellow-500" fill="currentColor" />}  
                      Premium Member
                    </div>
                  </div>
                </div>

                <div className={`w-32 text-right font-mono font-bold ${theme === 'light' ? 'text-zinc-700' : 'text-gray-300'}`}>
                  {user.stepsCount.toLocaleString('tr-TR')}
                </div>

                <div className="w-24 text-right flex items-center justify-end gap-1 font-bold text-orange-500">
                  <Flame className="w-4 h-4" />
                  {user.streak}
                </div>

                <div className={`w-32 text-right text-lg font-black ${isCurrentUser ? 'text-emerald-500' : (theme === 'light' ? 'text-indigo-600' : 'text-indigo-400')}`}>
                  {user.score.toLocaleString('tr-TR')}
                </div>

                {!isCurrentUser && (
                  <div className="w-16 flex justify-end">
                    <button 
                      onClick={() => {
                        if (!requestedUsers.includes(user.uid)) {
                          setRequestedUsers(p => [...p, user.uid]);
                          if (triggerNotification) triggerNotification(`${user.displayName} adlı kullanıcıya arkadaşlık isteği gönderildi!`);
                        }
                      }}
                      className={`p-2 rounded-xl transition-colors ${
                        requestedUsers.includes(user.uid)
                          ? 'bg-emerald-500/10 text-emerald-500'
                          : 'bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-500'
                      }`}
                      title="Arkadaş Ekle"
                    >
                      <UserPlus className="w-4 h-4" />
                    </button>
                  </div>
                )}
                {isCurrentUser && <div className="w-16"></div>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
