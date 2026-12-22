import { useEffect, useState, memo } from 'react';
import { Droplets, Beef, Footprints, CalendarCheck2, UtensilsCrossed, Flame, Moon } from 'lucide-react';
import RamadanCard, { shouldShowRamadanCard } from './RamadanCard';
import toast from 'react-hot-toast';
import Mascot from './Mascot';
import { MAX_WATER, isQuiet } from '../utils/reminderPlan';
import {
  getReminderSettings, saveReminderSettings, requestReminderPermission, remindersSupportBackground, getReminderTimes, saveReminderTimes, REMINDERS_EVENT, type ReminderSettings,
} from '../utils/reminders';

const ITEMS: { key: keyof ReminderSettings; icon: any; title: string; desc: string; color: string }[] = [
  { key: 'meals', icon: UtensilsCrossed, title: 'Öğün hatırlatması', desc: "13:30 ve 20:30'da o öğünü kaydetmediysen", color: 'text-rose-400' },
  { key: 'streak', icon: Flame, title: 'Seri koruma', desc: "21:30'a kadar kayıt yoksa seri hatırlatması", color: 'text-amber-400' },
  { key: 'water', icon: Droplets, title: 'Su hatırlatması', desc: 'Saatlerini aşağıdan seçebilirsin', color: 'text-sky-400' },
  { key: 'protein', icon: Beef, title: 'Protein açığı', desc: '19:00\'da hedefin 30 g+ altındaysan', color: 'text-emerald-400' },
  { key: 'move', icon: Footprints, title: 'Hareketsizlik uyarısı', desc: '16:00\'da 4.000 adımın altındaysan', color: 'text-orange-400' },
  { key: 'weekly', icon: CalendarCheck2, title: 'Haftalık rapor', desc: 'Her pazartesi 09:00 özet', color: 'text-violet-400' },
];

const clock = (h: number) => `${String(h).padStart(2, '0')}:00`;

function RemindersCard({ onChange, calorieGoal = 2000 }: { onChange?: () => void; calorieGoal?: number }) {
  const [settings, setSettings] = useState<ReminderSettings>(() => getReminderSettings());
  // Ramazan kartı ana ekranda değilse (Ramazan uzak ve mod kapalı) buradan açılabilir
  const [showRamadan, setShowRamadan] = useState(false);

  const [times, setTimes] = useState(getReminderTimes);
  const changeTimes = (next: typeof times) => { setTimes(next); saveReminderTimes(next).then(() => onChange?.()).catch(() => {}); };
  const toggleHour = (h: number) => {
    const on = times.water.includes(h);
    if (on && times.water.length === 1) { toast('En az bir saat kalmalı. Tümünü kapatmak için su hatırlatmasını kapat.'); return; }
    if (!on && times.water.length >= MAX_WATER) { toast(`En çok ${MAX_WATER} saat seçebilirsin.`); return; }
    changeTimes({ ...times, water: on ? times.water.filter((x) => x !== h) : [...times.water, h].sort((a, b) => a - b) });
  };
  useEffect(() => {
    const on = () => setSettings(getReminderSettings());
    window.addEventListener(REMINDERS_EVENT, on);
    return () => window.removeEventListener(REMINDERS_EVENT, on);
  }, []);

  const toggle = async (key: keyof ReminderSettings) => {
    const next = { ...settings, [key]: !settings[key] };
    if (next[key]) {
      const granted = await requestReminderPermission().catch(() => false);
      if (!granted) {
        toast.error('Bildirim izni verilmedi. Telefon/tarayıcı ayarlarından açabilirsin.');
        return;
      }
    }
    setSettings(next);
    await saveReminderSettings(next);
    onChange?.();
  };

  return (
    <div className="bg-[#15181F] p-5 rounded-3xl border border-white/5 space-y-3">
      <h3 className="text-base font-bold text-white">Filiz'in hatırlatmaları</h3>
      <div className="coach-stage" data-small>
        <div className="coach-mascot"><Mascot /></div>
        <p className="coach-bubble">Ne zaman haber vereyim? Seç, gerisi bende.</p>
      </div>
      {ITEMS.map((it) => (
        <button
          key={it.key}
          type="button" role="switch" aria-checked={!!settings[it.key]}
          onClick={() => toggle(it.key)}
          className="w-full flex items-center justify-between gap-3 bg-black/20 border border-white/5 rounded-2xl p-3 text-left cursor-pointer hover:border-white/10"
        >
          <div className="flex items-center gap-3">
            <it.icon className={`w-5 h-5 ${it.color}`} />
            <div>
              <p className="text-sm text-white font-bold">{it.title}</p>
              <p className="text-[10px] text-gray-500">{it.desc}</p>
            </div>
          </div>
          <span className={`w-10 h-6 rounded-full p-0.5 transition-all ${settings[it.key] ? 'bg-emerald-500' : 'bg-gray-700'}`}>
            <span className={`block w-5 h-5 rounded-full bg-white transition-all ${settings[it.key] ? 'translate-x-4' : ''}`} />
          </span>
        </button>
      ))}
      {settings.water && (
        <fieldset className="remind-times">
          <legend>Su saatleri</legend>
          <div>
            {Array.from({ length: 24 }, (_, i) => (i + 6) % 24).filter((h) => !isQuiet(times, h) || times.water.includes(h)).map((h) => (
              <button key={h} type="button" aria-pressed={times.water.includes(h)} data-quiet={isQuiet(times, h) || undefined} onClick={() => toggleHour(h)}>{clock(h)}</button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className="remind-times">
        <legend>Sessiz saatler</legend>
        <p>Bu aralıkta hatırlatma göndermem. Sahur, iftar ve set arası bildirimleri yine gelir.</p>
        <div>
          {(['quietFrom', 'quietTo'] as const).map((k) => (
            <label key={k}>
              <span>{k === 'quietFrom' ? 'Başlangıç' : 'Bitiş'}</span>
              <select value={times[k]} onChange={(e) => changeTimes({ ...times, [k]: Number(e.target.value) })}>
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{clock(h)}</option>)}
              </select>
            </label>
          ))}
        </div>
        {times.quietFrom === times.quietTo && <p>İki saat aynı olduğu için sessiz saat kapalı.</p>}
      </fieldset>
      {!shouldShowRamadanCard() && (
        showRamadan ? (
          <RamadanCard calorieGoal={calorieGoal} />
        ) : (
          <button
            type="button"
            onClick={() => setShowRamadan(true)}
            className="w-full flex items-center gap-3 bg-black/20 border border-white/5 rounded-2xl p-3 text-left cursor-pointer hover:border-white/10"
          >
            <Moon className="w-5 h-5 text-amber-300" aria-hidden />
            <div>
              <p className="text-sm text-white font-bold">Ramazan modu</p>
              <p className="text-[10px] text-gray-500">İl seç: sahur/iftar vakti ve oruçta hatırlatmaları sustur</p>
            </div>
          </button>
        )
      )}
      {!remindersSupportBackground() && (
        <p className="text-[10px] text-gray-500">Web sürümünde bildirimler yalnızca sayfa açıkken gelir; mobil uygulamada uygulama kapalıyken de gelir.</p>
      )}
    </div>
  );
}

// Ana ekranda su/adım eklenince yeniden çizilmesin: prop'ları değişmedikçe atlanır
export default memo(RemindersCard);
