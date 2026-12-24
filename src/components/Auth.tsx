import { useState, FormEvent } from 'react';
import '../styles/intro.css';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  sendPasswordResetEmail, 
  signInWithPopup, 
  User as FirebaseUser, updateProfile, sendEmailVerification } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { KVKK_URL, EXPLICIT_CONSENT_URL, newConsent } from '../utils/account';
import { isLeakedPassword } from '../utils/leakedPassword';
import { LANG, setLang } from '../i18n';
import { googleSignInAvailable, isNativeApp, nativeGoogleSignIn } from '../utils/nativeGoogleSignIn';
import { Mail, Lock, User as UserIcon, LogIn, ChevronRight, AlertCircle, Info } from 'lucide-react';

interface AuthProps {
  onAuthSuccess: (user: FirebaseUser) => void;
  triggerNotification: (msg: string) => void;
}

const STRONG_PASSWORD = /^(?=.*[a-zçğıöşü])(?=.*\d).{8,}$/;
const PASSWORD_RULE = 'Şifre en az 8 karakter olmalı ve en az bir küçük harf ile bir rakam içermeli.';
const LEAKED_PASSWORD = 'Bu şifre daha önce başka sitelerden sızmış, kolayca tahmin edilebilir. Lütfen başka bir şifre seç.';

