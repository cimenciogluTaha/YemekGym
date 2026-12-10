// "Theme Switch" mikro etkileşimi: Güneş ⇄ Ay. Düğme yaylanarak kayar, yolda esner;
// gündüzde altın ışık ve dönen ışınlar, gecede yıldızlar ve kraterli ay.
import { m as motion, AnimatePresence } from 'motion/react';
import { tap } from '../../utils/native';

// Yıldızlar etiketle düğme arasındaki boşlukta (etiketin üstüne binmesin)
const STARS = [
  { x: 50, y: 22, s: 2.2, d: 0 }, { x: 58, y: 64, s: 1.6, d: 0.4 }, { x: 64, y: 30, s: 1.3, d: 0.8 },
  { x: 46, y: 72, s: 1.5, d: 0.2 }, { x: 54, y: 44, s: 1.1, d: 1.1 }, { x: 40, y: 14, s: 1.2, d: 0.6 },
];

export default function ThemeSwitch({
  theme, onChange, size = 'md',
}: {
  theme: 'light' | 'dark';
  onChange: (t: 'light' | 'dark') => void;
  /** md: etiketli geniş hap; sm: dar ikon menüsü için */
  size?: 'md' | 'sm';
}) {
  const dark = theme === 'dark';
  const sm = size === 'sm';
  const W = sm ? 40 : 132, H = sm ? 64 : 48, K = sm ? 30 : 38; // sm: dikey
  const pad = (Math.min(W, H) - K) / 2;
  const travel = (sm ? H : W) - K - pad * 2;

  const toggle = () => { tap('medium'); onChange(dark ? 'light' : 'dark'); };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={dark ? 'Açık temaya geç' : 'Koyu temaya geç'}
      onClick={toggle}
      className={`ts-track relative shrink-0 rounded-full overflow-hidden cursor-pointer select-none ${dark ? 'ts-track--dark' : 'ts-track--light'}`}
      style={{ width: W, height: H, WebkitTapHighlightColor: 'transparent' }}
    >
      {/* Gece: yıldızlar */}
      <AnimatePresence>
        {dark && STARS.map((st, i) => (
          <motion.span
            key={i}
            className="absolute rounded-full bg-white"
            style={sm
              ? { left: `${st.y}%`, top: `${st.x - 20}%`, width: st.s, height: st.s }
              : { left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s }}
            initial={{ opacity: 0, scale: 0, y: 6 }}
            animate={{ opacity: [0.35, 1, 0.35], scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0, y: -6, transition: { duration: 0.25 } }}
            transition={{ opacity: { duration: 2.4, repeat: Infinity, delay: st.d }, scale: { type: 'spring', stiffness: 300, damping: 18, delay: i * 0.04 }, y: { duration: 0.4 } }}
          />
        ))}
      </AnimatePresence>

      {/* Etiket */}
      {!sm && (
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={theme}
            className={`absolute top-1/2 -translate-y-1/2 text-[13px] font-bold tracking-wide ${dark ? 'left-4 text-indigo-100' : 'right-4 text-amber-200'}`}
            initial={{ opacity: 0, x: dark ? -10 : 10, filter: 'blur(4px)' }}
            animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, x: dark ? 10 : -10, filter: 'blur(4px)' }}
            transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
          >
            {dark ? 'Koyu' : 'Açık'}
          </motion.span>
        </AnimatePresence>
      )}

      {/* Düğme: güneş / ay */}
      <motion.span
        className="absolute"
        style={{ width: K, height: K, left: pad, top: pad }}
        initial={false}
        animate={sm ? { y: dark ? travel : 0 } : { x: dark ? travel : 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24, mass: 0.9 }}
      >
        <motion.span
          className="absolute inset-0"
          initial={false}
          animate={sm
            ? { scaleY: [1, 1.22, 1], scaleX: [1, 0.86, 1] }
            : { scaleX: [1, 1.25, 1], scaleY: [1, 0.86, 1] }}
          transition={{ duration: 0.5, times: [0, 0.4, 1], ease: 'easeOut' }}
          key={`stretch-${theme}`}
        >
          {/* Güneş ışınları */}
          <motion.span
            className="ts-rays absolute -inset-[9px] rounded-full"
            initial={false}
            animate={{ opacity: dark ? 0 : 1, rotate: dark ? -90 : 0, scale: dark ? 0.6 : 1 }}
            transition={{ duration: 0.45 }}
          />
          <motion.span
            className="absolute inset-0 rounded-full ts-sun"
            initial={false}
            animate={{ opacity: dark ? 0 : 1, scale: dark ? 0.7 : 1 }}
            transition={{ duration: 0.35 }}
          />
          <motion.span
            className="absolute inset-0 rounded-full ts-moon"
            initial={false}
            animate={{ opacity: dark ? 1 : 0, scale: dark ? 1 : 0.7, rotate: dark ? 0 : -60 }}
            transition={{ duration: 0.4 }}
          >
            <span className="ts-crater" style={{ width: '26%', height: '26%', left: '22%', top: '24%' }} />
            <span className="ts-crater" style={{ width: '16%', height: '16%', left: '56%', top: '52%' }} />
            <span className="ts-crater" style={{ width: '11%', height: '11%', left: '30%', top: '62%' }} />
          </motion.span>
        </motion.span>
      </motion.span>
    </button>
  );
}
