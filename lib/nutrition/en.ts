// Katalogdaki besinlerin İngilizce adları ve İngilizce metin ayrıştırma (uygulama İngilizceyken).
// Besin değerleri catalog.ts'ten gelir; burada yalnızca ad, eş anlamlı ve ölçü vardır.
// Biçim: anahtar|Ad|eş anlamlı, eş anlamlı (hepsi küçük harf, tekil; çoğul eki kendiliğinden tanınır)
import { CATALOG, type CatalogFood } from "./catalog.js";
import { BY_KEY, resolve, type ResolvedFood } from "./index.js";

const RAW = `
yumurta_haslanmis|Boiled egg|hard-boiled egg, hard boiled egg, soft-boiled egg, egg
yumurta_cig|Raw egg|
yumurta_sahanda|Fried egg|
yumurta_cirpilmis|Scrambled eggs|scrambled egg, omelette, omelet
yumurta_beyazi|Egg white|
beyaz_peynir|Feta-style white cheese|white cheese, feta, feta cheese
mozzarella|Mozzarella|
cheddar|Cheddar cheese|cheddar
kasar|Kashar cheese (provolone values)|kashar, provolone
gouda|Gouda cheese|gouda
parmesan|Parmesan|parmesan cheese
krem_peynir|Cream cheese|
cottage|Cottage cheese|
ricotta|Ricotta|
sut_tam|Whole milk|full-fat milk, full fat milk, milk
sut_yarim|Semi-skimmed milk|2% milk, reduced-fat milk, semi skimmed milk
sut_az|Low-fat milk|skimmed milk, skim milk, low fat milk, 1% milk
yogurt_tam|Plain yogurt (whole milk)|plain yogurt, yogurt, yoghurt
yogurt_az|Low-fat yogurt|low fat yogurt
yogurt_suzme|Greek yogurt (full fat)|greek yogurt, greek yoghurt, strained yogurt
yogurt_suzme_az|Greek yogurt (low fat)|low-fat greek yogurt, low fat greek yogurt, 0% greek yogurt
kefir|Kefir|
krema|Cream|heavy cream, double cream, whipping cream
tereyagi|Butter|
margarin|Margarine|
tavuk_gogus|Chicken breast (cooked)|grilled chicken breast, cooked chicken breast, grilled chicken, chicken breast, chicken
tavuk_gogus_cig|Chicken breast (raw)|raw chicken breast, raw chicken
tavuk_but|Chicken thigh / drumstick (skinless, cooked)|chicken thigh, chicken drumstick, drumstick
tavuk_but_derili|Chicken thigh with skin (cooked)|chicken thigh with skin
hindi_fume|Smoked turkey slices|smoked turkey, turkey slice, deli turkey
kiyma_20|Ground beef (20% fat, cooked)|ground beef, minced beef, beef mince
kiyma_10|Lean ground beef (10% fat, cooked)|lean ground beef, lean minced beef, lean beef mince
kiyma_cig|Ground beef (20% fat, raw)|raw ground beef, raw minced beef
biftek|Steak (grilled)|beef steak, steak, sirloin, tenderloin
kuzu_kiyma|Ground lamb (cooked)|ground lamb, minced lamb, lamb mince
dana_ciger|Beef liver (fried)|beef liver, liver
hindi_kiyma|Ground turkey (cooked)|ground turkey, minced turkey, turkey mince
salam|Beef salami|salami
somon|Salmon (cooked)|grilled salmon, baked salmon, salmon
ton|Canned tuna (in water, drained)|canned tuna, tinned tuna, tuna
hamsi|Anchovies|anchovy
sardalya|Canned sardines (in oil)|canned sardine, sardine
alabalik|Trout (cooked)|trout
levrek|Sea bass / sea bream (cooked)|sea bass, sea bream
uskumru|Mackerel (cooked)|mackerel
morina|Cod / haddock (cooked)|cod, haddock
karides|Shrimp (cooked)|shrimp, prawn
ekmek_beyaz|White bread|bread, baguette
ekmek_tost|Toast bread|toast, sandwich bread
ekmek_tam|Whole wheat bread|wholemeal bread, whole grain bread, wholegrain bread, brown bread
ekmek_cavdar|Rye bread|
pide_lavas|Flatbread / pita (white)|flatbread, pita, pita bread, naan, lavash
tortilla|Tortilla|tortilla wrap
galeta|Crackers|cracker, breadstick
pirinc_haslanmis|White rice (boiled)|boiled rice, cooked rice, white rice, steamed rice, rice
pirinc_cig|White rice (raw)|raw rice, uncooked rice, dry rice
pirinc_esmer|Brown rice (boiled)|brown rice
bulgur_haslanmis|Bulgur (boiled)|boiled bulgur, cooked bulgur, bulgur
bulgur_cig|Bulgur (raw)|raw bulgur, dry bulgur
makarna_haslanmis|Pasta (boiled)|boiled pasta, cooked pasta, pasta, spaghetti, macaroni
makarna_cig|Pasta (dry)|dry pasta, uncooked pasta, raw pasta
eriste|Egg noodles (boiled)|egg noodle, noodle
kuskus|Couscous (cooked)|couscous
kinoa|Quinoa (cooked)|quinoa
arpa|Barley (cooked)|barley, orzo
yulaf|Rolled oats|oat, oatmeal, porridge oat
un|Wheat flour|flour, all-purpose flour, plain flour
misir_unu|Cornmeal|corn flour
misir_gevregi|Corn flakes|cornflake, corn flake, cereal
granola|Granola|muesli
pirinc_patlagi|Rice cake|
patlamis_misir|Popcorn (no oil)|popcorn
mercimek_haslanmis|Lentils (boiled)|boiled lentil, cooked lentil, lentil
mercimek_cig|Red lentils (raw)|raw lentil, dry lentil, red lentil
nohut_haslanmis|Chickpeas (boiled)|boiled chickpea, cooked chickpea, chickpea, garbanzo bean
nohut_cig|Chickpeas (dry)|dry chickpea, raw chickpea
fasulye_kuru_haslanmis|White beans (boiled)|white bean, navy bean, cannellini bean
barbunya_haslanmis|Kidney beans (boiled)|kidney bean, red bean, borlotti bean
bezelye|Green peas (boiled)|green pea, pea
misir_haslanmis|Sweetcorn (boiled / canned)|sweetcorn, sweet corn, corn, corn on the cob
humus|Hummus|houmous
falafel|Falafel|
domates|Tomato|cherry tomato, tomatoes
salatalik|Cucumber|
biber_yesil|Green pepper|green bell pepper
biber_kirmizi|Red pepper|red bell pepper, bell pepper
sogan|Onion|
yesil_sogan|Spring onion|green onion, scallion
sarimsak|Garlic|
havuc|Carrot|
marul|Lettuce / leafy salad|lettuce, romaine, green salad, salad leaves
aysberg|Iceberg lettuce|iceberg
roka|Rocket (arugula)|rocket, arugula
maydanoz|Parsley|
ispanak_pismis|Spinach (boiled)|cooked spinach, boiled spinach
ispanak_cig|Spinach (raw)|raw spinach, baby spinach, spinach
brokoli|Broccoli (boiled)|steamed broccoli, boiled broccoli, broccoli
karnabahar|Cauliflower (boiled)|cauliflower
kabak|Courgette / zucchini (boiled)|zucchini, courgette
patlican|Aubergine / eggplant (cooked, no oil)|eggplant, aubergine
lahana|White cabbage|cabbage
mor_lahana|Red cabbage|
mantar|Mushrooms|mushroom
taze_fasulye|Green beans (boiled)|green bean
pirasa|Leek (boiled)|leek
bamya|Okra (boiled)|okra
turp|Radish|
pancar|Beetroot (boiled)|beetroot, beet
patates_haslanmis|Potato (boiled)|boiled potato, potato, potatoes
patates_firin|Baked potato (with skin)|baked potato, baked potatoes, jacket potato
patates_kizartma|French fries|fries, chips
tatli_patates|Sweet potato (baked)|sweet potato, sweet potatoes
tursu|Pickled cucumber|pickle, gherkin
salca_domates|Tomato paste|tomato puree
avokado|Avocado|
zeytin_siyah|Black olives|black olive, olive
zeytin_yesil|Green olives|green olive
muz|Banana|
elma|Apple|
portakal|Orange|
mandalina|Mandarin|tangerine, clementine
uzum|Grapes|grape
cilek|Strawberries|strawberry
karpuz|Watermelon|
kavun|Melon|cantaloupe, honeydew
seftali|Peach|peaches, nectarine
armut|Pear|
kayisi|Apricot (fresh)|apricot
kayisi_kuru|Dried apricot|
kiraz|Cherries|cherry
incir|Fig (fresh)|fig
incir_kuru|Dried fig|
kivi|Kiwi|kiwi fruit
nar|Pomegranate|
erik|Plum|
kuru_uzum|Raisins|raisin, sultana
hurma|Medjool date|date
ananas|Pineapple|
yaban_mersini|Blueberries|blueberry
limon_suyu|Lemon juice|
badem|Almonds|almond
ceviz|Walnuts|walnut
findik|Hazelnuts|hazelnut
antep_fistigi|Pistachios|pistachio
yer_fistigi|Peanuts (roasted)|peanut
kaju|Cashews|cashew, cashew nut
ay_cekirdegi|Sunflower seeds|sunflower seed
kabak_cekirdegi|Pumpkin seeds|pumpkin seed
susam|Sesame seeds|sesame seed, sesame
chia|Chia seeds|chia seed, chia
keten|Flax seeds|flax seed, flaxseed, linseed
fistik_ezmesi|Peanut butter|
tahin|Tahini|
zeytinyagi|Olive oil|extra virgin olive oil
aycicek_yagi|Sunflower / vegetable oil|sunflower oil, vegetable oil, cooking oil, oil
bal|Honey|
pekmez|Grape molasses|molasses
recel|Jam|marmalade
seker|Sugar|white sugar
esmer_seker|Brown sugar|
mayonez|Mayonnaise|mayo
bitter_cikolata|Dark chocolate (70–85%)|dark chocolate
sutlu_cikolata|Milk chocolate|chocolate
dondurma|Ice cream (plain)|ice cream, vanilla ice cream
kek_cikolatali|Chocolate cake (no frosting)|chocolate cake
biskuvi|Butter biscuits|butter cookie, biscuit, cookie
cips|Potato crisps|crisp, potato chip
cay|Tea (unsweetened)|black tea, tea
kahve|Black coffee (unsweetened)|black coffee, filter coffee, espresso, americano, turkish coffee, coffee
portakal_suyu|Orange juice (fresh)|orange juice
elma_suyu|Apple juice (unsweetened)|apple juice
badem_sutu|Almond milk (unsweetened)|unsweetened almond milk, almond milk
whey|Whey protein powder|protein powder, whey protein, whey
bira|Beer|
sarap_kirmizi|Red wine|wine
mercimek_corbasi|Lentil soup|
pirinc_pilavi|Rice pilaf (with butter)|rice pilaf, pilaf
bulgur_pilavi|Bulgur pilaf|
kuru_fasulye_yemegi|Turkish white bean stew (no meat)|bean stew, white bean stew
menemen|Menemen (Turkish eggs with tomato)|menemen
cacik|Cacik (yogurt with cucumber)|cacik, tzatziki
ayran|Ayran (salted yogurt drink)|ayran
coban_salata|Shepherd's salad (with olive oil)|shepherd's salad, shepherd salad
izgara_kofte|Grilled meatballs (kofte)|grilled meatball, meatball, kofte, kofta
simit|Simit (Turkish bagel)|simit
haslanmis_sebze|Mixed vegetables in olive oil|vegetables in olive oil
tavuk_sote|Chicken sauté with vegetables|chicken saute, chicken sauté
karniyarik|Karniyarik (stuffed aubergine)|karniyarik, stuffed eggplant, stuffed aubergine
musakka|Aubergine moussaka|moussaka, musakka
manti|Manti (Turkish dumplings with yogurt)|manti, turkish dumpling
lahmacun|Lahmacun (Turkish flatbread with meat)|lahmacun
sarma|Stuffed vine leaves (with olive oil)|stuffed vine leaves, stuffed grape leaves, dolma, sarma
kisir|Kisir (bulgur salad)|kisir, bulgur salad
mercimek_koftesi|Lentil patties|lentil patty, lentil kofte
etli_nohut|Chickpea stew with meat|chickpea stew
zy_taze_fasulye|Green beans in olive oil|
peynirli_borek|Cheese borek (filo pie)|cheese borek, borek
ispanakli_borek|Spinach borek (filo pie)|spinach borek
sigara_boregi|Cheese filo rolls (sigara borek)|sigara borek, cheese filo roll
gozleme|Cheese gozleme (stuffed flatbread)|gozleme
ezogelin|Ezogelin soup (red lentil and bulgur)|ezogelin soup, ezogelin
yayla_corbasi|Yogurt soup|
sutlac|Rice pudding|`;

