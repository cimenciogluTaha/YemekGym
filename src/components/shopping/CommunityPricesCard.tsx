import { useState } from 'react';
import { Users, Loader2, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { SHARE_PRICES_KEY, fetchCommunity, sharingEnabled, stopSharing, type CommunityPrices } from '../../utils/communityPrices';
import { card, btn, tl } from './ui';

/** Topluluk fiyatları: açık rızayla paylaşılan fişlerden, market başına medyan (en az 3 kişi). */
export default function CommunityPricesCard({ list }: { list: { name: string; match: string }[] }) {
  const [sharing, setSharing] = useState(sharingEnabled);
  const [busy, setBusy] = useState(false);
  const [prices, setPrices] = useState<CommunityPrices | null>(null);

  const toggle = async () => {
    if (!sharing) {
      localStorage.setItem(SHARE_PRICES_KEY, '1');
      setSharing(true);
      toast.success('Bundan sonra kaydettiğin fiş fiyatları kimliğin gösterilmeden paylaşılacak.');
      return;
    }
    setBusy(true);
    try {
      await stopSharing();
      setSharing(false);
      toast('Paylaşım kapatıldı; daha önce paylaştığın fiyatlar silindi.');
    } catch (e: any) {
      toast.error(e?.message || 'Paylaşım kapatılamadı. Tekrar dene.');
    } finally { setBusy(false); }
  };

  const load = async () => {
    const matches = [...new Set(list.map((i) => i.match).filter(Boolean))];
    if (!matches.length) { toast('Önce listene ürün ekle.'); return; }
    setBusy(true);
    try {
      const r = await fetchCommunity(matches);
      if (r.disabled) toast('Topluluk fiyatları şu an kapalı.');
      setPrices(r.prices);
    } catch (e: any) {
      toast.error(e?.message || 'Topluluk fiyatlarına ulaşılamadı.');
    } finally { setBusy(false); }
  };

  const rows = prices
    ? list.flatMap((i) => {
      const m = i.match.trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
      const kg = prices[`${m}|kg`], adet = prices[`${m}|adet`];
      const stats = kg ?? adet;
      return stats ? [{ name: i.name, unit: kg ? 'kg' : 'adet', stats }] : [];
    })
    : [];

  return (
    <div className={`${card} space-y-3`}>
      <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
        <Users className="w-5 h-5 text-sky-400" /> Topluluk fiyatları
      </h3>
      <p className="text-[11px] text-gray-400">
        Diğer kullanıcıların fişlerinden, son 30 günün market başına ortanca fiyatı. Bir market, en az 3 farklı kişinin fiyatı varsa gösterilir.
      </p>

      <button type="button" onClick={load} disabled={busy} className={`${btn} w-full bg-sky-500/15 text-sky-200 flex items-center justify-center gap-2`}>
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />} Listemdeki ürünler için getir
      </button>

      {prices && (rows.length ? (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.name} className="p-3 rounded-xl bg-[#0A0C10]/40 border border-white/5">
              <div className="text-[12px] text-white font-medium">{r.name}</div>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {r.stats.slice(0, 4).map((s, n) => (
                  <span key={s.store} className={`text-[10px] rounded-md px-1.5 py-0.5 ${n === 0 ? 'bg-emerald-500/15 text-emerald-200 font-bold' : 'bg-white/5 text-gray-300'}`}>
                    {s.store}: {tl(s.median)}/{r.unit} <span className="opacity-70">({s.contributors} kişi)</span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-gray-500 text-center py-2">Listendeki ürünler için henüz yeterli topluluk fiyatı yok. Paylaşanlar arttıkça burada görünecek.</p>
      ))}

      <div className="pt-2 border-t border-white/5 flex items-start justify-between gap-3">
        <div className="text-[11px] text-gray-400">
          <p className="text-gray-200 font-bold flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Fiyatlarımı toplulukla paylaş</p>
          <p className="mt-0.5">Yalnızca ürün, market zinciri, fiyat ve gram gider; adın, e-postan, fiş görseli, tarih ve konum gitmez; kimin paylaştığı görünmez. Kapatınca paylaştıkların silinir.</p>
        </div>
        <button
          type="button" role="switch" aria-checked={sharing} onClick={toggle} disabled={busy}
          aria-label="Fiyatlarımı toplulukla paylaş"
          className={`shrink-0 w-12 h-7 rounded-full p-0.5 transition-colors ${sharing ? 'bg-emerald-500' : 'bg-white/10'}`}
        >
          <span className={`block w-6 h-6 rounded-full bg-white transition-transform ${sharing ? 'translate-x-5' : ''}`} />
        </button>
      </div>
    </div>
  );
}
