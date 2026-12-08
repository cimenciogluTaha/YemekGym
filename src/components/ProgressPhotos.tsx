// Gelişim fotoğrafları: haftalık vücut fotoğrafı + kaydırmalı önce/sonra karşılaştırma.
// Fotoğraflar yalnızca bu telefonda kalır (bkz. utils/progressPhotos).
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, ImagePlus, Trash2, ShieldCheck, ArrowLeftRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { auth } from '../firebase';
import { downscale } from '../utils/image';
import { addPhoto, deletePhoto, listPhotos, defaultPair, pairSummary, photoDue, MAX_PHOTOS, type ProgressPhoto } from '../utils/progressPhotos';
import { LOCALE } from '../i18n';

const fmtDate = (t: number) => new Date(t).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });

function currentWeight(): number | undefined {
  const w = Number(localStorage.getItem('vitacore_current_weight'));
  return w > 20 && w < 400 ? w : undefined;
}

export default function ProgressPhotos() {
  const uid = auth.currentUser?.uid || '';
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pair, setPair] = useState<[string, string] | null>(null);
  const [split, setSplit] = useState(50);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);

  const reload = async () => {
    try {
      const list = await listPhotos(uid);
      setPhotos(list);
      const p = defaultPair(list);
      setPair((prev) => (prev && list.some((x) => x.id === prev[0]) && list.some((x) => x.id === prev[1]) ? prev : p ? [p[0].id, p[1].id] : null));
    } catch {
      toast.error('Fotoğraflar okunamadı.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { reload(); }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !uid) return;
    if (photos.length >= MAX_PHOTOS) { toast.error(`En fazla ${MAX_PHOTOS} fotoğraf saklanır; eskilerden birkaçını sil.`); return; }
    setBusy(true);
    try {
      const dataUrl = await downscale(file, 1080);
      await addPhoto({ uid, takenAt: Date.now(), dataUrl, weight: currentWeight() });
      await reload();
      toast.success('Fotoğraf bu telefona kaydedildi.');
    } catch {
      toast.error('Fotoğraf kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: ProgressPhoto) => {
    // İlk dokunuş onay ister: fotoğrafın yedeği yok, silinen geri gelmez
    if (confirmId !== p.id) { setConfirmId(p.id); setTimeout(() => setConfirmId((c) => (c === p.id ? null : c)), 4000); return; }
    setConfirmId(null);
    await deletePhoto(p.id).catch(() => {});
    if (pair && pair.includes(p.id)) setPair(null);
    reload();
  };

  const choose = (id: string) => {
    // Dokunulan fotoğraf karşılaştırmanın "sonra" tarafı olur; "önce" en eski kalır ya da yer değiştirir
    if (!pair) { const first = photos[0]?.id; if (first && first !== id) setPair([first, id]); return; }
    if (id === pair[0] || id === pair[1]) return;
    const a = photos.find((x) => x.id === pair[0])!;
    const b = photos.find((x) => x.id === id)!;
    setPair(a.takenAt <= b.takenAt ? [a.id, b.id] : [b.id, a.id]);
  };

  const before = pair ? photos.find((p) => p.id === pair[0]) : undefined;
  const after = pair ? photos.find((p) => p.id === pair[1]) : undefined;

  return (
    <div className="bg-[#15181F] p-5 rounded-3xl border border-white/5 space-y-4">
      <div>
        <h3 className="text-xs uppercase tracking-widest text-gray-400 font-semibold flex items-center gap-2">
          <Camera className="w-4 h-4 text-emerald-400" aria-hidden /> Gelişim fotoğrafları
        </h3>
        <p className="text-[11px] text-gray-500 mt-1">Haftada bir, aynı ışıkta ve aynı duruşla çek; değişimi kilodan daha iyi gösterir.</p>
      </div>

      <p className="flex items-start gap-1.5 text-[11px] text-emerald-300/90 bg-emerald-500/10 rounded-xl p-2.5">
        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden />
        Fotoğraflar yalnızca bu telefonda kalır: buluta yüklenmez, yedeklenmez, yapay zekâya gönderilmez. Telefonu değiştirirsen ya da uygulamayı silersen kaybolur.
      </p>

      {photoDue(photos) && !loading && (
        <p className="text-xs text-amber-200">{photos.length ? 'Son fotoğraftan bu yana bir hafta geçti; yenisini çekmenin zamanı.' : 'İlk fotoğrafını çek; birkaç hafta sonra karşılaştırırsın.'}</p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => camRef.current?.click()} disabled={busy || !uid} className="flex items-center justify-center gap-2 py-3 rounded-2xl bg-emerald-500 text-black text-sm font-bold disabled:opacity-50">
          <Camera className="w-4 h-4" aria-hidden /> {busy ? 'Kaydediliyor…' : 'Fotoğraf çek'}
        </button>
        <button type="button" onClick={() => galRef.current?.click()} disabled={busy || !uid} className="flex items-center justify-center gap-2 py-3 rounded-2xl bg-white/5 border border-white/10 text-white text-sm font-bold disabled:opacity-50">
          <ImagePlus className="w-4 h-4" aria-hidden /> Galeriden
        </button>
        <input ref={camRef} type="file" accept="image/*" capture="user" onChange={onFile} className="hidden" aria-hidden tabIndex={-1} />
        <input ref={galRef} type="file" accept="image/*" onChange={onFile} className="hidden" aria-hidden tabIndex={-1} />
      </div>

      {before && after && (
        <div className="space-y-2 max-w-md mx-auto w-full">
          <div className="relative w-full aspect-[3/4] rounded-2xl overflow-hidden bg-black select-none" data-no-swipe>
            <img src={after.dataUrl} alt={`Sonra: ${fmtDate(after.takenAt)}`} className="absolute inset-0 w-full h-full object-cover" draggable={false} />
            <img
              src={before.dataUrl}
              alt={`Önce: ${fmtDate(before.takenAt)}`}
              className="absolute inset-0 w-full h-full object-cover"
              style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
              draggable={false}
            />
            <div className="absolute top-0 bottom-0 w-0.5 bg-white/90 pointer-events-none" style={{ left: `${split}%` }} aria-hidden>
              <span className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shadow">
                <ArrowLeftRight className="w-4 h-4" />
              </span>
            </div>
            <span className="absolute left-2 top-2 text-[10px] font-bold bg-black/60 text-white px-2 py-0.5 rounded-full">Önce · {fmtDate(before.takenAt)}</span>
            <span className="absolute right-2 top-2 text-[10px] font-bold bg-black/60 text-white px-2 py-0.5 rounded-full">Sonra · {fmtDate(after.takenAt)}</span>
          </div>
          <input
            type="range" min={0} max={100} value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            className="w-full accent-emerald-500"
            aria-label="Önce/sonra karşılaştırma çizgisi"
          />
          <p className="text-xs text-gray-300 text-center">{pairSummary(before, after)}</p>
        </div>
      )}

      {photos.length > 0 && (
        <div>
          <p className="text-[11px] text-gray-500 mb-2">{photos.length >= 2 ? 'Karşılaştırmak için bir fotoğrafa dokun.' : 'Karşılaştırma için en az 2 fotoğraf gerekir.'}</p>
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            {[...photos].reverse().map((p) => {
              const sel = pair?.includes(p.id);
              return (
                <div key={p.id} className={`relative rounded-xl overflow-hidden border ${sel ? 'border-emerald-400' : 'border-white/5'}`}>
                  <button type="button" onClick={() => choose(p.id)} className="block w-full aspect-[3/4]" aria-label={`${fmtDate(p.takenAt)} fotoğrafını karşılaştır`}>
                    <img src={p.dataUrl} alt="" className="w-full h-full object-cover" loading="lazy" draggable={false} />
                  </button>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 pt-4 pb-1 flex items-end justify-between pointer-events-none">
                    <span className="text-[9px] text-white font-bold leading-tight">{fmtDate(p.takenAt)}{typeof p.weight === 'number' ? <><br />{String(p.weight).replace('.', ',')} kg</> : null}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(p)}
                    className={`absolute right-1 top-1 h-7 rounded-full flex items-center justify-center ${confirmId === p.id ? 'px-2 bg-rose-500 text-white text-[10px] font-bold' : 'w-7 bg-black/60 text-gray-200'}`}
                    aria-label={confirmId === p.id ? 'Silmeyi onayla' : `${fmtDate(p.takenAt)} fotoğrafını sil`}
                  >
                    {confirmId === p.id ? 'Sil?' : <Trash2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
