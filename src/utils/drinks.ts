// Kafein ve alkol: kayıtlı içeceklerin ADINDAN tahmin. Ad tanınmazsa hiçbir şey sayılmaz (uydurma değer yok).
// Miktar yazılmadıysa 1 porsiyon sayılır. Kafein porsiyon başına yaklaşık (EFSA 2015; USDA).
// Yetişkin için güvenli üst sınır günde 400 mg.
import type { FoodLogItem } from '../types';

// Sözcük başı/sonu: "Çikolata" kola, "Kahverengi pirinç" kahve, "Çaydanlık" çay sayılmaz
const CAFFEINE: [RegExp, number][] = [
  [/kafeinsiz|decaf/iu, 0],
  [/(?<!\p{L})(enerji içeceği|red ?bull|monster|energy drink)/iu, 80],
  [/(?<!\p{L})(türk kahvesi|turkish coffee)/iu, 60],
  [/(?<!\p{L})espresso/iu, 63],
  [/(?<!\p{L})(yeşil çay|green tea)(?!\p{L})/iu, 30],
  [/(?<!\p{L})(kola|cola|pepsi)(?!\p{L})/iu, 34],
  [/(?<!\p{L})(kahve(?!rengi|li|lı)|coffee|latte|cappuccino|americano|mocha|nescafe|filtre kahve)/iu, 90],
  [/(?<!\p{L})(çay|tea)(?!\p{L})/iu, 35],
];
const ALCOHOL = /(?<!\p{L})(bira|şarap|rakı|viski|votka|cin|likör|kokteyl|tekila|beer|wine|whisky|whiskey|vodka|gin|cocktail|tequila|raki)(?!\p{L})/iu;

/** Ad başındaki adet: "2 çay", "3x espresso", "2 bardak çay" */
const count = (name: string) => {
  const m = /^\s*(\d{1,2})\s*(x|×|adet|bardak|fincan|kupa|cup|cups)?\s/i.exec(name);
  return m ? Math.min(10, Math.max(1, Number(m[1]))) : 1;
};

export function caffeineOf(name: string): number {
  for (const [re, mg] of CAFFEINE) if (re.test(name)) return mg * count(name);
  return 0;
}
export const isAlcohol = (name: string) => ALCOHOL.test(name);

export const CAFFEINE_LIMIT = 400;

export function drinksToday(foods: FoodLogItem[]) {
  const caf = foods.map((f) => ({ f, mg: caffeineOf(f.name) })).filter((x) => x.mg > 0);
  const alc = foods.filter((f) => isAlcohol(f.name));
  const last = caf.map((x) => x.f.time).filter(Boolean).sort().pop() ?? null;
  return {
    caffeine: caf.reduce((a, x) => a + x.mg, 0),
    caffeineItems: caf.length,
    lastCaffeine: last,
    alcoholItems: alc.length,
    alcoholKcal: Math.round(alc.reduce((a, f) => a + (Number(f.calories) || 0), 0)),
  };
}
