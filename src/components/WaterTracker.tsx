import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { CupSoda, GlassWater, Milk, Undo2, Check } from 'lucide-react';
import { WaterSim } from '../utils/waterSim';
import { tap } from '../utils/native';
import { LOCALE } from '../i18n';

const W = 136, H = 196;
// Bardağın iç duvarları: üstte geniş, altta dar
const TOP = 14, BOTTOM = 184, TOP_L = 10, BOTTOM_L = 24, R = 13;
const leftAt = (y: number) => TOP_L + ((y - TOP) / (BOTTOM - TOP)) * (BOTTOM_L - TOP_L);
/** %100 doluluk ağzına kadar değil, hedef çizgisine gelir */
const surfaceY = (level: number) => BOTTOM - level * (BOTTOM - TOP) * 0.86;

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function glassPath(c: CanvasRenderingContext2D) {
  c.beginPath();
  c.moveTo(TOP_L, TOP);
  c.lineTo(leftAt(BOTTOM - R), BOTTOM - R);
  c.quadraticCurveTo(BOTTOM_L, BOTTOM, BOTTOM_L + R, BOTTOM);
  c.lineTo(W - BOTTOM_L - R, BOTTOM);
  c.quadraticCurveTo(W - BOTTOM_L, BOTTOM, W - leftAt(BOTTOM - R), BOTTOM - R);
  c.lineTo(W - TOP_L, TOP);
}

function draw(canvas: HTMLCanvasElement, sim: WaterSim) {
  const c = canvas.getContext('2d');
  if (!c) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  const css = getComputedStyle(canvas);
  const col = (n: string) => css.getPropertyValue(n).trim();
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);

  c.save();
  glassPath(c); c.closePath();
  c.fillStyle = col('--w-glass'); c.fill();
  c.clip();
  const y = surfaceY(sim.level);
  if (sim.level > 0.002) {
    // Arkadaki yüzey: ters fazda, derinlik verir
    c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += 3) c.lineTo(x, y - 3 - sim.heightAt(W - x) * 0.6);
    c.lineTo(W, H); c.closePath();
    c.fillStyle = col('--w-back'); c.fill();
    // Su gövdesi
    c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += 2) c.lineTo(x, y + sim.heightAt(x));
    c.lineTo(W, H); c.closePath();
    const g = c.createLinearGradient(0, y, 0, BOTTOM);
    g.addColorStop(0, col('--w-top')); g.addColorStop(1, col('--w-deep'));
    c.fillStyle = g; c.fill();
    // Yüzey çizgisi
    c.beginPath();
    for (let x = 0; x <= W; x += 2) { const yy = y + sim.heightAt(x); if (x) c.lineTo(x, yy); else c.moveTo(x, yy); }
    c.strokeStyle = col('--w-line'); c.lineWidth = 1.5; c.stroke();
  }
  c.restore();

  // Ölçü çizgileri: çeyrekler kısa, hedef uzun
  c.lineWidth = 1.5; c.lineCap = 'round'; c.strokeStyle = col('--w-tick');
  for (const q of [0.25, 0.5, 0.75, 1]) {
    const ty = surfaceY(q), x = W - leftAt(ty) - 5;
    c.beginPath(); c.moveTo(x, ty); c.lineTo(x - (q === 1 ? 20 : 9), ty); c.stroke();
  }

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

  glassPath(c);
  c.strokeStyle = col('--w-edge'); c.lineWidth = 2.5; c.lineJoin = 'round'; c.stroke();
  // Camdaki tek parlama
  c.beginPath(); c.moveTo(leftAt(34) + 9, 34); c.lineTo(leftAt(112) + 9, 112);
  c.strokeStyle = col('--w-shine'); c.lineWidth = 4; c.stroke();
}

