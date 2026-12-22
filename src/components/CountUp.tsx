import { useEffect, useState } from 'react';
import { useCountUp } from './Liquid';
import { LOCALE } from '../i18n';

/** Ekrana gelince sıfırdan, sonra değiştikçe eski değerden sayarak ilerleyen sayı. */
export default function CountUp({ value, delay = 0 }: { value: number; delay?: number }) {
  const [target, setTarget] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setTarget(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  const shown = useCountUp(target);
  return <span className="tabular-nums" data-value={value}>{shown.toLocaleString(LOCALE)}</span>;
}
