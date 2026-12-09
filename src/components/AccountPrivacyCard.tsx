// Profil > Hesap ve gizlilik: metinler ve hesabın kalıcı silinmesi (KVKK m.7, Google Play şartı)
import { t } from '../i18n';
import { useState } from 'react';
import { ShieldCheck, Trash2, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { KVKK_URL, PRIVACY_URL, deleteAccountAndData } from '../utils/account';

export default function AccountPrivacyCard() {
  const [step, setStep] = useState<0 | 1>(0);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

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
