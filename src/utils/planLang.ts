// Program metinlerini yapay zekâ yazar; uygulama dili sonradan değişirse sözlükle çevrilemez.
interface PlanText { isAI: boolean; lang?: string; plan: { summary?: string; days: { tip?: string; meals: { name: string }[] }[] } }

/** Kayıtlı program uygulamanın şu anki dilinden farklı bir dilde mi? Standart şablon sözlükle çevrildiği için sayılmaz. */
export function planInOtherLanguage(saved: PlanText, lang: 'tr' | 'en'): boolean {
  if (!saved.isAI) return false;
  if (saved.lang) return saved.lang !== lang;
  // Eski kayıtlarda dil yazmıyor: metinlerin en az dörtte birinde Türkçe harf varsa Türkçedir
  const texts = [saved.plan.summary, ...saved.plan.days.flatMap((d) => [d.tip, ...d.meals.map((m) => m.name)])].filter(Boolean) as string[];
  if (!texts.length) return false;
  const tr = texts.filter((s) => /[çğışöüÇĞİŞÖÜ]/.test(s)).length / texts.length >= 0.25;
  return (tr ? 'tr' : 'en') !== lang;
}
