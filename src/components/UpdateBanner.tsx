import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { checkForUpdate, openApkDownload, skipUpdate, type UpdateInfo } from '../utils/updateCheck';

/** Yeni APK varsa üstte küçük bir uyarı. */
export default function UpdateBanner() {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  useEffect(() => {
    const t = setTimeout(() => { checkForUpdate().then(setInfo); }, 4000); // açılışı yavaşlatmasın
    return () => clearTimeout(t);
  }, []);
  if (!info) return null;
  return (
    <div className="rounded-2xl border border-emerald-400/30 bg-[#15181F] p-3 flex items-center gap-3" role="status">
      <Download className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-white">Yeni sürüm hazır</p>
        <p className="text-xs text-gray-400">İndirip kurunca uygulama güncellenir; verilerin korunur.</p>
      </div>
      <button type="button" onClick={openApkDownload} className="px-3 py-2 rounded-xl bg-emerald-500 text-black text-xs font-extrabold shrink-0">İndir</button>
      <button type="button" aria-label="Sonra" onClick={() => { skipUpdate(info.latest); setInfo(null); }} className="p-1 text-gray-500 shrink-0"><X className="w-4 h-4" /></button>
    </div>
  );
}