const NAMES: Record<string, { n: string; a: string[] }> = {};
for (const line of RAW.trim().split("\n")) {
  const [k, n, a = ""] = line.split("|");
  NAMES[k] = { n, a: a.split(",").map((x) => x.trim()).filter(Boolean) };
}

/** Besinin İngilizce adı (yoksa Türkçe adı) */
export const enName = (f: CatalogFood): string => NAMES[f.k]?.n ?? f.n;

/** Katalogun İngilizce adlı kopyası (tarif oluşturucudaki arama ve liste için) */
export const catalogEn = (): CatalogFood[] => CATALOG.map((f) => (NAMES[f.k] ? { ...f, n: NAMES[f.k].n, a: NAMES[f.k].a } : f));

// ─── İngilizce metin ayrıştırma ──────────────────────────────────
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const clean = (s: string) => s.toLowerCase().replace(/\s*\(.*?\)/g, "").trim();
const ALIASES: [RegExp, CatalogFood, number][] = Object.entries(NAMES).flatMap(([k, v]) =>
  [...new Set([clean(v.n), ...v.a])].filter((a) => !a.includes("/")).map((a) =>
    [new RegExp(`(^|[^a-z])${esc(a)}(?:s|es)?(?=[^a-z]|$)`, "g"), BY_KEY[k], a.length] as [RegExp, CatalogFood, number]));

