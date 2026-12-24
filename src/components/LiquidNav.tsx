// Telefon alt menüsü: "Dark Neon Lens".
// Durunca seçili sekmede neon kenarlı koyu bir hap; kayarken / parmakla sürüklenirken
// buzlu, parlak bir merceğe dönüşür, hız arttıkça esner ve bırakılınca en yakın sekmeye oturur.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { m as motion, useMotionValue, useSpring, useTransform, useVelocity } from 'motion/react';
import { tap } from '../utils/native';

export interface LiquidNavItem { id: string; label: string; icon: any }

const SPRING = { stiffness: 380, damping: 30, mass: 0.9 };

export default function LiquidNav({
  items, activeId, onSelect,
}: {
  items: LiquidNavItem[];
  activeId: string;
  light?: boolean;
  onSelect: (id: string) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [hoverId, setHoverId] = useState<string | null>(null);
  const drag = useRef({ on: false, moved: false, startX: 0, suppressClick: false, last: '' });

  const x = useSpring(0, SPRING);
  const w = useSpring(56, SPRING);
  const vx = useVelocity(x);
  const dragging = useMotionValue(0);

  // Esneme: hızla yatayda uzar, dikeyde incelir
  const scaleX = useTransform(vx, [-2400, 0, 2400], [1.3, 1, 1.3], { clamp: true });
  const scaleY = useTransform(vx, [-2400, 0, 2400], [0.84, 1, 0.84], { clamp: true });
  // Mercek görünümü: hareket ya da sürükleme varken belirir, durunca neon hapa döner
  const speedLens = useTransform(vx, (v) => Math.min(1, Math.abs(v) / 700));
  const lensRaw = useTransform([speedLens, dragging], ([s, d]: number[]) => Math.max(s, d));
  const lens = useSpring(lensRaw, { stiffness: 260, damping: 28 });
  const neon = useTransform(lens, (l) => 1 - l);
  const lensScale = useTransform(lens, [0, 1], [1, 1.1]);

  // Konum ve boy doğrudan yazılır (motion.span değil): animasyon paketi açılıştan sonra iner (LazyMotion) ve
  // inerken öğeyi ilk ölçüsüne (56 px, solda) döndürüyordu; hap yazının üstünde takılı kalıyordu.
  const pillRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const paint = () => {
      const el = pillRef.current;
      if (!el) return;
      el.style.width = `${w.get()}px`;
      el.style.transform = `translateX(${x.get()}px) scale(${scaleX.get()}, ${scaleY.get()})`;
    };
    paint();
    const offs = [x, w, scaleX, scaleY].map((v) => v.on('change', paint));
    return () => offs.forEach((off) => off());
  }, [x, w, scaleX, scaleY]);

  const ready = useRef(false);
  const place = useCallback((id: string, instant = false) => {
    const b = btnRefs.current[id];
    if (!b) return;
    if (instant || !ready.current) { x.jump(b.offsetLeft); w.jump(b.offsetWidth); ready.current = true; }
    else { x.set(b.offsetLeft); w.set(b.offsetWidth); }
  }, [x, w]);

  useLayoutEffect(() => { if (!drag.current.on) place(activeId); }, [activeId, place]);
  // Pencere değişmeden de düğmeler genişleyebilir (yazı tipi, güvenli boşluk): düğmelerin kendisi izlenir
  const activeRef = useRef(activeId);
  activeRef.current = activeId;
  useEffect(() => {
    const again = () => { if (!drag.current.on) place(activeRef.current, true); };
    window.addEventListener('resize', again);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(again);
    for (const id in btnRefs.current) { const b = btnRefs.current[id]; if (b) ro?.observe(b); }
    return () => { window.removeEventListener('resize', again); ro?.disconnect(); };
  }, [place]);

  const nearest = (clientX: number): string => {
    let best = activeId, dist = Infinity;
    for (const it of items) {
      const b = btnRefs.current[it.id];
      if (!b) continue;
      const r = b.getBoundingClientRect();
      const d = Math.abs(clientX - (r.left + r.width / 2));
      if (d < dist) { dist = d; best = it.id; }
    }
    return best;
  };

  const onPointerDown = (e: PointerEvent) => {
    drag.current = { on: true, moved: false, startX: e.clientX, suppressClick: false, last: activeId };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d.on) return;
    if (!d.moved && Math.abs(e.clientX - d.startX) < 8) return;
    if (!d.moved) {
      d.moved = true;
      dragging.set(1);
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* yok say */ }
    }
    const wrap = wrapRef.current;
    if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    const width = w.get();
    x.set(Math.max(4, Math.min(r.width - width - 4, e.clientX - r.left - width / 2)));
    const id = nearest(e.clientX);
    if (id !== d.last) { d.last = id; setHoverId(id); tap('light'); }
  };
  const endDrag = (e: PointerEvent) => {
    const d = drag.current;
    if (!d.on) return;
    d.on = false;
    dragging.set(0);
    setHoverId(null);
    if (d.moved) {
      d.suppressClick = true;
      const id = nearest(e.clientX);
      if (id !== activeId) onSelect(id);
      else place(activeId);
    }
  };

  const shown = hoverId ?? activeId;

  return (
    <div
      ref={wrapRef}
      data-no-swipe
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className="neon-nav pointer-events-auto relative flex items-stretch w-full max-w-[440px] p-1.5 rounded-[28px] touch-none select-none"
    >
      {/* Gösterge: neon hap + buzlu mercek (aynı konumda, geçişli) */}
      <span
        ref={pillRef}
        aria-hidden
        className="absolute top-1.5 bottom-1.5 left-0 pointer-events-none"
      >
        <motion.span className="neon-pill" style={{ opacity: neon }} />
        <motion.span className="neon-lens" style={{ opacity: lens, scale: lensScale }}>
          <span className="neon-lens__sheen" />
        </motion.span>
      </span>

      {items.map((item) => {
        const active = shown === item.id;
        return (
          <button
            key={item.id}
            ref={(el) => { btnRefs.current[item.id] = el; }}
            onClick={(e) => {
              if (drag.current.suppressClick) { drag.current.suppressClick = false; e.preventDefault(); return; }
              onSelect(item.id);
            }}
            aria-label={item.label}
            aria-current={activeId === item.id ? 'page' : undefined}
            className="relative flex-1 h-[56px] rounded-[22px] flex flex-col items-center justify-center gap-0.5 cursor-pointer"
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <motion.span
              className={`relative z-10 inline-flex transition-colors duration-200 ${active ? 'neon-on' : 'neon-off'}`}
              animate={{ scale: active ? 1.1 : 1, y: active ? -1 : 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 26 }}
            >
              <item.icon className="w-[19px] h-[19px]" strokeWidth={active ? 2.2 : 1.8} />
            </motion.span>
            <span className={`relative z-10 text-[10.5px] font-semibold leading-none transition-colors duration-200 ${active ? 'neon-on' : 'neon-off neon-off--label'}`}>
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
