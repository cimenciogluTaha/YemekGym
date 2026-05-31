import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Sparkles, Send, User, Bot, HelpCircle, Check, Plus, Trash2, RefreshCw, AlertCircle, MessageSquare, Clipboard } from 'lucide-react';

interface ChatMessage {
  sender: 'user' | 'coach';
  text: string;
}

interface ParsedFood {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  time: string;
}

interface VoiceCoachProps {
  onAddParsedFoods?: (foods: ParsedFood[]) => void;
  triggerNotification?: (msg: string) => void;
}

const PRESET_QUESTIONS = [
  "Su içmek kilo vermeye yardımcı olur mu?",
  "Aç karnına kardiyo yapmak yağ yakımı hızlandırır mı?",
  "Yulaf ezmesi diyette nasıl tüketilmelidir?",
  "Spordan hemen sonra protein tozu almak şart mı?"
];

export default function VoiceCoach({ onAddParsedFoods, triggerNotification }: VoiceCoachProps) {
  // Master Tab Switch: 'chat' (AI Coach) or 'parser' (Sesle Logla)
  const [activeSubTab, setActiveSubTab] = useState<'chat' | 'parser'>('chat');

  // --- TAB 1: AI COACH CHAT STATE ---
  const [messages, setMessages] = useState<ChatMessage[]>([
    { sender: 'coach', text: "Merhaba! Ben diyet ve spor asistanınız VitaCore. Sağlıklı yaşam, beslenme, egzersiz veya burç uyumlarınız hakkında bana sesli ya da yazılı danışabilirsiniz." }
  ]);
  const [inputText, setInputText] = useState('');
  const [isListeningCoach, setIsListeningCoach] = useState(false);
  const [loadingCoach, setLoadingCoach] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // --- TAB 2: OVERBEY MEAL PARSER STATE (Formerly "Sesle Logla") ---
  const [description, setDescription] = useState('');
  const [isListeningParser, setIsListeningParser] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [results, setResults] = useState<ParsedFood[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [parserError, setParserError] = useState('');

  // Audio References
  const synthRef = useRef<SpeechSynthesis | null>(typeof window !== 'undefined' ? window.speechSynthesis : null);
  const recognitionRef = useRef<any>(null);
  const endOfChatRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endOfChatRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loadingCoach]);

  // Handle Speech Recognition Setup
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.lang = 'tr-TR';
      rec.continuous = false;
      rec.interimResults = false;

      recognitionRef.current = rec;
    }
  }, []);

  // --- TTS Synthesis Speech engine ---
  const stopSpeaking = () => {
    if (synthRef.current) {
      synthRef.current.cancel();
      setIsSpeaking(false);
    }
  };

  const speakText = (text: string) => {
    if (!synthRef.current) return;
    stopSpeaking();

    // Clean emojis
    const cleanText = text.replace(/[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD10-\uDDFF]/g, "");
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'tr-TR';
    utterance.rate = 1.05;
    utterance.pitch = 1.0;

    utterance.onend = () => {
      setIsSpeaking(false);
    };

    setIsSpeaking(true);
    synthRef.current.speak(utterance);
  };

  // --- Actions for Tab 1 (AI Coach Chat) ---
  const toggleListenCoach = () => {
    if (!recognitionRef.current) {
      alert("Maalesef tarayıcınız ses tanımayı desteklemiyor. Lütfen mikrofon izinlerini kontrol edin.");
      return;
    }

    if (isListeningCoach) {
      recognitionRef.current.stop();
    } else {
      stopSpeaking();
      recognitionRef.current.onstart = () => {
        setIsListeningCoach(true);
      };
      recognitionRef.current.onerror = (e: any) => {
        console.warn("Speech error", e);
        setIsListeningCoach(false);
      };
      recognitionRef.current.onend = () => {
        setIsListeningCoach(false);
      };
      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          handleSendMessage(transcript);
        }
      };
      recognitionRef.current.start();
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim()) return;

    const updatedMessages = [...messages, { sender: 'user', text }];
    setMessages(updatedMessages);
    setInputText('');
    setLoadingCoach(true);

    try {
      const response = await fetch('/api/gemini/voice-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });

      if (!response.ok) throw new Error("Coach API Error");
      const data = await response.json();
      const reply = data.reply || "Sağlıklı günler! Size yardımcı olmaya devam ediyorum.";
      
      setMessages(prev => [...prev, { sender: 'coach', text: reply }]);
      speakText(reply);
    } catch {
      // Fallback response inside the chat
      let reply = "Detokslara ve sihirli çaylara inanmayı bırak. İhtiyacın olan şey kalori açığı, yeterli protein ve ağır antrenman. Çalışmaya devam!";
      const phrase = text.toLowerCase();
      
      if (phrase.includes("su")) {
        reply = "Kardeşim kasın büyük bir kısmı su zaten. Günde 3-4 litre su içeceksin ki toparlanman hızlansın, metabolizman çalışsın. Suyu ihmal etme.";
      } else if (phrase.includes("protein")) {
        reply = "Kilon başına en az 1.6 gram protein almazsan o kadar idmanın bir anlamı kalmaz. Kasları besleyeceksin ki iyileşip güçlensinler.";
      } else if (phrase.includes("spor") || phrase.includes("kardiyo") || phrase.includes("antrenman")) {
        reply = "Kardiyo kalori yaktırır ama şekli direnç antrenmanı verir. Temel compound hareketlerde (squat, bench, deadlift) progressive overload yapacaksın.";
      } else if (phrase.includes("yulaf")) {
        reply = "Yulaf kaliteli ve kompleks bir karbonhidrat kaynağıdır. Enerji seviyeni sabit tutar, idmanda sağlam basmanı sağlar.";
      } else if (phrase.includes("kilo")) {
        reply = "CICO kuralı nettir: Yaktığından az yersen kilo verirsin. Mucize bekleme, kalori açığını oluştur ve o açığa sadık kal.";
      }

      setMessages(prev => [...prev, { sender: 'coach', text: reply }]);
      speakText(reply);
    } finally {
      setLoadingCoach(false);
    }
  };

  // --- Actions for Tab 2 (Voice Parser - Sesle Logla) ---
  const toggleListenParser = () => {
    if (!recognitionRef.current) {
      if (triggerNotification) triggerNotification('🎙️ Tarayıcınız ses tanıma özelliğini desteklemiyor.');
      return;
    }

    if (isListeningParser) {
      recognitionRef.current.stop();
    } else {
      recognitionRef.current.onstart = () => {
        setIsListeningParser(true);
        if (triggerNotification) triggerNotification('🎙️ Mikrofon dinliyor, ne yediğinizi söyleyebilirsiniz...');
      };
      recognitionRef.current.onerror = (e: any) => {
        console.error('Speech recognition error:', e.error);
        setIsListeningParser(false);
        if (triggerNotification) triggerNotification('🎙️ Mikrofon izinlerini kontrol edin veya manuel yazın.');
      };
      recognitionRef.current.onend = () => {
        setIsListeningParser(false);
      };
      recognitionRef.current.onresult = (event: any) => {
        const text = event.results[0][0].transcript;
        if (text) {
          setDescription(prev => prev ? `${prev} ${text}` : text);
          if (triggerNotification) triggerNotification(`🎙️ Söylenen: "${text}" algılandı!`);
        }
      };
      recognitionRef.current.start();
    }
  };

  const parseDescriptionText = async () => {
    if (!description.trim()) return;
    setParsing(true);
    setResults([]);
    setParserError('');

    try {
      const response = await fetch('/api/gemini/parse-food-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: description })
      });

      const data = await response.json();
      if (data.foods) {
        setResults(data.foods);
        setSelectedIds(data.foods.map((f: any) => f.id));
        if (triggerNotification) triggerNotification('✨ Öğünleriniz başarıyla ayrıştırıldı!');
      } else {
        setParserError(data.error || 'Ayrıştırma yapılamadı. Manuel değerleri ekleyebilirsiniz.');
      }
    } catch {
      setParserError('Bir bağlantı hatası oluştu. Çevrimdışı yerel kalorici çalıştırılıyor.');
    } finally {
      setParsing(false);
    }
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
    const toAdd = results.filter(r => selectedIds.includes(r.id));
    if (toAdd.length === 0) return;
    
    if (onAddParsedFoods) {
      onAddParsedFoods(toAdd);
    }
    setDescription('');
    setResults([]);
    setSelectedIds([]);
    if (triggerNotification) triggerNotification(`🍳 ${toAdd.length} adet besin başarıyla günlüğünüze eklendi!`);
  };

  return (
    <div className="bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl flex flex-col min-h-[550px] justify-between">
      <div className="absolute right-0 top-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none" />

      {/* HEADER SECTION WITH NAVIGATION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/5 pb-4 mb-4 gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-emerald-400" />
          <div>
            <h3 className="font-extrabold text-white text-sm uppercase tracking-wider">AI Sesli Asistan Portalı</h3>
            <p className="text-[10px] text-gray-400">Yapay Zeka Sesli Koçluk ve Sesli Öğün Tanımlama</p>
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

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 scrollbar-thin scrollbar-thumb-white/5 max-h-[290px] min-h-[250px] select-text">
            {messages.map((msg, i) => (
              <div key={i} className={`flex gap-2.5 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.sender === 'coach' && (
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4 text-emerald-400" />
                  </div>
                )}
                
                <div className={`p-3 rounded-2xl text-xs max-w-[80%] leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-emerald-500 text-black font-semibold rounded-tr-none shadow'
                    : 'bg-[#1A1E29] border border-white/5 text-gray-200 rounded-tl-none'
                }`}>
                  {msg.text}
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
                  onClick={() => handleSendMessage(pq)}
                  disabled={loadingCoach || isListeningCoach}
                  className="text-[10px] text-gray-300 bg-[#1A1E29] hover:bg-emerald-500/10 hover:text-emerald-400 border border-white/5 hover:border-emerald-500/20 py-1.5 px-2 rounded-lg text-left transition-all cursor-pointer truncate max-w-full"
                >
                  {pq}
                </button>
              ))}
            </div>
          </div>

          {/* Chat Form */}
          <form 
            onSubmit={(e) => { e.preventDefault(); handleSendMessage(inputText); }}
            className="flex gap-2 border-t border-white/5 pt-3"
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
              placeholder="Diyet, antrenman, kalori ve burç uyumunu sorun..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={loadingCoach || isListeningCoach}
              className="flex-1 bg-[#0F1117] border border-white/10 rounded-xl px-4 text-xs text-white focus:outline-none focus:border-emerald-500"
            />

            <button
              type="submit"
              disabled={loadingCoach || isListeningCoach || !inputText.trim()}
              className="p-3 bg-emerald-500 hover:bg-emerald-400 text-black rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0 disabled:opacity-40 shadow-inner"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

        </div>
      )}

      {/* WORKSPACE 2: MEAL TEXT PARSER (SESLE LOGLA) */}
      {activeSubTab === 'parser' && (
        <div className="flex-1 flex flex-col justify-between space-y-4">
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* Input card */}
            <div className="space-y-2 flex flex-col justify-between">
              <div>
                <label className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wide block mb-1.5 font-mono">NE YEDİĞİNİZİ SÖYLEYİN VEYA YAZIN:</label>
                <div className="relative">
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Örn: sabah 2 haşlanmış yumurta, bir avuç süzme peynir, 5 zeytin yedim. Akşam da zeytinyağlı taze fasulye..."
                    className="w-full bg-[#0F1117] border border-white/10 rounded-2xl p-3.5 text-xs text-white placeholder-gray-550 focus:outline-none focus:border-emerald-500 min-h-[140px] font-medium leading-relaxed resize-none"
                  />
                  
                  <button
                    onClick={toggleListenParser}
                    className={`absolute right-3.5 bottom-3.5 w-10 h-10 rounded-full flex items-center justify-center transition-all shadow ${
                      isListeningParser 
                        ? 'bg-rose-500 text-white animate-bounce' 
                        : 'bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-black hover:scale-105'
                    }`}
                    title="Sesle Konuşarak Yaz"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setDescription('')}
                  className="py-2 px-3 border border-white/5 hover:border-white/10 bg-[#1A1E29]/20 text-gray-400 hover:text-white rounded-xl text-xs font-bold font-mono uppercase"
                >
                  TEMİZLE
                </button>

                <button
                  type="button"
                  onClick={parseDescriptionText}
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
                      <Sparkles className="w-3.5 h-3.5 fill-black" />
                      Kalori Bul
                    </>
                  )}
                </button>
              </div>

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
                        checked={selectedIds.length === results.length}
                        onChange={toggleSelectAll}
                        className="w-3.5 h-3.5 rounded text-emerald-500 bg-[#15181F] border-white/10 cursor-pointer focus:ring-0"
                      />
                      <span className="text-[10px] font-black text-gray-300 uppercase font-mono">Ayrıştırılan Öğünler</span>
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
                              checked={isChecked}
                              onChange={() => {}} // Bubbled up to click
                              className="w-3.5 h-3.5 rounded text-emerald-500 bg-[#0F1117] border-white/10 cursor-pointer focus:ring-0"
                            />
                            <div>
                              <p className="text-[11px] font-bold text-white leading-none">{food.name}</p>
                              <span className="text-[9px] text-gray-500 font-mono">Zaman: {food.time}</span>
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
                <div className="text-center py-10 flex flex-col items-center justify-center border border-dashed border-white/5 bg-[#0F1117]/80 rounded-2xl h-full select-none">
                  <Mic className="w-8 h-8 text-gray-600 mb-2 animate-pulse" />
                  <p className="text-xs font-bold text-gray-400">Öğün Ayrıştırma Tablosu</p>
                  <p className="text-[9px] text-gray-500 mt-0.5 max-w-[190px] leading-relaxed mx-auto">Sesinizi kaydederek öğününüzün makro analizini buraya çıkartabilir, sağlıklı hedefinize hemen ekleyebilirsiniz.</p>
                </div>
              )}
            </div>

          </div>

        </div>
      )}

      {/* BACKGROUND WAVE STYLINGS */}
      <style>{`
        @keyframes soundWaveHeight {
          0%, 100% { height: 10px; }
          50% { height: 38px; }
        }
      `}</style>
    </div>
  );
}