export default function Auth({ onAuthSuccess, triggerNotification }: AuthProps) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [consent, setConsent] = useState(false);
  const [done, setDone] = useState(false);

  // Başarıda düğme onay işaretine dönüşür; kısa bir an gösterip uygulamaya geçilir
  const finish = (u: any) => {
    setDone(true);
    setTimeout(() => onAuthSuccess(u), 650);
  };

  const handleEmailAuth = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    if (!email || (!resetMode && !password)) {
      setError('Lütfen tüm zorunlu alanları doldurun.');
      setLoading(false);
      return;
    }
    // Firebase şifre kuralıyla aynı: en az 8 karakter, en az bir küçük harf ve bir rakam
    if (isSignUp && !resetMode && !STRONG_PASSWORD.test(password)) {
      setError(PASSWORD_RULE);
      setLoading(false);
      return;
    }
    if (isSignUp && !resetMode && !consent) {
      setError('Devam etmek için sağlık verilerinin işlenmesine açık rıza vermen gerekiyor.');
      setLoading(false);
      return;
    }

    if (isSignUp && !resetMode && await isLeakedPassword(password)) {
      setError(LEAKED_PASSWORD);
      setLoading(false);
      return;
    }

    try {
      if (resetMode) {
        // Send password reset
        await sendPasswordResetEmail(auth, email);
        setInfo('Şifre sıfırlama bağlantısı e-postanıza gönderildi.');
        triggerNotification('🔑 Şifre sıfırlama bağlantısı gönderildi.');
      } else if (isSignUp) {
        // Create user
        // Hesap oluşur oluşmaz uygulama ismi okur; kayıtta yazılanı önceden bırak
        if (name.trim()) sessionStorage.setItem('vitacore_pending_name', name.trim().slice(0, 100));
        sessionStorage.setItem('vitacore_pending_consent', '1'); // rıza formda verildi; belge birazdan yazılır
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        const user = credential.user;
        if (name.trim()) {
          localStorage.setItem('vitacore_username', name.trim());
          try { await updateProfile(user, { displayName: name.trim().slice(0, 100) }); } catch { /* isim sonra da girilebilir */ }
        }

        // Sync custom user profile to doc
        const profileData = {
          uid: user.uid,
          email: user.email,
          displayName: name || user.email?.split('@')[0] || 'Kullanıcı',
          createdAt: new Date().toISOString(),
          kvkkConsent: newConsent(),
          // Vücut ölçüleri kullanıcı Profil sekmesinde girene kadar boş kalır (AI uydurma değerlerle kişiselleştirmesin)
        };

        // Yapay zekâ özellikleri doğrulanmış e-posta ister: bağlantıyı hemen gönder
        sendEmailVerification(user).catch((e) => console.warn('Doğrulama e-postası gönderilemedi:', e));

        try {
          await setDoc(doc(db, 'users', user.uid), profileData);
        } catch (fErr) {
          handleFirestoreError(fErr, OperationType.CREATE, `/users/${user.uid}`);
        }

        localStorage.setItem('vitacore_username', profileData.displayName);
        triggerNotification('🎉 Kayıt başarılı! Aramıza hoş geldiniz.');
        finish(user);
      } else {
        // Log in
        const credential = await signInWithEmailAndPassword(auth, email, password);
        triggerNotification('🔒 Giriş başarılı! Profil yüklendi.');
        finish(credential.user);
      }
    } catch (err: any) {
      console.error(err);
      let localizedError = 'Kimlik doğrulama sırasında bir hata oluştu.';
      if (err.code === 'auth/email-already-in-use') {
        localizedError = 'Bu e-posta adresi zaten kullanımda.';
      } else if (err.code === 'auth/wrong-password') {
        localizedError = 'Girdiğiniz şifre hatalı.';
      } else if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
        // Hangi bilginin yanlış olduğu söylenmez (kayıtlı e-postaların tahmin edilmesini önler)
        localizedError = 'E-posta veya şifre hatalı. Hesabın yoksa "Hemen Üye Ol" ile kayıt olabilirsin.';
      } else if (err.code === 'auth/weak-password' || err.code === 'auth/password-does-not-meet-requirements') {
        localizedError = PASSWORD_RULE;
      } else if (err.code === 'auth/too-many-requests') {
        localizedError = 'Çok fazla deneme yapıldı. Güvenliğin için hesap geçici olarak kilitlendi; birkaç dakika sonra tekrar dene.';
      } else if (err.message) {
        localizedError = err.message;
      }
      sessionStorage.removeItem('vitacore_pending_consent');
      setError(localizedError);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setLoading(true);

    try {
      // Uygulama içinde açılır pencere çalışmaz: telefonun kendi Google hesap seçicisini kullan
      const credential = isNativeApp() ? await nativeGoogleSignIn() : await signInWithPopup(auth, googleProvider);
      const user = credential.user;

      // Profil yalnızca ilk girişte oluşturulur; sonraki girişlerde kullanıcının kendi bilgileri EZİLMEZ.
      const profileData = {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email?.split('@')[0] || 'Kullanıcı',
        createdAt: new Date().toISOString(),
      };

      try {
        const existing = await getDoc(doc(db, 'users', user.uid));
        if (!existing.exists()) {
          await setDoc(doc(db, 'users', user.uid), profileData);
        }
      } catch (fErr) {
        // Profil yazılamazsa giriş yine de tamamlanır; hata konsola yazılır.
        console.error('Profil oluşturulamadı:', fErr);
      }

      localStorage.setItem('vitacore_username', profileData.displayName);
      triggerNotification('🚀 Google hesabı ile güvenli giriş sağlandı.');
      finish(user);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Google ile giriş başarısız oldu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="auth-container" className="fixed inset-0 z-50 bg-[#0A0C10]/95 backdrop-blur-md overflow-y-auto flex items-start justify-center p-4 pt-[max(env(safe-area-inset-top),16px)] pb-[max(env(safe-area-inset-bottom),16px)]">
      <div id="auth-card" className="yg-auth-card my-auto w-full max-w-md bg-[#121620] border border-white/5 rounded-3xl p-8 relative overflow-hidden shadow-2xl">
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-emerald-500/10 blur-3xl rounded-full"></div>
        <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-teal-500/10 blur-3xl rounded-full"></div>

        <div className="yg-auth-head text-center mb-8">
          <img
            src="/logo-128.webp"
            alt="YemekGym"
            width={64}
            height={64}
            className="w-16 h-16 rounded-2xl mx-auto mb-4 shadow-lg shadow-emerald-500/20"
          />
          <h2 className="text-2xl font-extrabold text-white tracking-tight">YemekGym</h2>
          <p className="text-gray-400 text-xs mt-1.5">Yapay zekâ destekli beslenme ve spor takibi</p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs flex items-start gap-2 animate-pulse">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div className="mb-5 p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 text-xs flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{info}</span>
          </div>
        )}

        <form onSubmit={handleEmailAuth} className="space-y-4">
          {isSignUp && !resetMode && (
            <div>
              <label htmlFor="auth-name" className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Ad Soyad</label>
              <div className="relative">
                <UserIcon className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-500" />
                <input
                  id="auth-name"
                  autoComplete="name"
                  type="text"
                  placeholder="Adın Soyadın"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#1A1E29] border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500 font-medium"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">E-Posta Adresi</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-500" />
              <input
                id="auth-email"
                autoComplete="email"
                type="email"
                placeholder="ornek@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#1A1E29] border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500 font-medium"
                required
              />
            </div>
          </div>

          {!resetMode && (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label htmlFor="auth-password" className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Şifre</label>
                <button
                  type="button"
                  onClick={() => { setResetMode(true); setError(''); setInfo(''); }}
                  className="text-[10px] font-bold text-emerald-400 hover:underline py-1.5 -my-1.5"
                >
                  Şifremi Unuttum?
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-500" />
                <input
                  id="auth-password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  className="w-full bg-[#1A1E29] border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500 font-medium"
                  required={!resetMode}
                />
              </div>
              {isSignUp && (
                <p className={`text-[11px] mt-1.5 ${password && !STRONG_PASSWORD.test(password) ? 'text-amber-400' : 'text-gray-500'}`}>
                  En az 8 karakter, bir küçük harf ve bir rakam.
                </p>
              )}
            </div>
          )}

          {isSignUp && !resetMode && (
            <div className="space-y-2 text-[11px] leading-relaxed text-gray-400">
              <p>
                Kişisel verilerin, <a href={KVKK_URL} target="_blank" rel="noopener noreferrer" className="text-emerald-400 font-bold underline">Aydınlatma Metni</a>'nde
                anlatıldığı şekilde işlenir.
              </p>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-emerald-500 shrink-0"
                />
                <span>
                  Sağlık verilerimin (kilo, boy, beslenme, adım, uyku, nabız, girersem vücut ölçüleri ve regl) işlenmesine ve hizmet için yurt dışındaki
                  sunuculara aktarılmasına <a href={EXPLICIT_CONSENT_URL} target="_blank" rel="noopener noreferrer" className="text-emerald-400 font-bold underline">açık rıza</a> veriyorum.
                </span>
              </label>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || done}
            aria-busy={loading}
            className={`yg-submit w-full h-[52px] bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-sm rounded-xl shadow-lg shadow-emerald-500/10 flex items-center justify-center gap-2 overflow-hidden whitespace-nowrap ${done ? 'yg-submit--done' : loading ? 'yg-submit--busy' : ''}`}
          >
            {done ? (
              <svg viewBox="0 0 24 24" className="yg-check w-6 h-6" fill="none" stroke="black" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-label="Giriş başarılı">
                <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
              </svg>
            ) : loading ? (
              <div className="w-5 h-5 border-[2.5px] border-black border-t-transparent rounded-full animate-spin"></div>
            ) : resetMode ? (
              'Sıfırlama Bağlantısı Gönder'
            ) : isSignUp ? (
              'Kayıt Ol ve Giriş Yap'
            ) : (
              'Güvenli Giriş Sağla'
            )}
            {!loading && !done && <ChevronRight className="w-4 h-4 text-black" />}
          </button>
        </form>

        {googleSignInAvailable() && <>
        <div className="flex items-center my-6">
          <div className="flex-1 border-t border-white/5"></div>
          <span className="px-3 text-xs text-gray-500 font-bold uppercase tracking-widest font-mono">veya</span>
          <div className="flex-1 border-t border-white/5"></div>
        </div>

        <div className="space-y-3">
          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full py-3 bg-[#1A1E29] hover:bg-[#222736] text-white border border-white/5 font-bold text-xs rounded-xl flex items-center justify-center gap-2.5 transition-all"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22-.19-.63z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            Google ile Giriş Yap
          </button>
          <p className="text-[10px] text-gray-500 text-center leading-relaxed">
            Google ile devam edersen <a href={KVKK_URL} target="_blank" rel="noopener noreferrer" className="underline">Aydınlatma Metni</a>'ni okumuş sayılırsın; açık rıza ilk girişte ayrıca sorulur.
          </p>
        </div>
        </>}

        <div className="mt-6 text-center text-xs text-gray-400">
          {resetMode ? (
            <button
              onClick={() => { setResetMode(false); setError(''); setInfo(''); }}
              className="text-emerald-400 font-bold hover:underline"
            >
              Giriş Ekranına Dön
            </button>
          ) : isSignUp ? (
            <span>
              Zaten hesabınız var mı?{' '}
              <button
                onClick={() => { setIsSignUp(false); setError(''); setInfo(''); }}
                className="text-emerald-400 font-bold hover:underline"
              >
                Giriş Yap
              </button>
            </span>
          ) : (
            <span>
              Henüz üye değil misiniz?{' '}
              <button
                onClick={() => { setIsSignUp(true); setError(''); setInfo(''); }}
                className="text-emerald-400 font-bold hover:underline py-1.5"
              >
                Hemen Üye Ol
              </button>
            </span>
          )}
          {/* Türkçe bilmeyen kişi Profil'e ulaşmadan (onay metninden önce) dili değiştirebilsin */}
          <div className="mt-4" data-i18n-skip>
            <button type="button" onClick={() => setLang(LANG === 'tr' ? 'en' : 'tr')} className="py-1.5 px-3 text-gray-400 hover:underline">
              {LANG === 'tr' ? 'English' : 'Türkçe'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
