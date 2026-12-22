// Markette kullanılan tam ekran liste: reyonlara ayrılmış, büyük satırlar, ekran açık kalır.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { byAisle } from '../../utils/aisles';
import { useBackClose } from '../../utils/backButton';
import { useDarkStage } from '../../utils/darkStage';
import { useKeepAwake } from '../../utils/keepAwake';
import { tap } from '../../utils/native';
import type { ShoppingItem } from '../../utils/pantry';
import Mascot from '../Mascot';

export default function MarketMode({ items, onToggle, onClose }: { items: ShoppingItem[]; onToggle: (id: string) => void; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  useBackClose(true, onClose);
  useDarkStage('#0E1420');
  useKeepAwake(true);
  useEffect(() => { root.current?.focus(); }, []);
  const left = items.filter((i) => !i.completed).length;
  const done = items.length > 0 && left === 0;

  return createPortal(
    <div ref={root} className="market" role="dialog" aria-modal="true" aria-label="Market modu" tabIndex={-1} data-no-swipe onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <header>
        <p aria-live="polite">{done ? <b>Hepsi tamam</b> : <><b>{left}</b> <span>ürün kaldı</span></>}</p>
        <button type="button" onClick={onClose} aria-label="Market modunu kapat"><X aria-hidden /></button>
        <i style={{ transform: `scaleX(${items.length ? (items.length - left) / items.length : 0})` }} />
      </header>
      {done && (
        <div className="market-done">
          <div className="coach-mascot"><Mascot mood="happy" /></div>
          <p className="coach-bubble">Listeyi bitirdik! Kasaya geçebiliriz.</p>
        </div>
      )}
      {byAisle(items).map(({ aisle, items: rows }) => (
        <section key={aisle}>
          <h3>{aisle}</h3>
          {rows.map((i) => (
            <button key={i.id} type="button" role="checkbox" aria-checked={i.completed} onClick={() => { tap(i.completed ? 'light' : 'medium'); onToggle(i.id); }}>
              <span className="market-box">{i.completed && <Check strokeWidth={3.5} aria-hidden />}</span>
              <span className="market-name">{i.name}</span>
            </button>
          ))}
        </section>
      ))}
    </div>, document.body);
}
