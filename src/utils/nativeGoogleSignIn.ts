// Android/iOS uygulamasında Google ile giriş.
// Firebase'in açılır pencereli girişi (signInWithPopup) uygulama içi WebView'da çalışmaz;
// bunun yerine telefonun kendi Google hesap seçicisinden kimlik belirteci alınıp Firebase'e verilir.
import { Capacitor } from '@capacitor/core';
import { GoogleAuthProvider, signInWithCredential, type UserCredential } from 'firebase/auth';
import { auth } from '../firebase';
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from '../config/mobile';

let initialized = false;

export const isNativeApp = () => Capacitor.isNativePlatform();

/** iPhone'da Google girişi yalnızca iOS istemci kimliği tanımlıysa çalışır */
export const googleSignInAvailable = () => Capacitor.getPlatform() !== 'ios' || !!GOOGLE_IOS_CLIENT_ID;

export async function nativeGoogleSignIn(): Promise<UserCredential> {
  if (!GOOGLE_WEB_CLIENT_ID) {
    throw new Error('Mobil uygulamada Google girişi henüz yapılandırılmadı. Şimdilik e-posta ve şifre ile giriş yapın.');
  }
  const { SocialLogin } = await import('@capgo/capacitor-social-login');
  if (!initialized) {
    await SocialLogin.initialize({
      google: { webClientId: GOOGLE_WEB_CLIENT_ID, ...(GOOGLE_IOS_CLIENT_ID ? { iOSClientId: GOOGLE_IOS_CLIENT_ID, iOSServerClientId: GOOGLE_WEB_CLIENT_ID } : {}), skipAuthOnlyAuthorizationAfterSignIn: true },
    } as any);
    initialized = true;
  }
  let res: any;
  try {
    res = await SocialLogin.login({ provider: 'google', options: {} });
  } catch (e: any) {
    const msg = String(e?.message || e);
    if (/cancel/i.test(msg)) throw new Error('Google girişi iptal edildi.');
    if (/28444|not set up correctly|developer console/i.test(msg)) {
      throw new Error('Google girişi Firebase\'de bu uygulama için henüz etkin değil (SHA-1 kaydı eksik).');
    }
    if (/no credential|no accounts/i.test(msg)) throw new Error('Telefonda oturum açılmış bir Google hesabı bulunamadı.');
    throw new Error('Google girişi başarısız: ' + msg);
  }
  const idToken: string | undefined = res?.result?.idToken;
  if (!idToken) throw new Error('Google kimlik belirteci alınamadı.');
  return signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
}
