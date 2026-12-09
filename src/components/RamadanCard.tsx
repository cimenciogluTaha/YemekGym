// Ramazan modu kartı: il seçimi, bugünün imsak/iftar vakti, sahur hatırlatması, kalori bölüşümü.
// Mod varsayılan kapalıdır; oruç tutmayan kullanıcının su hatırlatmaları susmasın diye kendiliğinden açılmaz.
import { useEffect, useMemo, useState, memo } from 'react';
import { Moon, Sunset, Sunrise, Info } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  CITIES_SORTED, cityByPlate, dayTimes, ymd, ramadanDay, daysUntilRamadan, splitCalories,
  getRamadanSettings, saveRamadanSettings, RAMADAN_EVENT, type RamadanSettings,
} from '../utils/ramadan';
import { requestReminderPermission, scheduleRamadan } from '../utils/reminders';
import { LOCALE } from '../i18n';
import TurkeyOnly from './TurkeyOnly';

/** Ana ekranda gösterilmeli mi: mod açık ya da Ramazan'a 45 günden az var. */
export function shouldShowRamadanCard(now = new Date()): boolean {
  const s = getRamadanSettings();
  if (s.enabled) return true;
  const until = daysUntilRamadan(now, s.dayShift);
  return until !== null && until <= 45;
}

