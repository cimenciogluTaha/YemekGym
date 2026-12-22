// Canlı seansta set temposu: figürün evresi ve sayaç aynı saatten hesaplanır, çizim dursa da (arka plan) kaymaz.
// Sayaç yalnızca tempo rehberidir; yapılan tekrar olarak kaydedilmez, seti kullanıcı işaretler.
export const REP_SEC = 3.6;
/** "Seti başlat"tan ilk tekrara kadar geri sayım */
export const LEAD_SEC = 3;

export type Pace = { stage: 'lead'; left: number } | { stage: 'go' | 'done'; n: number };

/** sec: başlatmadan beri geçen süre (duraklamalar hariç). target yoksa ("Max") saymaya devam eder. */
export function paceAt(sec: number, target: number | null, timed: boolean): Pace {
  if (sec < LEAD_SEC) return { stage: 'lead', left: Math.max(1, Math.ceil(LEAD_SEC - Math.max(0, sec))) };
  // 1e-6: 3,6'nın katlarında kayan nokta yüzünden bir tekrar eksik sayılmasın
  const n = Math.floor((sec - LEAD_SEC) / (timed ? 1 : REP_SEC) + 1e-6);
  return target && n >= target ? { stage: 'done', n: target } : { stage: 'go', n };
}

/** "3 Set x 30-45 Saniye" → 45, "2 x 1 dk" → 60; süre yazmıyorsa null */
export function holdSeconds(s: string): number | null {
  const m = (s || '').toLocaleLowerCase('tr-TR').match(/(\d+)(?:\s*[-–]\s*(\d+))?\s*(saniye|sn|seconds?|secs?|sec|s|dakika|dk|minutes?|mins?)(?![a-zçğıöşü])/);
  if (!m) return null;
  const v = +(m[2] || m[1]) * (/^(d|m)/.test(m[3]) ? 60 : 1);
  return v > 0 ? Math.min(600, v) : null;
}

/** "12 Tekrar (her bacak)" gibi iki tarafa ayrı yapılan setler */
export const perSide = (s: string): boolean => /her (bir )?(bacak|kol|taraf|yan)|(each|per) (leg|arm|side)|\/ ?(yan|taraf|bacak|kol|side|leg|arm)/i.test(s || '');
