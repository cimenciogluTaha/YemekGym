import { useMemo, useState } from 'react';
import { Scale, ArrowRight, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import PremiumGate from './PremiumGate';
import { evaluatePlan, recentWeighIns, MIN_WEIGHINS, type Verdict } from '../utils/planAdjust';
import { parseWeight, readWeights, recordWeight } from '../utils/weightLog';
import { PROFILE_STORAGE_KEY } from '../utils/aiClient';
import { daysAgo, readLog } from '../utils/logStore';
import { tap } from '../utils/native';
import type { SavedPlan } from '../utils/userData';
import { LOCALE } from '../i18n';

const KEEP_KEY = 'yemekgym_plan_keep_until';

const planSince = (saved: SavedPlan) => Date.parse(saved.since || saved.createdAt) || Date.now();

/** Cihazdaki tartı, profil ve beslenme kayıtlarından bu haftanın önerisi */
export function planVerdict(saved: SavedPlan, calorieGoal: number): Verdict {
  let body = {};
  try { body = JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) || '{}') || {}; } catch { /* yok say */ }
  const intakes = Array.from({ length: 14 }, (_, i) =>
    (readLog(daysAgo(i + 1))?.foodLogs || []).reduce((a, f) => a + (Number(f.calories) || 0), 0));
  const v = evaluatePlan({ history: readWeights(), body, calorieGoal, planCalories: saved.calories ?? saved.plan.dailyCalories, since: planSince(saved), intakes });
  // "Böyle kalsın" denmişse bir hafta yeniden sorulmaz
  if (v.kind === 'change' && Number(localStorage.getItem(KEEP_KEY)) > Date.now()) return { kind: 'keep', perWeek: v.perWeek, band: v.band };
  return v;
}

const kg = (v: number) => Math.abs(v).toLocaleString(LOCALE, { maximumFractionDigits: 1 });
const n = (v: number) => v.toLocaleString(LOCALE);

function speed(perWeek: number): string {
  if (Math.abs(perWeek) < 0.05) return 'Kilon sabit.';
  return perWeek < 0 ? `Haftada ${kg(perWeek)} kg veriyorsun.` : `Haftada ${kg(perWeek)} kg alıyorsun.`;
}

function bandText([lo, hi]: [number, number]): string {
  if (lo < 0 && hi > 0) return 'Hedefin kilonu korumak.';
  const a = Math.min(Math.abs(lo), Math.abs(hi)), b = Math.max(Math.abs(lo), Math.abs(hi));
  return lo < 0 ? `Sana uygun hız haftada ${kg(a)}–${kg(b)} kg vermek.` : `Sana uygun hız haftada ${kg(a)}–${kg(b)} kg almak.`;
}

const UNSAFE = {
  minor: '18 yaşından küçükler için kalori azaltmayı önermiyoruz. Kilo hedefini bir doktor ya da diyetisyenle belirle.',
  underweight: 'Kilon boyuna göre zaten düşük, bu yüzden kalori azaltmayı önermiyoruz. Hedefini bir doktor ya da diyetisyenle gözden geçir.',
  target: 'Hedef kilon boyuna göre sağlıklı aralığın altında. Kaloriyi daha fazla azaltmadan önce Profil\'den hedefini gözden geçir.',
};

function Spark({ points }: { points: { t: number; weight: number }[] }) {
  if (points.length < 2) return null;
  const ws = points.map((p) => p.weight), lo = Math.min(...ws) - 0.4, hi = Math.max(...ws) + 0.4;
  const t0 = points[0].t, dt = points[points.length - 1].t - t0 || 1;
  const xy = points.map((p) => [8 + ((p.t - t0) / dt) * 284, 62 - ((p.weight - lo) / (hi - lo)) * 52]);
  return (
    <div className="checkin-chart">
      <svg viewBox="0 0 300 72" aria-hidden>
        <polyline points={xy.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')} />
        {xy.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === xy.length - 1 ? 4.5 : 3} />)}
      </svg>
      <p><span>{`${n(ws[0])} kg`}</span><span>{`${n(ws[ws.length - 1])} kg`}</span></p>
    </div>
  );
}

interface Props {
  saved: SavedPlan;
  calorieGoal: number;
  onWeightUpdated: (kg: number) => void;
  onApply: (kcal: number) => void;
}

