// Diyetisyen raporunun A4 sayfaları (canvas). Ekran çevirmeni canvas'ı görmez: her metin t() ile çevrilir.
// Her çizim önce kuyruğa alınır; toplam sayfa sayısı böylece alt bilgiye yazılabilir.
import { t, LANG, LOCALE, pct } from '../i18n';
import { MICRO_META } from './micros';
import type { MonthlyReport, ReportDay } from './monthlyReport';
import type { PdfPage } from './pdf';

export interface ReportPerson { name: string; age?: number; gender?: string; height?: number; targetWeight?: number; macros?: { protein?: number; carbs?: number; fat?: number } }
export interface ReportOptions { note: string; diary: boolean }

const W = 1240, H = 1754, M = 84, CW = W - M * 2, SCALE = 1.5;
const INK = '#1B211D', SOFT = '#5C665F', LINE = '#DDE3DE', GREEN = '#2E5B43', PALE = '#EEF3EF', AMBER = '#B26A00';
type Ctx = CanvasRenderingContext2D;
type Op = (g: Ctx) => void;

const font = (size: number, weight = 400) => `${weight} ${size}px Inter, system-ui, -apple-system, Roboto, sans-serif`;
const num = (v: number, d = 0) => v.toLocaleString(LOCALE, { maximumFractionDigits: d, minimumFractionDigits: 0 });
const val = (v: number | null | undefined, unit = '', d = 0) => (v == null ? '—' : `${num(v, d)}${unit}`);
const dateOf = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const shortDay = (iso: string) => dateOf(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
const longDay = (iso: string) => dateOf(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
const clock = (min: number | null) => (min === null ? '—' : `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min) % 60).padStart(2, '0')}`);

class Pages {
  list: Op[][] = [[]];
  y = M;
  constructor(readonly m: Ctx) {}
  op(f: Op) { this.list[this.list.length - 1].push(f); }
  /** Kalan yer yetmiyorsa yeni sayfa */
  need(h: number) { if (this.y + h > H - 110) { this.list.push([]); this.y = M; return true; } return false; }
  text(s: string, x: number, y: number, size: number, weight = 400, color = INK, align: CanvasTextAlign = 'left') {
    this.op((g) => { g.font = font(size, weight); g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); });
  }
  width(s: string, size: number, weight = 400) { this.m.font = font(size, weight); return this.m.measureText(s).width; }
  fit(s: string, max: number, size: number, weight = 400) {
    if (this.width(s, size, weight) <= max) return s;
    const c = [...s];
    while (c.length && this.width(`${c.join('')}…`, size, weight) > max) c.pop();
    return `${c.join('').trimEnd()}…`;
  }
  wrap(s: string, max: number, size: number) {
    const out: string[] = [];
    for (const para of s.split('\n')) {
      let line = '';
      for (const w of para.split(/\s+/)) {
        const next = line ? `${line} ${w}` : w;
        if (line && this.width(next, size) > max) { out.push(line); line = w; } else line = next;
      }
      out.push(this.fit(line, max, size));
    }
    return out;
  }
  para(s: string, size = 20, color = SOFT, x = M, max = CW) {
    for (const l of this.wrap(s, max, size)) { this.need(size * 1.5); this.text(l, x, this.y + size, size, 400, color); this.y += size * 1.5; }
  }
  title(s: string, need = 120) { this.need(need); this.y += 14; this.text(s, M, this.y + 24, 26, 700, GREEN); this.y += 44; }
  rect(x: number, y: number, w: number, h: number, color: string, r = 0) {
    this.op((g) => { g.fillStyle = color; g.beginPath(); if (r && g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); });
  }
  rule(y: number, x = M, w = CW) { this.rect(x, y, w, 1, LINE); }
}

interface Col { label: string; w: number; right?: boolean }
function table(p: Pages, cols: Col[], rows: string[][], size = 19) {
  const rh = size * 1.75;
  const head = () => {
    p.rect(M, p.y, CW, rh, PALE);
    let x = M;
    for (const c of cols) { p.text(p.fit(c.label, c.w - 16, size - 2, 600), c.right ? x + c.w - 10 : x + 10, p.y + rh * 0.67, size - 2, 600, SOFT, c.right ? 'right' : 'left'); x += c.w; }
    p.y += rh;
  };
  p.need(rh * 3);
  head();
  for (const r of rows) {
    if (p.need(rh)) head();
    let x = M;
    cols.forEach((c, i) => { p.text(p.fit(r[i], c.w - 16, size, i ? 400 : 600), c.right ? x + c.w - 10 : x + 10, p.y + rh * 0.67, size, i ? 400 : 600, INK, c.right ? 'right' : 'left'); x += c.w; });
    p.y += rh;
    p.rule(p.y);
  }
  p.y += 18;
}

function barChart(p: Pages, days: ReportDay[], goal: number | null) {
  const h = 230, top = p.y + 12, base = top + h, left = M + 64, w = CW - 64;
  const max = Math.max(...days.map((d) => d.kcal ?? 0), goal ?? 0) * 1.1 || 1;
  const step = w / days.length;
  const raw = max / 3, mag = 10 ** Math.floor(Math.log10(raw)), tick = ([1, 2, 5, 10].find((k) => k * mag >= raw) ?? 10) * mag;
  for (let v = 0; v <= max; v += tick) { const y = base - (v / max) * h; p.rule(y, left, w); p.text(num(v), left - 10, y + 6, 16, 400, SOFT, 'right'); }
  days.forEach((d, i) => {
    if (d.kcal) p.rect(left + i * step + step * 0.18, base - (d.kcal / max) * h, step * 0.64, (d.kcal / max) * h, GREEN, 4);
    if (i % 5 === 0) p.text(shortDay(d.date), left + i * step + step / 2, base + 24, 16, 400, SOFT, 'center');
  });
  if (goal) {
    const y = base - (goal / max) * h;
    p.op((g) => { g.strokeStyle = AMBER; g.lineWidth = 2.5; g.setLineDash([10, 7]); g.beginPath(); g.moveTo(left, y); g.lineTo(left + w, y); g.stroke(); g.setLineDash([]); });
  }
  p.y = base + 40;
}

function weightChart(p: Pages, r: MonthlyReport) {
  const h = 170, top = p.y + 12, base = top + h, left = M + 64, w = CW - 64 - 30;
  const kg = r.weights.map((x) => x.kg), lo = Math.floor(Math.min(...kg) - 0.5), hi = Math.ceil(Math.max(...kg) + 0.5);
  const at = (x: { iso: string; kg: number }) => [left + 10 + (r.days.findIndex((d) => d.date === x.iso) / Math.max(1, r.days.length - 1)) * (w - 10), base - ((x.kg - lo) / (hi - lo)) * h] as const;
  for (const v of [lo, (lo + hi) / 2, hi]) { const y = base - ((v - lo) / (hi - lo)) * h; p.rule(y, left, w + 30); p.text(num(v, 1), left - 10, y + 6, 16, 400, SOFT, 'right'); }
  const pts = r.weights.map(at);
  p.op((g) => { g.strokeStyle = GREEN; g.lineWidth = 3.5; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); });
  pts.forEach(([x, y]) => p.op((g) => { g.fillStyle = '#fff'; g.strokeStyle = GREEN; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); g.stroke(); }));
  for (const i of [0, pts.length - 1]) p.text(`${num(kg[i], 1)} kg`, pts[i][0], pts[i][1] - 14, 17, 600, INK, i ? 'right' : 'left');
  r.days.forEach((d, i) => { if (i % 5 === 0) p.text(shortDay(d.date), left + 10 + (i / Math.max(1, r.days.length - 1)) * (w - 10), base + 24, 16, 400, SOFT, 'center'); });
  p.y = base + 40;
}

