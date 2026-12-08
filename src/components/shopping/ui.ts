import { LOCALE } from '../../i18n';
// Alışveriş & Kiler ekranlarının ortak sınıfları
export const card = 'bg-[#121620] border border-white/5 rounded-3xl p-5 shadow-xl';
export const btn = 'flex items-center justify-center gap-1.5 rounded-xl font-bold text-xs px-3 py-2.5 cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed';
export const field = 'w-full bg-[#0F1117] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-500';
export const tl = (n: number) => `${n.toLocaleString(LOCALE, { maximumFractionDigits: 2 })} TL`;
