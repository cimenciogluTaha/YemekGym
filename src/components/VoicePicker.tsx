// Koç sesi ayarları: cihazdaki Türkçe seslerden seçim, konuşma hızı, önizleme, sesli yanıtı aç/kapat.
import { useEffect, useState } from 'react';
import { Volume2, Download, ChevronDown } from 'lucide-react';
import { listVoices, getVoicePref, setVoicePref, getRate, setRate, speak, openVoiceInstall, ttsSupported, type TrVoice } from '../utils/tts';

const AUTO_KEY = 'yemekgym_tts_auto';
export const autoSpeakEnabled = () => localStorage.getItem(AUTO_KEY) !== 'false';

const SAMPLE = 'Merhaba! Bugün harika gidiyorsun. Proteinini tamamla, akşam da bacak antrenmanını unutma.';
const RATES: [number, string][] = [[0.85, 'Yavaş'], [1, 'Normal'], [1.15, 'Hızlı']];

export default function VoicePicker() {
  const [open, setOpen] = useState(false);
  const [voices, setVoices] = useState<TrVoice[] | null>(null);
  const [voice, setVoice] = useState(getVoicePref);
  const [rate, setRateState] = useState(getRate);
  const [auto, setAuto] = useState(autoSpeakEnabled);

  useEffect(() => { if (open && !voices) listVoices().then(setVoices); }, [open, voices]);
  if (!ttsSupported()) return null;

  const current = voice || voices?.[0]?.id || '';

  return (
    <div className="bg-[#0A0C10]/30 border border-white/5 rounded-2xl p-2.5">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="w-full min-h-6 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-sky-300">
        <span className="flex items-center gap-1.5"><Volume2 className="w-3.5 h-3.5" aria-hidden /> Koç sesi</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="mt-2 space-y-2.5">
          <label className="flex items-center justify-between gap-2 text-xs text-gray-300">
            Yanıtları sesli oku
            <input type="checkbox" checked={auto} className="w-5 h-5 accent-emerald-500"
              onChange={(e) => { setAuto(e.target.checked); localStorage.setItem(AUTO_KEY, String(e.target.checked)); }} />
          </label>

          {voices === null ? (
            <p className="text-[11px] text-gray-400">Sesler yükleniyor…</p>
          ) : voices.length === 0 ? (
            <div className="space-y-1.5">
              <p className="text-[11px] text-gray-400">Bu cihazda Türkçe ses bulunamadı.</p>
              <button type="button" onClick={openVoiceInstall} className="flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-white/5 text-gray-200 text-xs font-bold">
                <Download className="w-3.5 h-3.5" aria-hidden /> Türkçe ses paketini indir
              </button>
            </div>
          ) : (
            <div role="radiogroup" aria-label="Ses" className="flex flex-wrap gap-1.5">
              {voices.map((v) => (
                <button key={v.id} type="button" role="radio" aria-checked={current === v.id}
                  onClick={() => { setVoice(v.id); setVoicePref(v.id); speak(SAMPLE); }}
                  className={`px-2.5 min-h-[34px] rounded-lg text-[11px] font-bold border ${current === v.id ? 'bg-emerald-500 text-black border-emerald-500' : 'bg-white/[0.03] text-gray-300 border-white/10'}`}>
                  {v.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5 text-[11px] text-gray-400" role="group" aria-label="Konuşma hızı">
            Hız:
            {RATES.map(([r, l]) => (
              <button key={r} type="button" aria-pressed={rate === r} onClick={() => { setRateState(r); setRate(r); speak(SAMPLE); }}
                className={`px-2.5 min-h-[32px] rounded-lg font-bold ${rate === r ? 'bg-sky-500 text-black' : 'bg-white/5 text-gray-300'}`}>{l}</button>
            ))}
            <button type="button" onClick={() => speak(SAMPLE)} className="ml-auto px-3 min-h-[32px] rounded-lg bg-white/5 text-gray-200 font-bold">Dinle</button>
          </div>
          <p className="text-[10px] text-gray-500">Ses seçince örnek okunur. İnternet varken sesin daha doğal sürümü kullanılır; internetsizken aynı sesin telefondaki sürümüne geçilir.</p>
        </div>
      )}
    </div>
  );
}
