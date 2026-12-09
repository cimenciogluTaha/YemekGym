// Sesli okuma (koç, tarif vb.): Android uygulamasında telefonun kendi ses motoru (eklenti; WebView'de
// speechSynthesis yok), web'de tarayıcınınki. Ses sabittir (aşağıda PREFERRED); kullanıcıya seçtirilmez.
// Ücretsiz; internet varken sesin daha doğal sürümü, yokken telefondaki sürümü kullanılır.
import { Capacitor } from '@capacitor/core';
import { TextToSpeech, QueueStrategy } from '@capacitor-community/text-to-speech';
import { LANG, SPEECH_LANG, t } from '../i18n';

/** Uygulamanın sesi: Google Türkçe "tmc" konuşmacısı (denemelerde en doğal bulunan). Yoksa en iyi Türkçe ses. */
const PREFERRED = LANG === 'tr' ? 'tmc' : '';

export interface TrVoice {
  /** Benzersiz ses kimliği (tercih olarak saklanır) */
  id: string;
  /** Kullanıcıya gösterilen ad */
  label: string;
  /** İnternet gerektirir (genelde daha doğal) */
  online: boolean;
  /** Eklentideki sıra numarası (yalnız Android) */
  index?: number;
  /** Aynı konuşmacının internetsiz sürümü (yalnız Android) */
  offlineIndex?: number;
  web?: SpeechSynthesisVoice;
}

const native = () => Capacitor.isNativePlatform();
/** Uygulama diliyle konuşan ses mi */
const isTr = (lang = '') => new RegExp(`^${LANG}([-_]|$)`, 'i').test(lang);

/** Kaliteye göre puan: doğal/ağ sesleri önce */
function score(name: string, online: boolean): number {
  let s = 0;
  if (/natural|neural|wavenet|premium|enhanced/i.test(name)) s += 4;
  if (online || /network|online/i.test(name)) s += 2;
  if (/google/i.test(name)) s += 1;
  if (/compact|espeak/i.test(name)) s -= 4;
  return s;
}

let cache: Promise<TrVoice[]> | null = null;

/** Cihazdaki Türkçe sesler, en kaliteliden başlayarak */
export function listVoices(): Promise<TrVoice[]> {
  return (cache ??= (async () => {
    let out: (TrVoice & { q: number })[] = [];
    if (native()) {
      try {
        const { voices } = await TextToSpeech.getSupportedVoices();
        // Google sesleri her konuşmacı için iki sürüm verir: tr-tr-x-ama-network (doğal, internet) ve -local.
        // Konuşmacı başına tek seçenek: internet varken ağ sürümü, yokken yerel sürüm.
        const bySpeaker = new Map<string, { net?: number; loc?: number; uri: string }>();
        voices.forEach((v, index) => {
          if (!isTr(v.lang)) return;
          const m = v.voiceURI.match(/^\w{2}-\w{2}-x-(\w+)-(network|local)$/i);
          const key = m ? m[1] : v.voiceURI;
          const e = bySpeaker.get(key) ?? { uri: v.voiceURI };
          if (!v.localService || m?.[2] === 'network') e.net = index; else e.loc = index;
          bySpeaker.set(key, e);
        });
        // Genel "tr-TR-language" girdisi, gerçek konuşmacılar varsa gereksiz
        if (bySpeaker.size > 1) [...bySpeaker.keys()].filter((k) => /-language$/.test(k)).forEach((k) => bySpeaker.delete(k));
        out = [...bySpeaker.entries()].map(([key, e]) => ({
          id: key, label: '', online: e.net != null, index: e.net ?? e.loc, offlineIndex: e.loc,
          q: score(e.uri, e.net != null),
        }));
      } catch { /* motor yok */ }
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const synth = window.speechSynthesis;
      let vs = synth.getVoices();
      if (!vs.length) {
        await new Promise<void>((r) => { synth.addEventListener('voiceschanged', () => r(), { once: true }); setTimeout(r, 1500); });
        vs = synth.getVoices();
      }
      out = vs.filter((v) => isTr(v.lang)).map((v) => ({ id: v.voiceURI || v.name, label: v.name, online: !v.localService, web: v, q: score(v.name, !v.localService) }));
    }
    out.sort((a, b) => b.q - a.q);
    // Android ses adları teknik (tr-tr-x-xxx-network): sade adlar ver
    return out.map((v, i) => ({ ...v, label: v.label || `${t('Ses')} ${i + 1}` }));
  })());
}


