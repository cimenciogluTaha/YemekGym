// Yönetici paneli yardımcıları. Yetki istemcide DEĞİL, Firestore kurallarında denetlenir
// (firestore.rules → isAdmin: konsoldan oluşturulan admins/{uid} belgesi + doğrulanmış e-posta).
// Buradaki isAdmin sorgusu yalnızca paneli göstermek içindir; sahte "true" hiçbir yetki vermez.
import {
  collection, doc, getDoc, getDocs, getCountFromServer, query, orderBy, limit, where,
  setDoc, updateDoc, deleteDoc, writeBatch, increment, serverTimestamp, startAt, endAt, documentId, arrayRemove,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { genInviteCode, premiumDaysAfter } from './entitlement';
export { genInviteCode, describeEntitlement } from './entitlement';

export async function checkIsAdmin(uid: string): Promise<boolean> {
  try { return (await getDoc(doc(db, 'admins', uid))).exists(); } catch { return false; }
}

export async function fetchStats() {
  const c = async (q: any) => { try { return (await getCountFromServer(q)).data().count; } catch { return null; } };
  const [users, entitlements, recipes, errors, codes] = await Promise.all([
    c(collection(db, 'publicProfiles')),
    c(collection(db, 'entitlements')),
    c(collection(db, 'recipes')),
    c(collection(db, 'clientErrors')),
    c(collection(db, 'inviteCodes')),
  ]);
  return { users, entitlements, recipes, errors, codes };
}

export interface UserRow { uid: string; name: string; score?: number; streak?: number }

/** Görünen ada göre arama (ön ek, büyük/küçük harf duyarlı) ya da tam kullanıcı kimliği. */
export async function searchUsers(text: string): Promise<UserRow[]> {
  const t = text.trim();
  if (!t) return [];
  const rows = new Map<string, UserRow>();
  const add = (d: any) => rows.set(d.id, { uid: d.id, name: d.data().displayName || '(adsız)', score: d.data().score, streak: d.data().streak });
  if (/^[A-Za-z0-9_-]{20,128}$/.test(t)) {
    const d = await getDoc(doc(db, 'publicProfiles', t));
    if (d.exists()) add(d); else rows.set(t, { uid: t, name: '(liderlik profili yok)' });
  }
  const variants = Array.from(new Set([t, t[0].toLocaleUpperCase('tr-TR') + t.slice(1)]));
  for (const v of variants) {
    const s = await getDocs(query(collection(db, 'publicProfiles'), orderBy('displayName'), startAt(v), endAt(v + ''), limit(20)));
    s.forEach(add);
  }
  return [...rows.values()];
}

export async function getEntitlement(uid: string): Promise<any | null> {
  const d = await getDoc(doc(db, 'entitlements', uid));
  return d.exists() ? d.data() : null;
}

/** Premium ekle (addDays > 0: kalan süreye eklenir, en çok 400 gün) ya da geri al (0).
 *  Başlangıç her zaman sunucu saatidir (kural); deneme hakkı bilgisi korunur. Dönen değer: yeni toplam gün. */
export async function setPremium(uid: string, addDays: number): Promise<number> {
  const me = auth.currentUser?.uid;
  if (!me) throw new Error('Giriş yok');
  const cur = await getEntitlement(uid);
  const days = premiumDaysAfter(cur, addDays);
  await setDoc(doc(db, 'entitlements', uid), {
    plan: 'premium', startedAt: serverTimestamp(), days,
    trialUsed: cur ? cur.trialUsed === true : false, grantedBy: me,
  });
  return days;
}

export interface EntRow { uid: string; name: string; data: any }

/** Son başlayan haklar (en çok 50) ve sahiplerinin görünen adı. */
export async function listEntitlements(): Promise<EntRow[]> {
  const s = await getDocs(query(collection(db, 'entitlements'), orderBy('startedAt', 'desc'), limit(50)));
  const ids = s.docs.map(d => d.id);
  const names = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 30) {
    const chunk = ids.slice(i, i + 30);
    const p = await getDocs(query(collection(db, 'publicProfiles'), where(documentId(), 'in', chunk)));
    p.forEach(d => names.set(d.id, d.data().displayName || '(adsız)'));
  }
  return s.docs.map(d => ({ uid: d.id, name: names.get(d.id) || '—', data: d.data() }));
}

export interface CodeRow { id: string; days: number; maxUses: number; uses: number; note?: string; createdAt?: number }

