import { memo, useRef, useState } from 'react';
import { CupSoda, GlassWater, Milk, Undo2, Check } from 'lucide-react';
import { LiquidVessel, useCountUp, useSeen, type VesselShape } from './Liquid';
import { tap } from '../utils/native';
import { LOCALE } from '../i18n';

const W = 136, H = 196;
// Bardağın iç duvarları: üstte geniş, altta dar
const TOP = 14, BOTTOM = 184, TOP_L = 10, BOTTOM_L = 24, R = 13;
const leftAt = (y: number) => TOP_L + ((y - TOP) / (BOTTOM - TOP)) * (BOTTOM_L - TOP_L);
/** %100 doluluk ağzına kadar değil, hedef çizgisine gelir */
const surfaceY = (level: number) => BOTTOM - level * (BOTTOM - TOP) * 0.86;

const GLASS: VesselShape = {
  w: W, h: H, scale: 1, surfaceY,
  path: (c) => {
    c.beginPath();
    c.moveTo(TOP_L, TOP);
    c.lineTo(leftAt(BOTTOM - R), BOTTOM - R);
    c.quadraticCurveTo(BOTTOM_L, BOTTOM, BOTTOM_L + R, BOTTOM);
    c.lineTo(W - BOTTOM_L - R, BOTTOM);
    c.quadraticCurveTo(W - BOTTOM_L, BOTTOM, W - leftAt(BOTTOM - R), BOTTOM - R);
    c.lineTo(W - TOP_L, TOP);
  },
  details: (c, color) => {
    // Ölçü çizgileri: çeyrekler kısa, hedef uzun
    c.lineWidth = 1.5; c.strokeStyle = color('--w-tick');
    for (const q of [0.25, 0.5, 0.75, 1]) {
      const ty = surfaceY(q), x = W - leftAt(ty) - 5;
      c.beginPath(); c.moveTo(x, ty); c.lineTo(x - (q === 1 ? 20 : 9), ty); c.stroke();
    }
    // Camdaki tek parlama
    c.beginPath(); c.moveTo(leftAt(34) + 9, 34); c.lineTo(leftAt(112) + 9, 112);
    c.strokeStyle = color('--w-shine'); c.lineWidth = 4; c.stroke();
  },
};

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
  const card = useRef<HTMLElement>(null);
  const seen = useSeen(waterConsumed, card);
  const shown = useCountUp(seen);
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
    <section ref={card} id="water-tracker-card" className="track-card water-card" data-done={done || undefined} aria-labelledby="water-title">
      <div className="water-body">
        <LiquidVessel shape={GLASS} value={seen} goal={limit} label={`Su: ${waterConsumed} / ${limit} ml`} />
        <div className="water-info">
          <h3 id="water-title">Su Tüketimi</h3>
          <p className="track-amount"><span>{n(shown)}</span> ml</p>
          <p className="track-muted">Hedef {n(limit)} ml</p>
          <p className="track-left" aria-live="polite">
            {done ? <><Check aria-hidden /> <span>Bugünkü hedef tamam</span></> : <span>{n(left)} ml kaldı</span>}
          </p>
          <button type="button" className="track-undo" onClick={takeBack} disabled={waterConsumed <= 0}>
            <Undo2 aria-hidden /> <span>{`${undo || 250} ml geri al`}</span>
          </button>
        </div>
      </div>
      <div className="track-chips">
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
