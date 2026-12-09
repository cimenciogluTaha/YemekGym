// Mobil uygulama ayarları (gizli değildir; istemci kimlikleri herkese açık bilgilerdir).

/**
 * Google girişi için Firebase'in "Web client ID" değeri.
 * Firebase Console → Authentication → Sign-in method → Google → "Web SDK configuration" → Web client ID
 * Android'de Google Credential Manager bu kimliği kullanır; ayrıca Firebase'e Android uygulaması
 * (com.yemekgym.app) yan yükleme imzasının SHA-1 parmak iziyle eklenmiş olmalıdır.
 */
export const GOOGLE_WEB_CLIENT_ID: string =
  ((import.meta as any).env?.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined) ||
  '548968871003-uvoolquc7ets5h1iuvl569mamffv2lto.apps.googleusercontent.com';

/**
 * iOS için ayrı istemci kimliği: Firebase'e iOS uygulaması (com.yemekgym.app) eklenince oluşur. Ayrıca
 * ters çevrilmiş kimlik Info.plist'e URL şeması olarak yazılmalıdır. Boşken iPhone'da Google düğmesi gizlenir.
 * Doldurulursa App Store kuralı gereği Apple ile giriş de eklenmelidir (kural 4.8).
 */
export const GOOGLE_IOS_CLIENT_ID: string = ((import.meta as any).env?.VITE_GOOGLE_IOS_CLIENT_ID as string | undefined) || '';
