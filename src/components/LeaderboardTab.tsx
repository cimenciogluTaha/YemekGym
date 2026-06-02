import { useState, useEffect } from 'react';
import { Trophy, Star, Crown, Activity, Flame, UserPlus, Users, Globe, UserCheck, X, Check } from 'lucide-react';
import toast from 'react-hot-toast';

interface LeaderboardUser {
  uid: string;
  displayName: string;
  stepsCount: number;
  streak: number;
  score: number;
  rank?: number;
}

export default function LeaderboardTab({ theme = 'dark', currentUserId, triggerNotification }: { theme?: 'light' | 'dark', currentUserId?: string, triggerNotification?: (msg: string) => void }) {
  const [activeTab, setActiveTab] = useState<'global' | 'friends'>('global');
  
  const [globalUsers, setGlobalUsers] = useState<LeaderboardUser[]>([]);
  const [friendsUsers, setFriendsUsers] = useState<LeaderboardUser[]>([]);
  
  const [requestedUsers, setRequestedUsers] = useState<string[]>([]);
  const [pendingRequests, setPendingRequests] = useState<LeaderboardUser[]>([]);
  
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        setLoading(true);
        
        // Mock Global Data
        const generatedUsers: LeaderboardUser[] = [
          { uid: '1', displayName: 'Ahmet Y.', stepsCount: 14500, streak: 12, score: 2450 },
          { uid: '2', displayName: 'Elif K.', stepsCount: 12300, streak: 8, score: 2100 },
          { uid: '3', displayName: 'Caner O.', stepsCount: 11200, streak: 15, score: 1950 },
          { uid: '4', displayName: 'Zeynep S.', stepsCount: 9800, streak: 4, score: 1600 },
          { uid: '5', displayName: 'Murat B.', stepsCount: 8400, streak: 2, score: 1200 },
          { uid: '6', displayName: 'Gizem T.', stepsCount: 15000, streak: 20, score: 3000 },
          { uid: '7', displayName: 'Ozan Ç.', stepsCount: 7200, streak: 1, score: 1000 },
        ];

        // Mock Current User
        const currentUserSteps = Number(localStorage.getItem('vitacore_log_' + new Date().toISOString().split('T')[0])) 
          ? JSON.parse(localStorage.getItem('vitacore_log_' + new Date().toISOString().split('T')[0])!).stepsCount 
          : 0;

        const currentName = localStorage.getItem('vitacore_username') || 'Siz';
        
        const myUser: LeaderboardUser = {
          uid: currentUserId || 'current-user-id',
          displayName: currentName,
          stepsCount: currentUserSteps || 5200,
          streak: 3,
          score: (currentUserSteps || 5200) * 0.15 + (3 * 50)
        };

        generatedUsers.push(myUser);
        
        // Sort and rank global
        const sortedGlobal = [...generatedUsers].sort((a, b) => b.score - a.score);
        setGlobalUsers(sortedGlobal.map((u, i) => ({ ...u, rank: i + 1 })));
        
        // Mock Friends Data (Current user + Caner + Zeynep)
        const friendsList = [myUser, generatedUsers[2], generatedUsers[3]];
        const sortedFriends = [...friendsList].sort((a, b) => b.score - a.score);
        setFriendsUsers(sortedFriends.map((u, i) => ({ ...u, rank: i + 1 })));

        // Mock Pending Received Requests
        setPendingRequests([
          { uid: '99', displayName: 'Kerem A.', stepsCount: 5000, streak: 2, score: 800 }
        ]);

      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    
    fetchLeaderboard();
  }, [currentUserId]);

  const handleSendRequest = (uid: string, name: string) => {
    if (!requestedUsers.includes(uid)) {
      setRequestedUsers(p => [...p, uid]);
      toast.success(`${name} adlı kullanıcıya arkadaşlık isteği gönderildi!`);
      if (triggerNotification) triggerNotification(`${name} adlı kullanıcıya arkadaşlık isteği gönderildi!`);
    }
  };

  const handleCancelRequest = (uid: string, name: string) => {
    setRequestedUsers(p => p.filter(id => id !== uid));
    toast(`${name} adlı kullanıcıya gönderilen istek iptal edildi.`, { icon: 'ℹ️' });
  };

  const handleAcceptRequest = (uid: string, name: string) => {
    setPendingRequests(p => p.filter(u => u.uid !== uid));
    toast.success(`${name} arkadaş olarak eklendi!`);
  };

  const handleDeclineRequest = (uid: string, name: string) => {
    setPendingRequests(p => p.filter(u => u.uid !== uid));
    toast(`${name} arkadaşlık isteği reddedildi.`, { icon: 'ℹ️' });
  };

  if (loading) {
     return (
       <div className="flex-1 flex items-center justify-center min-h-[400px]">
         <div className="animate-spin text-emerald-500">
           <Activity className="w-8 h-8" />
         </div>
       </div>
     );
  }

  const renderUsersList = (usersList: LeaderboardUser[], isFriendsTab: boolean) => (
    <div className="divide-y divide-zinc-200 dark:divide-white/5">
      {usersList.map((user) => {
        const isCurrentUser = user.uid === (currentUserId || 'current-user-id');
        const isTop3 = user.rank! <= 3;
        const isFriend = friendsUsers.some(f => f.uid === user.uid);
        const hasRequested = requestedUsers.includes(user.uid);
        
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
                <p className={`font-bold flex items-center gap-2 ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>
                  {user.displayName} 
                  {isCurrentUser && <span className="text-xs text-emerald-500">(Sen)</span>}
                  {isFriendsTab && !isCurrentUser && <span className="text-[10px] bg-indigo-500/20 text-indigo-400 px-2 py-0.5 rounded-full">Arkadaş</span>}
                </p>
                <div className="flex gap-1 text-[10px] text-gray-500 mt-0.5">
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

            <div className={`w-32 text-right text-lg font-black pr-4 ${isCurrentUser ? 'text-emerald-500' : (theme === 'light' ? 'text-indigo-600' : 'text-indigo-400')}`}>
              {user.score.toLocaleString('tr-TR')}
            </div>

            {!isCurrentUser && !isFriendsTab && (
              <div className="w-20 flex justify-end">
                {isFriend ? (
                  <button className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 cursor-default" title="Zaten Arkadaşsınız">
                    <UserCheck className="w-5 h-5" />
                  </button>
                ) : hasRequested ? (
                  <button 
                    onClick={() => handleCancelRequest(user.uid, user.displayName)}
                    className="p-2 rounded-xl bg-orange-500/10 hover:bg-orange-500/20 text-orange-500 transition-colors"
                    title="İsteği İptal Et"
                  >
                    <UserCheck className="w-5 h-5 opacity-50" />
                  </button>
                ) : (
                  <button 
                    onClick={() => handleSendRequest(user.uid, user.displayName)}
                    className="p-2 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-500 transition-colors"
                    title="Arkadaş Ekle"
                  >
                    <UserPlus className="w-5 h-5" />
                  </button>
                )}
              </div>
            )}
            {(isCurrentUser || isFriendsTab) && <div className="w-20"></div>}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-fade-in">
      <div className="text-center mb-8">
        <div className={`w-16 h-16 mx-auto rounded-3xl flex items-center justify-center mb-4 ${theme === 'light' ? 'bg-indigo-100 text-indigo-600' : 'bg-indigo-500/10 text-indigo-400'}`}>
          <Trophy className="w-8 h-8" />
        </div>
        <h2 className={`text-3xl font-extrabold tracking-tight ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>Lider Tablosu</h2>
        <p className={`text-sm mt-2 ${theme === 'light' ? 'text-zinc-600' : 'text-gray-400'}`}>Her adımın seni zirveye taşır. Arkadaşlarınla ve diğer VitaCore üyeleriyle rekabet et.</p>
      </div>

      {/* TABS */}
      <div className="flex justify-center mb-6">
        <div className={`flex p-1 rounded-2xl ${theme === 'light' ? 'bg-zinc-100' : 'bg-[#15181F] border border-white/5'}`}>
          <button
            onClick={() => setActiveTab('global')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm transition-all ${
              activeTab === 'global'
                ? 'bg-emerald-500 text-white shadow-lg'
                : 'text-gray-500 hover:text-white'
            }`}
          >
            <Globe className="w-4 h-4" /> Genel Sıralama
          </button>
          <button
            onClick={() => setActiveTab('friends')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm transition-all ${
              activeTab === 'friends'
                ? 'bg-indigo-500 text-white shadow-lg'
                : 'text-gray-500 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" /> Arkadaşlarım
          </button>
        </div>
      </div>

      {/* PENDING REQUESTS SECTION (Only visible in Friends Tab if there are pending requests) */}
      {activeTab === 'friends' && pendingRequests.length > 0 && (
        <div className={`mb-6 rounded-3xl border p-5 ${theme === 'light' ? 'bg-amber-50 border-amber-200' : 'bg-[#1A1D25] border-white/5'}`}>
          <h3 className={`text-sm font-bold flex items-center gap-2 mb-4 ${theme === 'light' ? 'text-amber-800' : 'text-white'}`}>
            <UserPlus className="w-4 h-4 text-amber-500" /> Sana Gelen Arkadaşlık İstekleri
          </h3>
          <div className="space-y-3">
            {pendingRequests.map(req => (
              <div key={req.uid} className={`flex items-center justify-between p-3 rounded-2xl border ${theme === 'light' ? 'bg-white border-amber-100' : 'bg-[#15181F] border-white/5'}`}>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-500 flex items-center justify-center font-bold">
                    {req.displayName.charAt(0)}
                  </div>
                  <div>
                    <p className={`font-bold text-sm ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>{req.displayName}</p>
                    <p className="text-xs text-gray-500">{req.score} Skor • {req.streak} Gün Seri</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => handleAcceptRequest(req.uid, req.displayName)}
                    className="p-2 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500 hover:text-white rounded-xl transition-colors"
                  >
                    <Check className="w-5 h-5" />
                  </button>
                  <button 
                    onClick={() => handleDeclineRequest(req.uid, req.displayName)}
                    className="p-2 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white rounded-xl transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REQUESTED USERS SECTION (Visible in Friends Tab) */}
      {activeTab === 'friends' && requestedUsers.length > 0 && (
        <div className={`mb-6 rounded-3xl border p-5 ${theme === 'light' ? 'bg-zinc-50 border-zinc-200' : 'bg-[#15181F] border-white/5'}`}>
          <h3 className={`text-sm font-bold flex items-center gap-2 mb-4 ${theme === 'light' ? 'text-zinc-700' : 'text-white'}`}>
            <Globe className="w-4 h-4 text-indigo-400" /> Gönderilen İstekler (Bekliyor)
          </h3>
          <div className="space-y-3">
            {globalUsers.filter(u => requestedUsers.includes(u.uid)).map(req => (
              <div key={req.uid} className={`flex items-center justify-between p-3 rounded-2xl border ${theme === 'light' ? 'bg-white border-zinc-200' : 'bg-[#0E1116] border-white/5'}`}>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center justify-center font-bold">
                    {req.displayName.charAt(0)}
                  </div>
                  <div>
                    <p className={`font-bold text-sm ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>{req.displayName}</p>
                    <p className="text-xs text-gray-500">İstek Gönderildi</p>
                  </div>
                </div>
                <button 
                  onClick={() => handleCancelRequest(req.uid, req.displayName)}
                  className="px-4 py-2 bg-zinc-500/10 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl text-xs font-bold transition-colors"
                >
                  İptal Et
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LEADERBOARD TABLE */}
      <div className={`rounded-3xl border overflow-hidden ${theme === 'light' ? 'bg-white border-zinc-200' : 'bg-[#15181F] border-white/5'}`}>
        <div className={`p-4 border-b flex items-center font-bold text-xs uppercase tracking-widest ${theme === 'light' ? 'border-zinc-200 text-zinc-500' : 'border-white/5 text-gray-500'}`}>
          <div className="w-16 text-center">Sıra</div>
          <div className="flex-1">Kullanıcı</div>
          <div className="w-32 text-right hidden sm:block">Adım (Bugün)</div>
          <div className="w-24 text-right hidden sm:flex items-center justify-end gap-1">Seri</div>
          <div className="w-32 text-right pr-4">Skor</div>
          {activeTab === 'global' && <div className="w-20 text-center">İşlem</div>}
          {activeTab === 'friends' && <div className="w-20 text-center"></div>}
        </div>
        
        {activeTab === 'global' 
          ? renderUsersList(globalUsers, false) 
          : renderUsersList(friendsUsers, true)
        }
      </div>
    </div>
  );
}
