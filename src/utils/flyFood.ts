// Eklenen öğün dokunulan yerden kalori halkasına uçar; halka görünmüyorsa alt menüdeki Özet'e gider.
import { reducedMotion } from '../components/Liquid';
import { tap } from './native';

const FLY_MS = 620;
/** Halka bu ana kadar eski değeri gösterir: öğün varınca dolsun */
let landAt = 0;
export const flightLeft = () => Math.max(0, landAt - Date.now());

let last = { x: 0, y: 0, at: 0 };
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY, at: Date.now() }; }, { capture: true, passive: true });

const centre = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

function target(): { el: Element; ring: boolean } | null {
  const ring = document.getElementById('calorie-ring');
  if (ring) {
    const r = ring.getBoundingClientRect();
    if (r.width > 0 && r.top > 40 && r.bottom < window.innerHeight - 60) return { el: ring, ring: true };
  }
  const nav = document.querySelector('.neon-nav button');
  return nav && nav.getBoundingClientRect().width > 0 ? { el: nav, ring: false } : null;
}

export function flyFood(kcal: number): void {
  if (typeof document === 'undefined' || document.hidden || !(kcal > 0) || reducedMotion()) return;
  const to = target();
  if (!to || !Element.prototype.animate) return;
  // Yapay zekâ yanıtı geç gelir: eski dokunuşun yeri anlamsızsa ekranın ortasından çıkar
  const a = Date.now() - last.at < 20_000 && last.x > 0 ? last : { x: window.innerWidth / 2, y: window.innerHeight * 0.6 };
  const b = centre(to.el);
  const chip = document.createElement('div');
  chip.className = 'fly-food';
  chip.setAttribute('aria-hidden', 'true');
  chip.dataset.i18nSkip = '';
  const label = document.createElement('span');
  label.textContent = `+${Math.round(kcal)} kcal`;
  chip.append(label);
  document.body.append(chip);
  chip.style.left = `${a.x}px`; chip.style.top = `${a.y}px`;
  if (to.ring) landAt = Date.now() + FLY_MS;

  // Yay çizer: yatay sabit hızda, dikey önce yukarı kalkıp sonra hedefe düşer
  const dx = b.x - a.x, dy = b.y - a.y, lift = Math.min(a.y - 60, 90);
  const x = chip.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dx}px)` }], { duration: FLY_MS, easing: 'cubic-bezier(.45, .05, .55, .95)', fill: 'forwards' });
  label.animate([
    { transform: 'translate(-50%, -50%) scale(.6)', opacity: 0, easing: 'cubic-bezier(.2, .8, .4, 1)' },
    { transform: `translate(-50%, calc(-50% - ${Math.max(0, lift)}px)) scale(1.1)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5, 0, .9, .6)' },
    { transform: `translate(-50%, calc(-50% + ${dy}px)) scale(.35)`, opacity: 0.9 },
  ], { duration: FLY_MS, fill: 'forwards' });
  const done = () => {
    chip.remove();
    tap('light');
    to.el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
  };
  x.onfinish = done;
  x.oncancel = () => chip.remove();
}
