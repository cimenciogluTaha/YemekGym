// Ortak alışveriş listesi: sharedLists/{sahibin kimliği}. Yetkiler firestore.rules'ta denetlenir.
// Her değişiklik yalnızca ilgili ürünü yazar (iki kişi aynı anda işaretlerse birbirini ezmez).
// Dinleme yalnızca liste ekranı açıkken sürer (ücretsiz kota ve pil).
import { useEffect, useMemo, useState } from 'react';
import {
  arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, documentId, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import toast from 'react-hot-toast';
import { auth, db } from '../firebase';
import { markRate, rateWaitMessage, rateWaitSeconds, stampRate } from './rateLimit';
import { addToList } from './pantry';
import { MAX_PEOPLE, MAX_SHARED_ITEMS, SHARED_GROUP, decodeList, encodeItem, newItemId, type SharedList } from './sharedListCore';

const col = () => collection(db, 'sharedLists');
const ref = (id: string) => doc(db, 'sharedLists', id);
const failed = (e: unknown) => { console.warn('[ortak liste]', e); toast.error('Ortak liste güncellenemedi.'); };
// Beklenmez: internet yoksa yazım sırada kalır, ekran hemen güncellenir
const write = (id: string, data: Record<string, unknown>) => { updateDoc(ref(id), { ...data, updatedAt: serverTimestamp() }).catch(failed); };

export interface Person { uid: string; name: string }

async function names(uids: string[]): Promise<Person[]> {
  const out: Person[] = [];
  for (let i = 0; i < uids.length; i += 30) {
    const part = uids.slice(i, i + 30);
    const s = await getDocs(query(collection(db, 'publicProfiles'), where(documentId(), 'in', part)));
    const m = new Map(s.docs.map((d) => [d.id, String(d.data().displayName || '')]));
    part.forEach((uid) => out.push({ uid, name: m.get(uid) || 'Kullanıcı' }));
  }
  return out;
}

/** Kabul edilmiş arkadaşlar (davet penceresi açılınca bir kez okunur) */
export async function loadFriends(): Promise<Person[]> {
  const me = auth.currentUser?.uid;
  if (!me) return [];
  const r = collection(db, 'friendRequests');
  const [a, b] = await Promise.all([getDocs(query(r, where('senderId', '==', me))), getDocs(query(r, where('receiverId', '==', me)))]);
  const ids = new Set<string>();
  a.forEach((d) => { if (d.data().status === 'accepted') ids.add(d.data().receiverId); });
  b.forEach((d) => { if (d.data().status === 'accepted') ids.add(d.data().senderId); });
  ids.delete(me);
  return names([...ids]);
}

export function useSharedLists(active: boolean) {
  const me = auth.currentUser?.uid ?? '';
  const [lists, setLists] = useState<SharedList[] | null>(null);
  const [invites, setInvites] = useState<SharedList[]>([]);
  const [people, setPeople] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!active || !me) return;
    const read = (s: any) => s.docs.map((d: any) => decodeList(d.id, d.data())) as SharedList[];
    // Kendi listem önce gelir
    const un1 = onSnapshot(query(col(), where('members', 'array-contains', me)), (s) => setLists(read(s).sort((a, b) => Number(b.id === me) - Number(a.id === me))), () => setLists([]));
    const un2 = onSnapshot(query(col(), where('invited', 'array-contains', me)), (s) => setInvites(read(s)), () => setInvites([]));
    return () => { un1(); un2(); };
  }, [active, me]);

  const wanted = useMemo(() => [...new Set([...(lists ?? []), ...invites].flatMap((l) => [l.id, ...l.members, ...l.invited]))].filter((u) => u !== me).sort().join(','), [lists, invites, me]);
  useEffect(() => {
    const missing = wanted.split(',').filter((u) => u && !people[u]);
    if (!missing.length) return;
    let live = true;
    names(missing).then((p) => { if (live) setPeople((old) => ({ ...old, ...Object.fromEntries(p.map((x) => [x.uid, x.name])) })); }).catch(() => { /* adlar "Kullanıcı" kalır */ });
    return () => { live = false; };
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps

  return { me, lists, invites, nameOf: (uid: string) => people[uid] || 'Kullanıcı' };
}

export async function createList(): Promise<void> {
  const me = auth.currentUser?.uid;
  if (!me) return;
  await setDoc(ref(me), { members: [me], invited: [], items: {}, updatedAt: serverTimestamp() });
}

/** Eklenen ürün sayısı */
export function addShared(list: SharedList, wantedNames: string[]): number {
  const fresh = addToList(list.items, wantedNames, SHARED_GROUP).slice(list.items.length);
  const room = MAX_SHARED_ITEMS - list.items.length;
  if (fresh.length > room) toast.error(`Ortak liste en çok ${MAX_SHARED_ITEMS} ürün alır.`);
  const take = fresh.slice(0, Math.max(0, room));
  if (take.length) write(list.id, Object.fromEntries(take.map((i, k) => [`items.${newItemId(k)}`, encodeItem(i.name, false)])));
  return take.length;
}
export const toggleShared = (list: SharedList, id: string) => {
  const i = list.items.find((x) => x.id === id);
  if (i) write(list.id, { [`items.${id}`]: encodeItem(i.name, !i.completed) });
};
export const removeShared = (list: SharedList, itemIds: string[]) => {
  if (itemIds.length) write(list.id, Object.fromEntries(itemIds.map((id) => [`items.${id}`, deleteField()])));
};

export async function invite(list: SharedList, uid: string): Promise<boolean> {
  const me = auth.currentUser?.uid;
  if (!me || list.id !== me) return false;
  if (list.members.length + list.invited.length >= MAX_PEOPLE) { toast.error(`Listede en çok ${MAX_PEOPLE} kişi olabilir.`); return false; }
  const wait = rateWaitSeconds('friendAt');
  if (wait) { toast.error(rateWaitMessage(wait)); return false; }
  const b = writeBatch(db);
  b.update(ref(me), { invited: arrayUnion(uid), updatedAt: serverTimestamp() });
  stampRate(b, me, 'friendAt');
  try { await b.commit(); markRate('friendAt'); return true; } catch (e) { failed(e); return false; }
}
export const kick = (list: SharedList, uid: string) => write(list.id, list.members.includes(uid) ? { members: arrayRemove(uid) } : { invited: arrayRemove(uid) });
export const acceptInvite = (list: SharedList) => { const me = auth.currentUser?.uid; if (me) write(list.id, { invited: arrayRemove(me), members: arrayUnion(me) }); };
export const leaveList = (list: SharedList) => { const me = auth.currentUser?.uid; if (me) write(list.id, { invited: arrayRemove(me), members: arrayRemove(me) }); };
export const deleteList = (list: SharedList) => deleteDoc(ref(list.id)).catch(failed);

/** Hesap silinirken: kendi listesi silinir, başkalarının listelerinden çıkılır. */
export async function forgetSharedLists(uid: string): Promise<void> {
  const [m, i] = await Promise.all([getDocs(query(col(), where('members', 'array-contains', uid))), getDocs(query(col(), where('invited', 'array-contains', uid)))]);
  await Promise.all([...m.docs, ...i.docs].map((d) => (d.id === uid ? deleteDoc(d.ref)
    : updateDoc(d.ref, { members: arrayRemove(uid), invited: arrayRemove(uid), updatedAt: serverTimestamp() }))));
}