function layout(p: Pages, r: MonthlyReport, who: ReportPerson, o: ReportOptions) {
  const none = t('Kayıt yok');
  p.rect(0, 0, W, 10, GREEN);
  p.text('YemekGym', M, p.y + 8, 22, 700, GREEN);
  p.text(t('Beslenme raporu'), M, p.y + 60, 44, 700);
  p.text(`${longDay(r.from)} – ${longDay(r.to)}`, M, p.y + 96, 22, 400, SOFT);
  const right = [who.age ? t('{n} yaş', { n: who.age }) : '', who.gender ? t(who.gender) : '', who.height ? `${who.height} cm` : ''].filter(Boolean).join(' · ');
  p.text(p.fit(who.name, 420, 26, 600), W - M, p.y + 56, 26, 600, INK, 'right');
  p.text(right, W - M, p.y + 92, 20, 400, SOFT, 'right');
  p.y += 130;

  const total = r.days.length;
  const tiles: [string, string, string][] = [
    [t('Ortalama kalori'), r.kcal === null ? none : `${num(r.kcal)} kcal`, r.goal && r.kcal !== null ? t('Hedef: {n} kcal', { n: num(r.goal) }) : ''],
    [t('Ortalama protein'), r.macro.protein === null ? none : `${num(r.macro.protein)} g`, who.macros?.protein ? t('Hedef: {n} g', { n: num(who.macros.protein) }) : ''],
    [t('Kilo değişimi'), r.weightChange === null ? none : `${r.weightChange > 0 ? '+' : ''}${num(r.weightChange, 1)} kg`, who.targetWeight ? t('Hedef kilo: {n} kg', { n: num(who.targetWeight, 1) }) : ''],
    [t('Öğün kaydı'), `${r.loggedDays} / ${total}`, t('günde kayıt var')],
  ];
  const tw = (CW - 48) / 4;
  tiles.forEach(([a, b, c], i) => {
    const x = M + i * (tw + 16);
    p.rect(x, p.y, tw, 124, PALE, 14);
    p.text(p.fit(a, tw - 36, 18), x + 18, p.y + 34, 18, 400, SOFT);
    p.text(p.fit(b, tw - 36, 30, 700), x + 18, p.y + 74, 30, 700);
    p.text(p.fit(c, tw - 36, 17), x + 18, p.y + 104, 17, 400, SOFT);
  });
  p.y += 136;
  if (r.loggedDays < total) p.para(t('Ortalamalar yalnızca öğün kaydı olan günlerden hesaplandı. Kayıt eksikse gerçek alım daha yüksek olabilir.'), 18);

  p.title(t('Günlük kalori'), 340);
  if (r.loggedDays) {
    barChart(p, r.days, r.goal);
    const parts = [r.goal ? t('Kesikli çizgi: hedef.') : '', r.goal ? t('Hedefin %10 yakınında {a} gün, üstünde {b} gün, altında {c} gün.', { a: r.onGoal, b: r.above, c: r.below }) : '',
      r.weekday !== null && r.weekend !== null ? t('Hafta içi ortalama {a} kcal, hafta sonu {b} kcal.', { a: num(r.weekday), b: num(r.weekend) }) : ''].filter(Boolean);
    if (parts.length) p.para(parts.join(' '), 19);
  } else p.para(none);

  p.title(t('Kilo'), r.weights.length >= 2 ? 290 : 100);
  if (r.weights.length >= 2) {
    weightChart(p, r);
    if (r.weeklyTrend !== null) p.para(t('Eğilim: haftada {n} kg. Tartı sayısı: {k}.', { n: `${r.weeklyTrend > 0 ? '+' : ''}${num(r.weeklyTrend, 1)}`, k: r.weights.length }), 19);
  } else p.para(r.weights.length ? t('Tek tartı var: {n} kg. Değişim için en az iki tartı gerekir.', { n: num(r.weights[0].kg, 1) }) : none);

  p.title(t('Besin dağılımı'), 260);
  if (r.loggedDays) {
    const row = (label: string, k: 'protein' | 'carbs' | 'fat') => {
      const a = r.macro[k], g = Number(who.macros?.[k]) || null;
      return [t(label), val(a, ' g'), val(g, ' g'), a !== null && g ? pct(Math.round((a / g) * 100)) : '—', r.macroPct[k] === null ? '—' : pct(r.macroPct[k]!)];
    };
    table(p, [{ label: t('Besin öğesi'), w: 292 }, { label: t('Günlük ortalama'), w: 200, right: true }, { label: t('Hedef'), w: 180, right: true }, { label: t('Hedefin karşılanması'), w: 200, right: true }, { label: t('Enerji payı'), w: 200, right: true }],
      [row('Protein', 'protein'), row('Karbonhidrat', 'carbs'), row('Yağ', 'fat')]);
  } else p.para(none);

  p.title(t('Alışkanlıklar'), 330);
  const ofDays = (n: number) => t('{n} günün ortalaması', { n });
  table(p, [{ label: t('Alışkanlık'), w: 372 }, { label: t('Değer'), w: 300, right: true }, { label: t('Dayandığı kayıt'), w: 400, right: true }], [
    [t('Su'), r.water === null ? none : `${num(r.water)} ml`, r.waterDays ? ofDays(r.waterDays) : '—'],
    [t('Adım'), r.steps === null ? none : num(r.steps), r.stepsDays ? ofDays(r.stepsDays) : '—'],
    [t('Uyku'), r.sleepH === null ? none : t('{n} saat', { n: num(r.sleepH, 1) }), r.sleepDays ? ofDays(r.sleepDays) : '—'],
    [t('Egzersiz'), r.exerciseDays ? t('toplam {n} dk', { n: num(r.exerciseMin) }) : none, r.exerciseDays ? t('{n} gün', { n: r.exerciseDays }) : '—'],
    [t('İlk ve son öğün saati'), r.firstMeal === null ? none : `${clock(r.firstMeal)} – ${clock(r.lastMeal)}`, r.firstMeal === null ? '—' : t('kayıt saatlerine göre')],
  ]);

  p.title(t('Lif, tuz, vitamin ve mineraller'), 260);
  if (r.micros.length) {
    table(p, [{ label: t('Besin öğesi'), w: 292 }, { label: t('Günlük ortalama'), w: 240, right: true }, { label: t('Referans'), w: 270, right: true }, { label: t('Bilgisi olan kayıt'), w: 270, right: true }],
      r.micros.map((m) => {
        const meta = MICRO_META[m.key], ref = meta.ref(who.gender ?? '', r.goal ?? 0);
        return [t(meta.label), `${num(m.perDay, 1)} ${meta.unit}`, `${meta.kind === 'min' ? '≥' : '≤'} ${num(ref)} ${meta.unit}`, pct(Math.round(m.coverage * 100))];
      }));
    p.para(t('Besin bilgisi olmayan kayıtlar toplama girmez. Son sütundaki oran düşükse gerçek alım daha yüksektir.'), 18);
  } else p.para(none);

  if (r.topFoods.length) {
    p.title(t('En sık yenenler'), 220);
    table(p, [{ label: t('Yiyecek'), w: 672 }, { label: t('Kaç kez'), w: 180, right: true }, { label: t('Ortalama kalori'), w: 220, right: true }], r.topFoods.map((f) => [f.name, String(f.count), `${num(f.kcal)} kcal`]));
  }

  if (o.note.trim()) { p.title(t('Danışanın notu')); p.para(o.note.trim().slice(0, 1500), 21, INK); }
  p.title(t('Diyetisyenin notu'), 260);
  { const y = p.y; p.op((g) => { g.strokeStyle = LINE; g.lineWidth = 2; g.strokeRect(M, y, CW, 190); }); p.y += 205; }

  p.title(t('Gün gün kayıtlar'), 400);
  table(p, [{ label: t('Tarih'), w: 152 }, { label: 'kcal', w: 110, right: true }, { label: t('Protein'), w: 110, right: true }, { label: t('Karb.'), w: 110, right: true }, { label: t('Yağ'), w: 100, right: true }, { label: t('Su (ml)'), w: 120, right: true }, { label: t('Adım'), w: 120, right: true }, { label: t('Uyku (saat)'), w: 130, right: true }, { label: t('Kilo'), w: 120, right: true }],
    r.days.map((d) => [shortDay(d.date), val(d.kcal), val(d.protein), val(d.carbs), val(d.fat), val(d.water), val(d.steps), val(d.sleepH, '', 1), val(d.weight, '', 1)]), 18);

  if (o.diary && r.loggedDays) {
    p.title(t('Yemek günlüğü'), 200);
    for (const d of r.days.filter((x) => x.logged)) {
      // Gün sayfa arasında bölünmesin
      p.need(Math.min(700, 52 + d.foods.length * 27));
      p.text(shortDay(d.date), M, p.y + 22, 20, 700);
      p.text(`${num(d.kcal!)} kcal`, W - M, p.y + 22, 18, 600, SOFT, 'right');
      p.y += 34;
      for (const f of [...d.foods].sort((a, b) => String(a.time).localeCompare(String(b.time)))) {
        p.need(28);
        p.text(String(f.time || '').slice(0, 5), M, p.y + 18, 17, 400, SOFT);
        p.text(p.fit(String(f.name ?? ''), CW - 480, 18), M + 76, p.y + 18, 18);
        p.text(`${num(Number(f.calories) || 0)} kcal · P ${num(Number(f.protein) || 0)} · ${LANG === 'tr' ? 'K' : 'C'} ${num(Number(f.carbs) || 0)} · ${LANG === 'tr' ? 'Y' : 'F'} ${num(Number(f.fat) || 0)}`, W - M, p.y + 18, 17, 400, SOFT, 'right');
        p.y += 27;
      }
      p.y += 8; p.rule(p.y); p.y += 10;
    }
  }
}