const NUM_WORDS: Record<string, number> = {
  "one and a half": 1.5, "half a": 0.5, "half an": 0.5, half: 0.5, "a quarter": 0.25, "a couple of": 2, a: 1, an: 1,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
// Birim → katalogdaki ev ölçüsü ve/veya ml ya da gram karşılığı
const UNITS: Record<string, { g?: number; ml?: number; u?: string; k?: number; label: string }> = {
  g: { g: 1, label: "g" }, gr: { g: 1, label: "g" }, gram: { g: 1, label: "g" }, kg: { g: 1000, label: "kg" },
  oz: { g: 28.35, label: "oz" }, ounce: { g: 28.35, label: "oz" }, lb: { g: 453.6, label: "lb" }, pound: { g: 453.6, label: "lb" },
  ml: { ml: 1, label: "ml" }, cl: { ml: 10, label: "cl" }, l: { ml: 1000, label: "l" }, liter: { ml: 1000, label: "l" }, litre: { ml: 1000, label: "l" },
  cup: { u: "su bardağı", k: 1.2, ml: 240, label: "cup" }, glass: { u: "su bardağı", ml: 200, label: "glass" }, mug: { ml: 240, label: "mug" },
  tbsp: { u: "yemek kaşığı", ml: 15, label: "tbsp" }, tablespoon: { u: "yemek kaşığı", ml: 15, label: "tbsp" },
  tsp: { u: "yemek kaşığı", k: 1 / 3, ml: 5, label: "tsp" }, teaspoon: { u: "yemek kaşığı", k: 1 / 3, ml: 5, label: "tsp" },
  slice: { u: "dilim", label: "slice" }, piece: { u: "adet", label: "piece" }, clove: { u: "diş", label: "clove" },
  bowl: { u: "kase", ml: 250, label: "bowl" }, plate: { u: "tabak", label: "plate" }, serving: { u: "porsiyon", label: "serving" }, portion: { u: "porsiyon", label: "serving" },
  handful: { u: "avuç", label: "handful" }, scoop: { u: "ölçek", label: "scoop" }, can: { u: "kutu", label: "can" }, bottle: { u: "şişe", label: "bottle" },
  square: { u: "kare", label: "square" }, bunch: { u: "demet", label: "bunch" },
};
const UNIT_ALT = Object.keys(UNITS).sort((a, b) => b.length - a.length).join("|");
const NUM_ALT = Object.keys(NUM_WORDS).sort((a, b) => b.length - a.length).join("|");
const NUM = String.raw`(\d+\s+\d\/\d|\d\/\d|\d+(?:\.\d+)?|${NUM_ALT})`;
const SIZE = String.raw`(?:(?:small|medium|large|big|medium-sized|fresh|whole)\s+)*`;
const BEFORE = new RegExp(String.raw`(?:^|[^a-z\d.])${NUM}\s*(?:(${UNIT_ALT})(?:s|es)?\.?\s+(?:of\s+)?)?${SIZE}$`);
const AFTER = new RegExp(String.raw`^\s*[:(,-]?\s*${NUM}\s*(${UNIT_ALT})(?:s|es)?\b`);

function toNum(x: string): number {
  const m = /^(?:(\d+)\s+)?(\d)\/(\d)$/.exec(x);
  if (m) return (m[1] ? Number(m[1]) : 0) + Number(m[2]) / Number(m[3]);
  return NUM_WORDS[x] ?? Number(x);
}

function grams(food: CatalogFood, amount: number, unit?: string): number | null {
  if (!unit) return food.u.adet ? amount * food.u.adet : food.u.porsiyon ? amount * food.u.porsiyon : null;
  const x = UNITS[unit];
  if (x.g) return amount * x.g;
  if (x.u && food.u[x.u] != null) return amount * food.u[x.u] * (x.k ?? 1);
  if (x.ml) return amount * x.ml * (food.d ?? 1);
  if (x.u === "tabak" && food.u.porsiyon) return amount * food.u.porsiyon * 1.3;
  return null;
}

/** En sonda biten, eşitse en uzun eşleşme ("chicken soup" → soup; "egg white" → egg white) */
function find(seg: string) {
  let best: { food: CatalogFood; start: number; end: number; len: number } | undefined;
  for (const [re, food, len] of ALIASES) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(seg))) {
      const end = m.index + m[0].length, start = m.index + m[1].length;
      if (!best || end > best.end || (end === best.end && len > best.len)) best = { food, start, end, len };
      if (re.lastIndex === m.index) re.lastIndex++;
    }
  }
  return best;
}

