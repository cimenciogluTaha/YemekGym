// "Hold to Delete" mikro etkileşimi: basılı tuttukça kırmızı halka dolar ve düğme hafifçe titrer;
// dolunca siler. Kısa dokunuşta "Silmek için basılı tut" ipucu çıkar — yanlışlıkla silmeyi önler.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { AnimatePresence, m as motion, useMotionValue, useTransform } from 'motion/react';
import { Check, Trash2 } from 'lucide-react';
import { tap } from '../../utils/native';

const HOLD_MS = 650;
const R = 15, C = 2 * Math.PI * R;

export default function HoldToDelete({ onDelete, label = 'Sil' }: { onDelete: () => void; label?: string }) {
  const progress = useMotionValue(0);
  const dash = useTransform(progress, (p) => C * (1 - p));
  const shake = useTransform(progress, (p) => (p > 0.05 && p < 1 ? Math.sin(p * 90) * p * 1.6 : 0));
  const ringOpacity = useTransform(progress, [0, 0.02], [0, 1]);
  const iconScale = useTransform(progress, [0, 1], [1, 0.82]);
  const holding = useRef(false);
  const startT = useRef(0);
  const [hint, setHint] = useState(false);
  const [done, setDone] = useState(false);
  const hintTimer = useRef<any>(null);
  const lastStep = useRef(0);

  // Döngü yalnızca basılıyken (ve bırakınca halka boşalana dek) çalışır: listedeki her satır boşta pil harcamasın
  const raf = useRef(0);
  useEffect(() => () => { clearTimeout(hintTimer.current); cancelAnimationFrame(raf.current); }, []);

  const frame = () => {
    raf.current = 0;
    if (holding.current) {
      const p = Math.min(1, (performance.now() - startT.current) / HOLD_MS);
      progress.set(p);
      const step = Math.floor(p * 4);
      if (step > lastStep.current) { lastStep.current = step; tap('light'); }
      if (p >= 1) {
        holding.current = false;
        setDone(true);
        tap('warning');
        setTimeout(onDelete, 380);
        return;
      }
    } else {
      progress.set(Math.max(0, progress.get() - 0.08)); // bırakınca geri boşal
      if (progress.get() <= 0) return;
    }
    raf.current = requestAnimationFrame(frame);
  };

  const down = (e: PointerEvent) => {
    if (done) return;
    e.stopPropagation();
    holding.current = true;
    lastStep.current = 0;
    startT.current = performance.now() - progress.get() * HOLD_MS;
    if (!raf.current) raf.current = requestAnimationFrame(frame);
  };
  const up = () => {
    if (!holding.current) return;
    holding.current = false;
    if (progress.get() < 0.25) {
      setHint(true);
      clearTimeout(hintTimer.current);
      hintTimer.current = setTimeout(() => setHint(false), 1400);
    }
  };

  return (
    <span className="relative inline-flex">
      <motion.button
        type="button"
        aria-label={`${label} (basılı tut)`}
        title="Silmek için basılı tut"
        onPointerDown={down}
        onPointerUp={up}
        onPointerLeave={up}
        onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
        style={{ x: shake, WebkitTapHighlightColor: 'transparent', touchAction: 'none' }}
        animate={done ? { scale: [1, 1.25, 0.9], opacity: [1, 1, 0.6] } : { scale: 1 }}
        transition={{ duration: 0.4 }}
        className={`relative w-9 h-9 rounded-full flex items-center justify-center cursor-pointer select-none ${
          done ? 'bg-rose-500 text-white' : 'text-gray-500 hover:text-rose-400'
        }`}
      >
        <svg className="absolute inset-0 -rotate-90" viewBox="0 0 36 36" aria-hidden>
          <motion.circle
            cx="18" cy="18" r={R} fill="none" stroke="#F43F5E" strokeWidth="2.5" strokeLinecap="round"
            strokeDasharray={C} style={{ strokeDashoffset: dash, opacity: ringOpacity }}
          />
        </svg>
        <motion.span style={{ scale: iconScale }} className="relative inline-flex">
          {done ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : <Trash2 className="w-3.5 h-3.5" />}
        </motion.span>
      </motion.button>
      <AnimatePresence>
        {hint && (
          <motion.span
            initial={{ opacity: 0, y: 4, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 4, scale: 0.9 }}
            className="absolute right-0 bottom-full mb-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold bg-[#111319] text-white shadow-lg z-20 pointer-events-none"
          >
            Silmek için basılı tut
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
