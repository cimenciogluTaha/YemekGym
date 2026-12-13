import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { LiquidSim } from '../utils/liquidSim';
import { tap } from '../utils/native';

export const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export interface VesselShape {
  w: number;
  h: number;
  /** Damla ve dalga boyu (küçük kaplarda 1'den küçük) */
  scale: number;
  surfaceY: (level: number) => number;
  path: (c: CanvasRenderingContext2D) => void;
  /** Kenardan sonra çizilen ayrıntılar (ölçü çizgileri, parlama) */
  details?: (c: CanvasRenderingContext2D, color: (name: string) => string) => void;
}

function draw(canvas: HTMLCanvasElement, sim: LiquidSim, { w, h, path, surfaceY, details }: VesselShape) {
  const c = canvas.getContext('2d');
  if (!c) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const css = getComputedStyle(canvas);
  const col = (n: string) => css.getPropertyValue(n).trim();
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);

  c.save();
  path(c); c.closePath();
  c.fillStyle = col('--w-glass'); c.fill();
  c.clip();
  const y = surfaceY(sim.level);
  if (sim.level > 0.002) {
    // Arkadaki yüzey: ters fazda, derinlik verir
    c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 3) c.lineTo(x, y - 3 - sim.heightAt(w - x) * 0.6);
    c.lineTo(w, y - 3); c.lineTo(w, h); c.closePath();
    c.fillStyle = col('--w-back'); c.fill();
    // Sıvı gövdesi
    c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 2) c.lineTo(x, y + sim.heightAt(x));
    c.lineTo(w, h); c.closePath();
    const g = c.createLinearGradient(0, y, 0, surfaceY(0));
    g.addColorStop(0, col('--w-top')); g.addColorStop(1, col('--w-deep'));
    c.fillStyle = g; c.fill();
    // Yüzey çizgisi
    c.beginPath();
    for (let x = 0; x <= w; x += 2) { const yy = y + sim.heightAt(x); if (x) c.lineTo(x, yy); else c.moveTo(x, yy); }
    c.strokeStyle = col('--w-line'); c.lineWidth = 1.5; c.stroke();
  }
  c.restore();

  c.fillStyle = col('--w-drop');
  for (const d of sim.drops) {
    if (d.delay > 0) continue;
    const len = Math.min(9, d.vy * 0.8);
    c.beginPath();
    c.moveTo(d.x, d.y - d.r - len);
    c.quadraticCurveTo(d.x + d.r, d.y - d.r * 0.6, d.x + d.r, d.y);
    c.arc(d.x, d.y, d.r, 0, Math.PI);
    c.quadraticCurveTo(d.x - d.r, d.y - d.r * 0.6, d.x, d.y - d.r - len);
    c.fill();
  }
  for (const s of sim.spray) { c.beginPath(); c.arc(s.x, s.y, s.r, 0, Math.PI * 2); c.fill(); }

  path(c);
  c.strokeStyle = col('--w-edge'); c.lineWidth = 2.5; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke();
  details?.(c, col);
}

const ratio = (v: number, g: number) => (g > 0 ? Math.max(0, Math.min(1, v / g)) : 0);

interface VesselProps {
  shape: VesselShape;
  value: number;
  goal: number;
  /** Eklenen miktarı damla sayısına çevirir (50 birim = 1 damla) */
  pourUnits?: number;
  label: string;
}

/** Damla damla dolan kap. Çizim yalnızca hareket varken çalışır. shape sabit bir nesne olmalıdır. */
export function LiquidVessel({ shape, value, goal, pourUnits = 1, label }: VesselProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sim = useRef<LiquidSim | null>(null);
  const raf = useRef(0);
  const prev = useRef({ value, goal });

  const run = useCallback(() => {
    if (raf.current) return;
    let last = 0, acc = 0;
    const frame = (now: number) => {
      const s = sim.current, cv = ref.current;
      if (!s || !cv) { raf.current = 0; return; }
      // 120 Hz ekranda da aynı hızda aksın diye sabit 60 Hz adım
      acc += last ? Math.min(now - last, 50) : 16.7;
      last = now;
      while (acc >= 16.6) { s.step(); acc -= 16.6; }
      draw(cv, s, shape);
      // Sıvı durunca döngü de durur: boştayken pil harcamaz
      raf.current = s.still ? 0 : requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
  }, [shape]);

  useEffect(() => {
    sim.current = new LiquidSim(ratio(prev.current.value, prev.current.goal), shape.w, shape.surfaceY, shape.scale);
    const redraw = () => { if (ref.current && sim.current) draw(ref.current, sim.current, shape); };
    redraw();
    // Tema değişince renkler yeniden okunur
    const mo = new MutationObserver(redraw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => { mo.disconnect(); cancelAnimationFrame(raf.current); raf.current = 0; };
  }, [shape]);

  useEffect(() => {
    const s = sim.current, p = prev.current;
    prev.current = { value, goal };
    if (!s || (p.value === value && p.goal === goal)) return;
    // Hedef bu eklemeyle doldu: kap bir kez parlar, telefon titrer
    if (goal > 0 && p.goal === goal && p.value < goal && value >= goal && ref.current) {
      const el = ref.current;
      el.classList.remove('vessel--hit');
      void el.offsetWidth;
      el.classList.add('vessel--hit');
      tap('success');
    }
    const to = ratio(value, goal);
    if (reducedMotion()) { s.jump(to); if (ref.current) draw(ref.current, s, shape); return; }
    if (value > p.value && p.goal === goal) s.pour(to, (value - p.value) * pourUnits);
    else s.drain(to);
    run();
  }, [value, goal, pourUnits, run, shape]);

  return (
    <canvas
      ref={ref}
      className="vessel"
      onAnimationEnd={(e) => e.currentTarget.classList.remove('vessel--hit')}
      style={{ width: shape.w, aspectRatio: `${shape.w} / ${shape.h}` }}
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        if (reducedMotion() || !sim.current) return;
        // Dar ekranda kap küçülebilir: dokunuş çizim ölçüsüne çevrilir
        sim.current.touch((e.nativeEvent.offsetX / e.currentTarget.clientWidth) * shape.w, 2.4 * shape.scale);
        run();
      }}
    />
  );
}

/** Sayı yumuşakça hedef değere gider */
export function useCountUp(value: number) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current;
    if (a === value) return;
    if (reducedMotion()) { from.current = value; setShown(value); return; }
    let id = 0, t0 = 0;
    const tick = (now: number) => {
      t0 ||= now;
      const k = Math.min(1, (now - t0) / 850);
      const v = k === 1 ? value : Math.round(a + (value - a) * (1 - (1 - k) ** 3));
      from.current = v;
      setShown(v);
      if (k < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return shown;
}

/**
 * Değer değişse de kart ekranda değilken eski değeri tutar; kart görününce yenisini verir.
 * Böylece başka sekmeden eklenen yemeğin animasyonu kullanıcı karta gelince oynar.
 */
export function useSeen<T>(value: T, ref: RefObject<HTMLElement | null>, threshold = 0): T {
  const [seen, setSeen] = useState(value);
  const latest = useRef(value);
  const visible = useRef(typeof IntersectionObserver === 'undefined');
  latest.current = value;
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((es) => {
      const e = es[es.length - 1];
      visible.current = e.isIntersecting && e.intersectionRatio >= threshold;
      if (visible.current) setSeen(latest.current);
    }, { threshold: [0, threshold] });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, threshold]);
  useEffect(() => { if (visible.current) setSeen(value); }, [value]);
  return seen;
}