export async function renderReport(r: MonthlyReport, who: ReportPerson, o: ReportOptions): Promise<PdfPage[]> {
  // Yazı tipi yüklenmeden ölçüm yapılırsa satırlar kayar; çevrimdışıysa sistem yazı tipi kullanılır
  const sample = 'ğüşıöçİŞĞ';
  await Promise.race([Promise.all([400, 600, 700].map((w) => document.fonts.load(font(20, w), sample))).catch(() => {}), new Promise((ok) => setTimeout(ok, 2500))]);
  const c = document.createElement('canvas');
  c.width = W * SCALE; c.height = H * SCALE;
  const g = c.getContext('2d')!;
  const p = new Pages(g);
  layout(p, r, who, o);
  const out: PdfPage[] = [];
  for (let i = 0; i < p.list.length; i++) {
    g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    for (const f of p.list[i]) f(g);
    g.textAlign = 'left'; g.font = font(16); g.fillStyle = SOFT;
    g.fillText(t('Kullanıcının kendi kayıtlarından hesaplandı. Tıbbi teşhis değildir.'), M, H - 50);
    g.textAlign = 'right'; g.fillText(`${i + 1} / ${p.list.length}`, W - M, H - 50);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
    if (!blob) throw new Error('Rapor sayfası çizilemedi.');
    out.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: c.width, height: c.height });
  }
  c.width = c.height = 0;
  return out;
}
