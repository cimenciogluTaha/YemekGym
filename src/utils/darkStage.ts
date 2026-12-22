import { useEffect } from 'react';
import { setSystemBars } from './native';

/** Tam ekran koyu sahne açıkken: durum çubuğu koyulaşır, arkadaki sayfa kaymaz ve odak almaz. */
export function useDarkStage(color: string) {
  useEffect(() => {
    const root = document.getElementById('root');
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (root) root.inert = true;
    setSystemBars(color, false);
    return () => {
      document.body.style.overflow = old;
      if (root) root.inert = false;
      const light = document.documentElement.classList.contains('theme-sage');
      setSystemBars(light ? '#EDF0EE' : '#0A0B0E', light);
    };
  }, [color]);
}
