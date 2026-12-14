// Ambalajdaki besin tablosu (fotoğraftan okunan) → 100 g / 100 ml başına değerler.
// Saf fonksiyon (tests/nutritionLabel.test.ts); yapay zekâ çağrısı lib/ai/handlers.ts → readNutritionLabel.

export interface RawLabel {
  readable?: unknown;
  name?: unknown;
  basis?: unknown;
  servingSize?: unknown;
  kcal?: unknown;
  kj?: unknown;
  protein?: unknown;
  carbs?: unknown;
  fat?: unknown;
  fiber?: unknown;
  sugar?: unknown;
  satFat?: unknown;
  salt?: unknown;
}

export interface LabelValues {
  name: string;
  perMl: boolean;
  /** 100 g (ya da 100 ml) başına */
  kcal: number; p: number; c: number; f: number;
  m?: { fiber?: number; sugar?: number; satFat?: number; sodium?: number };
  /** Ambalajda bir porsiyonun ağırlığı yazıyorsa (g/ml) */
  servingGrams?: number;
}

/** Sayı; tabloda yoksa (boş, negatif, sayı değil) undefined. "12,5" gibi virgüllü değerleri de okur. */
const num = (v: unknown): number | undefined => {
  const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : NaN;
  return Number.isFinite(x) && x >= 0 ? x : undefined;
};

const r1 = (x: number) => Math.round(x * 10) / 10;

/**
 * Okunan tabloyu 100 g/ml başına çevirir. Tablo yalnızca porsiyon başınaysa porsiyon ağırlığıyla ölçeklenir;
 * porsiyon ağırlığı yoksa çevrilemez (null). Enerji yalnızca kJ yazıyorsa kcal'e çevrilir.
 * Makrolar 100 g'ı aşamaz ve enerjiyle çok çelişen okuma reddedilir (uydurma değer gösterilmez).
 */
export function normalizeLabel(raw: RawLabel | null | undefined): LabelValues | null {
  if (!raw || !/^e/i.test(String(raw.readable ?? ''))) return null;
  const basis = String(raw.basis ?? '').toLowerCase();
  const perMl = basis.includes('ml');
  const serving = num(raw.servingSize);
  const perServing = basis.includes('porsiyon') || basis.includes('serving');
  let scale = 1;
  if (perServing) {
    if (!serving || serving <= 0 || serving > 2000) return null;
    scale = 100 / serving;
  }
  const kcalRaw = num(raw.kcal) ?? (num(raw.kj) != null ? num(raw.kj)! / 4.184 : undefined);
  const p = num(raw.protein), c = num(raw.carbs), f = num(raw.fat);
  if (kcalRaw == null || p == null || c == null || f == null) return null;

  const kcal = Math.round(kcalRaw * scale);
  const out = { p: r1(p * scale), c: r1(c * scale), f: r1(f * scale) };
  if (kcal <= 0 || kcal > 900 || out.p > 100 || out.c > 100 || out.f > 100 || out.p + out.c + out.f > 101) return null;
  // Makrolardan hesaplanan enerji okunan enerjiyle çok çelişiyorsa okuma güvenilmez (ör. kJ kcal sanılmış)
  const fromMacros = out.p * 4 + out.c * 4 + out.f * 9;
  if (fromMacros > 20 && (kcal > fromMacros * 1.6 + 20 || kcal < fromMacros * 0.55 - 20)) return null;

  const m: NonNullable<LabelValues['m']> = {};
  const fiber = num(raw.fiber), sugar = num(raw.sugar), satFat = num(raw.satFat), salt = num(raw.salt);
  if (fiber != null && fiber * scale <= 100) m.fiber = r1(fiber * scale);
  if (sugar != null && sugar * scale <= out.c + 0.5) m.sugar = r1(sugar * scale);
  if (satFat != null && satFat * scale <= out.f + 0.5) m.satFat = r1(satFat * scale);
  if (salt != null && salt * scale <= 100) m.sodium = Math.round((salt * scale * 1000) / 2.5);

  const name = typeof raw.name === 'string' ? raw.name.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
  return {
    name, perMl, kcal, ...out,
    ...(Object.keys(m).length ? { m } : {}),
    ...(serving && serving <= 2000 ? { servingGrams: Math.round(serving) } : {}),
  };
}
