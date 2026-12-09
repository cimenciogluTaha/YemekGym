// Ortak ses tanıma: Android ve iOS uygulamasında yerel tanıyıcı, web'de tarayıcının SpeechRecognition'ı.
// Android WebView tarayıcı ses tanımasını desteklemediği için uygulamada eklenti şart.
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition as NativeSpeech } from '@capacitor-community/speech-recognition';
import { SPEECH_LANG } from '../i18n';

export interface SpeechHandlers {
  /** Mikrofon açıldı */
  onStart?: () => void;
  /** Ara metin (şu ana kadar duyulan tamamı) */
  onPartial?: (text: string) => void;
  /** Ses algılandı: dalga animasyonunu canlandırmak için */
  onActivity?: () => void;
  /** Oturum bitti; duyulan metin (boş olabilir) */
  onEnd: (text: string) => void;
  onError?: (message: string) => void;
}

export interface SpeechSession { stop: () => void }

const isNative = () => Capacitor.isNativePlatform();
const isIOS = () => Capacitor.getPlatform() === 'ios';

export function speechSupported(): boolean {
  if (isNative()) return true;
  return !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
}

const join = (a: string, b: string) => (a && b ? `${a} ${b}` : a || b).trim();

/**
 * Dinlemeyi başlatır. continuous: kullanıcı durdurana kadar sessizlikte kesilmeden dinle
 * (uzun yemek listeleri için). Değilse ilk cümleden sonra kendiliğinden biter.
 */
export async function startSpeech(opts: { continuous?: boolean }, h: SpeechHandlers): Promise<SpeechSession | null> {
  return isNative() ? startNative(!!opts.continuous, h) : startWeb(!!opts.continuous, h);
}

