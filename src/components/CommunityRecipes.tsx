import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useBackClose } from '../utils/backButton';
import { Users, Heart, Share2, Search, Star, X, Send, MessageCircle, Trash2, Edit2, Flag } from 'lucide-react';
import { shareText } from '../utils/shareFile';
import toast from 'react-hot-toast';
import { collection, query, orderBy, getDocs, updateDoc, deleteDoc, doc, onSnapshot, serverTimestamp, limit, arrayUnion, arrayRemove, writeBatch, increment } from 'firebase/firestore';
import { db } from '../firebase';
import { safeComment, safePost } from '../utils/communityPost';
import { readBlocked, readHidden } from '../utils/moderation';
import ReportSheet, { type ReportTarget } from './ReportSheet';
import { stampRate, rateWaitSeconds, markRate, rateWaitMessage } from '../utils/rateLimit';

interface RecipeComment {
  id: string;
  author: string;
  authorId?: string;
  text: string;
  createdAt: any;
  /** Eski sürümde tarif belgesinin içine gömülen yorumlar */
  legacy?: boolean;
}

interface RecipePost {
  id: string;
  authorId: string;
  author: string;
  authorAvatar: string;
  title: string;
  description: string;
  macros?: string;
  likes: number;
  likedBy: string[];
  comments: number;
  tags: string[];
  commentsList: RecipeComment[];
  createdAt: any;
}

/** Eski tariflerde kalmış "Hesaplanıyor..." yer tutucusu değer değildir; hiç hesaplanmıyordu. */
const realMacros = (m?: string) => (m && m !== 'Hesaplanıyor...' ? m : '');

