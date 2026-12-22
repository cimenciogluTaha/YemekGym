// Ortak alışveriş listesinin saf (Firebase'siz, test edilebilir) kısmı.
// Ürün belgede "0Süt" / "1Süt" (alındı) metni olarak durur. Başka bir üyenin yazdığı veri burada temizlenir:
// metin olmayan, boş ya da fazla uzun olan atlanır/kısaltılır.
import type { ShoppingItem } from './pantry';

export const MAX_SHARED_ITEMS = 150;
export const MAX_PEOPLE = 6; // firestore.rules ile aynı (sahip dahil)
const MAX_NAME = 70; // 150 × 71 < 12000 (firestore.rules)
export const SHARED_GROUP = 'Ortak liste';

// eslint-disable-next-line no-control-regex
const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

export const encodeItem = (name: string, done: boolean) => (done ? '1' : '0') + clean(name);

export function decodeItems(raw: unknown): ShoppingItem[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  return Object.entries(raw as Record<string, unknown>)
    .filter((e): e is [string, string] => typeof e[1] === 'string' && /^[a-z0-9]{1,40}$/.test(e[0]) && /^[01]/.test(e[1]))
    .map(([id, v]) => ({ id, recipeName: SHARED_GROUP, name: clean(v.slice(1)), completed: v[0] === '1' }))
    .filter((i) => i.name)
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .slice(0, MAX_SHARED_ITEMS);
}

/** Zamana göre sıralı, yalnızca [a-z0-9] içeren kimlik */
export function newItemId(i = 0, now = Date.now(), rnd = Math.random()): string {
  return now.toString(36).padStart(9, '0') + i.toString(36).padStart(2, '0') + Math.floor(rnd * 36 ** 4).toString(36).padStart(4, '0');
}

export interface SharedList { id: string; members: string[]; invited: string[]; items: ShoppingItem[] }

const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)).slice(0, MAX_PEOPLE) : []);
export function decodeList(id: string, d: any): SharedList {
  return { id, members: ids(d?.members), invited: ids(d?.invited), items: decodeItems(d?.items) };
}
