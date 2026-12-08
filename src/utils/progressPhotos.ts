// Gelişim fotoğrafları: YALNIZCA bu cihazda (IndexedDB) tutulur. Buluta, yedeğe ya da yapay zekâya
// gitmez; localStorage'a da yazılmaz (bulut yedeği localStorage anahtarlarını yükler). Android'de
// uygulama verisinin Google yedeği zaten kapalı (allowBackup=false, backup/data-extraction kuralları).
// Aynı telefonda birden fazla hesap olabilir: her kayıt uid ile işaretlenir ve yalnızca sahibine listelenir.

export interface ProgressPhoto {
  id: string;
  uid: string;
  /** Çekim/ekleme zamanı (ms) */
  takenAt: number;
  /** JPEG data URL (en uzun kenar ~1080 px) */
  dataUrl: string;
  /** O günkü kilo (varsa) */
  weight?: number;
  note?: string;
}

const DB_NAME = 'yemekgym_photos';
const STORE = 'photos';
export const MAX_PHOTOS = 120;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const st = db.createObjectStore(STORE, { keyPath: 'id' });
        st.createIndex('uid', 'uid');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (st: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then((db) => new Promise<T | undefined>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const st = t.objectStore(STORE);
    const r = fn(st);
    let result: T | undefined;
    if (r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => { db.close(); resolve(result); };
    t.onerror = () => { db.close(); reject(t.error); };
    t.onabort = () => { db.close(); reject(t.error); };
  }));
}

/** Kullanıcının fotoğrafları, eskiden yeniye. */
export async function listPhotos(uid: string): Promise<ProgressPhoto[]> {
  if (!uid) return [];
  const all = (await tx<ProgressPhoto[]>('readonly', (st) => st.index('uid').getAll(uid))) ?? [];
  return sortPhotos(all);
}

export async function addPhoto(p: Omit<ProgressPhoto, 'id'>): Promise<ProgressPhoto> {
  const photo: ProgressPhoto = { ...p, id: `${p.takenAt}-${Math.random().toString(36).slice(2, 8)}` };
  await tx('readwrite', (st) => st.put(photo));
  return photo;
}

export async function deletePhoto(id: string): Promise<void> {
  await tx('readwrite', (st) => st.delete(id));
}

/** Hesap silinirken: bu kullanıcının bu cihazdaki tüm fotoğrafları. */
export async function deleteAllPhotos(uid: string): Promise<void> {
  if (!uid || typeof indexedDB === 'undefined') return;
  const list = await listPhotos(uid);
  if (!list.length) return;
  await tx('readwrite', (st) => { list.forEach((p) => st.delete(p.id)); });
}

// ─── Saf yardımcılar ─────────────────────────────────────────────
export const sortPhotos = (list: ProgressPhoto[]) => [...list].sort((a, b) => a.takenAt - b.takenAt);

/** Karşılaştırma için varsayılan çift: ilk ve son fotoğraf (en az 2 varsa). */
export function defaultPair(list: ProgressPhoto[]): [ProgressPhoto, ProgressPhoto] | null {
  const s = sortPhotos(list);
  return s.length >= 2 ? [s[0], s[s.length - 1]] : null;
}

/** İki fotoğraf arası süre ve kilo farkı, kullanıcıya gösterilecek kısa metin. */
export function pairSummary(a: ProgressPhoto, b: ProgressPhoto): string {
  const [first, last] = a.takenAt <= b.takenAt ? [a, b] : [b, a];
  const days = Math.round((last.takenAt - first.takenAt) / 86_400_000);
  const span = days >= 14 ? `${Math.round(days / 7)} hafta` : `${days} gün`;
  if (typeof first.weight === 'number' && typeof last.weight === 'number') {
    const d = Math.round((last.weight - first.weight) * 10) / 10;
    const sign = d > 0 ? '+' : '';
    return `${span} arayla · kilo ${sign}${String(d).replace('.', ',')} kg`;
  }
  return `${span} arayla`;
}

/** Son fotoğraftan bu yana 7+ gün geçtiyse yeni fotoğraf önerilir. */
export function photoDue(list: ProgressPhoto[], now = Date.now()): boolean {
  const s = sortPhotos(list);
  return !s.length || now - s[s.length - 1].takenAt >= 7 * 86_400_000;
}
