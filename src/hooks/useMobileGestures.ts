import { useEffect, useRef, useState } from 'react';

/** Yatay kaydırılabilen bir alanın içinden başlayan hareketler sekme değiştirmesin. */
function insideScrollable(el: EventTarget | null): boolean {
  let n = el as HTMLElement | null;
  while (n && n !== document.body) {
    const tag = n.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'CANVAS' || tag === 'svg') return true;
    if (n.classList?.contains('recharts-wrapper') || n.dataset?.noSwipe !== undefined) return true;
    const ox = getComputedStyle(n).overflowX;
    if ((ox === 'auto' || ox === 'scroll') && n.scrollWidth > n.clientWidth + 4) return true;
    n = n.parentElement;
  }
  return false;
}

/**
 * Telefonda: sağa/sola kaydırınca sekme değiştir, sayfanın en üstünde aşağı çekince yenile.
 * Yalnızca dokunmatik ve dar ekranlarda etkin.
 */
export function useMobileGestures(opts: {
  onSwipe: (dir: 1 | -1) => void;
  onRefresh: () => Promise<void> | void;
  enabled: boolean;
}) {
  const [pull, setPull] = useState(0); // 0..1
  const [refreshing, setRefreshing] = useState(false);
  const ref = useRef(opts);
  ref.current = opts;

  useEffect(() => {
    if (!opts.enabled) return;
    const narrow = () => window.matchMedia('(max-width: 767px)').matches;
    let sx = 0, sy = 0, active = false, blocked = false, pulling = false, dy = 0;

    const start = (e: TouchEvent) => {
      if (!narrow() || e.touches.length !== 1) { active = false; return; }
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; dy = 0;
      active = true;
      blocked = insideScrollable(e.target) || !!document.querySelector('.fixed.inset-0:not(.sage-splash)');
      pulling = window.scrollY <= 0;
    };
    const move = (e: TouchEvent) => {
      if (!active) return;
      const x = e.touches[0].clientX - sx;
      dy = e.touches[0].clientY - sy;
      if (pulling && dy > 0 && Math.abs(dy) > Math.abs(x) && window.scrollY <= 0) {
        setPull(Math.min(1, dy / 110));
      } else if (pulling && dy <= 0) {
        setPull(0);
      }
    };
    const end = async (e: TouchEvent) => {
      if (!active) return;
      active = false;
      const t = e.changedTouches[0];
      const x = t.clientX - sx;
      const y = t.clientY - sy;
      if (pulling && y > 110 && Math.abs(y) > Math.abs(x) * 1.5 && window.scrollY <= 0) {
        setRefreshing(true);
        try { await ref.current.onRefresh(); } finally {
          setRefreshing(false);
          setPull(0);
        }
        return;
      }
      setPull(0);
      if (!blocked && Math.abs(x) > 80 && Math.abs(x) > Math.abs(y) * 2) {
        ref.current.onSwipe(x < 0 ? 1 : -1);
      }
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end, { passive: true });
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
    };
  }, [opts.enabled]);

  return { pull, refreshing };
}
