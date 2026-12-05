import { useCallback, useEffect, useRef, useState } from 'react';
import { startSpeech, type SpeechSession } from '../../utils/speech';
import { tap } from '../../utils/native';
import type { VoiceNoteState } from './VoiceNote';

/** Sesli kayıt akışı: dinle → canlı metin → bitince "Gönderildi" çipi → metni teslim et. */
export function useVoiceNote(opts: {
  continuous?: boolean;
  onFinal: (text: string) => void;
  onPartial?: (text: string) => void;
  onError?: (msg: string) => void;
}) {
  const [state, setState] = useState<VoiceNoteState>('idle');
  const [startedAt, setStartedAt] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [transcript, setTranscript] = useState('');
  const session = useRef<SpeechSession | null>(null);
  const cancelled = useRef(false);
  const startRef = useRef(0);
  const hideTimer = useRef<any>(null);
  const cb = useRef(opts);
  cb.current = opts;

  useEffect(() => () => { clearTimeout(hideTimer.current); session.current?.stop(); }, []);

  const start = useCallback(async () => {
    if (session.current) return;
    clearTimeout(hideTimer.current);
    cancelled.current = false;
    setTranscript('');
    tap('medium');
    const s = await startSpeech({ continuous: cb.current.continuous }, {
      onStart: () => {
        startRef.current = Date.now();
        setStartedAt(startRef.current);
        setState('listening');
      },
      onActivity: () => setPulse((p) => p + 1),
      onPartial: (t) => { setTranscript(t); cb.current.onPartial?.(t); },
      onError: (m) => { cb.current.onError?.(m); },
      onEnd: (text) => {
        session.current = null;
        if (cancelled.current) { setState('idle'); return; }
        setDurationMs(Date.now() - (startRef.current || Date.now()));
        const ok = !!text.trim();
        setState(ok ? 'sent' : 'empty');
        tap(ok ? 'success' : 'light');
        if (ok) cb.current.onFinal(text.trim());
        hideTimer.current = setTimeout(() => setState('idle'), ok ? 1700 : 1400);
      },
    });
    session.current = s;
    if (!s) setState('idle');
  }, []);

  const stop = useCallback(() => { session.current?.stop(); }, []);
  const cancel = useCallback(() => {
    cancelled.current = true;
    session.current?.stop();
    setState('idle');
  }, []);

  return {
    state,
    listening: state === 'listening',
    start, stop, cancel,
    toggle: () => (session.current ? stop() : start()),
    noteProps: { state, startedAt, durationMs, pulse, transcript, onStop: stop, onCancel: cancel },
  };
}
