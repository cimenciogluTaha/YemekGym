import { memo, useEffect, useRef, useState } from 'react';
import { LiquidVessel, useCountUp, useSeen, type VesselShape } from './Liquid';

const S = 92, C = S / 2, RAD = 41;
const BOWL: VesselShape = {
  w: S, h: S, scale: 0.62,
  surfaceY: (level) => C + RAD - level * RAD * 2 * 0.94,
  path: (c) => { c.beginPath(); c.arc(C, C, RAD, 0, Math.PI * 2); },
  details: (c, color) => {
    c.beginPath(); c.arc(C, C, RAD - 8, Math.PI * 1.08, Math.PI * 1.36);
    c.strokeStyle = color('--w-shine'); c.lineWidth = 3.5; c.stroke();
  },
};

function Macro({ kind, label, value, goal }: { kind: 'protein' | 'carbs' | 'fat'; label: string; value: number; goal: number }) {
  const shown = useCountUp(value);
  const prev = useRef(value);
  const [gain, setGain] = useState({ g: 0, id: 0 });
  useEffect(() => {
    const g = value - prev.current;
    prev.current = value;
    if (g > 0) setGain((x) => ({ g, id: x.id + 1 }));
  }, [value]);
  return (
    <div className={`macro macro-${kind}`}>
      <div className="macro-vessel">
        <LiquidVessel shape={BOWL} value={value} goal={goal} pourUnits={14} label={`${label}: ${value} / ${goal} g`} />
        {gain.id > 0 && <span key={gain.id} className="macro-gain" aria-hidden>+{gain.g} g</span>}
      </div>
      <p className="macro-value"><b>{shown}</b> / {goal} g</p>
      <p className="macro-label">{label}</p>
    </div>
  );
}

interface Props { protein: number; carbs: number; fat: number; goalProtein: number; goalCarbs: number; goalFat: number }

/** Protein, karbonhidrat ve yağ: yemek eklendikçe kendi renginde dolan üç kap */
function MacroVessels(p: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // Kabın çoğu görünmeden oynatma: yemek genellikle başka bir ekrandan eklenir
  const protein = useSeen(Math.round(p.protein), ref, 0.6);
  const carbs = useSeen(Math.round(p.carbs), ref, 0.6);
  const fat = useSeen(Math.round(p.fat), ref, 0.6);
  return (
    <div ref={ref} className="macros">
      <Macro kind="protein" label="Protein" value={protein} goal={p.goalProtein} />
      <Macro kind="carbs" label="Karb" value={carbs} goal={p.goalCarbs} />
      <Macro kind="fat" label="Yağ" value={fat} goal={p.goalFat} />
    </div>
  );
}

export default memo(MacroVessels);
