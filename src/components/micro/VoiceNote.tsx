// "Voice Note" mikro etkileşimi: dinlerken buzlu cam hap içinde canlı ses dalgası, nabız atan kayıt noktası
// ve sayaç; bitince hap yaylanarak "Gönderildi · 0:04" çipine dönüşür ve küçük parçacıklar saçar.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m as motion } from 'motion/react';
import { Check, Square, X } from 'lucide-react';

export type VoiceNoteState = 'idle' | 'listening' | 'sent' | 'empty';

const BARS = 26;
const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Ses dalgası: aktivite geldikçe genliği yükselen, sakinken "nefes alan" çubuklar */
function Wave({ pulse, light }: { pulse: number; light: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const energy = useRef(0.25);
  const lastPulse = useRef(pulse);

  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const bars = Array.from(ref.current?.children || []) as HTMLElement[];
    const seeds = bars.map((_, i) => 0.6 + 0.4 * Math.sin(i * 12.9898) ** 2);
    const loop = (now: number) => {
      const t = (now - t0) / 1000;
      if (lastPulse.current !== pulseRef.current) {
        lastPulse.current = pulseRef.current;
        energy.current = Math.min(1, energy.current + 0.55);
      }
      energy.current += (0.22 - energy.current) * 0.035; // yavaşça sakinleş
      const e = energy.current;
      for (let i = 0; i < bars.length; i++) {
        const c = Math.abs(i - (bars.length - 1) / 2) / (bars.length / 2); // ortada yüksek
        const env = 1 - c * c * 0.75;
        const n = 0.5 + 0.5 * Math.sin(t * (6 + seeds[i] * 5) + i * 0.9) * Math.sin(t * 2.3 + i * 0.37);
        const h = 0.14 + env * (0.18 + e * 0.95 * n * seeds[i]);
        bars[i].style.transform = `scaleY(${Math.min(1, h).toFixed(3)})`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const pulseRef = useRef(pulse);
  pulseRef.current = pulse;

  return (
    <div ref={ref} className="flex-1 h-7 flex items-center justify-center gap-[3px] min-w-0" aria-hidden>
      {Array.from({ length: BARS }).map((_, i) => (
        <span
          key={i}
          className={`vn-bar w-[3px] h-full rounded-full origin-center ${light ? 'vn-bar--light' : ''}`}
          style={{ transform: 'scaleY(0.15)' }}
        />
      ))}
    </div>
  );
}

function Burst({ color }: { color: string }) {
  return (
    <span className="absolute inset-0 pointer-events-none" aria-hidden>
      {Array.from({ length: 7 }).map((_, i) => {
        const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
        return (
          <motion.span
            key={i}
            className="absolute left-1/2 top-1/2 w-1.5 h-1.5 rounded-full"
            style={{ background: color, marginLeft: -3, marginTop: -3 }}
            initial={{ x: 0, y: 0, opacity: 0.9, scale: 1 }}
            animate={{ x: Math.cos(a) * 62, y: Math.sin(a) * 30, opacity: 0, scale: 0.4 }}
            transition={{ duration: 0.7, ease: [0.2, 0.7, 0.3, 1] }}
          />
        );
      })}
    </span>
  );
}

export default function VoiceNote({
  state, startedAt, durationMs, pulse, transcript, light, onStop, onCancel, sentLabel = 'Gönderildi',
}: {
  state: VoiceNoteState;
  startedAt: number;
  /** Bitmiş kaydın süresi (sent/empty durumunda gösterilir) */
  durationMs: number;
  /** Her ses algılandığında artan sayaç: dalgayı canlandırır */
  pulse: number;
  transcript: string;
  light: boolean;
  onStop: () => void;
  onCancel?: () => void;
  sentLabel?: string;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (state !== 'listening') return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [state]);

  const listening = state === 'listening';
  const done = state === 'sent' || state === 'empty';

  return (
    <AnimatePresence mode="popLayout">
      {state !== 'idle' && (
        <motion.div
          key="vn"
          initial={{ opacity: 0, scale: 0.9, y: 8, filter: 'blur(6px)' }}
          animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, scale: 0.92, y: 6, filter: 'blur(6px)' }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          className="flex flex-col items-center gap-1.5 w-full"
        >
          <AnimatePresence initial={false}>
            {listening && (
              <motion.span
                initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
                className="text-[10px] font-bold uppercase tracking-[0.18em] text-rose-400"
              >
                Dinliyorum
              </motion.span>
            )}
          </AnimatePresence>

          <motion.div
            layout
            transition={{ layout: { type: 'spring', stiffness: 420, damping: 30, mass: 0.9 } }}
            className={`relative overflow-visible flex items-center rounded-full ${
              done
                ? state === 'sent' ? 'vn-chip vn-chip--sent' : 'vn-chip vn-chip--empty'
                : `vn-pill ${light ? 'vn-pill--light' : ''}`
            }`}
            style={{ width: done ? 'auto' : '100%', maxWidth: done ? undefined : 420 }}
          >
            {done ? (
              <motion.div
                key="chip"
                layout="position"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 500, damping: 24, delay: 0.05 }}
                className="relative flex items-center gap-1.5 px-5 h-11 text-[13px] font-bold text-white whitespace-nowrap"
              >
                {state === 'sent' && <Burst color="#FDA4AF" />}
                {state === 'sent' ? <Check className="w-4 h-4" strokeWidth={3} /> : <X className="w-4 h-4" strokeWidth={3} />}
                {state === 'sent' ? `${sentLabel} · ${fmt(durationMs)}` : 'Ses duyulmadı'}
              </motion.div>
            ) : (
              <motion.div key="rec" layout="position" className="flex items-center gap-3 w-full h-14 pl-4 pr-2">
                <span className="relative flex w-3 h-3 shrink-0">
                  <span className="absolute inset-0 rounded-full bg-rose-500 animate-ping opacity-60" />
                  <span className="relative w-3 h-3 rounded-full bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.9)]" />
                </span>
                <Wave pulse={pulse} light={light} />
                <span className={`text-[13px] font-semibold tabular-nums shrink-0 ${light ? 'text-[#2E322C]' : 'text-white/85'}`}>
                  {fmt(now - startedAt)}
                </span>
                {onCancel && (
                  <button
                    type="button" onClick={onCancel} aria-label="İptal"
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${light ? 'text-[#6B7068] hover:bg-black/5' : 'text-white/60 hover:bg-white/10'}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <motion.button
                  type="button" onClick={onStop} aria-label="Bitir ve gönder"
                  whileTap={{ scale: 0.88 }}
                  className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer bg-rose-500 text-white shadow-[0_0_18px_-2px_rgba(244,63,94,0.8)]"
                >
                  <Square className="w-3.5 h-3.5 fill-white" />
                </motion.button>
              </motion.div>
            )}
          </motion.div>

          <AnimatePresence initial={false}>
            {listening && transcript && (
              <motion.p
                initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                className={`text-[12px] italic text-center px-4 leading-snug line-clamp-2 ${light ? 'text-[#4A4F47]' : 'text-white/70'}`}
              >
                “{transcript}”
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
