// Kütüphanesiz hafif grafikler (recharts yerine ~360 KB tasarruf).
// Çubuklar HTML (her ekranda keskin), çizgi SVG. Bir sütuna dokununca değeri üstte gösterilir.
import { useState } from 'react';
import { lineDomain, linePath, niceMax, shortNum } from '../utils/chartScale';
import { LOCALE } from '../i18n';

export interface BarSeries { name: string; color: string; format?: (v: number) => string }

interface BarProps {
  labels: string[];
  /** values[seriIndex][günIndex] */
  values: (number | null)[][];
  series: BarSeries[];
  height?: number;
  /** Etiketleri her kaç sütunda bir yaz (30 gün için 5 gibi) */
  labelEvery?: number;
  ariaLabel: string;
}

const fmtDefault = (v: number) => v.toLocaleString(LOCALE, { maximumFractionDigits: 1 });

function Readout({ label, items }: { label: string; items: { name: string; color: string; text: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] min-h-[18px]" aria-live="polite">
      <span className="text-gray-400 font-bold">{label}</span>
      {items.map((it) => (
        <span key={it.name} className="flex items-center gap-1 text-gray-200">
          <span className="w-2 h-2 rounded-sm" style={{ background: it.color }} aria-hidden />
          {it.name}: <b className="text-white">{it.text}</b>
        </span>
      ))}
    </div>
  );
}

export function BarChartLite({ labels, values, series, height = 180, labelEvery = 1, ariaLabel }: BarProps) {
  const n = labels.length;
  const [sel, setSel] = useState<number>(n - 1);
  const maxes = series.map((_, s) => niceMax(Math.max(0, ...values[s].map((v) => v ?? 0))));
  // Veri sonradan gelirse (ilk çizimde boş) ya da kısalırsa son güne düş
  const at = sel >= 0 && sel < n ? sel : n - 1;

  return (
    <div className="space-y-2">
      <Readout
        label={labels[at] ?? ''}
        items={series.map((s, k) => {
          const v = values[k][at];
          return { name: s.name, color: s.color, text: v == null ? '—' : (s.format ?? fmtDefault)(v) };
        })}
      />
      <div className="relative" style={{ height }} role="img" data-no-swipe aria-label={ariaLabel}>
        {/* yatay kılavuz çizgileri */}
        {[0.25, 0.5, 0.75].map((f) => (
          <div key={f} className="absolute left-0 right-0 border-t border-dashed border-white/5" style={{ bottom: `${f * 100}%` }} aria-hidden />
        ))}
        <div className="absolute inset-0 flex items-end">
          {labels.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSel(i)}
              className={`flex-1 h-full flex items-end justify-center gap-[2px] px-[2px] rounded-md ${i === at ? 'bg-white/[0.04]' : ''}`}
              aria-label={`${labels[i]}: ${series.map((s, k) => `${s.name} ${values[k][i] == null ? 'yok' : (s.format ?? fmtDefault)(values[k][i] as number)}`).join(', ')}`}
            >
              {series.map((s, k) => {
                const v = values[k][i] ?? 0;
                const pct = maxes[k] ? Math.max(0, Math.min(100, (v / maxes[k]) * 100)) : 0;
                return (
                  <span
                    key={s.name}
                    className="block rounded-t-md transition-[height] duration-300 bar-grow"
                    style={{ animationDelay: `${Math.min(i * 25, 500)}ms`, height: `${pct}%`, minHeight: v > 0 ? 2 : 0, background: s.color, width: `${Math.min(70 / series.length, 22)}%`, maxWidth: 18, opacity: i === at ? 1 : 0.8 }}
                  />
                );
              })}
            </button>
          ))}
        </div>
      </div>
      <div className="flex" aria-hidden>
        {labels.map((l, i) => (
          <span key={i} className="flex-1 text-center text-[10px] text-gray-500 truncate">{i % labelEvery === 0 || i === n - 1 ? l : ''}</span>
        ))}
      </div>
      {series.length === 1 && (
        <p className="text-[10px] text-gray-500 text-right" aria-hidden>Üst çizgi: {shortNum(maxes[0])}</p>
      )}
    </div>
  );
}

interface LineProps {
  labels: string[];
  values: (number | null)[];
  color: string;
  name: string;
  format?: (v: number) => string;
  height?: number;
  labelEvery?: number;
  ariaLabel: string;
}

export function LineChartLite({ labels, values, color, name, format = fmtDefault, height = 180, labelEvery = 1, ariaLabel }: LineProps) {
  const n = labels.length;
  const lastWithValue = (() => { for (let i = n - 1; i >= 0; i--) if (values[i] != null) return i; return n - 1; })();
  const [sel, setSel] = useState<number>(lastWithValue);
  const nums = values.filter((v): v is number => v != null);
  const domain = lineDomain(nums);
  const { d, points } = linePath(values, domain);
  // Veri sonradan gelirse (ilk çizimde boş) ya da kısalırsa son güne düş
  const at = sel >= 0 && sel < n ? sel : n - 1;

  return (
    <div className="space-y-2">
      <Readout label={labels[at] ?? ''} items={[{ name, color, text: values[at] == null ? '—' : format(values[at] as number) }]} />
      <div className="relative" style={{ height }} role="img" data-no-swipe aria-label={ariaLabel}>
        <div className="absolute inset-x-0 top-0 text-[10px] text-gray-500" aria-hidden>{format(domain[1])}</div>
        <div className="absolute inset-x-0 bottom-0 text-[10px] text-gray-500" aria-hidden>{format(domain[0])}</div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible line-reveal" aria-hidden>
          {[25, 50, 75].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="rgba(255,255,255,0.05)" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />)}
          <path d={d} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {/* noktalar HTML: SVG ölçeklenince bozulmasın */}
        {points.map((p) => (
          <span
            key={p.i}
            className="absolute rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none dot-in"
            style={{ animationDelay: `${Math.round(p.x * 8)}ms`, left: `${p.x}%`, top: `${p.y}%`, width: p.i === at ? 10 : 6, height: p.i === at ? 10 : 6, background: color, boxShadow: p.i === at ? '0 0 0 3px rgba(255,255,255,0.15)' : undefined }}
            aria-hidden
          />
        ))}
        <div className="absolute inset-0 flex">
          {labels.map((l, i) => (
            <button key={i} type="button" onClick={() => setSel(i)} className="flex-1 h-full" aria-label={`${l}: ${values[i] == null ? 'veri yok' : format(values[i] as number)}`} />
          ))}
        </div>
      </div>
      <div className="flex" aria-hidden>
        {labels.map((l, i) => (
          <span key={i} className="flex-1 text-center text-[10px] text-gray-500 truncate">{i % labelEvery === 0 || i === n - 1 ? l : ''}</span>
        ))}
      </div>
    </div>
  );
}
