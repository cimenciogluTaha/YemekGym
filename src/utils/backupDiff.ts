// Bulut yedeği için saf yardımcılar (Firebase'siz, test edilebilir)

/** Buluttakinden farklı (yeni ya da değişmiş) yerel anahtarlar */
export function changedKeys(cloud: Record<string, string>, local: Record<string, string>): string[] {
  return Object.keys(local).filter((k) => cloud[k] !== local[k]);
}

/** Belgenin yaklaşık boyutu (bayt): anahtar + değer uzunlukları */
export const approxSize = (data: Record<string, string>) =>
  Object.entries(data).reduce((t, [k, v]) => t + k.length + v.length + 4, 0);