export async function listCodes(): Promise<CodeRow[]> {
  const s = await getDocs(collection(db, 'inviteCodes'));
  return s.docs.map(d => {
    const x = d.data();
    return { id: d.id, days: x.days, maxUses: x.maxUses, uses: x.uses ?? 0, note: x.note, createdAt: x.createdAt?.toMillis?.() };
  }).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export async function createCode(days: number, maxUses: number, note: string): Promise<string> {
  const id = genInviteCode();
  const data: Record<string, unknown> = { days: Math.round(days), maxUses: Math.round(maxUses), uses: 0, createdAt: serverTimestamp() };
  const n = note.trim().slice(0, 80);
  if (n) data.note = n;
  await setDoc(doc(db, 'inviteCodes', id), data);
  return id;
}

export const deleteCode = (id: string) => deleteDoc(doc(db, 'inviteCodes', id));

export interface ErrRow { id: string; message: string; stack: string; where: string; page: string; platform: string; version: string; at?: number }

export async function listErrors(): Promise<ErrRow[]> {
  const s = await getDocs(query(collection(db, 'clientErrors'), orderBy('at', 'desc'), limit(50)));
  return s.docs.map(d => { const x = d.data(); return { id: d.id, ...x, at: x.at?.toMillis?.() } as ErrRow; });
}

export async function deleteErrors(ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += 400) {
    const b = writeBatch(db);
    ids.slice(i, i + 400).forEach(id => b.delete(doc(db, 'clientErrors', id)));
    await b.commit();
  }
}

export interface RecipeRow { id: string; title: string; description: string; author: string; authorId: string; comments: number; likes: number; createdAt?: number }

export async function listRecipes(): Promise<RecipeRow[]> {
  const s = await getDocs(query(collection(db, 'recipes'), orderBy('createdAt', 'desc'), limit(30)));
  return s.docs.map(d => { const x = d.data(); return {
    id: d.id, title: x.title || '', description: x.description || '', author: x.author || '—', authorId: x.authorId || '',
    comments: x.comments || 0, likes: x.likes || 0, createdAt: x.createdAt?.toMillis?.(),
  }; });
}

export interface CommentRow { id: string; author: string; text: string }

export async function listComments(recipeId: string): Promise<CommentRow[]> {
  const s = await getDocs(query(collection(db, 'recipes', recipeId, 'comments'), orderBy('createdAt', 'asc'), limit(200)));
  return s.docs.map(d => ({ id: d.id, author: d.data().author || '—', text: d.data().text || '' }));
}

/** Tek yorum: sayaçla aynı işlemde silinir (kural commentCounterOk). */
export async function deleteComment(recipeId: string, commentId: string): Promise<void> {
  // Eski sürümde tarif belgesine gömülü yorum: listeden aslıyla çıkarılır
  const r = await getDoc(doc(db, 'recipes', recipeId));
  const old = (Array.isArray(r.data()?.commentsList) ? r.data()!.commentsList : []).find((c: any) => c?.id === commentId);
  if (old) { await updateDoc(r.ref, { commentsList: arrayRemove(old), comments: increment(-1) }); return; }
  const b = writeBatch(db);
  b.delete(doc(db, 'recipes', recipeId, 'comments', commentId));
  b.update(doc(db, 'recipes', recipeId), { comments: increment(-1), lastCommentId: commentId });
  await b.commit();
}

/** Tarif: önce yorumları (tarif silinince yorum kuralı tarifi okuyamaz), sonra tarifin kendisi. */
export async function deleteRecipe(recipeId: string): Promise<void> {
  for (;;) {
    const s = await getDocs(query(collection(db, 'recipes', recipeId, 'comments'), limit(100)));
    if (s.empty) break;
    const b = writeBatch(db);
    s.docs.forEach(d => b.delete(d.ref));
    await b.commit();
  }
  await deleteDoc(doc(db, 'recipes', recipeId));
}

export interface ReportRow { id: string; recipeId: string; commentId: string; reason: string; at?: number; kind: 'tarif' | 'yorum'; author: string; text: string; gone: boolean }

/** Son şikâyetler, şikâyet edilen içeriğin kendisiyle (silinmişse gone). Şikâyet edenin kimliği panele taşınmaz. */
export async function listReports(): Promise<ReportRow[]> {
  const s = await getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(50)));
  return Promise.all(s.docs.map(async (d): Promise<ReportRow> => {
    const x = d.data();
    const r = await getDoc(doc(db, 'recipes', x.recipeId));
    let author = '—', text = '', gone = !r.exists();
    if (r.exists() && !x.commentId) { author = r.data().author; text = `${r.data().title}: ${r.data().description}`; }
    if (r.exists() && x.commentId) {
      const c = await getDoc(doc(db, 'recipes', x.recipeId, 'comments', x.commentId));
      const old = (Array.isArray(r.data().commentsList) ? r.data().commentsList : []).find((k: any) => k?.id === x.commentId);
      const v: any = c.exists() ? c.data() : old;
      gone = !v; if (v) { author = v.author; text = v.text; }
    }
    return { id: d.id, recipeId: x.recipeId, commentId: x.commentId, reason: x.reason, at: x.createdAt?.toMillis?.(), kind: x.commentId ? 'yorum' : 'tarif', author: String(author), text: String(text).slice(0, 600), gone };
  }));
}

export const closeReport = (id: string) => deleteDoc(doc(db, 'reports', id));
