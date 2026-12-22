// Market modu: ürünleri reyonlara ayırır. Tablo telefondadır; sunucuya ya da yapay zekâya gitmez.
import { simplifyName } from './pantry';

/** Marketteki olağan gezi sırası; soğuk ve donuk ürünler sona kalır */
export const AISLES = ['Meyve & Sebze', 'Fırın', 'Bakliyat & Makarna', 'Kahvaltılık', 'Yağ, Sos & Baharat', 'Atıştırmalık', 'İçecek', 'Temizlik & Ev', 'Kişisel Bakım', 'Et, Tavuk & Balık', 'Süt & Yumurta', 'Donuk', 'Diğer'] as const;
export type Aisle = (typeof AISLES)[number];

// Sıra önemli: özel olan önce ("dondurulmuş bezelye" donuktur, "domates salçası" sostur, "elma sirkesi" sostur).
// Kelime BAŞINDA aranır, ek alabilir ("yumurtası"); "=" ile başlayan yalnızca tam kelimedir ("=bal" "balık"a, "=pil" "piliç"e uymaz).
const RULES: [Aisle, RegExp][] = [
  ['Donuk', /dondurma|dondurulmuş|donuk|frozen|ice cream|milföy|=buz/],
  ['Temizlik & Ev', /deterjan|çamaşır|bulaşık|sünger|çöp poşet|poşet|buzdolabı poşet|peçete|kağıt havlu|havlu kağı|tuvalet kağı|streç|folyo|pişirme kağı|=pil|=pili|ampul|temizleyici|yumuşatıcı|detergent|toilet paper|paper towel|napkin|trash bag|sponge/],
  ['Kişisel Bakım', /şampuan|sabun|diş macun|diş fırça|deodorant|=ped|tıraş|duş jeli|ıslak mendil|pamuk|bebek bez|shampoo|soap|toothpaste|razor/],
  ['İçecek', /=suyu|limonata|=soda|kola|gazoz|içecek|=çay|=çayı|kahve|şalgam|ayran|=su|juice|coffee|=tea|=water|cola/],
  ['Yağ, Sos & Baharat', /salça|=sos|=sosu|ketçap|mayonez|hardal|sirke|zeytinyağ|ayçiçek yağ|sıvı yağ|baharat|karabiber|pul biber|kimyon|kekik|tarçın|=tuz|=tuzu|=şeker|=şekeri|bulyon|=oil|sauce|vinegar|spice|=salt|=sugar/],
  ['Kahvaltılık', /zeytin|reçel|=bal|=balı|tahin|pekmez|yulaf|müsli|granola|mısır gevreği|fıstık ezmesi|olive|=jam|honey|=oat|=oats|cereal|peanut butter/],
  ['Atıştırmalık', /cips|bisküvi|çikolata|gofret|kraker|kuruyemiş|badem|ceviz|fındık|fıstık|leblebi|=kek|protein bar|çekirde|kuru üzüm|kuru kayısı|hurma|chips|chocolate|cookie|biscuit|almond|walnut|peanut|nuts/],
  ['Süt & Yumurta', /=süt|=sütü|yumurta|yoğurt|peynir|kaşar|=lor|labne|tereyağ|krema|kaymak|kefir|milk|=egg|=eggs|yogurt|cheese|=butter/],
  ['Et, Tavuk & Balık', /tavuk|piliç|hindi|kıyma|dana|kuzu|=et|=eti|biftek|bonfile|antrikot|köfte|sucuk|salam|sosis|pastırma|balık|balığ|somon|levrek|çipura|hamsi|karides|chicken|beef|turkey|=fish|salmon|tuna|=meat|shrimp/],
  ['Bakliyat & Makarna', /makarna|pirinç|bulgur|mercimek|nohut|kuru fasulye|barbunya|erişte|şehriye|irmik|=un|=unu|nişasta|=maya|kinoa|=rice|=pasta|lentil|chickpea|flour|quinoa/],
  ['Fırın', /ekmek|ekmeğ|simit|lavaş|bazlama|yufka|poğaça|=pide|tortilla|bread|bagel|wrap/],
  ['Meyve & Sebze', /domates|salatalık|biber|soğan|sarımsak|patates|havuç|marul|roka|maydanoz|dereotu|=nane|ıspanak|brokoli|karnabahar|kabak|patlıcan|lahana|pırasa|kereviz|mantar|fasulye|bezelye|bamya|turp|pancar|avokado|limon|elma|=muz|portakal|mandalina|armut|çilek|üzüm|karpuz|kavun|kayısı|şeftali|kiraz|erik|=nar|kivi|ananas|yaban mersini|zencefil|mısır|salata|sebze|meyve|tomato|cucumber|pepper|onion|garlic|potato|carrot|lettuce|spinach|broccoli|zucchini|eggplant|mushroom|lemon|apple|banana|orange|=pear|=pears|strawberr|grape|avocado|fruit|vegetable/],
];
const COMPILED = RULES.map(([a, words]) => [a, new RegExp(words.source.split('|').map((w) => (w[0] === '=' ? `(?:^| )${w.slice(1)}(?= |$)` : `(?:^| )${w}`)).join('|'), 'u')] as const);

export function aisleOf(name: string): Aisle {
  const s = simplifyName(name);
  return COMPILED.find(([, re]) => re.test(s))?.[0] ?? 'Diğer';
}

/** Dolu reyonlar, gezi sırasıyla */
export function byAisle<T extends { name: string }>(items: readonly T[]): { aisle: Aisle; items: T[] }[] {
  const m = new Map<Aisle, T[]>();
  for (const i of items) { const a = aisleOf(i.name); (m.get(a) ?? m.set(a, []).get(a)!).push(i); }
  return AISLES.filter((a) => m.has(a)).map((aisle) => ({ aisle, items: m.get(aisle)! }));
}
