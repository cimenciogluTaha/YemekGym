import { useEffect, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { MailCheck } from 'lucide-react';
import { auth } from '../firebase';

/**
 * E-posta/şifre ile kayıt olup adresini doğrulamamış kullanıcılara gösterilir.
 * Yapay zekâ uç noktaları doğrulanmamış hesaplara kapalıdır (sahte hesaplarla kota tüketimini önlemek için).
 */
export default function VerifyEmailBanner() {
  const [needs, setNeeds] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const check = () => {
      const u = auth.currentUser;
      setNeeds(!!u && !u.emailVerified && u.providerData.some((p) => p.providerId === 'password'));
    };
    check();
    const unsub = auth.onAuthStateChanged(check);
    window.addEventListener('yemekgym-verify-email', check);
    return () => { unsub(); window.removeEventListener('yemekgym-verify-email', check); };
  }, []);

  if (!needs) return null;

  const resend = async () => {
    const u = auth.currentUser;
    if (!u || busy) return;
    setBusy(true);
    try {
      await sendEmailVerification(u);
      setMsg(`Bağlantı ${u.email} adresine gönderildi. Spam klasörünü de kontrol et.`);
    } catch (e: any) {
      setMsg(e?.code === 'auth/too-many-requests' ? 'Çok sık denendi. Birkaç dakika sonra tekrar dene.' : 'Gönderilemedi. Biraz sonra tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  // Düğme hesabı doğrulamaz; yalnızca Firebase'e bağlantıya tıklanıp tıklanmadığını sorar (sunucu da ayrıca denetler)
  const recheck = async () => {
    const u = auth.currentUser;
    if (!u || busy) return;
    setBusy(true);
    try {
      await u.reload();
      if (u.emailVerified) {
        await u.getIdToken(true);
        setNeeds(false);
      } else {
        setMsg('Henüz doğrulanmamış görünüyor. E-postadaki bağlantıya tıkladıktan sonra tekrar dene.');
      }
    } catch {
      setMsg('Kontrol edilemedi. İnternet bağlantını kontrol edip tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
      <MailCheck className="w-6 h-6 text-amber-400 shrink-0" aria-hidden />
      <div className="flex-1 text-sm">
        <p className="font-bold text-white">E-posta adresini doğrula</p>
        <p className="text-gray-400 text-xs mt-0.5">{msg || 'Yapay zekâ koç, fotoğraf ve sesli kayıt için e-postandaki doğrulama bağlantısına tıkla.'}</p>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={resend} disabled={busy} className="px-3 py-2 rounded-xl text-xs font-bold bg-white/10 text-white">Tekrar gönder</button>
        <button type="button" onClick={recheck} disabled={busy} className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-400 text-black">Doğrulamayı kontrol et</button>
      </div>
    </div>
  );
}
