// Profil > Hesap ve gizlilik: metinler ve hesabın kalıcı silinmesi (KVKK m.7, Google Play şartı)
import { t } from '../i18n';
import { useState } from 'react';
import { ShieldCheck, Trash2, FileText, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { KVKK_URL, PRIVACY_URL, deleteAccountAndData } from '../utils/account';
import { auth } from '../firebase';
import { pullLogs } from '../utils/logStore';
import { readWeights } from '../utils/weightLog';
import { PARTS, readMeasures } from '../utils/measurements';
import { CSV_HEADER, allLogs, buildCsv } from '../utils/exportData';
import { isShareCancel, shareFile } from '../utils/shareFile';
import { readBlocked, unblockUser } from '../utils/blockList';

export default function AccountPrivacyCard() {
  const [step, setStep] = useState<0 | 1>(0);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [blocked, setBlocked] = useState(readBlocked);

  // Kayıtların tablo dosyası: önce hesaptaki son 1 yıl cihaza alınır, dosya telefonda hazırlanır
  const exportCsv = async () => {
    setExporting(true);
    try {
      const uid = auth.currentUser?.uid;
      if (uid) await pullLogs(uid, 365).catch(() => { /* çevrimdışı: cihazdakiler */ });
      const weights = readWeights().filter((w) => w.iso && Number.isFinite(w.weight)).map((w) => ({ iso: w.iso!, kg: w.weight }));
      const csv = buildCsv(allLogs(), weights, CSV_HEADER.map((h) => t(h)), { food: t('Öğün'), exercise: t('Egzersiz'), day: t('Gün'), weight: t('Tartı') },
        readMeasures().map((m) => ({ iso: m.iso, text: PARTS.flatMap((p) => (m.v[p.id] != null ? [`${t(p.name)} ${m.v[p.id]} cm`] : [])).join(', ') })), t('Ölçü'));
      const d = new Date();
      const name = `yemekgym-kayitlar-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.csv`;
      await shareFile(name, new TextEncoder().encode(csv), 'text/csv', t('YemekGym kayıtlarım'));
    } catch (e: any) {
      if (!isShareCancel(e)) toast.error('Dosya hazırlanamadı. Tekrar dene.');
    } finally { setExporting(false); }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await deleteAccountAndData();
      toast.success('Hesabın ve tüm verilerin silindi.');
    } catch (e: any) {
      toast.error(e?.message || 'Hesap silinemedi. Tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-[#15181F] border border-white/5 rounded-3xl p-6 space-y-4">
      <h3 className="font-black text-white flex items-center gap-2">
        <ShieldCheck className="w-5 h-5 text-emerald-400" /> Hesap ve gizlilik
      </h3>
      <div className="flex flex-wrap gap-2">
        <a href={KVKK_URL} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl bg-white/5 text-xs font-bold text-gray-200 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5" /> KVKK Aydınlatma Metni
        </a>
        <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl bg-white/5 text-xs font-bold text-gray-200 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5" /> Gizlilik Politikası
        </a>
      </div>

      <button
        type="button"
        onClick={exportCsv}
        disabled={exporting}
        className="w-full py-3 rounded-xl bg-white/5 text-gray-200 font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
      >
        <Download className="w-4 h-4" /> {exporting ? 'Hazırlanıyor…' : 'Kayıtlarımı indir (tablo)'}
      </button>
      <p className="text-[11px] text-gray-500 -mt-2">Öğün, egzersiz, su, adım ve tartı kayıtların (hesabındaki son 1 yıl). Excel ve Google E-Tablolar açar.</p>

      {blocked.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-gray-200">Engellediğin kişiler</h4>
          {blocked.map((b) => (
            <div key={b.uid} className="flex items-center justify-between gap-2 rounded-xl bg-white/5 pl-3 pr-1">
              <span data-i18n-skip className="text-xs text-gray-200 truncate">{b.name}</span>
              <button type="button" onClick={() => setBlocked(unblockUser(b.uid))} className="min-h-[44px] px-3 text-xs font-bold text-emerald-400 shrink-0">Engeli kaldır</button>
            </div>
          ))}
        </div>
      )}

      {step === 0 ? (
        <button
          type="button"
          onClick={() => setStep(1)}
          className="w-full py-3 rounded-xl bg-rose-500/10 text-rose-500 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" /> Hesabımı ve verilerimi sil
        </button>
      ) : (
        <div className="space-y-3 p-4 rounded-2xl border border-rose-500/30 bg-rose-500/5">
          <p className="text-xs text-gray-300 leading-relaxed">
            Hesabın, profilin, tüm günlük kayıtların, paylaştığın tarifler, arkadaşlık istekleri ve liderlik kaydın
            <b> kalıcı olarak</b> silinir. Bu işlem geri alınamaz. Onaylamak için aşağıya <b>SİL</b> yaz.
          </p>
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="SİL"
            className="w-full bg-[#0A0C10] border border-white/10 rounded-xl py-2.5 px-3 text-sm text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setStep(0); setTyped(''); }} className="py-2.5 rounded-xl bg-white/5 text-gray-200 text-xs font-bold cursor-pointer">
              Vazgeç
            </button>
            <button
              type="button"
              disabled={busy || !['SİL', t('SİL')].includes(typed.trim().toLocaleUpperCase('tr-TR'))}
              onClick={remove}
              className="py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              {busy ? 'Siliniyor…' : 'Kalıcı olarak sil'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
