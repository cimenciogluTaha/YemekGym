import { useSyncExternalStore } from 'react';
import { parseFiliz, type FilizState, type Outfit } from './filizCore';

const KEY = 'yemekgym_filiz';
const EVENT = 'yemekgym:filiz';
let raw: string | null | undefined;
let state: FilizState = { best: 0, wear: null };

export function getFiliz(): FilizState {
  const now = localStorage.getItem(KEY);
  if (now !== raw) { raw = now; state = parseFiliz(now); }
  return state;
}
function save(next: FilizState) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { return; }
  window.dispatchEvent(new Event(EVENT));
}
/** Seri uzadıkça en iyi seriyi yükseltir; hiçbir zaman düşürmez */
export function growFiliz(streak: number) {
  const s = getFiliz();
  if (streak > s.best) save({ ...s, best: streak });
}
export const dressFiliz = (wear: Outfit | null) => save({ ...getFiliz(), wear });

const subscribe = (cb: () => void) => { window.addEventListener(EVENT, cb); return () => window.removeEventListener(EVENT, cb); };
export const useFiliz = () => useSyncExternalStore(subscribe, getFiliz);