/** "2 slices", "1 slice"; kısaltmalar (g, ml, tbsp) aynen */
const plural = (label: string, n: number) => (n > 1 && label.length > 3 && label !== "tbsp" || n > 1 && label === "cup" ? label + (/(ch)$/.test(label) ? "es" : "s") : label);

const fmt = (n: number) => String(Math.round(n * 100) / 100);

/** İngilizce metni tablodan ayrıştırır; parseWithCatalog ile aynı sonuç biçimi. */
export function parseWithCatalogEn(text: string): { foods: ResolvedFood[]; unmatched: string[]; notes: string[]; confident: boolean } {
  const foods: ResolvedFood[] = [], unmatched: string[] = [], notes: string[] = [];
  let confident = true;
  const low = text.toLowerCase().replace(/(\d),(\d)/g, "$1.$2").replace(/½/g, " 1/2").replace(/¼/g, " 1/4").replace(/[’]/g, "'");
  const segments = low
    .replace(/\b(i|had|ate|drank|have|eaten|today|for breakfast|for lunch|for dinner|this morning|as a snack)\b/g, " ")
    .replace(/one and a half/g, "1.5")
    .split(/[,;\n+&]|\band\b|\bwith\b|\bplus\b/)
    .map((s) => s.replace(/\s+/g, " ").trim().replace(/^[-•*]\s*/, ""))
    .filter((s) => s.length > 1);
  for (const seg of segments) {
    const hit = find(seg);
    if (!hit) { unmatched.push(seg); continue; }
    const { food } = hit;
    const name = enName(food);
    const before = seg.slice(0, hit.start), after = seg.slice(hit.end);
    const b = BEFORE.exec(before);
    const a = b ? null : AFTER.exec(after);
    const q = b ?? a;
    // Miktar ve yiyecek dışında sözcük kaldıysa ("chicken curry" gibi) tabloya güvenilmez
    const rest = (b ? before.slice(0, b.index) : before) + " " + (a ? after.slice(a[0].length) : after);
    if (!q || /[a-z]{2,}/.test(rest)) confident = false;
    let g: number | null = null, label = name;
    if (q) {
      const amount = toNum(q[1]), unit = q[2];
      g = amount > 0 ? grams(food, amount, unit) : null;
      label = `${fmt(amount)} ${unit ? plural(UNITS[unit].label, amount) + " " : "× "}${name}`;
    }
    if (g == null) {
      const u = food.u.adet ? ["adet", "piece"] : food.u.porsiyon ? ["porsiyon", "serving"] : food.u.dilim ? ["dilim", "slice"] : null;
      g = u ? food.u[u[0]] : 100;
      label = `${u ? `1 ${u[1]}` : "100 g"} ${name}`;
      notes.push(`Amount of ${name} wasn't clear; ${u ? `1 ${u[1]}` : "100 g"} (${Math.round(g)} g) was assumed`);
    }
    foods.push(resolve(food, g, `${label} (≈${Math.round(g)} g)`));
  }
  if (!foods.length || unmatched.length || notes.length || /\b(half of it|most of|some of|without|except|a bit|a little)\b/.test(low)) confident = false;
  return { foods, unmatched, notes, confident };
}
