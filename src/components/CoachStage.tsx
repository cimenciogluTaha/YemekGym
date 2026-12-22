import { useState } from 'react';
import { VolumeX } from 'lucide-react';
import Mascot, { type Mood } from './Mascot';
import { useNutrition } from '../contexts/NutritionContext';
import { streak } from '../utils/logStore';
import { t } from '../i18n';
import { tap } from '../utils/native';

const STATUS: Partial<Record<Mood, string>> = {
  listen: 'Seni dinliyorum…',
  think: 'Düşünüyorum…',
  oops: 'Bir aksilik oldu, aşağıda yazıyor.',
};

/** Koç maskotu Filiz ve konuşma balonu. Söyledikleri yalnızca kullanıcının bugünkü gerçek kayıtlarından gelir. */
export default function CoachStage({ mood, small, onSay, onStop }: { mood: Mood; small: boolean; onSay: (text: string) => void; onStop?: () => void }) {
  const { dailyLog } = useNutrition();
  const [n, setN] = useState(0);

  const lines = [t('Selam! Ben Filiz, YemekGym koçun. Bana yaz ya da mikrofona dokunup konuş.')];
  const meals = dailyLog.foodLogs.length;
  if (meals) lines.push(t('Bugün {n} öğün kaydettin: {k} kcal.', { n: meals, k: Math.round(dailyLog.foodLogs.reduce((s, f) => s + (Number(f.calories) || 0), 0)) }));
  else lines.push(t('Bugün henüz öğün kaydın yok. Ne yedin?'));
  const water = dailyLog.waterLimit - dailyLog.waterConsumed;
  lines.push(water > 0 ? t('Su hedefine {n} ml kaldı.', { n: water }) : t('Su hedefini tamamladın, eline sağlık!'));
  if (dailyLog.exerciseLogs.length) lines.push(t('Bugün antrenman kaydın var. Nasıl geçti?'));
  const days = streak('logged').count;
  if (days > 1) lines.push(t('{n} gündür kayıt tutuyorsun, böyle devam!', { n: days }));

  const text = STATUS[mood] ? t(STATUS[mood]!) : small && n === 0 ? t(mood === 'talk' ? 'Cevabım aşağıda.' : 'Başka ne sormak istersin?') : lines[(small ? n - 1 : n) % lines.length];

  const poke = () => {
    if (mood === 'listen' || mood === 'think') return;
    tap('light');
    setN(n + 1);
    onSay(lines[(small ? n : n + 1) % lines.length]);
  };

  return (
    <div className="coach-stage" data-small={small || undefined}>
      <p className="coach-bubble" aria-live="polite" data-i18n-skip=""><span key={text}>{text}</span></p>
      <button type="button" className="coach-mascot" onClick={poke} aria-label="Filiz ile konuş"><Mascot mood={mood} poke={n} /></button>
      {onStop && <button type="button" className="coach-mute" onClick={onStop} aria-label="Sesi kapat"><VolumeX className="w-5 h-5" /></button>}
    </div>
  );
}
