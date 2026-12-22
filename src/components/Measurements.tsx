import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { LOCALE } from '../i18n';
import { MEASURE_KEY, PARTS, addMeasure, parseCm, partSeries, readMeasures, type Measure, type Part, type Values } from '../utils/measurements';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const day = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
const n = (v: number) => v.toLocaleString(LOCALE, { maximumFractionDigits: 1 });

function Line({ cm }: { cm: number[] }) {
  const lo = Math.min(...cm), span = Math.max(...cm) - lo || 1;
  const pts = cm.map((v, i) => [(i / (cm.length - 1)) * 100, 32 - ((v - lo) / span) * 28]);
  return (
    <svg viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="#1CCB86" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default function Measurements() {
  const [list, setList] = useState<Measure[]>(() => readMeasures());
  const [form, setForm] = useState<Partial<Record<Part, string>>>({});
  const save = (next: Measure[]) => {
    try { localStorage.setItem(MEASURE_KEY, JSON.stringify(next)); setList(next); return true; } catch { toast.error('Ölçü kaydedilemedi. Telefonun depolama alanı dolu olabilir.'); return false; }
  };
  const filled = PARTS.filter((p) => form[p.id]?.trim());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v: Values = {};
    for (const p of filled) {
      const cm = parseCm(form[p.id]!);
      if (cm == null) { toast.error('Ölçüler 10 ile 250 cm arasında olmalı.'); return; }
      v[p.id] = cm;
    }
    if (save(addMeasure(list, today(), v))) { setForm({}); toast.success('Ölçülerin kaydedildi.'); }
  };

  return (
    <div className="meas">
      <div>
        <h3>Vücut ölçüleri</h3>
        <p className="meas-hint">Aynı saatte ve aynı yerden ölç. İstediğin bölgeleri doldurman yeterli.</p>
      </div>
      <form className="meas-form" onSubmit={submit}>
        {PARTS.map((p) => (
          <label key={p.id}>
            <b>{p.name}</b>
            <input inputMode="decimal" maxLength={6} value={form[p.id] ?? ''} placeholder={(() => { const l = partSeries(list, p.id).last; return l ? n(l.cm) : ''; })()} onChange={(e) => setForm({ ...form, [p.id]: e.target.value })} />
            <span>cm</span>
          </label>
        ))}
        <button type="submit" className="meas-save" disabled={!filled.length}>Bugünün ölçülerini kaydet</button>
      </form>
      {list.length === 0 ? <p className="meas-hint">Henüz ölçü kaydı yok.</p> : (
        <div>
          {PARTS.map((p) => {
            const s = partSeries(list, p.id);
            if (!s.last) return null;
            return (
              <div key={p.id} className="meas-row">
                <div><b>{p.name}</b><p>{`${n(s.last.cm)} cm`}</p></div>
                {s.pts.length > 1 ? <Line cm={s.pts.map((x) => x.cm)} /> : <span />}
                <span className="meas-diff">{s.diff == null ? '—' : `${s.diff > 0 ? '+' : ''}${n(s.diff)} cm`}</span>
              </div>
            );
          })}
          <details>
            <summary className="meas-hint cursor-pointer py-3">Geçmiş kayıtlar</summary>
            <ul className="meas-days">
              {[...list].reverse().map((m) => (
                <li key={m.iso}>
                  <span><b>{day(m.iso)}</b> {PARTS.filter((p) => m.v[p.id] != null).map((p, i) => <span key={p.id}>{i > 0 && ' · '}<span>{p.name}</span> {n(m.v[p.id]!)}</span>)}</span>
                  <button type="button" aria-label="Kaydı sil" onClick={() => { if (window.confirm('Bu günün ölçüleri silinsin mi?')) save(list.filter((x) => x.iso !== m.iso)); }}><Trash2 className="w-4 h-4" /></button>
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}