function RamadanCard({ calorieGoal }: { calorieGoal: number }) {
  const [s, setS] = useState<RamadanSettings>(() => getRamadanSettings());
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const onChange = () => setS(getRamadanSettings());
    window.addEventListener(RAMADAN_EVENT, onChange);
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => { window.removeEventListener(RAMADAN_EVENT, onChange); clearInterval(t); };
  }, []);

  const city = cityByPlate(s.plate);
  const today = useMemo(() => dayTimes(ymd(now), city), [now.toDateString(), city.plate]); // eslint-disable-line react-hooks/exhaustive-deps
  const rDay = ramadanDay(now, s.dayShift);
  const until = daysUntilRamadan(now, s.dayShift);
  const split = splitCalories(calorieGoal);

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const fasting = s.enabled && rDay !== null && nowMin >= today.imsakMin && nowMin < today.iftarMin;
  const left = fasting ? today.iftarMin - nowMin : 0;

  const update = async (next: RamadanSettings) => {
    if (next.enabled && !s.enabled && next.sahurLeadMin > 0) {
      const ok = await requestReminderPermission().catch(() => false);
      if (!ok) toast('Bildirim izni yok: vakitler gösterilir ama sahur/iftar bildirimi gelmez.');
    }
    setS(next);
    saveRamadanSettings(next);
    scheduleRamadan().catch(() => {});
  };

  return (
    <div className="bg-[#15181F] p-5 rounded-3xl border border-white/5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xs uppercase tracking-widest text-gray-400 font-semibold flex items-center gap-2">
            <Moon className="w-4 h-4 text-amber-300" /> Ramazan modu
          </h3>
          <p className="text-[11px] text-gray-500 mt-1">
            {rDay !== null ? `Ramazan'ın ${rDay}. günü` : until !== null ? `Ramazan'a ${until} gün var` : 'Oruç günlerinde sahur/iftar vakitleri ve hatırlatmalar'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={s.enabled}
          aria-label="Ramazan modu"
          onClick={() => update({ ...s, enabled: !s.enabled })}
          className={`shrink-0 w-11 h-6 rounded-full p-0.5 transition-all ${s.enabled ? 'bg-amber-400' : 'bg-gray-700'}`}
        >
          <span className={`block w-5 h-5 rounded-full bg-white transition-all ${s.enabled ? 'translate-x-5' : ''}`} />
        </button>
      </div>

      <TurkeyOnly text="Türkiye'ye özel: vakitler yalnızca Türkiye'deki iller için hesaplanır." />

      <label className="flex items-center justify-between gap-3 text-xs text-gray-300">
        <span>İl</span>
        <select
          value={s.plate}
          onChange={(e) => update({ ...s, plate: Number(e.target.value) })}
          className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-white text-sm"
          aria-label="İl seç"
        >
          {CITIES_SORTED.map((c) => <option key={c.plate} value={c.plate}>{c.name}</option>)}
        </select>
      </label>

      <div className="grid grid-cols-2 gap-2">
        <div className="bg-black/20 border border-white/5 rounded-2xl p-3">
          <p className="text-[10px] text-gray-500 flex items-center gap-1"><Sunrise className="w-3.5 h-3.5 text-sky-300" aria-hidden /> İmsak (sahur biter)</p>
          <p className="text-xl font-black text-white tabular-nums">{today.imsak}</p>
        </div>
        <div className="bg-black/20 border border-white/5 rounded-2xl p-3">
          <p className="text-[10px] text-gray-500 flex items-center gap-1"><Sunset className="w-3.5 h-3.5 text-amber-300" aria-hidden /> İftar (akşam)</p>
          <p className="text-xl font-black text-white tabular-nums">{today.iftar}</p>
        </div>
      </div>

      {fasting && (
        <p className="text-sm text-amber-200 font-bold" aria-live="polite">
          İftara {Math.floor(left / 60) > 0 ? `${Math.floor(left / 60)} sa ` : ''}{left % 60} dk kaldı
        </p>
      )}

      {s.enabled && (
        <>
          <label className="flex items-center justify-between gap-3 text-xs text-gray-300">
            <span>Sahur hatırlatması</span>
            <select
              value={s.sahurLeadMin}
              onChange={(e) => update({ ...s, sahurLeadMin: Number(e.target.value) })}
              className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-white text-sm"
              aria-label="Sahur hatırlatması"
            >
              <option value={0}>Kapalı</option>
              <option value={30}>İmsaktan 30 dk önce</option>
              <option value={45}>İmsaktan 45 dk önce</option>
              <option value={60}>İmsaktan 1 saat önce</option>
              <option value={90}>İmsaktan 1,5 saat önce</option>
            </select>
          </label>

          <div className="bg-black/20 border border-white/5 rounded-2xl p-3 text-xs text-gray-300 space-y-1">
            <p className="text-white font-bold">Günlük {calorieGoal.toLocaleString(LOCALE)} kcal hedefin</p>
            <p>Sahur: ~{split.sahur.toLocaleString(LOCALE)} kcal · protein, yulaf, yumurta, peynir; tuzu az tut.</p>
            <p>İftar ve sonrası: ~{split.iftar.toLocaleString(LOCALE)} kcal · su ve çorbayla başla, ana yemeği 10–15 dk sonra ye.</p>
            <p>Su: iftarla sahur arasında parça parça (her saat 1–2 bardak).</p>
          </div>

          <label className="flex items-center justify-between gap-3 text-[11px] text-gray-400">
            <span>Takvim düzeltmesi (Diyanet ile 1 gün fark varsa)</span>
            <select
              value={s.dayShift}
              onChange={(e) => update({ ...s, dayShift: Number(e.target.value) })}
              className="bg-black/30 border border-white/10 rounded-xl px-2 py-1.5 text-white text-xs"
              aria-label="Takvim düzeltmesi"
            >
              <option value={-1}>1 gün erken</option>
              <option value={0}>Yok</option>
              <option value={1}>1 gün geç</option>
            </select>
          </label>
          <p className="text-[11px] text-gray-500">Açıkken oruç saatlerine denk gelen su, öğün, protein ve hareket hatırlatmaları gönderilmez; su hatırlatmaları iftarla sahur arasına alınır.</p>
        </>
      )}

      <p className="flex items-start gap-1.5 text-[10px] text-gray-500">
        <Info className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden />
        Vakitler Diyanet'in yöntemiyle il merkezi için telefonda hesaplanır; ilçelerde birkaç dakika fark olabilir. Bildirimler pil tasarrufu nedeniyle gecikebilir. Kesin vakit için Diyanet takvimini esas al.
      </p>
    </div>
  );
}

// Ana ekranda su/adım eklenince yeniden çizilmesin: prop'ları değişmedikçe atlanır
export default memo(RamadanCard);