export default function PlanCheckIn(props: Props) {
  return <PremiumGate feature="autoplan"><CheckIn {...props} /></PremiumGate>;
}

function CheckIn({ saved, calorieGoal, onWeightUpdated, onApply }: Props) {
  const [input, setInput] = useState('');
  const [version, setVersion] = useState(0);
  const v = useMemo(() => planVerdict(saved, calorieGoal), [saved, calorieGoal, version]);
  const points = useMemo(() => recentWeighIns(readWeights(), planSince(saved)), [saved, version]);

  const save = () => {
    const w = parseWeight(input);
    if (!w) { toast.error('Geçerli bir kilo gir (örn. 72,4).'); return; }
    recordWeight(w);
    onWeightUpdated(w);
    tap('success');
    setInput('');
    setVersion((x) => x + 1);
  };

  const keep = () => {
    localStorage.setItem(KEEP_KEY, String(Date.now() + 7 * 86_400_000));
    setVersion((x) => x + 1);
  };

  return (
    <section className="checkin" aria-labelledby="checkin-title">
      <h3 id="checkin-title"><Scale aria-hidden /> <span>Tartıya göre ayar</span></h3>

      <div aria-live="polite">
        {v.kind === 'noTarget' && <p>Profil'de hedef kilonu girince program tartına göre ayarlanabilir.</p>}

        {v.kind === 'needData' && (
          <>
            <p>
              {v.have >= MIN_WEIGHINS && v.daysLeft === 0
                ? 'Son tartın bir haftadan eski. Bugün tartılırsan değerlendirelim.'
                : 'Programının işe yarayıp yaramadığını görmek için en az 3 tartı ve 10 gün gerekiyor.'}
            </p>
            <p className="checkin-muted">
              {v.daysLeft > 0 && v.have > 0 ? `${v.have} tartı var, en erken ${v.daysLeft} gün sonra.` : `${v.have} tartı var.`}
            </p>
          </>
        )}

        {v.kind === 'unsafe' && <p>{UNSAFE[v.why]}</p>}

        {v.kind === 'keep' && (
          <>
            <p className="checkin-good"><Check aria-hidden /> <span>{speed(v.perWeek)}</span> <span>Program aynı kalsın.</span></p>
            <p className="checkin-muted">{bandText(v.band)}</p>
          </>
        )}

        {v.kind === 'adherence' && (
          <>
            <p>{speed(v.perWeek)}</p>
            <p className="checkin-muted">
              {v.over
                ? `Kayıtların günde ortalama ${n(v.avg)} kcal, yani hedefin üstünde. Önce ${n(calorieGoal)} kcal hedefine yaklaşmayı dene; kaloriyi şimdi azaltmıyoruz.`
                : `Kayıtların günde ortalama ${n(v.avg)} kcal, yani hedefin altında. Önce ${n(calorieGoal)} kcal hedefini tamamlamayı dene.`}
            </p>
          </>
        )}

        {v.kind === 'floor' && (
          <>
            <p>{speed(v.perWeek)}</p>
            <p className="checkin-muted">{`Kalorin güvenli alt sınıra (${n(v.floor)} kcal) yakın, daha fazla azaltmıyoruz. Günlük adımını artırmak daha iyi bir yol.`}</p>
          </>
        )}

        {v.kind === 'change' && (
          <>
            <p><span>{speed(v.perWeek)}</span> <span className="checkin-muted">{bandText(v.band)}</span></p>
            <p className="checkin-change">
              <s>{n(v.from)}</s> <ArrowRight aria-label="yeni hedef" /> <b>{n(v.to)}</b> <span>kcal</span>
            </p>
            <div className="checkin-actions">
              <button type="button" className="checkin-apply" onClick={() => { tap('success'); onApply(v.to); }}>Programı güncelle</button>
              <button type="button" onClick={keep}>Böyle kalsın</button>
            </div>
          </>
        )}
      </div>

      <Spark points={points} />

      <form className="checkin-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label htmlFor="checkin-weight">Bugünkü kilon</label>
        <div>
          <input id="checkin-weight" inputMode="decimal" autoComplete="off" maxLength={6} placeholder="72,4" value={input} onChange={(e) => setInput(e.target.value)} />
          <span aria-hidden>kg</span>
          <button type="submit" disabled={!input.trim()}>Kaydet</button>
        </div>
      </form>
    </section>
  );
}
