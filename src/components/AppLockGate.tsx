import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Fingerprint } from 'lucide-react';
import toast from 'react-hot-toast';
import { appLockSupported, isAppLockOn, setAppLock, unlock, watchAppLock } from '../utils/appLock';

/** Uygulama kilidi açıksa ekranın tamamını örten kilit ekranı. */
export default function AppLockGate() {
  const [locked, setLocked] = useState(() => appLockSupported() && isAppLockOn());
  const busy = useRef(false);

  const tryUnlock = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try { if (await unlock()) setLocked(false); } finally { busy.current = false; }
  }, []);

  useEffect(() => watchAppLock(() => setLocked(true)), []);
  // Kilit ekranı gelince doğrulamayı kendiliğinden başlat
  useEffect(() => { if (locked) { const t = setTimeout(tryUnlock, 350); return () => clearTimeout(t); } }, [locked, tryUnlock]);
  useEffect(() => {
    const f = () => { if (!isAppLockOn()) setLocked(false); };
    window.addEventListener('yemekgym-applock-changed', f);
    return () => window.removeEventListener('yemekgym-applock-changed', f);
  }, []);

  if (!locked) return null;
  // Renkler sabit (tema dönüşümüne takılmasın): kilit ekranı her temada koyu
  return createPortal(
    <div className="fixed inset-0 z-[3000] bg-[#0E1319] flex flex-col items-center justify-center gap-6 p-8 text-center" role="dialog" aria-modal="true" aria-label="Uygulama kilitli">
      <img src="/logo-192.png" alt="" className="w-20 h-20 rounded-3xl" />
      <div>
        <p className="text-lg font-black text-[#F5F7F6]">YemekGym kilitli</p>
        <p className="text-sm text-[#9AA3AE] mt-1">Devam etmek için kimliğini doğrula.</p>
      </div>
      <button type="button" onClick={tryUnlock} className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#34D399] text-[#06140D] font-extrabold">
        <Fingerprint className="w-5 h-5" /> Kilidi aç
      </button>
    </div>,
    document.body,
  );
}

/** Profilde ayar satırı (yalnızca telefon uygulamasında görünür). */
export function AppLockSetting() {
  const [on, setOn] = useState(isAppLockOn);
  const [busy, setBusy] = useState(false);
  if (!appLockSupported()) return null;
  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (await setAppLock(!on)) setOn(!on);
    } catch (e: any) {
      toast.error(e?.message || 'Uygulama kilidi açılamadı.');
    } finally { setBusy(false); }
  };
  return (
    <button type="button" onClick={toggle} disabled={busy}
      className="w-full rounded-2xl border border-white/5 bg-[#15181F] p-4 flex items-center gap-3 text-left">
      <Fingerprint className="w-6 h-6 text-emerald-400 shrink-0" aria-hidden />
      <div className="flex-1">
        <p className="text-sm font-bold text-white">Uygulama kilidi</p>
        <p className="text-xs text-gray-400">Açılışta parmak izi, yüz ya da telefon şifresi sorulur.</p>
      </div>
      <span role="switch" aria-checked={on} className={`w-10 h-6 rounded-full p-0.5 transition-all ${on ? 'bg-emerald-500' : 'bg-gray-700'}`}>
        <span className={`block w-5 h-5 rounded-full bg-white transition-all ${on ? 'translate-x-4' : ''}`} />
      </span>
    </button>
  );
}
