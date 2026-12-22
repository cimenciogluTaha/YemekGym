// Haftalık özet kartını görsel (PNG) olarak çizip paylaşır. Dış kütüphane yok: düz canvas.
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { LOCALE, t as tr } from '../i18n';
import { REGION_BY_ID } from './bodyRegions';
import type { SessionSummary } from './sessionSummary';

export interface ShareCardData {
  title: string;
  range: string;
  tiles: { label: string; value: string }[];
  footer?: string;
  highlight?: string;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const w of text.split(/[ \n]+/)) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

/** Canvas'a yazılan metin ekran çevirmeninden geçmez; kart verisi burada çevrilir. */
const localize = (d: ShareCardData): ShareCardData => ({
  ...d, title: tr(d.title), range: tr(d.range), footer: d.footer && tr(d.footer), highlight: d.highlight && tr(d.highlight),
  tiles: d.tiles.map((x) => ({ label: tr(x.label), value: tr(x.value) })),
});

export function drawShareCard(data: ShareCardData): HTMLCanvasElement {
  const d = localize(data);
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#0B1F17'); g.addColorStop(1, '#0E1116');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.85, 120, 20, W * 0.85, 120, 520);
  glow.addColorStop(0, 'rgba(16,185,129,0.35)'); glow.addColorStop(1, 'rgba(16,185,129,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

  const font = (w: number, s: number) => `${w} ${s}px Inter, system-ui, -apple-system, Roboto, sans-serif`;
  ctx.fillStyle = '#34D399'; ctx.font = font(800, 40); ctx.fillText('YemekGym', 80, 120);
  ctx.fillStyle = '#FFFFFF'; ctx.font = font(900, 84); ctx.fillText(d.title, 80, 240);
  ctx.fillStyle = '#9CA3AF'; ctx.font = font(600, 38); ctx.fillText(d.range, 80, 300);

  const cols = 2, gap = 32, tw = (W - 160 - gap) / cols, th = 200;
  d.tiles.slice(0, 6).forEach((t, i) => {
    const x = 80 + (i % cols) * (tw + gap), y = 370 + Math.floor(i / cols) * (th + gap);
    roundRect(ctx, x, y, tw, th, 36);
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#9CA3AF'; ctx.font = font(600, 32); ctx.fillText(t.label, x + 36, y + 64);
    ctx.fillStyle = '#FFFFFF'; ctx.font = font(900, 64); ctx.fillText(t.value, x + 36, y + 150);
  });

  let y = 370 + 3 * (th + gap) + 30;
  if (d.highlight) {
    ctx.fillStyle = '#34D399'; ctx.font = font(800, 40);
    for (const l of wrap(ctx, d.highlight, W - 160).slice(0, 3)) { ctx.fillText(l, 80, y); y += 54; }
  }
  if (d.footer) {
    ctx.fillStyle = '#9CA3AF'; ctx.font = font(600, 32);
    for (const l of wrap(ctx, d.footer, W - 160).slice(0, 2)) { ctx.fillText(l, 80, y + 10); y += 44; }
  }
  ctx.fillStyle = '#6B7280'; ctx.font = font(600, 30); ctx.fillText('yemek-gym.vercel.app', 80, H - 70);
  return c;
}

/** Kartı paylaşır: telefonda paylaşım menüsü, web'de paylaşım ya da indirme. */
export async function shareCard(d: ShareCardData, fileName = 'yemekgym-haftam.png'): Promise<void> {
  await shareCanvas(drawShareCard(d), d.title, fileName);
}

/** Antrenman özeti kartı: ortada çalışan kasları yanan figür, altta sayılar. */
export function drawWorkoutCard(d: SessionSummary, figure: HTMLCanvasElement | null): HTMLCanvasElement {
  const W = 1080, H = 1350, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  const font = (w: number, s: number) => `${w} ${s}px "Plus Jakarta Sans", Inter, system-ui, Roboto, sans-serif`;
  const fitText = (text: string, w: number, size: number, max: number) => { do ctx.font = font(w, size); while (ctx.measureText(text).width > max && --size > 24); };
  ctx.fillStyle = '#0A100E'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, 560, 40, W / 2, 560, 760);
  g.addColorStop(0, '#1F4433'); g.addColorStop(1, 'rgba(10,16,14,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F1F6F3'; fitText(tr(d.name), 800, 68, W - 140); ctx.fillText(tr(d.name), W / 2, 130);
  ctx.fillStyle = '#A9BBB2'; ctx.font = font(600, 34);
  ctx.fillText(new Date().toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }), W / 2, 188);
  if (figure) {
    const k = Math.min((W - 80) / figure.width, 700 / figure.height), w = figure.width * k, h = figure.height * k;
    ctx.drawImage(figure, (W - w) / 2, 210 + (700 - h) / 2, w, h);
  }
  const names = d.regions.map((r) => tr(REGION_BY_ID[r].label).replace(/ /g, '\u00a0')).join(', ');
  if (names) {
    ctx.fillStyle = '#7FF0C2'; ctx.font = font(700, 36);
    wrap(ctx, names, W - 160).slice(0, 2).forEach((l, i) => ctx.fillText(l, W / 2, (figure ? 965 : 480) + i * 48));
  }
  const n = (v: number) => v.toLocaleString(LOCALE);
  const cells = [[n(d.minutes), tr('dakika')], [n(d.sets), tr('set')], ...(d.volume ? [[n(d.volume), tr('kg toplam')]] : [])];
  cells.forEach(([v, l], i) => {
    const x = (W / cells.length) * (i + 0.5);
    ctx.fillStyle = '#F1F6F3'; ctx.font = font(800, 76); ctx.fillText(v, x, 1115);
    ctx.fillStyle = '#A9BBB2'; ctx.font = font(600, 32); ctx.fillText(l, x, 1162);
  });
  if (d.prs[0]) {
    const p = d.prs[0], line = `${tr('Yeni rekor')}: ${tr(p.exercise)} ${p.kg} kg × ${p.reps}`;
    ctx.fillStyle = '#F2C46D'; fitText(line, 800, 38, W - 140); ctx.fillText(line, W / 2, 1230);
  }
  ctx.fillStyle = '#7F9088'; ctx.font = font(700, 30); ctx.fillText('YemekGym', W / 2, H - 50);
  return c;
}

export const shareWorkout = (d: SessionSummary, figure: HTMLCanvasElement | null) =>
  shareCanvas(drawWorkoutCard(d, figure), d.name, 'yemekgym-antrenman.png');

async function shareCanvas(canvas: HTMLCanvasElement, title: string, fileName: string): Promise<void> {
  const dataUrl = canvas.toDataURL('image/png');
  if (Capacitor.isNativePlatform()) {
    const saved = await Filesystem.writeFile({ path: fileName, data: dataUrl.split(',')[1], directory: Directory.Cache });
    await Share.share({ title: tr(title), files: [saved.uri] });
    return;
  }
  const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b!), 'image/png'));
  const file = new File([blob], fileName, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: tr(title) });
    return;
  }
  const a = document.createElement('a');
  a.href = dataUrl; a.download = fileName; a.click();
}