/** Tercih edilen ses; yoksa ya da artık cihazda yoksa en kalitelisi. Çevrimdışıyken yerel ses seçilir. */
async function pickVoice(): Promise<TrVoice | null> {
  const vs = await listVoices();
  if (!vs.length) return null;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const pref = vs.find((v) => v.id === PREFERRED) ?? vs[0];
  // Çevrimdışı: aynı konuşmacının yerel sürümü; o da yoksa herhangi bir yerel ses
  if (offline && pref.online) {
    if (pref.offlineIndex != null) return { ...pref, index: pref.offlineIndex, online: false };
    return vs.find((v) => !v.online) ?? pref;
  }
  return pref;
}

/** Emoji, markdown ve sembolleri temizler; okunacak düz metin */
export function cleanForSpeech(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}|️|‍/gu, '')
    .replace(/[*_#`>~|]+/g, ' ')
    .replace(/\bkcal\b/gi, LANG === 'tr' ? 'kalori' : 'calories')
    .replace(/(\d)\s*g\b/g, LANG === 'tr' ? '$1 gram' : '$1 grams')
    .replace(/(\d)\s*kg\b/g, LANG === 'tr' ? '$1 kilo' : '$1 kilos')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Uzun metni motorun sınırına takılmayacak, cümle sonlarından bölünmüş parçalara ayırır */
export function chunkText(text: string, max = 400): string[] {
  const sentences = text.match(/[^.!?…:;\n]+[.!?…:;]*/g) ?? [text];
  const out: string[] = [];
  let cur = '';
  for (const s of sentences.map((x) => x.trim()).filter(Boolean)) {
    if ((cur + ' ' + s).trim().length > max && cur) { out.push(cur); cur = s; }
    else cur = (cur + ' ' + s).trim();
    while (cur.length > max) { out.push(cur.slice(0, max)); cur = cur.slice(max); }
  }
  if (cur) out.push(cur);
  return out;
}

let session = 0;

/** Metni seslendirir. Önceki okuma kesilir. Okuma bitince (ya da durdurulunca) çözülür. */
export async function speak(text: string, opts: { rate?: number; pitch?: number } = {}): Promise<void> {
  const my = ++session;
  await stopSpeaking(false);
  const parts = chunkText(cleanForSpeech(t(text)));
  if (!parts.length) return;
  const voice = await pickVoice();
  const rate = opts.rate ?? 1;
  const pitch = opts.pitch ?? 1;
  for (const part of parts) {
    if (my !== session) return;
    if (native()) {
      await TextToSpeech.speak({ text: part, lang: SPEECH_LANG, rate, pitch, voice: voice?.index, queueStrategy: QueueStrategy.Flush }).catch(() => {});
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      await new Promise<void>((resolve) => {
        const u = new SpeechSynthesisUtterance(part);
        u.lang = SPEECH_LANG;
        if (voice?.web) u.voice = voice.web;
        u.rate = rate; u.pitch = pitch;
        u.onend = () => resolve(); u.onerror = () => resolve();
        window.speechSynthesis.speak(u);
      });
    } else return;
  }
}

export async function stopSpeaking(bump = true): Promise<void> {
  if (bump) session++;
  if (native()) await TextToSpeech.stop().catch(() => {});
  else if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

/** Seslendirme bu cihazda kullanılabilir mi */
export const ttsSupported = () => native() || (typeof window !== 'undefined' && 'speechSynthesis' in window);