function Glass({ consumed, limit, label }: { consumed: number; limit: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sim = useRef<WaterSim | null>(null);
  const raf = useRef(0);
  const prev = useRef({ consumed, limit });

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
      draw(cv, s);
      // Su durunca döngü de durur: boştayken pil harcamaz
      raf.current = s.still ? 0 : requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
  }, []);

  useEffect(() => {
    sim.current = new WaterSim(Math.min(1, prev.current.consumed / prev.current.limit), W, surfaceY);
    const redraw = () => { if (ref.current && sim.current) draw(ref.current, sim.current); };
    redraw();
    // Tema değişince renkler yeniden okunur
    const mo = new MutationObserver(redraw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => { mo.disconnect(); cancelAnimationFrame(raf.current); raf.current = 0; };
  }, []);

  useEffect(() => {
    const s = sim.current, p = prev.current;
    prev.current = { consumed, limit };
    if (!s || (p.consumed === consumed && p.limit === limit)) return;
    const to = Math.min(1, consumed / limit);
    if (reduced()) { s.jump(to); if (ref.current) draw(ref.current, s); return; }
    if (consumed > p.consumed && p.limit === limit) s.pour(to, consumed - p.consumed);
    else s.drain(to);
    run();
  }, [consumed, limit, run]);

  return (
    <canvas
      ref={ref}
      className="water-glass"
      style={{ width: W, height: H }}
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        if (reduced() || !sim.current) return;
        sim.current.touch(e.nativeEvent.offsetX, 2.4);
        run();
      }}
    />
  );
}

/** Sayı, su dolarken yumuşakça artar */
function useCountUp(value: number) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current;
    if (a === value) return;
    if (reduced()) { from.current = value; setShown(value); return; }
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

/** Kısa ve kısık "blup": her damla grubunda perde biraz yükselir */
function playDrops(count: number) {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx: AudioContext = ((window as any).globalAudioCtx ||= new Ctx());
    if (ctx.state === 'suspended') ctx.resume();
    for (let i = 0; i < count; i++) {
      const at = ctx.currentTime + 0.3 + i * 0.13;
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.setValueAtTime(380 + i * 70, at);
      osc.frequency.exponentialRampToValueAtTime(820 + i * 110, at + 0.07);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.06, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at); osc.stop(at + 0.12);
    }
  } catch { /* ses yoksa önemli değil */ }
}

const SIZES = [
  { ml: 250, label: 'Bardak', Icon: GlassWater },
  { ml: 330, label: 'Kutu', Icon: CupSoda },
  { ml: 500, label: 'Şişe', Icon: Milk },
];

interface Props { waterConsumed: number; waterLimit: number; onAddWater: (amount: number) => void }

function WaterTracker({ waterConsumed, waterLimit, onAddWater }: Props) {
  const limit = waterLimit || 3000;
  const shown = useCountUp(waterConsumed);
  const [history, setHistory] = useState<number[]>([]);
  const left = Math.max(0, limit - waterConsumed);
  const done = left === 0;
  const undo = Math.min(history[history.length - 1] ?? 250, waterConsumed);
  const n = (v: number) => v.toLocaleString(LOCALE);

  const add = (ml: number) => {
    const reaches = !done && waterConsumed + ml >= limit;
    tap(reaches ? 'success' : 'light');
    playDrops(ml >= 500 ? 4 : ml > 250 ? 3 : 2);
    setHistory((h) => [...h.slice(-19), ml]);
    onAddWater(ml);
  };
  const takeBack = () => {
    tap('light');
    setHistory((h) => h.slice(0, -1));
    onAddWater(-undo);
  };

  return (
    <section id="water-tracker-card" className="water-card" data-done={done || undefined} aria-labelledby="water-title">
      <div className="water-body">
        <Glass consumed={waterConsumed} limit={limit} label={`Su: ${waterConsumed} / ${limit} ml`} />
        <div className="water-info">
          <h3 id="water-title">Su Tüketimi</h3>
          <p className="water-amount"><span>{n(shown)}</span> ml</p>
          <p className="water-goal">Hedef {n(limit)} ml</p>
          <p className="water-left" aria-live="polite">
            {done ? <><Check aria-hidden /> <span>Bugünkü hedef tamam</span></> : <span>{n(left)} ml kaldı</span>}
          </p>
          <button type="button" className="water-undo" onClick={takeBack} disabled={waterConsumed <= 0}>
            <Undo2 aria-hidden /> <span>{`${undo || 250} ml geri al`}</span>
          </button>
        </div>
      </div>
      <div className="water-sizes">
        {SIZES.map(({ ml, label, Icon }) => (
          <button key={ml} type="button" onClick={() => add(ml)} aria-label={`${ml} ml su ekle`}>
            <Icon aria-hidden />
            <b>+{ml} ml</b>
            <span>{label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default memo(WaterTracker, (a, b) => a.waterConsumed === b.waterConsumed && a.waterLimit === b.waterLimit);
