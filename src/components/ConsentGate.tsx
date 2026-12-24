// KVKK: sağlık verisi (özel nitelikli kişisel veri) için açık rıza.
// Google ile girenlerden ve bu metinlerden önce kayıt olanlardan bir kez istenir.
import { useState } from 'react';
import { ShieldCheck, LogOut, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import ConsentChecks, { NO_CONSENT, allConsented } from './ConsentChecks';
import { KVKK_URL, deleteAccountAndData, saveConsent } from '../utils/account';

export default function ConsentGate({ onAccepted, onSignOut }: { onAccepted: () => void; onSignOut: () => void }) {
  const [consent, setConsent] = useState(NO_CONSENT);
  const [busy, setBusy] = useState(false);
  const [declined, setDeclined] = useState(false);

  const accept = async () => {
    setBusy(true);
    try {
      await saveConsent();
      onAccepted();
    } catch (e: any) {
      toast.error(e?.message || 'Onay kaydedilemedi. İnternet bağlantını kontrol et.');
    } finally {
      setBusy(false);
    }
  };

  const removeAccount = async () => {
    setBusy(true);
    try {
      await deleteAccountAndData();
      toast.success('Hesabın ve verilerin silindi.');
    } catch (e: any) {
      toast.error(e?.message || 'Hesap silinemedi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div className="w-full sm:max-w-md bg-[#15181F] border border-white/5 rounded-t-3xl sm:rounded-3xl p-6 pb-[calc(env(safe-area-inset-bottom)+24px)] space-y-4 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-black text-white leading-tight">Verilerin hakkında</h2>
        </div>

        {!declined ? (
          <>
            <p className="text-sm text-gray-300 leading-relaxed">
              YemekGym; kilo, boy, beslenme, adım, uyku, nabız ve girersen vücut ölçüleri ile regl kaydı gibi <b>sağlık verilerini</b> işler. Kanun gereği bunun için
              açık rızan gerekiyor. Veriler Google Firebase'de saklanır, yapay zekâ özellikleri için isim ve e-posta olmadan
              yapay zekâ sağlayıcısına gönderilir; bu sunucular yurt dışındadır.
              Regl kayıtların ve vücut ölçülerin yapay zekâya gönderilmez.
            </p>
            <a href={KVKK_URL} target="_blank" rel="noopener noreferrer" className="block text-xs text-emerald-400 font-bold underline">
              Aydınlatma Metni'ni oku
            </a>
            <div className="text-xs text-gray-300">
              <ConsentChecks value={consent} onChange={setConsent} />
              <p className="mt-1">Rızamı istediğim zaman hesabımı silerek geri alabilirim.</p>
            </div>
            <button
              type="button"
              disabled={!allConsented(consent) || busy}
              onClick={accept}
              className="w-full py-3 rounded-xl bg-emerald-500 text-black font-extrabold text-sm disabled:opacity-40 cursor-pointer"
            >
              {busy ? 'Kaydediliyor…' : 'Onayla ve devam et'}
            </button>
            <button type="button" onClick={() => setDeclined(true)} className="w-full py-2 text-xs text-gray-500 font-bold cursor-pointer">
              Onaylamıyorum
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-gray-300 leading-relaxed">
              Uygulamanın temel işlevi sağlık verisi takibi olduğu için rıza olmadan kullanılamıyor. Çıkış yapabilir ya da
              hesabını ve bugüne kadar kaydedilen tüm verilerini kalıcı olarak silebilirsin.
            </p>
            <button type="button" onClick={() => setDeclined(false)} className="w-full py-3 rounded-xl bg-emerald-500 text-black font-extrabold text-sm cursor-pointer">
              Geri dön
            </button>
            <button type="button" onClick={onSignOut} disabled={busy} className="w-full py-3 rounded-xl bg-white/5 text-gray-200 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer">
              <LogOut className="w-4 h-4" /> Çıkış yap
            </button>
            <button type="button" onClick={removeAccount} disabled={busy} className="w-full py-3 rounded-xl bg-rose-500/10 text-rose-500 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer">
              <Trash2 className="w-4 h-4" /> {busy ? 'Siliniyor…' : 'Hesabımı ve verilerimi kalıcı olarak sil'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
