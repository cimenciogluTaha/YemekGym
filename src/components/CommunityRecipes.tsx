import { useState } from 'react';
import { Users, Heart, Share2, Search, Flame, MessageCircle, Star, X, Send } from 'lucide-react';

export default function CommunityRecipes({ theme = 'dark' }: { theme?: 'light' | 'dark' }) {
  const [showShareModal, setShowShareModal] = useState(false);
  const [activeCommentPost, setActiveCommentPost] = useState<number | null>(null);
  
  const [newRecipeTitle, setNewRecipeTitle] = useState('');
  const [newRecipeDesc, setNewRecipeDesc] = useState('');
  const [newCommentText, setNewCommentText] = useState('');

  const [feed, setFeed] = useState([
    {
      id: 1,
      author: 'Ayşe Yılmaz',
      authorAvatar: 'A',
      title: 'Yüksek Proteinli Yulaf Kasesi',
      description: 'Güne enerjik başlamak için mükemmel bir kahvaltı!',
      macros: '350 kcal • 20g Protein • 45g Karb • 10g Yağ',
      likes: 124,
      comments: 1,
      isLiked: false,
      tags: ['Kahvaltı', 'Protein'],
      commentsList: [{ id: 1, author: 'Sena', text: 'Çok güzel görünüyor, deneyeceğim!' }]
    },
    {
      id: 2,
      author: 'Burak Demir',
      authorAvatar: 'B',
      title: 'Hızlı Fit Tavuk Dürüm',
      description: 'Spor sonrası hızlı ve pratik öğün alternatifi. Lavaş yerine marul kullandım.',
      macros: '280 kcal • 32g Protein • 12g Karb • 8g Yağ',
      likes: 89,
      comments: 0,
      isLiked: true,
      tags: ['Öğle Yemeği', 'Düşük Karb'],
      commentsList: []
    },
    {
      id: 3,
      author: 'Ceren K.',
      authorAvatar: 'C',
      title: '3 Günlük Detoks Programı',
      description: 'Tatil sonrası ödem atmak için diyetisyenimin verdiği programı paylaşıyorum.',
      macros: 'Ort. 1200 kcal/gün',
      likes: 245,
      comments: 1,
      isLiked: false,
      tags: ['Ödem Atıcı', 'Detoks'],
      commentsList: [{ id: 1, author: 'Ali', text: 'Ben de denedim 2 kilo gitti.' }]
    }
  ]);

  const handleShareRecipe = () => {
    if (!newRecipeTitle) return;
    const newRecipe = {
      id: Date.now(),
      author: 'Sen',
      authorAvatar: 'S',
      title: newRecipeTitle,
      description: newRecipeDesc || 'Kendi tarifim.',
      macros: 'Hesaplanıyor...',
      likes: 0,
      comments: 0,
      isLiked: false,
      tags: ['Yeni'],
      commentsList: []
    };
    setFeed([newRecipe, ...feed]);
    setNewRecipeTitle('');
    setNewRecipeDesc('');
    setShowShareModal(false);
  };

  const handleAddComment = () => {
    if (!newCommentText || activeCommentPost === null) return;
    setFeed(prev => prev.map(post => {
      if (post.id === activeCommentPost) {
        return {
          ...post,
          comments: post.comments + 1,
          commentsList: [...(post.commentsList || []), { id: Date.now(), author: 'Sen', text: newCommentText }]
        };
      }
      return post;
    }));
    setNewCommentText('');
  };

  const toggleLike = (id: number) => {
    setFeed(prev => prev.map(post => {
      if (post.id === id) {
        return { ...post, isLiked: !post.isLiked, likes: post.isLiked ? post.likes - 1 : post.likes + 1 };
      }
      return post;
    }));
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
          onClick={() => setShowShareModal(true)}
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
      <div className="space-y-4">
        {feed.map(post => (
          <div key={post.id} className={`border p-5 rounded-3xl transition-all group ${
            theme === 'light' 
              ? 'bg-white border-zinc-200 hover:border-emerald-500/30 shadow-sm' 
              : 'bg-[#15181F] border-white/5 hover:border-emerald-500/20'
          }`}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center font-bold text-lg">
                {post.authorAvatar}
              </div>
              <div className="flex-1">
                <h4 className={`font-bold text-sm ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>{post.author}</h4>
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <Star className="w-3 h-3 text-yellow-500" fill="currentColor" />
                  Premium Kullanıcı
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-emerald-500 mb-2">{post.title}</h3>
            <p className={`text-sm mb-4 leading-relaxed ${theme === 'light' ? 'text-zinc-600' : 'text-gray-300'}`}>{post.description}</p>
            
            <div className={`px-4 py-2 rounded-xl text-xs font-mono inline-block mb-4 border ${
              theme === 'light' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-[#0A0C10] border-emerald-500/10 text-emerald-500'
            }`}>
              {post.macros}
            </div>

            <div className="flex items-center gap-2 mb-4">
              {post.tags.map(tag => (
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
                className={`flex items-center gap-2 text-sm font-bold transition-colors ${post.isLiked ? 'text-rose-500' : 'text-gray-400 hover:text-emerald-500'}`}
              >
                <Heart className={`w-5 h-5 ${post.isLiked ? 'fill-current' : ''}`} />
                {post.likes}
              </button>
              <button 
                onClick={() => setActiveCommentPost(post.id)}
                className={`flex items-center gap-2 text-sm font-bold transition-colors text-gray-400 hover:text-emerald-500`}
              >
                <MessageCircle className="w-5 h-5" />
                {post.comments} Yorum
              </button>
              <button 
                onClick={() => alert('Gönderi kaydedildi!')}
                className={`flex items-center gap-2 text-sm font-bold transition-colors ml-auto text-gray-400 hover:text-emerald-500`}
              >
                <Share2 className="w-4 h-4" />
                Kaydet
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className={`w-full max-w-lg p-6 rounded-3xl shadow-2xl relative ${theme === 'light' ? 'bg-white' : 'bg-[#15181F] border border-white/10'}`}>
            <button 
              onClick={() => setShowShareModal(false)}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-gray-500/20 text-gray-400 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className={`text-xl font-black mb-6 flex items-center gap-2 ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>
              <Share2 className="w-5 h-5 text-emerald-500" /> Yeni Tarif Paylaş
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
                Paylaş
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comment Modal */}
      {activeCommentPost !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className={`w-full max-w-lg p-6 rounded-3xl shadow-2xl relative flex flex-col max-h-[80vh] ${theme === 'light' ? 'bg-white' : 'bg-[#15181F] border border-white/10'}`}>
            <button 
              onClick={() => setActiveCommentPost(null)}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-gray-500/20 text-gray-400 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className={`text-xl font-black mb-6 flex items-center gap-2 shrink-0 ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>
              <MessageCircle className="w-5 h-5 text-emerald-500" /> Yorumlar
            </h3>
            
            <div className={`flex-1 overflow-y-auto p-4 rounded-2xl mb-6 flex flex-col gap-3 ${theme === 'light' ? 'bg-zinc-50' : 'bg-[#0E1116]'}`}>
              {feed.find(p => p.id === activeCommentPost)?.commentsList?.length ? (
                feed.find(p => p.id === activeCommentPost)?.commentsList?.map(c => (
                  <div key={c.id} className={`p-3 border rounded-xl ${theme === 'light' ? 'bg-white border-zinc-200' : 'bg-[#15181F] border-white/5'}`}>
                    <span className={`block text-xs font-bold mb-1 ${theme === 'light' ? 'text-zinc-900' : 'text-emerald-400'}`}>{c.author}</span>
                    <p className={`text-sm ${theme === 'light' ? 'text-zinc-700' : 'text-gray-300'}`}>{c.text}</p>
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center text-center h-full opacity-50 space-y-2 mt-10">
                  <MessageCircle className="w-8 h-8 mb-3" />
                  <p className="font-medium text-sm">Henüz yorum yok</p>
                  <p className="text-xs">İlk yorumu sen yap!</p>
                </div>
              )}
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
              <button 
                onClick={handleAddComment}
                disabled={!newCommentText}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-emerald-500 hover:bg-emerald-500/10 rounded-lg transition-colors disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
