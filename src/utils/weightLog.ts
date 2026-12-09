// Tartı kayıtları: Biyometrik Grafikler ve haftalık program ekranı aynı listeyi kullanır.
import type { WeightPoint } from './progress';

const KEY = 'vitacore_weight_history';
/** Yaklaşık 6 aylık geçmiş */
const MAX = 180;

export function readWeights(): WeightPoint[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Virgüllü ya da noktalı girişi okur; 30–250 kg dışını reddeder */
export function parseWeight(s: string): number | null {
  const v = Math.round(parseFloat(s.trim().replace(',', '.')) * 10) / 10;
  return v > 30 && v <= 250 ? v : null;
}

/** Bugünün tartısını ekler; bugün kayıt varsa günceller */
export function upsertWeight(history: WeightPoint[], weight: number, now = new Date()): WeightPoint[] {
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getDate()} ${now.toLocaleString('tr-TR', { month: 'short' })}`;
  const iso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const i = history.findIndex((h) => (h.iso ? h.iso === iso : h.date === date));
  if (i > -1) return history.map((h, k) => (k === i ? { ...h, weight, iso } : h));
  return [...history, { date, weight, iso }].slice(-MAX);
}

export function recordWeight(weight: number): WeightPoint[] {
  const next = upsertWeight(readWeights(), weight);
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
