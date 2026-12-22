import { useCallback, useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { auth } from '../firebase';
import WatchMove from './WatchMove';
import { exercisesIn } from '../data/exercises';
import { speak as speakTts, stopSpeaking as stopTts } from '../utils/tts';
import { Mic, MicOff, Volume2, VolumeX, Send, User, Bot, HelpCircle, Check, Plus, Trash2, RefreshCw, AlertCircle, MessageSquare, Clipboard, Calculator } from 'lucide-react';
import BrandMark from './BrandMark';
import { callAI } from '../utils/aiClient';
import { addMemories, getMemoryLocal, removeMemory, syncMemory, type MemoryItem } from '../utils/userData';
import { Brain, X } from 'lucide-react';
import { AnimatePresence, m as motion } from 'motion/react';
import VoiceNote from './micro/VoiceNote';
import { useVoiceNote } from './micro/useVoiceNote';
import { useTheme } from '../contexts/ThemeContext';
import QuickFoods from './QuickFoods';
import BarcodeAdd, { type BarcodeFood } from './BarcodeAdd';
import { ScanBarcode } from 'lucide-react';
import { cleanMicros, scaleMicros, sumMicrosStrict, type Micros } from '../utils/micros';
import { rememberFoods, type QuickFood } from '../utils/quickFoods';
import { t } from '../i18n';

// Sohbet, uygulama açık kaldıkça sekme değişse de durur ("izle"ye basınca kaybolmasın). Cihaza yazılmaz; hesap değişince sıfırlanır.
let chat: { uid: string | undefined; list: ChatMessage[] } | null = null;
const chatSubs = new Set<() => void>();
const readChat = () => {
  const uid = auth.currentUser?.uid;
  if (!chat || chat.uid !== uid)
    chat = { uid, list: [{ sender: 'coach', text: "Merhaba! Ben YemekGym koçunum. Beslenme, egzersiz ve sağlıklı yaşam hakkında bana sesli ya da yazılı danışabilirsiniz." }] };
  return chat.list;
};
const useChat = () => {
  const list = useSyncExternalStore((f) => { chatSubs.add(f); return () => { chatSubs.delete(f); }; }, readChat);
  const uid = useRef(auth.currentUser?.uid);
  // Cevap, soru sorulduktan sonra hesap değiştiyse yeni hesabın sohbetine düşmez
  const set = useCallback((f: (prev: ChatMessage[]) => ChatMessage[]) => {
    if (auth.currentUser?.uid !== uid.current) return;
    const next = f(readChat());
    chat = { uid: uid.current, list: next };
    chatSubs.forEach((s) => s());
  }, []);
  return [list, set] as const;
};

interface ChatMessage {
  sender: 'user' | 'coach';
  text: string;
  /** Çevrimdışı "bekliyor" notu (bağlantı gelince kaldırılır, koça geçmiş olarak gönderilmez) */
  pending?: boolean;
}

const COACH_PENDING_KEY = 'yemekgym_coach_pending';

interface ParsedFood {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  time: string;
  /** Değerin kaynağı: USDA tablosu, USDA malzemeleriyle standart tarif ya da yapay zekâ tahmini */
  source?: 'usda' | 'recipe' | 'ai' | 'label';
  grams?: number;
  ref?: string;
  micros?: Micros;
}

const SOURCE_BADGE: Record<string, { label: string; cls: string }> = {
  usda: { label: 'USDA', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25' },
  recipe: { label: 'Tarif', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/25' },
  ai: { label: 'Tahmini', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  label: { label: 'Etiket', cls: 'bg-violet-500/15 text-violet-300 border-violet-500/25' },
};

interface VoiceCoachProps {
  onAddParsedFoods?: (foods: ParsedFood[]) => void;
  onRemoveFoods?: (ids: string[]) => void;
  triggerNotification?: (msg: string) => void;
  onShowMove?: (name: string) => void;
}

interface AddedSummary {
  ids: string[];
  label: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

const AUTO_ADD_KEY = 'vitacore_voice_autoadd';

const sumMacros = (foods: ParsedFood[]) =>
  foods.reduce(
    (a, f) => ({
      calories: a.calories + (Number(f.calories) || 0),
      protein: a.protein + (Number(f.protein) || 0),
      carbs: a.carbs + (Number(f.carbs) || 0),
      fat: a.fat + (Number(f.fat) || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

const PRESET_QUESTIONS = [
  "Su içmek kilo vermeye yardımcı olur mu?",
  "Aç karnına kardiyo yapmak yağ yakımı hızlandırır mı?",
  "Yulaf ezmesi diyette nasıl tüketilmelidir?",
  "Spordan hemen sonra protein tozu almak şart mı?"
];

export default function VoiceCoach({ onAddParsedFoods, onRemoveFoods, triggerNotification, onShowMove }: VoiceCoachProps) {
  // Master Tab Switch: 'chat' (AI Coach) or 'parser' (Sesle Logla)
  const [activeSubTab, setActiveSubTab] = useState<'chat' | 'parser'>('chat');
  // Koç hafızası: kullanıcının kalıcı bilgileri (hedef, sakatlık, alerji, tercih)
  const [memory, setMemory] = useState<MemoryItem[]>(() => getMemoryLocal());
  const [showMemory, setShowMemory] = useState(false);
  useEffect(() => { syncMemory().then(setMemory); }, []);

  // --- TAB 1: AI COACH CHAT STATE ---
  const { theme } = useTheme();
  const light = theme === 'light';
  const [messages, setMessages] = useChat();
  const [inputText, setInputText] = useState('');
  const [loadingCoach, setLoadingCoach] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // --- TAB 2: OVERBEY MEAL PARSER STATE (Formerly "Sesle Logla") ---
  const [description, setDescription] = useState('');
  const [parsing, setParsing] = useState(false);
  const [results, setResults] = useState<ParsedFood[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // Tek bir yemeğin malzemeleri söylendiyse (örn. "muzlu pankek: 3 yumurta...") AI yemeğin adını döndürür
  const [mealName, setMealName] = useState('');
  const [assumptions, setAssumptions] = useState('');
  const [combineAsMeal, setCombineAsMeal] = useState(true);
  // Konuşma bitince otomatik hesapla + günlüğe ekle
  const [autoAdd, setAutoAdd] = useState<boolean>(() => localStorage.getItem(AUTO_ADD_KEY) !== 'false');
  const [lastAdded, setLastAdded] = useState<AddedSummary | null>(null);
  const [showBarcode, setShowBarcode] = useState(false);
  const transcriptRef = useRef('');
  const heardRef = useRef(false);
  const [parserError, setParserError] = useState('');

  // Audio References
  const endOfChatRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endOfChatRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loadingCoach]);

  // --- Sesli okuma: telefonun kendi ses motoru (bkz. utils/tts) ---
  const stopSpeaking = () => {
    stopTts();
    setIsSpeaking(false);
  };

  const speakSeq = useRef(0);
  const speakText = (text: string) => {
    const my = ++speakSeq.current;
    setIsSpeaking(true);
    speakTts(text).finally(() => { if (my === speakSeq.current) setIsSpeaking(false); });
  };

  // --- Actions for Tab 1 (AI Coach Chat) ---
  const coachVoice = useVoiceNote({
    onFinal: (text) => handleSendMessage(text),
    onError: (m) => triggerNotification?.(`🎙️ ${m}`),
  });
  const isListeningCoach = coachVoice.listening;
  const toggleListenCoach = () => {
    if (!coachVoice.listening) stopSpeaking();
    coachVoice.toggle();
  };

  // Çevrimdışı kuyruk: internet yokken sorulan soru saklanır, bağlantı gelince otomatik gönderilir
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const flushingRef = useRef(false);

  const handleSendMessage = async (text: string, alreadyShown = false) => {
    if (!text.trim()) return;

    const history = messagesRef.current.filter(m => !m.pending);
    if (!alreadyShown) {
      setMessages(prev => [...prev, { sender: 'user', text }]);
      setInputText('');
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const queue: string[] = JSON.parse(localStorage.getItem(COACH_PENDING_KEY) || '[]');
      localStorage.setItem(COACH_PENDING_KEY, JSON.stringify([...queue, text].slice(-5)));
      setMessages(prev => [...prev, { sender: 'coach', pending: true, text: '📶 İnternet yok. Sorunu sakladım; bağlantı gelince cevaplayacağım.' }]);
      return;
    }
    setLoadingCoach(true);

    try {
      const data = await callAI('voice-coach', {
        message: text,
        // Koçun sohbeti hatırlaması için son mesajları gönder (sunucu son 12'sini kullanır).
        history: history.map(m => ({ role: m.sender === 'user' ? 'user' : 'assistant', text: m.text }))
      });
      const reply = typeof data.reply === 'string' ? data.reply.trim() : '';
      if (!reply) throw new Error('Koçtan cevap gelmedi. Biraz sonra tekrar dene.');

      setMessages(prev => [...prev, { sender: 'coach', text: reply }]);
      if (Array.isArray(data.remember) && data.remember.length) {
        const before = memory.length;
        addMemories(data.remember).then((next) => {
          setMemory(next);
          if (next.length > before) setShowMemory(true);
        });
      }
      speakText(reply);
    } catch (e: any) {
      // Hata açıkça gösterilir; koçun ağzından hazır cevap uydurulmaz. `pending`: geçmişe katılmaz
      setMessages(prev => [...prev, { sender: 'coach', pending: true, text: `⚠️ ${e?.message || 'Koçtan cevap gelmedi. Biraz sonra tekrar dene.'}` }]);
    } finally {
      setLoadingCoach(false);
    }
  };

  useEffect(() => {
    const flush = async () => {
      if (flushingRef.current || navigator.onLine === false) return;
      let queue: string[] = [];
      try { queue = JSON.parse(localStorage.getItem(COACH_PENDING_KEY) || '[]'); } catch { /* bozuk */ }
      if (!queue.length) return;
      flushingRef.current = true;
      localStorage.removeItem(COACH_PENDING_KEY);
      // "İnternet yok" notlarını kaldır; sorular sohbette zaten görünüyor (ya da önceki oturumdan geliyorsa ekle)
      setMessages(prev => {
        const kept = prev.filter(m => !m.pending);
        const missing = queue.filter(q => !kept.some(m => m.sender === 'user' && m.text === q));
        return [...kept, ...missing.map(q => ({ sender: 'user', text: q }))];
      });
      try { for (const q of queue) await handleSendMessage(q, true); } finally { flushingRef.current = false; }
    };
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Actions for Tab 2 (Voice Parser - Sesle Logla) ---
  // Uzun malzeme listeleri için kısa duraklamalarda kesilmez; kullanıcı durdurunca biter
  const parserVoice = useVoiceNote({
    continuous: true,
    onPartial: (t) => setDescription(transcriptRef.current ? `${transcriptRef.current} ${t}` : t),
    onFinal: (t) => {
      const full = transcriptRef.current ? `${transcriptRef.current} ${t}` : t;
      setDescription(full);
      parseDescriptionText(full, true);
    },
    onError: (m) => triggerNotification?.(`🎙️ ${m}`),
  });
  const isListeningParser = parserVoice.listening;
  const toggleListenParser = () => {
    if (!parserVoice.listening) {
      transcriptRef.current = description.trim();
      heardRef.current = false;
      setLastAdded(null);
    }
    parserVoice.toggle();
  };

  /** Seçilen besinleri günlüğe ekler; yemek adı varsa tek öğün olarak toplar. */
  const addFoods = (foods: ParsedFood[], name: string, combine: boolean) => {
    if (foods.length === 0 || !onAddParsedFoods) return;
    const totals = sumMacros(foods);
    let toAdd: ParsedFood[];
    let label: string;
    if (combine && name) {
      label = name;
      toAdd = [{
        id: `meal-${Date.now()}`,
        name: `${name} (${foods.map(f => f.name).join(', ')})`.slice(0, 160),
        ...totals,
        source: foods.some(f => f.source === 'ai' || !f.source) ? 'ai' : 'usda',
        grams: foods.reduce((a, f) => a + (f.grams || 0), 0) || undefined,
        micros: sumMicrosStrict(foods.map(f => f.micros)),
        time: foods[0].time || new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
      }];
    } else {
      label = foods.length === 1 ? foods[0].name : `${foods.length} besin`;
      toAdd = foods;
    }
    onAddParsedFoods(toAdd);
    rememberFoods(toAdd.map(({ name, calories, protein, carbs, fat, source, grams, micros }) => ({ name, calories, protein, carbs, fat, source, grams, micros })));
    setLastAdded({ ids: toAdd.map(f => f.id), label, ...totals });
    setDescription('');
    transcriptRef.current = '';
    setResults([]);
    setSelectedIds([]);
    setMealName('');
    setAssumptions('');
    if (triggerNotification) triggerNotification(`🍳 ${label} günlüğe eklendi (${totals.calories} kcal)`);
  };

  const undoLastAdded = () => {
    if (!lastAdded) return;
    onRemoveFoods?.(lastAdded.ids);
    if (triggerNotification) triggerNotification(`↩️ ${lastAdded.label} günlükten kaldırıldı.`);
    setLastAdded(null);
  };

  const toggleAutoAdd = () => {
    setAutoAdd(prev => {
      localStorage.setItem(AUTO_ADD_KEY, String(!prev));
      return !prev;
    });
  };

  /** fromVoice: konuşma bittiğinde çağrıldıysa ve otomatik ekleme açıksa sonucu direkt günlüğe yazar. */
  const parseDescriptionText = async (textArg?: string, fromVoice = false) => {
    const input = (textArg ?? description).trim();
    if (!input) return;
    setParsing(true);
    setResults([]);
    setParserError('');
    setLastAdded(null);

    try {
      const data = await callAI('parse-food-text', { text: input });
      if (data.foods?.length) {
        const name: string = data.mealName || '';
        const estimated = (data.foods as ParsedFood[]).filter(f => f.source === 'ai').length;
        if (fromVoice && autoAdd && data.isAI) {
          addFoods(data.foods, name, true);
          if (triggerNotification) {
            if (estimated) triggerNotification(`ℹ️ ${estimated} kalem tabloda yok, yapay zekâ tahmini kullanıldı. Günlükten kontrol edebilirsin.`);
            else if (data.assumptions) triggerNotification(`ℹ️ ${data.assumptions}`);
          }
          return;
        }
        setResults(data.foods);
        setSelectedIds(data.foods.map((f: any) => f.id));
        setMealName(name);
        setAssumptions(data.assumptions || '');
        setCombineAsMeal(!!name);
        if (!data.isAI) {
          // Yapay zekâ yanıt vermedi: yalnızca USDA tablosunda bulunanlar hesaplandı, uydurma değer yok
          setParserError(data.offline
            ? (data.partial ? 'İnternet yok: tabloda bulunanlar telefondaki USDA tablosuyla hesaplandı; eksikleri elle ekle.' : 'İnternet yok: değerler telefondaki USDA tablosundan. Miktarları kontrol edip ekle, kayıt bağlantı gelince eşitlenir.')
            : data.partial
            ? 'Yapay zekâ şu an yanıt vermedi. Tabloda bulunanlar USDA değerleriyle hesaplandı; eksik kalanları elle ekle.'
            : 'Yapay zekâ şu an yanıt vermedi; değerler USDA tablosundan hesaplandı. Miktarları kontrol edip ekle.');
        } else if (triggerNotification) {
          triggerNotification(estimated
            ? `✅ Ayrıştırıldı — ${estimated} kalem tabloda yok, tahmini değer (sarı etiket)`
            : '✅ Ayrıştırıldı — değerler USDA tablosundan');
        }
      } else {
        setParserError(data.error || 'Ayrıştırma yapılamadı. Manuel değerleri ekleyebilirsiniz.');
      }
    } catch (err: any) {
      setParserError(err?.message || 'Bir bağlantı hatası oluştu. Lütfen tekrar deneyin.');
    } finally {
      setParsing(false);
    }
  };

  const addBarcode = (b: BarcodeFood) => {
    setShowBarcode(false);
    addQuick({ ...b, source: 'label', count: 0, last: 0 });
  };

  const addQuick = (f: QuickFood) => {
    if (!onAddParsedFoods) return;
    const food: ParsedFood = {
      id: `quick-${Date.now()}`, name: f.name, calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat,
      source: f.source, grams: f.grams, micros: cleanMicros(f.micros), time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
    };
    onAddParsedFoods([food]);
    rememberFoods([{ name: f.name, calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat, source: f.source, grams: f.grams, micros: cleanMicros(f.micros) }]);
    setLastAdded({ ids: [food.id], label: f.name, calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat });
    triggerNotification?.(`🍳 ${f.name} günlüğe eklendi (${f.calories} kcal)`);
  };

  /** Gramı değiştirilen satırın değerleri orantılı yeniden hesaplanır (tablo değerleri gram başına doğrusal) */
  const changeGrams = (id: string, grams: number) => {
    if (!Number.isFinite(grams) || grams <= 0 || grams > 5000) return;
    setResults(prev => prev.map(f => {
      if (f.id !== id || !f.grams) return f;
      const k = grams / f.grams;
      return {
        ...f, grams: Math.round(grams),
        calories: Math.round(f.calories * k), protein: Math.round(f.protein * k),
        carbs: Math.round(f.carbs * k), fat: Math.round(f.fat * k),
        micros: scaleMicros(f.micros, 100 * k),
        // Eski miktar ("2 adet", "150 g") addan çıkar, yeni gram yazılır
        name: `${f.name.replace(/\s*\(≈\d+ g\)/, '').replace(/^\s*(\d+(?:[.,]\d+)?|yarım|bir|iki|üç)\s*(adet|tane|g|gr|gram|ml|dilim|kase|porsiyon|tabak|su bardağı|çay bardağı|yemek kaşığı|tatlı kaşığı|çay kaşığı|avuç|ölçek)?\s+/iu, '')} (≈${Math.round(grams)} g)`,
      };
    }));
  };

  const toggleSelect = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(prev => prev.filter(item => item !== id));
    } else {
      setSelectedIds(prev => [...prev, id]);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === results.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(results.map(r => r.id));
    }
  };

  const addSelectedFoods = () => {
    addFoods(results.filter(r => selectedIds.includes(r.id)), mealName, combineAsMeal);
  };

  return (
    <div className="bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl flex flex-col min-h-[550px] justify-between">
      <div className="absolute right-0 top-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none" />

      {/* HEADER SECTION WITH NAVIGATION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/5 pb-4 mb-4 gap-3">
        <div className="flex items-center gap-2">
          <BrandMark className="w-6 h-6" />
          <div>
            <h3 className="font-extrabold text-white text-sm uppercase tracking-wider">Sesli Asistan</h3>
            <p className="text-[10px] text-gray-400">YemekGym sesli koç ve sesle öğün kaydı</p>
          </div>
        </div>

        {/* INNER TAB TOGGLE SWITCHER */}
        <div className="bg-[#0A0C10]/60 p-1 rounded-xl border border-white/5 flex gap-1 text-xs self-start shrink-0 font-bold select-none">
          <button
            onClick={() => { stopSpeaking(); setActiveSubTab('chat'); }}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
              activeSubTab === 'chat' 
                ? 'bg-emerald-500 text-black font-extrabold shadow' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" /> Sesli Koç
          </button>
          <button
            onClick={() => { stopSpeaking(); setActiveSubTab('parser'); }}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
              activeSubTab === 'parser' 
                ? 'bg-emerald-500 text-black font-extrabold shadow' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Clipboard className="w-3.5 h-3.5" /> Sesle Logla
          </button>
        </div>
      </div>

      {/* WORKSPACE 1: COACH CHAT */}
      {activeSubTab === 'chat' && (
        <div className="flex-1 flex flex-col justify-between space-y-4">
          
          {/* Active Speaking Indicator */}
          {isSpeaking && (
            <div className="self-end">
              <button 
                onClick={stopSpeaking}
                className="flex items-center gap-1 text-[9px] font-bold text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2.5 py-1 rounded-full animate-pulse cursor-pointer"
              >
                <VolumeX className="w-3 h-3" /> Koç Konuşuyor (Sesi Kapat)
              </button>
            </div>
          )}

          {/* Koç hafızası */}
          <div className="bg-[#0A0C10]/30 border border-white/5 rounded-2xl p-2.5">
            <button
              type="button"
              onClick={() => setShowMemory(v => !v)}
              aria-expanded={showMemory}
              className="w-full min-h-6 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-violet-300 cursor-pointer"
            >
              <span className="flex items-center gap-1.5"><Brain className="w-3.5 h-3.5" /> Koçun hatırladıkları ({memory.length})</span>
              <span className="text-gray-500 normal-case font-bold">{showMemory ? 'gizle' : 'göster'}</span>
            </button>
            {showMemory && (
              <div className="mt-2 space-y-1">
                {memory.length === 0 ? (
                  <p className="text-[10px] text-gray-500 leading-relaxed">
                    Henüz bir şey yok. Koça hedefini, sakatlıklarını, alerjilerini ya da sevmediğin yiyecekleri söyle; bunları hatırlayıp sonraki sohbetlerde ve programlarda dikkate alır.
                  </p>
                ) : memory.map((m, i) => (
                  <div key={m.createdAt + i} className="flex items-start justify-between gap-2 text-[11px] text-gray-200 bg-[#1A1E29] border border-white/5 rounded-lg px-2 py-1.5">
                    <span data-i18n-skip>{m.text}</span>
                    <button
                      type="button"
                      title="Unut"
                      onClick={() => removeMemory(i).then(setMemory)}
                      className="text-gray-500 hover:text-rose-400 shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 scrollbar-thin scrollbar-thumb-white/5 max-h-[290px] min-h-[250px] select-text">
            {messages.map((msg, i) => (
              <div key={i} className={`flex gap-2.5 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.sender === 'coach' && (
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4 text-emerald-400" />
                  </div>
                )}
                
                <div data-i18n-skip={msg.sender === 'user' ? '' : undefined} className={`p-3 rounded-2xl text-xs max-w-[80%] leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-emerald-500 text-black font-semibold rounded-tr-none shadow'
                    : 'bg-[#1A1E29] border border-white/5 text-gray-200 rounded-tl-none'
                }`}>
                  {msg.text}
                  {msg.sender === 'coach' && !msg.pending && i > 0 && onShowMove && (
                    <span className="flex flex-wrap gap-1.5 mt-2 empty:hidden">
                      {exercisesIn(msg.text).map((e) => <span key={e.name}><WatchMove name={e.name} onShow={onShowMove} withName /></span>)}
                    </span>
                  )}
                </div>

                {msg.sender === 'user' && (
                  <div className="w-7 h-7 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4 text-indigo-400" />
                  </div>
                )}
              </div>
            ))}
            {loadingCoach && (
              <div className="flex gap-2.5 justify-start">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0 animate-pulse">
                  <Bot className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="bg-[#1A1E29] border border-white/5 text-gray-400 p-3 rounded-2xl rounded-tl-none text-xs flex items-center gap-1 font-mono italic">
                  <span className="w-1 bg-emerald-400 h-2 rounded animate-bounce"></span>
                  <span className="w-1 bg-emerald-400 h-2 rounded animate-bounce [animation-delay:0.2s]"></span>
                  <span className="w-1 bg-emerald-400 h-2 rounded animate-bounce [animation-delay:0.4s]"></span>
                  <span className="ml-1 text-[10px]">Koç yanıt oluşturuyor...</span>
                </div>
              </div>
            )}
            <div ref={endOfChatRef} />
          </div>

          {/* Preset Buttons */}
          <div className="bg-[#0A0C10]/20 p-3 rounded-2xl border border-white/5 mt-2">
            <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest block mb-2 font-mono flex items-center gap-1"><HelpCircle className="w-3.5 h-3.5" /> Hızlı Sorular</span>
            <div className="flex flex-wrap gap-1.5 max-h-[80px] overflow-y-auto pr-1">
              {PRESET_QUESTIONS.map((pq, i) => (
                <button
                  key={i}
                  onClick={() => handleSendMessage(t(pq))}
                  disabled={loadingCoach || isListeningCoach}
                  className="text-[10px] text-gray-300 bg-[#1A1E29] hover:bg-emerald-500/10 hover:text-emerald-400 border border-white/5 hover:border-emerald-500/20 py-1.5 px-2 rounded-lg text-left transition-all cursor-pointer truncate max-w-full"
                >
                  {pq}
                </button>
              ))}
            </div>
          </div>

          {/* Chat Form: dinlerken yerini sesli kayıt hapı alır */}
          <div className="border-t border-white/5 pt-3 min-h-[62px] flex items-center">
          <AnimatePresence mode="wait" initial={false}>
          {coachVoice.state !== 'idle' ? (
            <motion.div key="voice" className="w-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <VoiceNote {...coachVoice.noteProps} light={light} sentLabel="Gönderildi" />
            </motion.div>
          ) : (
          <motion.div key="form" className="w-full" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
          <form 
            onSubmit={(e) => { e.preventDefault(); handleSendMessage(inputText); }}
            className="flex gap-2"
          >
            <button
              type="button"
              onClick={toggleListenCoach}
              className={`p-3 rounded-xl border transition-all flex items-center justify-center cursor-pointer shrink-0 ${
                isListeningCoach 
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-400 animate-pulse'
                  : 'bg-[#1A1E29] border-white/5 text-emerald-400 hover:border-emerald-500/20'
              }`}
              title="Sesli Konuş"
            >
              {isListeningCoach ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <input 
              type="text"
              placeholder="Diyet, antrenman ya da kalori hakkında sor..."
              aria-label="Koça sor"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={loadingCoach || isListeningCoach}
              className="flex-1 bg-[#0F1117] border border-white/10 rounded-xl px-4 text-xs text-white focus:outline-none focus:border-emerald-500"
            />

            <button
              type="submit"
              disabled={loadingCoach || isListeningCoach || !inputText.trim()}
              aria-label="Gönder"
              className="p-3 bg-emerald-500 hover:bg-emerald-400 text-black rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0 disabled:opacity-40 shadow-inner"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
          </motion.div>
          )}
          </AnimatePresence>
          </div>

        </div>
      )}

      {/* WORKSPACE 2: MEAL TEXT PARSER (SESLE LOGLA) */}
      {activeSubTab === 'parser' && (
        <div className="flex-1 flex flex-col justify-between space-y-4">
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* Input card */}
            <div className="space-y-2 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1.5 gap-2">
                  <label className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wide block font-mono">NE YEDİĞİNİZİ SÖYLEYİN VEYA YAZIN:</label>
                  <label className="flex items-center gap-1.5 text-[10px] text-gray-400 font-bold cursor-pointer select-none" title="Mikrofonla konuşma bitince kalorileri hesaplayıp günlüğe direkt ekler">
                    <input
                      type="checkbox"
                      checked={autoAdd}
                      onChange={toggleAutoAdd}
                      className="w-3.5 h-3.5 rounded text-emerald-500 bg-[#15181F] border-white/10 cursor-pointer focus:ring-0"
                    />
                    Sesle söyleyince otomatik ekle
                  </label>
                </div>
                <div className="relative">
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Örn: muzlu pankek yaptım; içinde 3 yumurta, 100 ml su, 2.5 ölçek cream of rice, 1 muz var. — ya da: sabah 2 haşlanmış yumurta ve 5 zeytin yedim."
                    className="w-full bg-[#0F1117] border border-white/10 rounded-2xl p-3.5 text-xs text-white placeholder-gray-550 focus:outline-none focus:border-emerald-500 min-h-[140px] font-medium leading-relaxed resize-none"
                  />
                  
                  <button
                    onClick={toggleListenParser}
                    className={`absolute right-3.5 bottom-3.5 w-10 h-10 rounded-full flex items-center justify-center transition-all shadow ${
                      isListeningParser 
                        ? 'bg-rose-500 text-white shadow-[0_0_16px_rgba(244,63,94,0.7)]' 
                        : 'bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-black hover:scale-105'
                    }`}
                    title="Sesle Konuşarak Yaz"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                </div>
                <AnimatePresence initial={false}>
                  {parserVoice.state !== 'idle' && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                      className="overflow-visible pt-2"
                    >
                      <VoiceNote {...parserVoice.noteProps} transcript="" light={light} sentLabel="Alındı" />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="grid grid-cols-[auto_1fr_1fr] gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setShowBarcode(true)}
                  aria-label="Barkodla ekle"
                  title="Paketli ürün: barkodla ekle"
                  className="py-2 px-3 border border-white/5 hover:border-emerald-500/30 bg-[#1A1E29]/20 text-gray-300 hover:text-emerald-300 rounded-xl flex items-center justify-center"
                >
                  <ScanBarcode className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDescription('')}
                  className="py-2 px-3 border border-white/5 hover:border-white/10 bg-[#1A1E29]/20 text-gray-400 hover:text-white rounded-xl text-xs font-bold font-mono uppercase"
                >
                  TEMİZLE
                </button>

                <button
                  type="button"
                  onClick={() => parseDescriptionText()}
                  disabled={parsing || !description.trim()}
                  className="py-2 px-3 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs rounded-xl shadow transition-all flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  {parsing ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Ayrışıyor...
                    </>
                  ) : (
                    <>
                      <Calculator className="w-3.5 h-3.5" />
                      Kalori Bul
                    </>
                  )}
                </button>
              </div>

              {showBarcode && <BarcodeAdd onAdd={addBarcode} onClose={() => setShowBarcode(false)} />}

              {lastAdded && (
                <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-300 text-[11px] flex items-center justify-between gap-2 mt-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      <b>{lastAdded.label}</b> eklendi: {lastAdded.calories} kcal • P {lastAdded.protein}g • K {lastAdded.carbs}g • Y {lastAdded.fat}g
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={undoLastAdded}
                    className="shrink-0 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white text-[10px] font-bold"
                  >
                    Geri al
                  </button>
                </div>
              )}

              {parserError && (
                <div className="p-2.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-[10px] flex items-center gap-1.5 animate-pulse mt-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{parserError}</span>
                </div>
              )}
            </div>

            {/* Response table card */}
            <div className="bg-[#0E1116] p-4 rounded-2xl border border-white/5 space-y-3 flex flex-col justify-between max-h-[235px] overflow-y-auto">
              {results.length > 0 ? (
                <>
                  <div className="flex justify-between items-center border-b border-white/5 pb-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        aria-label="Tümünü seç" checked={selectedIds.length === results.length}
                        onChange={toggleSelectAll}
                        className="w-3.5 h-3.5 rounded text-emerald-500 bg-[#15181F] border-white/10 cursor-pointer focus:ring-0"
                      />
                      <span className="text-[10px] font-black text-gray-300 uppercase font-mono">{mealName || 'Ayrıştırılan Öğünler'}</span>
                    </div>

                    <button
                      onClick={addSelectedFoods}
                      disabled={selectedIds.length === 0}
                      className="px-2.5 py-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black text-[10px] font-black rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-black font-extrabold" />
                      Ekle ({selectedIds.length})
                    </button>
                  </div>

                  {(() => {
                    const t = sumMacros(results.filter(r => selectedIds.includes(r.id)));
                    return (
                      <div className="space-y-1">
                        <p className="text-[10px] text-gray-300 font-mono">
                          Toplam: <b className="text-emerald-400">{t.calories} kcal</b> • P {t.protein}g • K {t.carbs}g • Y {t.fat}g
                        </p>
                        {mealName && (
                          <label className="flex items-center gap-1.5 text-[10px] text-gray-400 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={combineAsMeal}
                              onChange={() => setCombineAsMeal(v => !v)}
                              className="w-3 h-3 rounded text-emerald-500 bg-[#15181F] border-white/10 cursor-pointer focus:ring-0"
                            />
                            "{mealName}" olarak tek öğün kaydet
                          </label>
                        )}
                        {assumptions && <p className="text-[9px] text-amber-300/80 leading-snug">ℹ️ {assumptions}</p>}
                        <p className="text-[9px] text-gray-500 leading-snug">
                          Değerler <b className="text-emerald-400/90">USDA FoodData Central</b> tablosundan hesaplanır.
                          {results.some(r => r.source === 'ai') && <> <b className="text-amber-300/90">Tahmini</b> etiketliler tabloda olmadığı için yapay zekâ tahminidir; kontrol et.</>}
                        </p>
                      </div>
                    );
                  })()}

                  <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-0.5 scrollbar-thin scrollbar-thumb-white/5">
                    {results.map((food) => {
                      const isChecked = selectedIds.includes(food.id);
                      return (
                        <div
                          key={food.id}
                          onClick={() => toggleSelect(food.id)}
                          className={`flex justify-between items-center p-2 rounded-lg border cursor-pointer transition-all ${
                            isChecked 
                              ? 'bg-emerald-500/5 border-emerald-500/15' 
                              : 'bg-[#15181F] border-white/5 hover:border-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              aria-label={food.name} checked={isChecked}
                              onChange={() => {}} // Bubbled up to click
                              className="w-3.5 h-3.5 rounded text-emerald-500 bg-[#0F1117] border-white/10 cursor-pointer focus:ring-0"
                            />
                            <div>
                              <p className="text-[11px] font-bold text-white leading-tight">{food.name}</p>
                              <span className="flex items-center gap-1.5 mt-0.5">
                                {food.source && SOURCE_BADGE[food.source] && (
                                  <span
                                    title={food.ref || ''}
                                    className={`text-[8px] font-bold uppercase tracking-wide px-1.5 py-[1px] rounded-full border ${SOURCE_BADGE[food.source].cls}`}
                                  >
                                    {SOURCE_BADGE[food.source].label}
                                  </span>
                                )}
                                {food.grams ? (
                                  <label onClick={e => e.stopPropagation()} className="flex items-center gap-0.5 text-[9px] text-gray-400 font-mono" title="Gramı düzelt">
                                    ≈<input
                                      type="number"
                                      inputMode="numeric"
                                      aria-label={`${food.name} gram`}
                                      defaultValue={food.grams}
                                      key={`${food.id}-${food.grams}`}
                                      onBlur={e => changeGrams(food.id, Number(e.target.value))}
                                      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                                      className="w-11 px-1 py-0 rounded border border-white/10 bg-black/20 text-[10px] text-white text-right focus:outline-none focus:border-emerald-400/60"
                                    />g
                                  </label>
                                ) : null}
                                <span className="text-[9px] text-gray-500 font-mono">{food.time}</span>
                              </span>
                            </div>
                          </div>

                          <div className="text-right">
                            <span className="text-[11px] font-extrabold text-emerald-400 block">{food.calories} kCal</span>
                            <span className="text-[8px] text-gray-500 font-mono font-bold leading-none block">
                              P: {food.protein}g • K: {food.carbs}g • Y: {food.fat}g
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                <QuickFoods onAdd={addQuick} />
                <div className="text-center py-10 flex flex-col items-center justify-center border border-dashed border-white/5 bg-[#0F1117]/80 rounded-2xl h-full select-none">
                  <Mic className="w-8 h-8 text-gray-600 mb-2 animate-pulse" />
                  <p className="text-xs font-bold text-gray-400">Öğün Ayrıştırma Tablosu</p>
                  <p className="text-[9px] text-gray-500 mt-0.5 max-w-[190px] leading-relaxed mx-auto">Sesinizi kaydederek öğününüzün makro analizini buraya çıkartabilir, sağlıklı hedefinize hemen ekleyebilirsiniz.</p>
                </div>
                </>
              )}
            </div>

          </div>

        </div>
      )}

    </div>
  );
}