// ─── Android / iOS ─────────────────────────────────────────────────────
async function startNative(continuous: boolean, h: SpeechHandlers): Promise<SpeechSession | null> {
  try {
    const perm = await NativeSpeech.checkPermissions();
    if (perm.speechRecognition !== 'granted') {
      const r = await NativeSpeech.requestPermissions();
      if (r.speechRecognition !== 'granted') {
        h.onError?.(isIOS()
          ? 'Mikrofon ya da konuşma tanıma izni verilmedi. Ayarlar > YemekGym bölümünden açabilirsin.'
          : 'Mikrofon izni verilmedi. Ayarlar > Uygulamalar > YemekGym > İzinler bölümünden açabilirsin.');
        return null;
      }
    }
    const { available } = await NativeSpeech.available();
    if (!available) {
      h.onError?.('Bu cihazda ses tanıma hizmeti bulunamadı (Google uygulaması gerekli olabilir).');
      return null;
    }
  } catch (e: any) {
    h.onError?.(e?.message || 'Ses tanıma başlatılamadı.');
    return null;
  }

  let committed = '';   // önceki bölümlerden biriken metin (continuous)
  let segment = '';     // bu bölümde duyulan
  let userStopped = false;
  let finished = false;
  let heardSpeech = false;
  let settleTimer: any = null;
  let silenceTimer: any = null;
  let pauseTimer: any = null;
  let lastEvent = Date.now();
  let watchdog: any = null;

  const clearTimers = () => { clearTimeout(settleTimer); clearTimeout(silenceTimer); clearTimeout(pauseTimer); clearInterval(watchdog); };

  const finish = async () => {
    if (finished) return;
    finished = true;
    clearTimers();
    try { await NativeSpeech.removeAllListeners(); } catch { /* yok say */ }
    h.onEnd(join(committed, segment));
  };

  // Bölüm bitti: son sonucun gelmesini kısa süre bekle, sonra ya yeniden başla ya bitir
  const segmentEnded = () => {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(async () => {
      settleTimer = null;
      // Sessiz geçen bölümden sonra yeniden başlama: kullanıcı konuşmayı bitirmiş demektir
      if (continuous && !userStopped && segment) {
        committed = join(committed, segment);
        segment = '';
        heardSpeech = false;
        try { await begin(); return; } catch { /* bitir */ }
      }
      finish();
    }, 900);
  };

  // Hiç konuşma gelmezse tanıyıcı sessizce hata verir; bunu süreyle yakala
  const armSilence = () => {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      if (!heardSpeech) { try { NativeSpeech.stop(); } catch { /* yok say */ } segmentEnded(); }
    }, continuous ? 9000 : 7000);
  };

  const begin = async () => {
    armSilence();
    await NativeSpeech.start({ language: SPEECH_LANG, maxResults: 1, partialResults: true, popup: false });
  };

  await NativeSpeech.removeAllListeners().catch(() => {});
  await NativeSpeech.addListener('partialResults', (d) => {
    lastEvent = Date.now();
    const t = (d?.matches?.[0] || '').trim();
    if (!t) return;
    heardSpeech = true;
    segment = t;
    h.onActivity?.();
    h.onPartial?.(join(committed, segment));
    // iOS cümle bitince kendiliğinden durmaz: tek cümlelik dinlemede kısa sessizlikten sonra bitir
    if (isIOS() && !continuous) {
      clearTimeout(pauseTimer);
      pauseTimer = setTimeout(() => { NativeSpeech.stop().catch(() => {}); segmentEnded(); }, 1800);
    }
    // Bitirme beklenirken gelen son sonuç: beklemeyi biraz uzat ki kaçmasın
    if (settleTimer) segmentEnded();
  });
  await NativeSpeech.addListener('listeningState', (d) => {
    lastEvent = Date.now();
    // iOS 'started'ı konuşma değil mikrofon açılınca gönderir; sessizlik denetimi sürsün
    if (d.status === 'started') { if (!isIOS()) heardSpeech = true; h.onActivity?.(); }
    else if (d.status === 'stopped') segmentEnded();
  });

  try {
    await begin();
  } catch (e: any) {
    clearTimers();
    await NativeSpeech.removeAllListeners().catch(() => {});
    h.onError?.(e?.message || 'Ses tanıma başlatılamadı.');
    return null;
  }
  h.onStart?.();
  // Güvenlik: tanıyıcı hata verip sessizce takılırsa (ör. ağ kesildi) oturumu kapat
  watchdog = setInterval(() => {
    if (!finished && !settleTimer && Date.now() - lastEvent > (continuous ? 25000 : 15000)) {
      NativeSpeech.stop().catch(() => {});
      segmentEnded();
    }
  }, 2000);

  return {
    stop: () => {
      if (finished) return;
      userStopped = true;
      NativeSpeech.stop().catch(() => {});
      segmentEnded();
    },
  };
}

// ─── Web ─────────────────────────────────────────────────────────
async function startWeb(continuous: boolean, h: SpeechHandlers): Promise<SpeechSession | null> {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SR) {
    h.onError?.('Tarayıcın ses tanımayı desteklemiyor. Güncel Chrome veya Safari kullanabilirsin.');
    return null;
  }
  const rec = new SR();
  rec.lang = SPEECH_LANG;
  rec.continuous = continuous;
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  let finals = '';
  let interim = '';
  let ended = false;

  rec.onstart = () => h.onStart?.();
  rec.onspeechstart = () => h.onActivity?.();
  rec.onresult = (ev: any) => {
    interim = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const t = (ev.results[i][0]?.transcript || '').trim();
      if (!t) continue;
      if (ev.results[i].isFinal) finals = join(finals, t);
      else interim = join(interim, t);
    }
    h.onActivity?.();
    h.onPartial?.(join(finals, interim));
  };
  rec.onerror = (e: any) => {
    if (e?.error === 'no-speech' || e?.error === 'aborted') return;
    h.onError?.(e?.error === 'not-allowed'
      ? 'Mikrofon izni kapalı. Adres çubuğundaki kilit simgesinden izin verebilirsin.'
      : `Ses tanıma hatası: ${e?.error || 'bilinmiyor'}`);
  };
  rec.onend = () => {
    if (ended) return;
    ended = true;
    h.onEnd(join(finals, interim));
  };

  try { rec.start(); } catch (e: any) {
    h.onError?.(e?.message || 'Ses tanıma başlatılamadı.');
    return null;
  }
  return { stop: () => { try { rec.stop(); } catch { /* yok say */ } } };
}
