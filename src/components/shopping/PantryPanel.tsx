import { pct } from '../../i18n';
import { useRef, useState, type FormEvent } from 'react';
import { Archive, Check, Trash2, Plus, AlertTriangle, Recycle, ScanBarcode, Camera, Loader2, CalendarDays } from 'lucide-react';
import toast from 'react-hot-toast';
import { barcodeToPantry, closeItem, daysLeft, expiryFromISO, expiringSoon, openPantry, setExpiry, toPantry, wasteSummary, type PantryItem } from '../../utils/pantry';
import { canScanBarcode, lookupBarcode, scanBarcode } from '../../utils/barcode';
import { callAI } from '../../utils/aiClient';
import { downscale } from '../../utils/image';
import { card, btn, field, tl } from './ui';
import { LOCALE } from '../../i18n';

/** Kiler: alınan ürünler, son kullanma, kullanıldı / çöpe gitti ve aylık israf özeti */
export default function PantryPanel({ pantry, setPantry }: { pantry: PantryItem[]; setPantry: (p: PantryItem[]) => void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const isoOf = (t: number) => {
    const d = new Date(t), p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };

  // Barkod: Open Food Facts'te bulunursa paket miktarı ve besin değerleriyle eklenir
  const addByBarcode = async () => {
    let code: string | null = null;
    try { code = await scanBarcode(); } catch (e: any) {
      if (!/cancel/i.test(e?.message || '')) toast.error(e?.message || 'Tarama başarısız.');
      return;
    }
    if (!code) return;
    setBusy(true);
    try {
      const p = await lookupBarcode(code);
      const item = barcodeToPantry(p);
      setPantry([...pantry, item]);
      setEditing(item.id);
      toast.success(`${item.name} kilere eklendi. Son kullanma tarihini aşağıdan girebilirsin.`);
    } catch (e: any) {
      if (e?.productName) {
        const [item] = toPantry([e.productName], []);
        setPantry([...pantry, item]);
        setEditing(item.id);
        toast(`${item.name} eklendi (besin değeri yok).`);
      } else toast.error(e?.message || 'Ürün bulunamadı.');
    } finally { setBusy(false); }
  };

  const applyExpiry = (id: string, iso: string) => {
    const t = expiryFromISO(iso);
    if (!t) { toast.error('Geçerli bir tarih gir (en fazla 5 yıl sonrası).'); return; }
    setPantry(setExpiry(pantry, id, t));
    setEditing(null);
    toast.success('Son kullanma tarihi kaydedildi.');
  };

  // Ambalaj fotoğrafından SKT: yalnızca tarih okunur, fotoğraf saklanmaz
  const readPhoto = async (file?: File) => {
    if (!file || !editing) return;
    setReading(true);
    try {
      const image = await downscale(file, 1280);
      const data = await callAI<any>('read-expiry', { image });
      if (data?.date && expiryFromISO(data.date)) applyExpiry(editing, data.date);
      else toast.error('Tarih okunamadı. Tarihi yakından, net çek ya da elle gir.');
    } catch (e: any) {
      toast.error(e?.message || 'Tarih okunamadı.');
    } finally {
      setReading(false);
      if (photoRef.current) photoRef.current.value = '';
    }
  };
  const open = openPantry(pantry).sort((a, b) => a.expiresAt - b.expiresAt);
  const expiring = expiringSoon(pantry);
  const waste = wasteSummary(pantry);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const names = name.split(/\n|,(?!\d)/).map((s) => s.trim()).filter(Boolean);
    if (!names.length) return;
    setPantry([...pantry, ...toPantry(names, [])]);
    setName('');
  };
  const close = (item: PantryItem, wasted: boolean) => {
    setPantry(closeItem(pantry, item.id, wasted));
    toast(wasted ? `${item.name} israf olarak kaydedildi` : `${item.name} kullanıldı ✓`);
  };

  const badge = (i: PantryItem) => {
    const d = daysLeft(i);
    if (d < 0) return <span className="text-[10px] font-bold text-red-300 bg-red-500/15 rounded-md px-1.5 py-0.5">Süresi doldu</span>;
    if (d <= 2) return <span className="text-[10px] font-bold text-amber-200 bg-amber-500/15 rounded-md px-1.5 py-0.5">{d === 0 ? 'Bugün' : `${d} gün`}</span>;
    return <span className="text-[10px] text-gray-400 bg-white/5 rounded-md px-1.5 py-0.5">{d > 60 ? 'uzun ömürlü' : `${d} gün`}</span>;
  };

  return (
    <div className="space-y-4">
      {expiring.length > 0 && (
        <div className="flex items-start gap-2 p-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-[12px] text-red-200">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span><b>{expiring.map((i) => i.name).join(', ')}</b> {expiring.length > 1 ? 'bozulmak üzere' : 'bozulmak üzere'}. Menü sekmesinde "Kilerden" menü oluşturarak önce bunları kullan.</span>
        </div>
      )}

      <div className={`${card} space-y-4`}>
        <div>
          <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
            <Archive className="w-5 h-5 text-emerald-400" /> Kilerim ({open.length})
          </h3>
          <p className="text-[11px] text-gray-400 mt-1">Son kullanma tarihleri ürün türüne göre tahmin edilir; tarihe dokunup elle girebilir ya da ambalajdan okutabilirsin. Bir gün önce telefonuna bildirim gelir.</p>
        </div>
        <form onSubmit={add} className="flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Elindeki ürünü ekle, örn. 1 kg yoğurt" className={field} aria-label="Kilere ürün ekle" />
          <button type="submit" className={`${btn} bg-emerald-500 hover:bg-emerald-400 text-black`} aria-label="Ekle"><Plus className="w-4 h-4" /></button>
          {canScanBarcode() && (
            <button type="button" onClick={addByBarcode} disabled={busy} className={`${btn} bg-white/5 text-gray-200`} aria-label="Barkodla ekle" title="Barkodla ekle">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanBarcode className="w-4 h-4" />}
            </button>
          )}
        </form>
        <input ref={photoRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => readPhoto(e.target.files?.[0])} />

        {open.length ? (
          <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
            {open.map((i) => (
              <div key={i.id} className="p-3 rounded-xl bg-[#0A0C10]/40 border border-white/5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[12px] text-white font-medium truncate">{i.name}</div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <button type="button" onClick={() => setEditing(editing === i.id ? null : i.id)} aria-label={`${i.name} son kullanma tarihini değiştir`} className="flex items-center gap-1">
                      {badge(i)}<CalendarDays className="w-3 h-3 text-gray-500" aria-hidden />
                    </button>
                    {i.calories > 0 && <span className="text-[10px] text-gray-500">{i.calories} kcal · {i.protein} g P</span>}
                    {i.price ? <span className="text-[10px] text-gray-500">· {tl(i.price)}</span> : null}
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button onClick={() => close(i, false)} aria-label={`${i.name} kullanıldı`} title="Kullandım" className={`${btn} py-1.5 bg-emerald-500/15 text-emerald-300`}><Check className="w-4 h-4" /></button>
                  <button onClick={() => close(i, true)} aria-label={`${i.name} çöpe gitti`} title="Çöpe gitti" className={`${btn} py-1.5 bg-red-500/10 text-red-300`}><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
              {editing === i.id && (
                <div className="mt-2 pt-2 border-t border-white/5 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-gray-400">Son kullanma:</span>
                  <input type="date" defaultValue={isoOf(i.expiresAt)} onChange={(e) => expiryFromISO(e.target.value) && applyExpiry(i.id, e.target.value)}
                    className="bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white" aria-label="Son kullanma tarihi" />
                  <button type="button" onClick={() => photoRef.current?.click()} disabled={reading} className={`${btn} py-1.5 bg-white/5 text-gray-200 text-[11px] flex items-center gap-1`}>
                    {reading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />} Ambalajdan oku
                  </button>
                </div>
              )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-gray-500 text-center py-6">Kilerin boş. Listede aldıklarını işaretleyip "Alınanları kilere taşı"ya dokun ya da buradan ekle.</p>
        )}
      </div>

      <div className={`${card} space-y-3`}>
        <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
          <Recycle className="w-5 h-5 text-teal-400" /> Son 30 gün israf özeti
        </h3>
        {waste.used + waste.wasted > 0 ? (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-xl bg-black/20"><div className="text-lg font-black text-emerald-300">{waste.used}</div><div className="text-[10px] text-gray-400">kullanıldı</div></div>
              <div className="p-3 rounded-xl bg-black/20"><div className="text-lg font-black text-red-300">{waste.wasted}</div><div className="text-[10px] text-gray-400">çöpe gitti</div></div>
              <div className="p-3 rounded-xl bg-black/20"><div className="text-lg font-black text-white">{pct(waste.rate)}</div><div className="text-[10px] text-gray-400">israf oranı</div></div>
            </div>
            {waste.wasted > 0 && (
              <p className="text-[11px] text-gray-300">
                Çöpe giden: {waste.wastedCalories.toLocaleString(LOCALE)} kcal{waste.wastedMoney > 0 ? `, ${tl(waste.wastedMoney)}` : ''}.
                {waste.topWasted.length > 0 && <> En çok israf edilen: <b>{waste.topWasted.join(', ')}</b> — bunları daha küçük paketlerle almayı dene.</>}
              </p>
            )}
          </>
        ) : (
          <p className="text-[11px] text-gray-500">Kilerdeki ürünleri "kullandım" ya da "çöpe gitti" olarak işaretledikçe burada israfını göreceksin.</p>
        )}
      </div>
    </div>
  );
}
