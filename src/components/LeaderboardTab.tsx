import { useState, useEffect, type CSSProperties } from 'react';
import { Trophy, Star, Crown, Activity, Flame, UserPlus, Users, Globe, UserCheck, X, Check, Swords } from 'lucide-react';
import toast from 'react-hot-toast';
import { collection, query, orderBy, getDocs, getDoc, updateDoc, deleteDoc, doc, writeBatch, onSnapshot, where, serverTimestamp, limit, documentId, getCountFromServer } from 'firebase/firestore';
import { readBlocked } from '../utils/blockList';
import { db } from '../firebase';
import { stampRate, rateWaitSeconds, markRate, rateWaitMessage } from '../utils/rateLimit';
import { notifyEvent, requestPushPermission } from '../utils/push';
import { LOCALE } from '../i18n';
import { m as motion } from 'motion/react';
import CountUp from './CountUp';
import { rankScore } from '../utils/rankScore';
import { todayScore, duelResult, type DuelProfile } from '../utils/duel';

interface LeaderboardUser {
  uid: string;
  displayName: string;
  stepsCount: number;
  streak: number;
  score: number;
  rank?: number;
}

interface FriendRequest {
  id: string;
  senderId: string;
  receiverId: string;
  status: 'pending' | 'accepted';
}

