// Tema düğmesi: kare topuz kayar ya da parmakla sürüklenir. Kenarındaki ışık koyuda mavi, açıkta amber;
// içindeki piksel ay dağılıp güneşe toplanır. Yalnızca hareket ederken çizer.
import { useEffect, useRef } from 'react';
import { tap } from '../../utils/native';
import { GRID, PARTICLES, particleAt } from '../../utils/pixelIcons';

const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function paint(cv: HTMLCanvasElement, t: number, pos: number) {
  const css = cv.clientWidth, dpr = Math.min(3, window.devicePixelRatio || 1), size = Math.round(css * dpr);
  if (!size) return;
  if (cv.width !== size) { cv.width = size; cv.height = size; }
  const g = cv.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, size, size);
  const cell = size / GRID, px = cell * 0.86;
  // Topuz yolda orta griye uğrar: simge o sırada koyu kalır, yoksa zeminde kaybolur
  const c = Math.round(50 + (244 - 50) * Math.max(0, Math.min(1, (pos - 0.68) / 0.17)));
  g.fillStyle = `rgb(${c} ${c} ${Math.min(255, c + 4)})`;
  for (const p of PARTICLES) {
    const q = particleAt(p, t);
    g.globalAlpha = q.a;
    g.fillRect(q.x * cell, q.y * cell, px, px);
  }
}

export default function ThemeSwitch({
  theme, onChange, size = 'md',
}: {
  theme: 'light' | 'dark';
  onChange: (t: 'light' | 'dark') => void;
  /** md: yatay; sm: dar ikon menüsü için dikey */
  size?: 'md' | 'sm';
}) {
  const dark = theme === 'dark';
  const root = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  // Konum ve simge 1 = koyu, 0 = açık. Simge konumu biraz geriden izler.
  const s = useRef({ pos: dark ? 1 : 0, vel: 0, icon: dark ? 1 : 0, target: dark ? 1 : 0, held: false, raf: 0, last: 0 });
  const latest = useRef({ dark, onChange });
  latest.current = { dark, onChange };

  const apply = () => {
    const el = root.current, v = s.current;
    if (!el) return;
    el.style.setProperty('--p', String(Math.max(0, Math.min(1, v.pos))));
    el.style.setProperty('--x', v.pos.toFixed(4));
    if (canvas.current) paint(canvas.current, v.icon, v.pos);
  };

  const run = () => {
    const v = s.current;
    if (v.raf) return;
    v.last = 0;
    const step = (now: number) => {
      // Tema değişirken sayfa bir an takılabilir: uzun karede sıçramasın
      let dt = v.last ? Math.min(0.032, (now - v.last) / 1000) : 1 / 60;
      v.last = now;
      if (!v.held) {
        for (const h = dt / 2; dt > 1e-6; dt -= h) {
          v.vel += ((v.target - v.pos) * 190 - v.vel * 22) * h;
          v.pos += v.vel * h;
        }
      }
      v.icon += (v.pos - v.icon) * 0.13;
      const rest = !v.held && Math.abs(v.target - v.pos) < 0.001 && Math.abs(v.vel) < 0.01 && Math.abs(v.target - v.icon) < 0.004;
      if (rest) { v.pos = v.icon = v.target; v.vel = 0; }
      apply();
      v.raf = rest || (v.held && Math.abs(v.pos - v.icon) < 0.002) ? 0 : requestAnimationFrame(step);
    };
    v.raf = requestAnimationFrame(step);
  };

  useEffect(() => {
    const v = s.current;
    v.target = dark ? 1 : 0;
    if (v.held) return;
    if (reducedMotion()) { v.pos = v.icon = v.target; v.vel = 0; apply(); } else run();
  }, [dark]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    apply();
    // Gizliyken (ör. dar ekranda ikon menüsü) çizilemez; görünür olunca çizilir
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    const v = s.current, vertical = size === 'sm';
    let id = -1, from = 0, start = 0, travel = 1, moved = false, dragEnd = 0;
    const change = (next: boolean) => {
      // Aynı anda birden çok düğme görünebilir; geçiş adı tekil olmalı, yoksa tarayıcı geçişi atlar
      document.querySelectorAll<HTMLElement>('.tsw').forEach((b) => b.style.setProperty('view-transition-name', b === el ? 'theme-switch' : 'none'));
      tap('medium');
      latest.current.onChange(next ? 'dark' : 'light');
    };
    const at = (e: PointerEvent) => (vertical ? e.clientY : e.clientX);
    const down = (e: PointerEvent) => {
      // Alttaki sayfanın sürüklenmesi başlamasın
      e.stopPropagation();
      if (e.button) return;
      id = e.pointerId; from = at(e); start = v.pos; moved = false; dragEnd = 0;
      // Yatayda koyu solda, dikeyde koyu altta
      travel = vertical ? el.clientHeight - el.clientWidth : -(el.clientWidth - el.clientHeight);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const d = at(e) - from;
      if (!moved) {
        if (Math.abs(d) < 5) return;
        moved = true; v.held = true; v.vel = 0;
        try { el.setPointerCapture(id); } catch { /* yok say */ }
      }
      v.pos = Math.max(-0.04, Math.min(1.04, start + d / travel));
      run();
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      if (!moved) return;
      v.held = false; dragEnd = performance.now();
      const next = e.type === 'pointerup' ? v.pos > 0.5 : latest.current.dark;
      v.target = next ? 1 : 0;
      run();
      if (next !== latest.current.dark) change(next);
    };
    const click = () => {
      // Sürükleme bitince tarayıcının gönderdiği tıklama temayı geri çevirmesin (klavye ve ekran okuyucu etkilenmez)
      if (dragEnd && performance.now() - dragEnd < 300) { dragEnd = 0; return; }
      change(!latest.current.dark);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('click', click);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      el.removeEventListener('click', click);
      ro.disconnect();
      cancelAnimationFrame(v.raf);
      v.raf = 0;
    };
  }, [size]);

  return (
    <button ref={root} type="button" role="switch" aria-checked={dark} aria-label="Koyu tema" data-no-swipe className={`tsw tsw--${size}`}>
      <span className="tsw-track" aria-hidden />
      <span className="tsw-knob" aria-hidden>
        <span className="tsw-halo tsw-night" /><span className="tsw-halo tsw-day" />
        <span className="tsw-face" />
        <span className="tsw-rim tsw-night" /><span className="tsw-rim tsw-day" />
        <canvas ref={canvas} />
      </span>
    </button>
  );
}