export default function CommunityRecipes({ theme = 'dark', currentUserId }: { theme?: 'light' | 'dark', currentUserId?: string }) {
  const [showShareModal, setShowShareModal] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [activeCommentPost, setActiveCommentPost] = useState<string | null>(null);
  useBackClose(showShareModal, () => setShowShareModal(false));
  useBackClose(activeCommentPost !== null, () => setActiveCommentPost(null));
  
  const [newRecipeTitle, setNewRecipeTitle] = useState('');
  const [newRecipeDesc, setNewRecipeDesc] = useState('');
  const [newCommentText, setNewCommentText] = useState('');

  const [allFeed, setFeed] = useState<RecipePost[]>([]);
  // Engellenen kişiler ve şikâyet edilen içerikler bu kullanıcının ekranında görünmez
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [concealed, setConcealed] = useState(() => ({ users: new Set(readBlocked().map((b) => b.uid)), ids: new Set(readHidden()) }));
  const refreshConcealed = () => setConcealed({ users: new Set(readBlocked().map((b) => b.uid)), ids: new Set(readHidden()) });
  const visible = (x: { id: string; authorId?: string }) => !concealed.ids.has(x.id) && !(x.authorId && concealed.users.has(x.authorId));
  const feed = allFeed.filter(visible);
  const [loading, setLoading] = useState(true);
  const [postComments, setPostComments] = useState<RecipeComment[]>([]);

  // Açık yorum penceresinin yorumları (ayrı belgeler) canlı izlenir
  useEffect(() => {
    if (!activeCommentPost) { setPostComments([]); return; }
    const q = query(collection(db, 'recipes', activeCommentPost, 'comments'), orderBy('createdAt', 'asc'));
    return onSnapshot(q, (snap) => {
      setPostComments(snap.docs.map(d => safeComment(d.id, d.data()) as RecipeComment));
    }, (e) => console.error('Yorumlar çekilemedi:', e));
  }, [activeCommentPost]);

  // Akış sayfalı dinlenir: tüm koleksiyon yerine en yeni feedLimit tarif (Firestore okuma kotası sabit kalır)
  const PAGE = 20;
  const [feedLimit, setFeedLimit] = useState(PAGE);
  const [feedHasMore, setFeedHasMore] = useState(false);

  useEffect(() => {
    const recipesRef = collection(db, 'recipes');
    const q = query(recipesRef, orderBy('createdAt', 'desc'), limit(feedLimit));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const recipesData: RecipePost[] = [];
      snapshot.forEach(docSnap => {
        recipesData.push(safePost(docSnap.id, docSnap.data()));
      });
      setFeed(recipesData);
      setFeedHasMore(snapshot.size >= feedLimit);
      setLoading(false);
    }, (error) => {
      console.error("Tarifler çekilirken hata:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [feedLimit]);

  const handleShareRecipe = async () => {
    if (!newRecipeTitle || !currentUserId) {
      toast.error("Lütfen giriş yapın ve bir tarif adı girin.");
      return;
    }
    
    try {
      if (editingPostId) {
        await updateDoc(doc(db, 'recipes', editingPostId), {
          title: newRecipeTitle.slice(0, 200),
          description: newRecipeDesc.slice(0, 5000)
        });
        toast.success("Tarif güncellendi!");
      } else {
        const wait = rateWaitSeconds('recipeAt');
        if (wait) { toast.error(rateWaitMessage(wait)); return; }
        const currentName = (localStorage.getItem('vitacore_username') || 'Kullanıcı').slice(0, 100);
        const newRecipe = {
          authorId: currentUserId,
          author: currentName,
          authorAvatar: currentName.charAt(0).toUpperCase(),
          title: newRecipeTitle.slice(0, 200),
          description: newRecipeDesc.slice(0, 5000) || 'Kendi tarifim.',
          likes: 0,
          likedBy: [],
          comments: 0,
          tags: ['Yeni'],
          commentsList: [],
          createdAt: serverTimestamp()
        };
        // Tarif ve hız damgası tek işlemde (kurallar ikisini birlikte ister)
        const batch = writeBatch(db);
        batch.set(doc(collection(db, 'recipes')), newRecipe);
        stampRate(batch, currentUserId, 'recipeAt');
        await batch.commit();
        markRate('recipeAt');
        toast.success("Tarif başarıyla paylaşıldı!");
      }
      setNewRecipeTitle('');
      setNewRecipeDesc('');
      setEditingPostId(null);
      setShowShareModal(false);
    } catch (err) {
      console.error(err);
      toast.error(editingPostId ? "Tarif güncellenemedi." : "Tarif paylaşılamadı.");
    }
  };

  const handleAddComment = async () => {
    const text = newCommentText.trim().slice(0, 1000);
    if (!text || !activeCommentPost || !currentUserId) return;
    const currentName = (localStorage.getItem('vitacore_username') || 'Kullanıcı').slice(0, 60);

    const wait = rateWaitSeconds('commentAt');
    if (wait) { toast.error(rateWaitMessage(wait)); return; }
    try {
      // Yorum ayrı belge olarak eklenir; sayaç aynı işlemde +1 artar (kurallar bunu birlikte doğrular)
      const postRef = doc(db, 'recipes', activeCommentPost);
      const commentRef = doc(collection(db, 'recipes', activeCommentPost, 'comments'));
      const batch = writeBatch(db);
      batch.set(commentRef, { authorId: currentUserId, author: currentName, text, createdAt: serverTimestamp() });
      batch.update(postRef, { comments: increment(1), lastCommentId: commentRef.id });
      stampRate(batch, currentUserId, 'commentAt');
      await batch.commit();
      markRate('commentAt');

      setNewCommentText('');
      toast.success("Yorum eklendi.");
    } catch (err) {
      console.error(err);
      toast.error("Yorum eklenemedi.");
    }
  };

  const toggleLike = async (postId: string) => {
    if (!currentUserId) {
      toast.error("Beğenmek için giriş yapmalısınız.");
      return;
    }

    const post = feed.find(p => p.id === postId);
    if (!post) return;

    const isLiked = post.likedBy?.includes(currentUserId);
    const postRef = doc(db, 'recipes', postId);

    try {
      // Beğeni sayısı her zaman beğenenlerin listesinin uzunluğudur (kurallar bunu zorunlu kılar)
      const current = (post.likedBy || []).filter((id, i, arr) => arr.indexOf(id) === i);
      const next = isLiked ? current.filter(id => id !== currentUserId) : [...current, currentUserId];
      await updateDoc(postRef, {
        likedBy: isLiked ? arrayRemove(currentUserId) : arrayUnion(currentUserId),
        likes: next.length
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteRecipe = async (postId: string) => {
    if (!window.confirm("Bu tarifi silmek istediğinize emin misiniz?")) return;
    try {
      await deleteDoc(doc(db, 'recipes', postId));
      toast.success("Tarif silindi.");
      if (activeCommentPost === postId) setActiveCommentPost(null);
    } catch (err) {
      console.error(err);
      toast.error("Tarif silinemedi.");
    }
  };

  const handleDeleteComment = async (postId: string, comment: RecipeComment) => {
    if (!window.confirm("Bu yorumu silmek istediğinize emin misiniz?")) return;
    try {
      const postRef = doc(db, 'recipes', postId);
      if (comment.legacy) {
        const post = feed.find(p => p.id === postId);
        const original = post?.commentsList?.find(c => c.id === comment.id);
        if (!original) return;
        await updateDoc(postRef, { commentsList: arrayRemove(original), comments: increment(-1) });
      } else {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'recipes', postId, 'comments', comment.id));
        batch.update(postRef, { comments: increment(-1), lastCommentId: comment.id });
        await batch.commit();
      }
      toast.success("Yorum silindi.");
    } catch (err) {
      console.error(err);
      toast.error("Yorum silinemedi.");
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row justify-between items-center mb-6 gap-4">
        <div>
          <h2 className={`text-2xl font-black flex items-center gap-2 ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>
            <Users className="w-6 h-6 text-emerald-500" />
            Topluluk Tarifleri
          </h2>
          <p className={`text-sm mt-1 ${theme === 'light' ? 'text-zinc-500' : 'text-gray-400'}`}>Diğer kullanıcıların diyet programlarını ve tariflerini keşfet.</p>
        </div>
        <button 
          onClick={() => {
            if (!currentUserId) {
              toast.error("Tarif paylaşmak için lütfen giriş yapın.");
              return;
            }
            setEditingPostId(null);
            setNewRecipeTitle('');
            setNewRecipeDesc('');
            setShowShareModal(true);
          }}
          className="bg-emerald-500 hover:bg-emerald-600 text-black px-6 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-colors"
        >
          <Share2 className="w-4 h-4" />
          Tarif Paylaş
        </button>
      </div>

      {/* Search & Filter */}
      <div className="relative">
        <Search className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
        <input 
          type="text" 
          placeholder="Tarif, besin veya diyet programı ara..." 
          className={`w-full border rounded-2xl py-3.5 pl-12 pr-4 text-sm focus:outline-none focus:border-emerald-500/50 transition-colors ${
            theme === 'light'
              ? 'bg-white border-zinc-200 text-zinc-900'
              : 'bg-[#1A1D25] border-white/10 text-white'
          }`}
        />
      </div>

      {/* Feed List */}
      {loading ? (
        <div className="flex justify-center py-10">
          <div className="animate-spin text-emerald-500">
             <Search className="w-8 h-8" />
          </div>
        </div>
      ) : allFeed.length === 0 ? (
        <div className="text-center py-10 text-gray-500">
          <p>Henüz tarif paylaşılmamış. İlk paylaşan sen ol!</p>
        </div>
      ) : (
        <div className="space-y-4">
          {feed.length === 0 && (
            <p className="text-center py-10 text-gray-500">Buradaki tarifler, şikâyet ettiğin ya da engellediğin kişilere ait olduğu için gizli.</p>
          )}
          {feed.map(post => {
            const isLiked = currentUserId ? post.likedBy?.includes(currentUserId) : false;

            return (
              <div key={post.id} className={`border p-5 rounded-3xl transition-all group [content-visibility:auto] [contain-intrinsic-size:auto_360px] ${
                theme === 'light' 
                  ? 'bg-white border-zinc-200 hover:border-emerald-500/30 shadow-sm' 
                  : 'bg-[#15181F] border-white/5 hover:border-emerald-500/20'
              }`}>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center font-bold text-lg">
                    {post.authorAvatar || post.author.charAt(0)}
                  </div>
                  <div className="flex-1">
                    <h4 data-i18n-skip className={`font-bold text-sm ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>{post.author}</h4>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <Star className="w-3 h-3 text-yellow-500" fill="currentColor" />
                      Topluluk Üyesi
                    </div>
                  </div>
                  {currentUserId && post.authorId !== currentUserId && (
                    <button
                      type="button"
                      onClick={() => setReportTarget({ recipeId: post.id, commentId: '', authorId: post.authorId, author: post.author })}
                      className="w-11 h-11 -mr-2 flex items-center justify-center text-gray-400 rounded-full"
                      aria-label="Şikâyet et ya da engelle"
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                  )}
                  {post.authorId === currentUserId && (
                    <div className="flex items-center gap-1">
                      <button 
                        onClick={() => {
                          setEditingPostId(post.id);
                          setNewRecipeTitle(post.title);
                          setNewRecipeDesc(post.description);
                          setShowShareModal(true);
                        }}
                        className="p-2 text-gray-400 hover:text-indigo-500 hover:bg-indigo-500/10 rounded-full transition-colors"
                        title="Tarifi Düzenle"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDeleteRecipe(post.id)}
                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-500/10 rounded-full transition-colors"
                        title="Tarifi Sil"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <h3 data-i18n-skip className="text-lg font-bold text-emerald-500 mb-2">{post.title}</h3>
                <p data-i18n-skip className={`text-sm mb-4 leading-relaxed ${theme === 'light' ? 'text-zinc-600' : 'text-gray-300'}`}>{post.description}</p>
                
                {realMacros(post.macros) && (<div className={`px-4 py-2 rounded-xl text-xs font-mono inline-block mb-4 border ${
                  theme === 'light' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-[#0A0C10] border-emerald-500/10 text-emerald-500'
                }`}>
                  {realMacros(post.macros)}
                </div>)}

                <div className="flex items-center gap-2 mb-4">
                  {post.tags?.map(tag => (
                    <span key={tag} className={`text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-md ${
                      theme === 'light' ? 'bg-zinc-100 text-zinc-500' : 'bg-white/5 text-gray-400'
                    }`}>
                      #{tag}
                    </span>
                  ))}
                </div>

                <div className={`flex items-center gap-6 pt-4 border-t ${theme === 'light' ? 'border-zinc-100' : 'border-white/5'}`}>
                  <button 
                    onClick={() => toggleLike(post.id)}
                    aria-label={`Beğen (${post.likes || 0})`}
                    aria-pressed={isLiked}
                    className={`flex items-center gap-2 text-sm font-bold transition-colors ${isLiked ? 'text-rose-500' : 'text-gray-400 hover:text-emerald-500'}`}
                  >
                    <Heart className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} />
                    {post.likes || 0}
                  </button>
                  <button 
                    onClick={() => setActiveCommentPost(post.id)}
                    className={`flex items-center gap-2 text-sm font-bold transition-colors text-gray-400 hover:text-emerald-500`}
                  >
                    <MessageCircle className="w-5 h-5" />
                    {post.comments || 0} Yorum
                  </button>
                  <button 
                    onClick={async () => {
                      // Uygulamada sayfa adresi "https://localhost": bağlantı değil tarifin kendisi paylaşılır
                      const text = [post.title, post.description, realMacros(post.macros)].filter(Boolean).join('\n\n');
                      try {
                        if (await shareText(post.title, text) === 'copied') toast.success('Tarif kopyalandı!');
                      } catch { /* paylaşım penceresi kapatıldı */ }
                    }}
                    className={`flex items-center gap-2 text-sm font-bold transition-colors ml-auto text-gray-400 hover:text-emerald-500`}
                  >
                    <Share2 className="w-4 h-4" />
                    Paylaş
                  </button>
                </div>
              </div>
            );
          })}
          {feedHasMore && (
            <button
              type="button"
              onClick={() => setFeedLimit((n) => n + PAGE)}
              className="w-full py-3 rounded-2xl text-xs font-bold text-gray-300 bg-white/5 hover:bg-white/10"
            >
              Daha eski tarifleri göster
            </button>
          )}
        </div>
      )}

      {/* Share Modal */}
      {/* Pencereler sayfanın değil ekranın tamamına yerleşsin: sekme animasyonu/kaydırma konumlarını bozmasın */}
      {showShareModal && createPortal(
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-start justify-center p-4 pt-[max(env(safe-area-inset-top),16px)] pb-[max(env(safe-area-inset-bottom),16px)] bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className={`my-auto w-full max-w-lg p-6 rounded-3xl shadow-2xl relative ${theme === 'light' ? 'bg-white' : 'bg-[#15181F] border border-white/10'}`}>
            <button aria-label="Kapat" 
              onClick={() => {
                setShowShareModal(false);
                setEditingPostId(null);
                setNewRecipeTitle('');
                setNewRecipeDesc('');
              }}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-gray-500/20 text-gray-400 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className={`text-xl font-black mb-6 flex items-center gap-2 ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>
              <Share2 className="w-5 h-5 text-emerald-500" /> {editingPostId ? 'Tarifi Düzenle' : 'Yeni Tarif Paylaş'}
            </h3>
            
            <div className="space-y-4">
              <div>
                <label className={`block text-xs font-bold mb-2 ${theme === 'light' ? 'text-zinc-700' : 'text-gray-400'}`}>Tarif Adı</label>
                <input 
                  type="text" 
                  value={newRecipeTitle}
                  onChange={e => setNewRecipeTitle(e.target.value)}
                  placeholder="Örn: Yüksek Proteinli Pancake" 
                  className={`w-full border rounded-xl py-3 px-4 text-sm focus:outline-none focus:border-emerald-500/50 transition-colors ${theme === 'light' ? 'bg-zinc-50 border-zinc-200 text-zinc-900' : 'bg-[#0E1116] border-white/5 text-white'}`} />
              </div>
              <div>
                <label className={`block text-xs font-bold mb-2 ${theme === 'light' ? 'text-zinc-700' : 'text-gray-400'}`}>Açıklama & Detaylar</label>
                <textarea 
                  rows={4} 
                  value={newRecipeDesc}
                  onChange={e => setNewRecipeDesc(e.target.value)}
                  placeholder="Tarifin yapılışı ve ipuçları..." 
                  className={`w-full border rounded-xl py-3 px-4 text-sm focus:outline-none focus:border-emerald-500/50 transition-colors resize-none ${theme === 'light' ? 'bg-zinc-50 border-zinc-200 text-zinc-900' : 'bg-[#0E1116] border-white/5 text-white'}`}></textarea>
              </div>
              <button 
                onClick={handleShareRecipe}
                disabled={!newRecipeTitle}
                className="w-full bg-emerald-500 hover:bg-emerald-600 text-black py-3 rounded-xl font-bold transition-colors mt-2 disabled:opacity-50"
              >
                {editingPostId ? 'Güncelle' : 'Paylaş'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {reportTarget && currentUserId && (
        <ReportSheet target={reportTarget} uid={currentUserId} theme={theme} onClose={() => setReportTarget(null)}
          onChange={() => { refreshConcealed(); if (!reportTarget.commentId) setActiveCommentPost(null); }} />
      )}

      {/* Comment Modal */}
      {activeCommentPost !== null && createPortal(
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-start justify-center p-4 pt-[max(env(safe-area-inset-top),16px)] pb-[max(env(safe-area-inset-bottom),16px)] bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className={`my-auto w-full max-w-lg p-6 rounded-3xl shadow-2xl relative flex flex-col max-h-[80dvh] ${theme === 'light' ? 'bg-white' : 'bg-[#15181F] border border-white/10'}`}>
            <button aria-label="Kapat" 
              onClick={() => setActiveCommentPost(null)}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-gray-500/20 text-gray-400 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className={`text-xl font-black mb-6 flex items-center gap-2 shrink-0 ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>
              <MessageCircle className="w-5 h-5 text-emerald-500" /> Yorumlar
            </h3>
            
            <div className={`flex-1 overflow-y-auto p-4 rounded-2xl mb-6 flex flex-col gap-3 ${theme === 'light' ? 'bg-zinc-50' : 'bg-[#0E1116]'}`}>
              {(() => {
                const post = feed.find(p => p.id === activeCommentPost);
                const all: RecipeComment[] = [
                  ...(post?.commentsList || []).map(c => ({ ...c, legacy: true })),
                  ...postComments,
                ].filter(visible);
                const isPostOwner = post?.authorId === currentUserId;
                return all.length ? all.map(c => (
                  <div key={c.id} className={`p-3 border rounded-xl flex items-start justify-between gap-2 ${theme === 'light' ? 'bg-white border-zinc-200' : 'bg-[#15181F] border-white/5'}`}>
                    <div>
                      <span data-i18n-skip className={`block text-xs font-bold mb-1 ${theme === 'light' ? 'text-zinc-900' : 'text-emerald-400'}`}>{c.author}</span>
                      <p data-i18n-skip className={`text-sm ${theme === 'light' ? 'text-zinc-700' : 'text-gray-300'}`}>{c.text}</p>
                    </div>
                    <div className="flex items-center shrink-0">
                    {currentUserId && c.authorId !== currentUserId && /^[a-zA-Z0-9_-]{1,128}$/.test(c.id) && (
                      <button
                        type="button"
                        onClick={() => setReportTarget({ recipeId: activeCommentPost, commentId: c.id, authorId: c.authorId || '', author: c.author })}
                        className="w-9 h-9 flex items-center justify-center text-gray-400 rounded-lg"
                        aria-label="Şikâyet et ya da engelle"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(c.authorId === currentUserId || isPostOwner) && (
                      <button 
                        onClick={() => handleDeleteComment(activeCommentPost, c)}
                        className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors shrink-0"
                        title="Yorumu Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    </div>
                  </div>
                )) : (
                <div className="flex flex-col items-center justify-center text-center h-full opacity-50 space-y-2 mt-10">
                  <MessageCircle className="w-8 h-8 mb-3" />
                  <p className="font-medium text-sm">Henüz yorum yok</p>
                  <p className="text-xs">İlk yorumu sen yap!</p>
                </div>
              ); })()}
            </div>

            <div className="relative shrink-0">
              <input 
                type="text" 
                value={newCommentText}
                onChange={e => setNewCommentText(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAddComment()}
                placeholder="Yorumunu yaz..." 
                className={`w-full border rounded-xl py-3 pl-4 pr-12 text-sm focus:outline-none focus:border-emerald-500/50 transition-colors ${theme === 'light' ? 'bg-zinc-50 border-zinc-200 text-zinc-900' : 'bg-[#0E1116] border-white/5 text-white'}`} 
              />
              <button aria-label="Yorumu gönder" 
                onClick={handleAddComment}
                disabled={!newCommentText}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-emerald-500 hover:bg-emerald-500/10 rounded-lg transition-colors disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

    </div>
  );
}
