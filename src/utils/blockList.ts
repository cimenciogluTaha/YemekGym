// Engellenen kişiler ve şikâyet edilip gizlenen içerikler (cihazda; bulut yedeğine girer)
export const BLOCKED_KEY = 'yemekgym_blocked';
export const HIDDEN_KEY = 'yemekgym_hidden_posts';
const MAX = 500;

export interface Blocked { uid: string; name: string }

const read = (key: string): unknown[] => {
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};

export const readBlocked = (): Blocked[] =>
  read(BLOCKED_KEY).filter((b: any): b is Blocked => !!b && typeof b.uid === 'string' && typeof b.name === 'string');

export function blockUser(uid: string, name: string): Blocked[] {
  const next = [{ uid, name: name.slice(0, 60) }, ...readBlocked().filter((b) => b.uid !== uid)].slice(0, MAX);
  localStorage.setItem(BLOCKED_KEY, JSON.stringify(next));
  return next;
}

export function unblockUser(uid: string): Blocked[] {
  const next = readBlocked().filter((b) => b.uid !== uid);
  localStorage.setItem(BLOCKED_KEY, JSON.stringify(next));
  return next;
}

/** İçerik kimliği: tarif için tarifin, yorum için yorumun kimliği */
export const readHidden = (): string[] => read(HIDDEN_KEY).filter((x): x is string => typeof x === 'string');

export function hideContent(id: string): string[] {
  const next = [id, ...readHidden().filter((x) => x !== id)].slice(0, MAX);
  localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
  return next;
}