export default function LeaderboardTab({ theme = 'dark', currentUserId, triggerNotification }: { theme?: 'light' | 'dark', currentUserId?: string, triggerNotification?: (msg: string) => void }) {
  const [activeTab, setActiveTab] = useState<'global' | 'friends'>('global');
  
  const [globalUsers, setGlobalUsers] = useState<LeaderboardUser[]>([]);
  const [friendsUsers, setFriendsUsers] = useState<LeaderboardUser[]>([]);
  
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [duels, setDuels] = useState<any[]>([]);
  
  const [loading, setLoading] = useState(true);

  // Profil sözlüğü: ilk 50 + kendi profilin + arkadaş/istek sahipleri (adlarını göstermek için)
  const [profiles, setProfiles] = useState<Record<string, LeaderboardUser>>({});

  const toUser = (id: string, data: any): LeaderboardUser => {
    const stepsCount = Number(data?.stepsCount) || 0;
    const streak = Number(data?.streak) || 0;
    const score = Number(data?.score) || rankScore(stepsCount, streak);
    return { uid: id, displayName: data?.displayName || 'Kullanıcı', stepsCount, streak, score };
  };

  // Genel sıralama: tüm koleksiyonu okumak yerine yalnızca ilk TOP_N (kullanıcı sayısı arttıkça
  // Firestore okuma kotası sabit kalır). Kendi sıran sayım sorgusuyla bulunur (1000 belgede 1 okuma).
  const [topN, setTopN] = useState(50);
  const [hasMore, setHasMore] = useState(false);
  useEffect(() => {
    const TOP_N = topN;
    const fetchUsers = async () => {
      try {
        setLoading(true);
        const ref = collection(db, 'publicProfiles');
        const snap = await getDocs(query(ref, orderBy('score', 'desc'), limit(TOP_N)));
        const top = snap.docs.map((d) => toUser(d.id, d.data()));
        setHasMore(snap.size >= TOP_N && TOP_N < 500);
        const ranked: LeaderboardUser[] = top.map((u, i) => ({ ...u, rank: i + 1 }));

        if (currentUserId && !ranked.some((u) => u.uid === currentUserId)) {
          const mine = await getDoc(doc(ref, currentUserId)).catch(() => null);
          const me = mine?.exists()
            ? toUser(currentUserId, mine.data())
            : { uid: currentUserId, displayName: localStorage.getItem('vitacore_username') || 'Siz', stepsCount: 0, streak: 0, score: 0 };
          let rank: number | undefined;
          try {
            const above = await getCountFromServer(query(ref, where('score', '>', me.score)));
            rank = above.data().count + 1;
          } catch { /* sayım yapılamazsa sıra gösterilmez */ }
          ranked.push({ ...me, rank });
        }
        setGlobalUsers(ranked);
        setProfiles((prev) => {
          const next = { ...prev };
          ranked.forEach((u) => { next[u.uid] = u; });
          return next;
        });
      } catch (err) {
        console.error("Error fetching users:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, [currentUserId, topN]);

  // Realtime Listen to Friend Requests
  useEffect(() => {
    if (!currentUserId) return;
    
    const reqRef = collection(db, 'friendRequests');
    // Listen to all requests where user is sender OR receiver
    // Note: Firestore requires multiple queries for OR, so we fetch all requests involving currentUserId
    
    const unsubscribe1 = onSnapshot(query(reqRef, where('senderId', '==', currentUserId)), (snap) => {
      const sent = snap.docs.map(d => ({ id: d.id, ...d.data() } as FriendRequest));
      setFriendRequests(prev => {
        const others = prev.filter(r => r.senderId !== currentUserId);
        return [...others, ...sent];
      });
    });

    const unsubscribe2 = onSnapshot(query(reqRef, where('receiverId', '==', currentUserId)), (snap) => {
      const received = snap.docs.map(d => ({ id: d.id, ...d.data() } as FriendRequest));
      setFriendRequests(prev => {
        const others = prev.filter(r => r.receiverId !== currentUserId);
        return [...others, ...received];
      });
    });

    return () => {
      unsubscribe1();
      unsubscribe2();
    };
  }, [currentUserId]);

  // Realtime Listen to Duels
  useEffect(() => {
    if (!currentUserId) return;
    
    const duelsRef = collection(db, 'duels');
    
    const unsub1 = onSnapshot(query(duelsRef, where('challengerId', '==', currentUserId)), (snap) => {
      const active = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setDuels(prev => {
        const others = prev.filter(r => r.challengerId !== currentUserId);
        return [...others, ...active];
      });
    });

    const unsub2 = onSnapshot(query(duelsRef, where('challengedId', '==', currentUserId)), (snap) => {
      const active = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setDuels(prev => {
        const others = prev.filter(r => r.challengedId !== currentUserId);
        return [...others, ...active];
      });
    });

    return () => {
      unsub1();
      unsub2();
    };
  }, [currentUserId]);

  // Aktif düellolarda iki tarafın bugünkü puanı canlı izlenir
  const [duelProfiles, setDuelProfiles] = useState<Record<string, DuelProfile | null>>({});
  const duelUids = [...new Set(duels.filter(d => d.status === 'active').flatMap(d => [d.challengerId, d.challengedId]))].sort().slice(0, 20).join(',');
  useEffect(() => {
    if (!duelUids) return;
    const unsubs = duelUids.split(',').map((id) => onSnapshot(doc(db, 'publicProfiles', id),
      (s) => setDuelProfiles((prev) => ({ ...prev, [id]: s.exists() ? s.data() : null })),
      () => { /* okunamazsa puan "—" kalır */ }));
    return () => unsubs.forEach((u) => u());
  }, [duelUids]);

  // İstek/arkadaş listesindeki ama ilk 50'de olmayan kişilerin profillerini kimlikle getir (30'arlı)
  useEffect(() => {
    if (!currentUserId) return;
    const ids = new Set<string>();
    friendRequests.forEach((r) => { ids.add(r.senderId); ids.add(r.receiverId); });
    const missing = [...ids].filter((id) => id && !profiles[id]);
    if (!missing.length) return;
    let cancelled = false;
    (async () => {
      const found: Record<string, LeaderboardUser> = {};
      for (let i = 0; i < missing.length; i += 30) {
        const chunk = missing.slice(i, i + 30);
        try {
          const snap = await getDocs(query(collection(db, 'publicProfiles'), where(documentId(), 'in', chunk)));
          snap.docs.forEach((d) => { found[d.id] = toUser(d.id, d.data()); });
        } catch { /* izin/ağ hatası: o kişiler adsız görünür */ }
        // Profili olmayanlar tekrar tekrar sorulmasın
        chunk.forEach((id) => { if (!found[id]) found[id] = { uid: id, displayName: 'Kullanıcı', stepsCount: 0, streak: 0, score: 0 }; });
      }
      if (!cancelled) setProfiles((prev) => ({ ...prev, ...found }));
    })();
    return () => { cancelled = true; };
  }, [friendRequests, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Calculate Friend Tab Data
  useEffect(() => {
    if (!currentUserId) return;
    
    // Accepted friends
    const acceptedRequests = friendRequests.filter(r => r.status === 'accepted' && (r.senderId === currentUserId || r.receiverId === currentUserId));
    const friendIds = new Set<string>();
    acceptedRequests.forEach(r => {
      if (r.senderId !== currentUserId) friendIds.add(r.senderId);
      if (r.receiverId !== currentUserId) friendIds.add(r.receiverId);
    });

    // We always include current user in friends tab
    friendIds.add(currentUserId);

    const friendsList = [...friendIds].map((id) => profiles[id]).filter((u): u is LeaderboardUser => !!u);
    const sortedFriends = [...friendsList].sort((a, b) => b.score - a.score);
    
    setFriendsUsers(sortedFriends.map((u, i) => ({ ...u, rank: i + 1 })));
  }, [friendRequests, profiles, currentUserId]);


  // Action Handlers
  const handleSendRequest = async (uid: string, name: string) => {
    if (!currentUserId) return;
    // Kimlik "gönderen_alan": aynı kişiye ikinci istek kurallarca reddedilir
    if (friendRequests.some(r => (r.senderId === currentUserId && r.receiverId === uid) || (r.senderId === uid && r.receiverId === currentUserId))) {
      toast('İstek zaten gönderildi.', { icon: 'ℹ️' });
      return;
    }
    const wait = rateWaitSeconds('friendAt');
    if (wait) { toast.error(rateWaitMessage(wait)); return; }
    try {
      const ref = doc(db, 'friendRequests', `${currentUserId}_${uid}`);
      const batch = writeBatch(db);
      batch.set(ref, {
        senderId: currentUserId,
        receiverId: uid,
        status: 'pending',
        createdAt: serverTimestamp()
      });
      stampRate(batch, currentUserId, 'friendAt');
      await batch.commit();
      markRate('friendAt');
      notifyEvent('friendRequest', ref.id);
      requestPushPermission(); // cevabı gelince haber alabilmek için
      toast.success(`${name} adlı kullanıcıya arkadaşlık isteği gönderildi!`);
      if (triggerNotification) triggerNotification(`${name} adlı kullanıcıya arkadaşlık isteği gönderildi!`);
    } catch (err) {
      console.error(err);
      toast.error('İstek gönderilemedi.');
    }
  };

  const handleChallenge = async (uid: string, name: string) => {
    if (!currentUserId) return;
    if (duels.some(d => d.status === 'active' && (d.challengerId === uid || d.challengedId === uid))) {
      toast('Bu arkadaşınla zaten aktif bir düellon var.', { icon: '⚔️' });
      return;
    }
    try {
      const wait = rateWaitSeconds('duelAt');
      if (wait) { toast.error(rateWaitMessage(wait)); return; }
      const currentName = (localStorage.getItem('vitacore_username') || 'Kullanıcı').slice(0, 100);
      const ref = doc(collection(db, 'duels'));
      const batch = writeBatch(db);
      batch.set(ref, {
        challengerId: currentUserId,
        challengerName: currentName,
        challengedId: uid,
        challengedName: name.slice(0, 100),
        status: 'active',
        challengerScore: 0,
        challengedScore: 0,
        createdAt: serverTimestamp()
      });
      stampRate(batch, currentUserId, 'duelAt');
      await batch.commit();
      markRate('duelAt');
      notifyEvent('duel', ref.id);
      requestPushPermission();
      toast.success(`${name} kullanıcısına meydan okudun!`);
      if (triggerNotification) triggerNotification(`⚔️ ${name} ile düello başladı!`);
    } catch (err) {
      console.error(err);
      toast.error('Düello başlatılamadı.');
    }
  };

  const handleFinishDuel = async (id: string, mine: number | null, theirs: number | null) => {
    try {
      await updateDoc(doc(db, 'duels', id), { status: 'finished', updatedAt: serverTimestamp() });
      const r = duelResult(mine, theirs);
      toast.success(r === 'win' ? 'Düello bitti: kazandın!' : r === 'lose' ? 'Düello bitti: rakibin önde.' : 'Düello bitti: berabere.');
    } catch (err) {
      console.error(err);
      toast.error('Düello bitirilemedi.');
    }
  };

  const handleCancelRequest = async (receiverId: string, name: string) => {
    if (!currentUserId) return;
    try {
      const request = friendRequests.find(r => r.senderId === currentUserId && r.receiverId === receiverId && r.status === 'pending');
      if (request) {
        await deleteDoc(doc(db, 'friendRequests', request.id));
        toast(`${name} adlı kullanıcıya gönderilen istek iptal edildi.`, { icon: 'ℹ️' });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAcceptRequest = async (requestId: string, name: string) => {
    try {
      await updateDoc(doc(db, 'friendRequests', requestId), {
        status: 'accepted',
        updatedAt: serverTimestamp()
      });
      notifyEvent('friendAccepted', requestId);
      toast.success(`${name} arkadaş olarak eklendi!`);
    } catch (err) {
      console.error(err);
      toast.error('Kabul edilemedi.');
    }
  };

  const handleDeclineRequest = async (requestId: string, name: string) => {
    try {
      await deleteDoc(doc(db, 'friendRequests', requestId));
      toast(`${name} arkadaşlık isteği reddedildi.`, { icon: 'ℹ️' });
    } catch (err) {
      console.error(err);
    }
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

  const blockedIds = new Set(readBlocked().map((b) => b.uid));
  const pendingReceived = friendRequests.filter(r => r.receiverId === currentUserId && r.status === 'pending' && !blockedIds.has(r.senderId));
  const pendingSent = friendRequests.filter(r => r.senderId === currentUserId && r.status === 'pending');

  // Kürsü: gerçek ilk üç; üç kişiden azsa gösterilmez
  const renderPodium = (list: LeaderboardUser[]) => {
    const [a, b, c] = list;
    if (!c || a.rank !== 1 || c.score <= 0) return null;
    const steps = [[b, '3.5rem', '#C3CBD3', '.12s'], [a, '5rem', '#F2C46D', '.24s'], [c, '2.5rem', '#D9A074', '0s']] as const;
    return (
      <div className="podium" aria-hidden>
        {steps.map(([u, h, color, d]) => (
          <div key={u.uid} style={{ '--h': h, '--c': color, '--d': d } as CSSProperties}>
            <div className="podium-who">
              {u === a && <Crown className="crown-drop w-6 h-6 text-yellow-500" fill="currentColor" />}
              <div className={`w-11 h-11 shrink-0 rounded-full flex items-center justify-center font-bold text-lg ${u.uid === currentUserId ? 'bg-emerald-500 text-black' : theme === 'light' ? 'bg-indigo-100 text-indigo-700' : 'bg-indigo-500/20 text-indigo-300'}`}>{u.displayName.charAt(0).toUpperCase()}</div>
              <span data-i18n-skip className={`podium-name ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>{u.displayName}</span>
              <span className={`text-sm font-extrabold ${theme === 'light' ? 'text-zinc-700' : 'text-gray-300'}`}><CountUp value={u.score} delay={350} /></span>
            </div>
            <div className="podium-step">{u.rank}</div>
          </div>
        ))}
      </div>
    );
  };

  const renderUsersList = (usersList: LeaderboardUser[], isFriendsTab: boolean) => (
    <div className="row-in divide-y divide-zinc-200 dark:divide-white/5">
      {usersList.map((user) => {
        const isCurrentUser = user.uid === (currentUserId || 'current-user-id');
        const isTop3 = user.rank! <= 3;
        const isFriend = friendRequests.some(r => r.status === 'accepted' && (r.senderId === user.uid || r.receiverId === user.uid));
        const hasRequested = pendingSent.some(r => r.receiverId === user.uid);
        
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
               <span className={theme === 'light' ? 'text-zinc-400' : 'text-gray-500'}>#{user.rank ?? "—"}</span>}
            </div>
            
            <div className="flex-1 flex items-center gap-3">
              <div className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center font-bold text-lg ${
                isCurrentUser ? 'bg-emerald-500 text-black' : 'bg-indigo-500/20 text-indigo-400'
              }`}>
                {user.displayName.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className={`font-bold flex items-center gap-2 ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>
                  <span data-i18n-skip={user.displayName === 'Kullanıcı' ? undefined : ''}>{user.displayName}</span>
                  {isCurrentUser && <span className="text-xs text-emerald-500">(Sen)</span>}
                  {isFriendsTab && !isCurrentUser && <span className="text-[10px] bg-indigo-500/20 text-indigo-400 px-2 py-0.5 rounded-full">Arkadaş</span>}
                </p>
                <div className="flex items-center gap-1 text-[10px] text-gray-500 mt-0.5">
                  {isTop3 && <Star className="w-3 h-3 text-yellow-500" fill="currentColor" />}
                  <span>{user.streak} gün seri · {user.stepsCount.toLocaleString(LOCALE)} adım</span>
                </div>
              </div>
            </div>

            <div className={`w-32 text-right font-mono font-bold hidden sm:block ${theme === 'light' ? 'text-zinc-700' : 'text-gray-300'}`}>
              {user.stepsCount.toLocaleString(LOCALE)}
            </div>

            <div className="w-24 text-right hidden sm:flex items-center justify-end gap-1 font-bold text-orange-500">
              <Flame className="w-4 h-4" />
              {user.streak}
            </div>

            <div className={`w-20 sm:w-32 text-right text-lg font-black pr-2 sm:pr-4 ${isCurrentUser ? 'text-emerald-500' : (theme === 'light' ? 'text-indigo-600' : 'text-indigo-400')}`}>
              <CountUp value={user.score} />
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
            {(isCurrentUser || isFriendsTab) && (
              <div className="w-20 flex justify-end">
                {isFriendsTab && !isCurrentUser && (
                  <button 
                    onClick={() => handleChallenge(user.uid, user.displayName)}
                    className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 transition-colors"
                    title="Düelloya Davet Et"
                  >
                    <Swords className="w-5 h-5" />
                  </button>
                )}
              </div>
            )}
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
        <p className={`text-sm mt-2 ${theme === 'light' ? 'text-zinc-600' : 'text-gray-400'}`}>Her adımın seni zirveye taşır. Arkadaşlarınla ve diğer YemekGym kullanıcılarıyla rekabet et.</p>
        <p className={`text-xs mt-2 ${theme === 'light' ? 'text-zinc-600' : 'text-gray-400'}`}>Sıralamada yalnızca saatin ya da telefonun saydığı adımlar geçerlidir; elle eklenenler sayılmaz.</p>
      </div>

      {/* TABS */}
      <div className="flex justify-center mb-6">
        <div className={`flex p-1 rounded-2xl ${theme === 'light' ? 'bg-zinc-100' : 'bg-[#15181F] border border-white/5'}`}>
          <button
            onClick={() => setActiveTab('global')}
            aria-pressed={activeTab === 'global'}
            className={`relative flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm transition-colors ${activeTab === 'global' ? 'on-accent' : 'text-gray-500'}`}
          >
            {activeTab === 'global' && <motion.span layoutId="lb-tab" aria-hidden className="absolute inset-0 rounded-xl bg-emerald-500 shadow-lg" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <Globe className="relative w-4 h-4" /> <span className="relative">Genel Sıralama</span>
          </button>
          <button
            onClick={() => setActiveTab('friends')}
            aria-pressed={activeTab === 'friends'}
            className={`relative flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm transition-colors ${activeTab === 'friends' ? 'on-accent' : 'text-gray-500'}`}
          >
            {activeTab === 'friends' && <motion.span layoutId="lb-tab" aria-hidden className="absolute inset-0 rounded-xl bg-emerald-500 shadow-lg" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <Users className="relative w-4 h-4" /> <span className="relative">Arkadaşlarım</span>
          </button>
        </div>
      </div>

      {/* DUEL ARENA */}
      {duels.filter(d => d.status === 'active' && !blockedIds.has(d.challengerId) && !blockedIds.has(d.challengedId)).map(duel => {
        const isChallenger = duel.challengerId === currentUserId;
        const opponentName = isChallenger ? duel.challengedName : duel.challengerName;
        const myScore = todayScore(duelProfiles[currentUserId || '']);
        const opScore = todayScore(duelProfiles[isChallenger ? duel.challengedId : duel.challengerId]);
        const result = duelResult(myScore, opScore);
        const light = theme === 'light';

        return (
          <div key={duel.id} className={`relative w-full rounded-3xl p-6 overflow-hidden border mb-6 ${light ? 'bg-rose-50 border-rose-200' : 'bg-gradient-to-br from-rose-900/30 to-black/60 border-rose-500/20 shadow-2xl'}`}>
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-10">
              <Swords className="swords-in w-48 h-48 text-rose-500" />
            </div>
            
            <div className="relative z-10 flex flex-col items-center">
              <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest mb-6 ${light ? 'bg-rose-100 text-rose-800' : 'bg-rose-500/20 text-rose-400'}`}>
                <Swords className="w-4 h-4" /> Aktif Düello
              </div>
              
              <div className="flex items-center justify-between w-full max-w-lg mx-auto">
                {/* Me */}
                <div className="duel-l flex flex-col items-center gap-3">
                  <div className={`w-16 h-16 rounded-2xl flex items-center justify-center font-black text-2xl shadow-lg border-2 ${result === 'win' ? 'bg-emerald-500 text-white border-emerald-400' : 'bg-zinc-800 text-white border-zinc-600'}`}>
                    Ben
                  </div>
                  <div className="text-3xl font-black text-white">{myScore === null ? '—' : <CountUp value={myScore} delay={300} />}</div>
                </div>

                {/* VS */}
                <div className="flex flex-col items-center">
                  <span className={`duel-vs font-black text-2xl italic ${light ? 'text-rose-700' : 'text-rose-500'}`}>VS</span>
                </div>

                {/* Opponent */}
                <div className="duel-r flex flex-col items-center gap-3">
                  <div className={`w-16 h-16 rounded-2xl flex items-center justify-center font-black text-2xl shadow-lg border-2 ${result === 'lose' ? 'bg-emerald-500 text-white border-emerald-400' : 'bg-zinc-800 text-white border-zinc-600'}`}>
                    {opponentName.charAt(0)}
                  </div>
                  <div className="text-3xl font-black text-white">{opScore === null ? '—' : <CountUp value={opScore} delay={300} />}</div>
                  <span data-i18n-skip className={`text-xs font-bold ${light ? 'text-zinc-700' : 'text-gray-400'}`}>{opponentName}</span>
                </div>
              </div>
              {/* Güç çubuğu: yalnızca iki tarafın da bugünkü puanı varken */}
              {myScore !== null && opScore !== null && myScore + opScore > 0 && (
                <div className="duel-bar mt-5 max-w-lg" aria-hidden><i style={{ transform: `scaleX(${myScore / (myScore + opScore)})` }} /></div>
              )}
              <p className={`mt-4 text-[11px] text-center ${light ? 'text-zinc-700' : 'text-gray-400'}`}>Bugünkü puanlar canlı güncellenir. "—" bugün kayıt yok demek.</p>
              <button type="button" onClick={() => handleFinishDuel(duel.id, myScore, opScore)}
                className={`mt-3 px-4 py-2 rounded-xl text-xs font-bold active:scale-95 ${light ? 'bg-zinc-900 text-zinc-50' : 'bg-white/10 text-white'}`}>
                Düelloyu bitir
              </button>
            </div>
          </div>
        );
      })}

      {/* PENDING RECEIVED REQUESTS SECTION */}
      {activeTab === 'friends' && pendingReceived.length > 0 && (
        <div className={`mb-6 rounded-3xl border p-5 ${theme === 'light' ? 'bg-amber-50 border-amber-200' : 'bg-[#1A1D25] border-white/5'}`}>
          <h3 className={`text-sm font-bold flex items-center gap-2 mb-4 ${theme === 'light' ? 'text-amber-800' : 'text-white'}`}>
            <UserPlus className="w-4 h-4 text-amber-500" /> Sana Gelen Arkadaşlık İstekleri
          </h3>
          <div className="space-y-3">
            {pendingReceived.map(req => {
              const sender = profiles[req.senderId];
              if (!sender) return null;
              
              return (
                <div key={req.id} className={`flex items-center justify-between p-3 rounded-2xl border ${theme === 'light' ? 'bg-white border-amber-100' : 'bg-[#15181F] border-white/5'}`}>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 shrink-0 rounded-full bg-amber-500/20 text-amber-500 flex items-center justify-center font-bold">
                      {sender.displayName.charAt(0)}
                    </div>
                    <div>
                      <p className={`font-bold text-sm ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>{sender.displayName}</p>
                      <p className="text-xs text-gray-500">{sender.score} Skor • {sender.streak} Gün Seri</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button aria-label="İsteği kabul et" 
                      onClick={() => handleAcceptRequest(req.id, sender.displayName)}
                      className="p-2 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500 hover:text-white rounded-xl transition-colors"
                    >
                      <Check className="w-5 h-5" />
                    </button>
                    <button aria-label="İsteği reddet" 
                      onClick={() => handleDeclineRequest(req.id, sender.displayName)}
                      className="p-2 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white rounded-xl transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PENDING SENT REQUESTS SECTION */}
      {activeTab === 'friends' && pendingSent.length > 0 && (
        <div className={`mb-6 rounded-3xl border p-5 ${theme === 'light' ? 'bg-zinc-50 border-zinc-200' : 'bg-[#15181F] border-white/5'}`}>
          <h3 className={`text-sm font-bold flex items-center gap-2 mb-4 ${theme === 'light' ? 'text-zinc-700' : 'text-white'}`}>
            <Globe className="w-4 h-4 text-indigo-400" /> Gönderilen İstekler (Bekliyor)
          </h3>
          <div className="space-y-3">
            {pendingSent.map(req => {
              const receiver = profiles[req.receiverId];
              if (!receiver) return null;
              
              return (
                <div key={req.id} className={`flex items-center justify-between p-3 rounded-2xl border ${theme === 'light' ? 'bg-white border-zinc-200' : 'bg-[#0E1116] border-white/5'}`}>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 shrink-0 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center justify-center font-bold">
                      {receiver.displayName.charAt(0)}
                    </div>
                    <div>
                      <p className={`font-bold text-sm ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>{receiver.displayName}</p>
                      <p className="text-xs text-gray-500">İstek Gönderildi</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => handleCancelRequest(req.receiverId, receiver.displayName)}
                    className="px-4 py-2 bg-zinc-500/10 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl text-xs font-bold transition-colors"
                  >
                    İptal Et
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LEADERBOARD TABLE */}
      <div className={`rounded-3xl border overflow-hidden ${theme === 'light' ? 'bg-white border-zinc-200' : 'bg-[#15181F] border-white/5'}`}>
        {renderPodium(activeTab === 'global' ? globalUsers : friendsUsers)}
        <div className={`p-4 border-b flex items-center font-bold text-xs uppercase tracking-widest ${theme === 'light' ? 'border-zinc-200 text-zinc-500' : 'border-white/5 text-gray-500'}`}>
          <div className="w-16 text-center">Sıra</div>
          <div className="flex-1">Kullanıcı</div>
          <div className="w-32 text-right hidden sm:block">Adım (Bugün)</div>
          <div className="w-24 text-right hidden sm:flex items-center justify-end gap-1">Seri</div>
          <div className="w-20 sm:w-32 text-right pr-2 sm:pr-4">Skor</div>
          {activeTab === 'global' && <div className="w-20 text-center">İşlem</div>}
          {activeTab === 'friends' && <div className="w-20 text-center"></div>}
        </div>
        
        {activeTab === 'global' 
          ? renderUsersList(globalUsers, false) 
          : renderUsersList(friendsUsers, true)
        }
        {activeTab === 'global' && hasMore && (
          <button
            type="button"
            onClick={() => setTopN((n) => n + 50)}
            disabled={loading}
            className={`w-full py-3 text-xs font-bold ${theme === 'light' ? 'text-zinc-600 hover:bg-zinc-100' : 'text-gray-300 hover:bg-white/5'} disabled:opacity-50`}
          >
            {loading ? 'Yükleniyor…' : 'Daha fazla göster'}
          </button>
        )}
      </div>
    </div>
  );
}
