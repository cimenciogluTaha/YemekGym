// KVKK onayı ve hesabın kalıcı olarak silinmesi
import { sealLocalData } from './localOwner';
import { deleteUser, signOut } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocs, increment, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { deleteCloudBackup } from './cloudBackup';
import { auth, db } from '../firebase';
import { LANG_KEY, LANG } from '../i18n';

/** Metinler değişirse sürümü artır: kullanıcılardan yeniden onay istenir. */
export const CONSENT_VERSION = '2026-12-24';
const SITE = 'https://yemek-gym.vercel.app';
// İngilizce sayfalar çeviridir; bağlayıcı olan Türkçe metindir. Biri değişirse diğeri de güncellenmeli.
const SUFFIX = LANG === 'en' ? '-en' : '';
export const KVKK_URL = `${SITE}/kvkk${SUFFIX}.html`;
export const EXPLICIT_CONSENT_URL = `${SITE}/acik-riza${SUFFIX}.html`;
export const PRIVACY_URL = `${SITE}/privacy${SUFFIX}.html`;

export interface KvkkConsent {
  version: string;
  at: string;
  health: boolean;
  transfer: boolean;
  /** Onay ekranının dili (Türkçede yazılmaz) */
  lang?: string;
}

export function newConsent(): KvkkConsent {
  return { version: CONSENT_VERSION, at: new Date().toISOString(), health: true, transfer: true, ...(LANG === 'tr' ? {} : { lang: LANG }) };
}

export function hasValidConsent(data: any): boolean {
  const c = data?.kvkkConsent;
  return !!c && c.version === CONSENT_VERSION && c.health === true && c.transfer === true;
}

export async function saveConsent(): Promise<void> {
  const u = auth.currentUser;
  if (!u) throw new Error('Oturum bulunamadı.');
  await setDoc(doc(db, 'users', u.uid), { uid: u.uid, email: u.email || '', kvkkConsent: newConsent() }, { merge: true });
}

async function deleteWhere(col: string, field: string, uid: string) {
  const snap = await getDocs(query(collection(db, col), where(field, '==', uid)));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
}

/** Kullanıcının tüm tariflere yazdığı yorumları ve kendi tariflerinin yorumlarını siler. */
async function deleteRecipeComments(uid: string) {
  const recipes = await getDocs(collection(db, 'recipes'));
  for (const r of recipes.docs) {
    const own = r.data().authorId === uid;
    const cRef = collection(db, 'recipes', r.id, 'comments');
    const snap = await getDocs(own ? cRef : query(cRef, where('authorId', '==', uid)));
    for (const c of snap.docs) {
      if (own) { await deleteDoc(c.ref); continue; }
      const b = writeBatch(db);
      b.delete(c.ref);
      b.update(r.ref, { comments: increment(-1), lastCommentId: c.id });
      await b.commit();
    }
  }
}

const DELETE_RESULT_KEY = 'hesap_silme_sonucu';

/**
 * Hesabı ve Firestore'daki tüm verisini siler. Önce veriler silinir, en son hesap.
 * Firebase hesap silmek için yakın zamanda giriş ister: bu durumda veriler silinmiş olur,
 * kullanıcıdan çıkış yapıp tekrar girmesi ve yeniden denemesi istenir.
 */
export async function deleteAccountAndData(): Promise<void> {
  const u = auth.currentUser;
  if (!u) throw new Error('Oturum bulunamadı.');
  const uid = u.uid;

  // En başta: başkalarının ortak listelerinden çıkılamazsa (ör. internet yok) hiçbir şey silinmeden durur
  await import('./sharedList').then((m) => m.forgetSharedLists(uid));
  await deleteCloudBackup(uid).catch(() => {});
  // Topluluk fiyat katkıları (paylaşım hiç açılmadıysa sunucuda kayıt yoktur)
  await import('./communityPrices').then((m) => m.deleteContributions()).catch(() => {});
  const logs = await getDocs(collection(db, 'users', uid, 'logs'));
  await Promise.all(logs.docs.map((d) => deleteDoc(d.ref)));
  await deleteRecipeComments(uid);
  await Promise.all([
    deleteWhere('recipes', 'authorId', uid),
    deleteWhere('friendRequests', 'senderId', uid),
    deleteWhere('friendRequests', 'receiverId', uid),
    deleteWhere('duels', 'challengerId', uid),
    deleteWhere('duels', 'challengedId', uid),
    deleteWhere('reports', 'reporterId', uid),
  ]);
  await deleteDoc(doc(db, 'pushTokens', uid)).catch(() => {});
  // Kurallar son 1 dakikada paylaşım yapanın hız damgasını sildirmez: süre dolunca bir kez daha denenir
  const stampDoc = doc(db, 'rateLimits', uid);
  await deleteDoc(stampDoc).catch(async () => {
    await new Promise((r) => setTimeout(r, 61_000));
    await deleteDoc(stampDoc).catch(() => {});
  });
  await deleteDoc(doc(db, 'publicProfiles', uid));
  await deleteDoc(doc(db, 'users', uid));

  // Bu cihazdaki kayıtlar (gelişim fotoğrafları IndexedDB'de)
  await import('./progressPhotos').then((m) => m.deleteAllPhotos(uid)).catch(() => {});
  Object.keys(localStorage).filter((k) => k !== LANG_KEY && (k.startsWith('vitacore_') || k.startsWith('yemekgym_'))).forEach((k) => localStorage.removeItem(k));
  sessionStorage.clear();
  sealLocalData();

  let result = { ok: true, text: 'Hesabın ve tüm verilerin silindi.' };
  try {
    await deleteUser(u);
  } catch (e: any) {
    await signOut(auth).catch(() => {});
    result = { ok: false, text: e?.code === 'auth/requires-recent-login'
      ? 'Verilerin silindi. Hesabın kendisini silmek için güvenlik gereği tekrar giriş yapıp aynı düğmeye bir kez daha basman gerekiyor.'
      : 'Verilerin silindi ama hesabın kapatılamadı. Tekrar giriş yapıp aynı düğmeye bir kez daha bas.' };
  }
  // Silinen kişinin bellekteki kayıtları sıradaki hesaba görünmesin: uygulama baştan açılır, sonuç orada yazılır
  sessionStorage.setItem(DELETE_RESULT_KEY, JSON.stringify(result));
  window.location.reload();
}

/** Hesap silindikten sonraki açılışta gösterilecek sonuç (bir kez). */
export function takeDeleteResult(): { ok: boolean; text: string } | null {
  try {
    const v = sessionStorage.getItem(DELETE_RESULT_KEY);
    sessionStorage.removeItem(DELETE_RESULT_KEY);
    return v ? JSON.parse(v) : null;
  } catch { return null; }
}
