// Profil: Filiz'in büyümesi ve rozetlerle açılan kıyafetleri.
import { useEffect, useMemo } from 'react';
import { Lock } from 'lucide-react';
import { useNutrition } from '../contexts/NutritionContext';
import { computeBadges, seenBadges, streak } from '../utils/logStore';
import { dressFiliz, growFiliz, useFiliz } from '../utils/filiz';
import { OUTFITS, STAGES, nextStage, stageOf, type Outfit } from '../utils/filizCore';
import { tap } from '../utils/native';
import { OutfitArt } from './FilizParts';
import Mascot from './Mascot';

/** Dolapta her kıyafet kendi boyutuna göre yakınlaştırılır */
const BOX: Record<Outfit, string> = {
  papyon: '46 90 48 40', gozluk: '25 50 90 58', kasket: '25 14 106 72', snorkel: '28 20 106 82', asci: '30 4 80 66', madalya: '42 90 56 46', tac: '30 14 80 48',
};

export default function FilizCard() {
  const { dailyLog } = useNutrition();
  const { best, wear } = useFiliz();
  useEffect(() => { growFiliz(streak('logged').count); }, [dailyLog]);
  const badges = useMemo(() => { const seen = seenBadges(); return new Map(computeBadges().map((b) => [b.id, { ...b, unlocked: b.unlocked || seen.includes(b.id) }])); }, [dailyLog]);
  const stage = stageOf(best), next = nextStage(best);

  return (
    <section className="filiz" aria-labelledby="filiz-title">
      <div className="filiz-top">
        <div className="filiz-art"><Mascot mood="idle" poke={wear ? OUTFITS.findIndex((o) => o.id === wear) + 1 : 0} /></div>
        <div>
          <h3 id="filiz-title">{STAGES[stage - 1].name}</h3>
          <p>{best > 0 ? `En uzun serin ${best} gün.` : 'Henüz serin yok.'}</p>
          <p>{next ? `${next.from} günlük seride büyüyeceğim.` : 'Senin sayende çiçek açtım!'}</p>
          <ol className="filiz-stages" aria-hidden>{STAGES.map((s, i) => <li key={s.from} data-on={i < stage || undefined}>{s.from || 1}</li>)}</ol>
        </div>
      </div>
      <h4>Filiz'in dolabı</h4>
      <div className="filiz-closet">
        {OUTFITS.map((o) => {
          const b = badges.get(o.badge);
          return (
            <button key={o.id} type="button" disabled={!b?.unlocked} aria-pressed={wear === o.id} onClick={() => { tap('light'); dressFiliz(wear === o.id ? null : o.id); }}>
              <svg viewBox={BOX[o.id]} aria-hidden><OutfitArt id={o.id} /></svg>
              <b>{o.name}</b>
              {!b?.unlocked && <span><Lock aria-hidden /> {b?.desc}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
