// Diyetisyene verilecek aylık PDF. Tamamı telefonda hazırlanır; hiçbir veri sunucuya gitmez.
import { useEffect, useRef, useState } from 'react';
import { FileText, RefreshCw, Share2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { auth } from '../firebase';
import { t, LOCALE } from '../i18n';
import { PROFILE_STORAGE_KEY } from '../utils/aiClient';
import { factsFor, readLog } from '../utils/logStore';
import { loadHistory } from '../utils/health';
import { readWeights } from '../utils/weightLog';
import { buildReport, hasReportData, isoDay, reportDates } from '../utils/monthlyReport';
import { buildPdf, toBase64 } from '../utils/pdf';
import { renderReport, type ReportPerson } from '../utils/reportPages';

type Range = 'last30' | 'month';

function readJson<T>(key: string, empty: T): T {
  try { return (JSON.parse(localStorage.getItem(key) || 'null') as T) ?? empty; } catch { return empty; }
}

function collect(range: Range, hasProfile: boolean) {
  const dates = reportDates(range);
  const hist = loadHistory()?.list ?? [];
  const sleep = readJson<any[]>('vitacore_sleep_logs', []);
  // Saatteki tartı da sayılır; aynı gün elle girilen varsa o geçerli
  const own = readWeights();
  const watch = hist.filter((h) => h.weight && !own.some((w) => w.iso === h.date)).map((h) => ({ date: '', iso: h.date, weight: h.weight! }));
  return buildReport({
    ownGoal: hasProfile ? readLog(isoDay(new Date()))?.calorieGoal ?? null : null,
    dates,
    logs: Object.fromEntries(dates.map((d) => [d, readLog(d)])),
    steps: Object.fromEntries(dates.map((d) => [d, factsFor(d).steps])),
    weights: [...own, ...watch],
    sleepLogs: Array.isArray(sleep) ? sleep.filter((s) => s && typeof s.id === 'string' && Number.isFinite(s.duration)) : [],
    watchSleep: Object.fromEntries(hist.filter((h) => h.sleepMinutes).map((h) => [h.date, h.sleepMinutes!])),
  });
}

function person(): ReportPerson {
  const p = readJson<any>(PROFILE_STORAGE_KEY, null);
  // Profil başka bir hesaba aitse kullanılmaz
  const mine = p && (p.uid ?? null) === (auth.currentUser?.uid ?? null) ? p : {};
  return {
    name: localStorage.getItem('vitacore_username') || auth.currentUser?.displayName || '',
    age: mine.age, gender: mine.gender, height: mine.height, targetWeight: mine.targetWeight,
    macros: readJson<any>('vitacore_profile_macros', undefined),
  };
}

export default function MonthlyReport() {
  const [range, setRange] = useState<Range>('last30');
  const [diary, setDiary] = useState(true);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [doc, setDoc] = useState<{ pdf: Uint8Array; name: string; previews: string[] } | null>(null);
  const shown = useRef<string[]>([]);

  const clear = () => { shown.current.forEach((u) => URL.revokeObjectURL(u)); shown.current = []; setDoc(null); };
  useEffect(() => () => shown.current.forEach((u) => URL.revokeObjectURL(u)), []);
  // Seçim değişince eski rapor yanlışlıkla paylaşılmasın
  useEffect(clear, [range, diary, note]);

  const now = new Date();
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });

  const create = async () => {
    setBusy(true);
    clear();
    try {
      const who = person();
      const r = collect(range, !!who.height);
      if (!hasReportData(r)) { toast.error('Bu dönemde kayıt yok. Önce öğün ya da tartı kaydı ekle.'); return; }
      const pages = await renderReport(r, who, { note, diary });
      shown.current = pages.map((p) => URL.createObjectURL(new Blob([p.jpeg as BlobPart], { type: 'image/jpeg' })));
      setDoc({ pdf: buildPdf(pages), name: `yemekgym-rapor-${r.to}.pdf`, previews: shown.current });
    } catch (e) {
      console.error('[rapor]', e);
      toast.error('Rapor hazırlanamadı. Tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!doc) return;
    try {
      if (Capacitor.isNativePlatform()) {
        const saved = await Filesystem.writeFile({ path: doc.name, data: toBase64(doc.pdf), directory: Directory.Cache });
        await Share.share({ title: t('Beslenme raporu'), files: [saved.uri] });
        return;
      }
      const file = new File([doc.pdf as BlobPart], doc.name, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: t('Beslenme raporu') }); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = doc.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch (e: any) {
      // Paylaşım menüsünü kapatmak hata değildir
      if (!/cancel|abort/i.test(`${e?.name} ${e?.message}`)) toast.error('Rapor paylaşılamadı. Tekrar dene.');
    }
  };

  return (
    <section className="bg-[#121620] border border-white/5 rounded-3xl p-6 space-y-5">
      <div>
        <h3 className="text-base font-black text-white flex items-center gap-2"><FileText className="w-5 h-5 text-emerald-400" aria-hidden /> Diyetisyen için PDF rapor</h3>
        <p className="text-xs text-gray-400 mt-1">Yalnızca kendi kayıtlarından hesaplanır, telefonunda hazırlanır. Paylaşmadıkça kimse göremez.</p>
      </div>

      <div role="group" aria-label="Rapor dönemi" className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/30">
        {([['last30', 'Son 30 gün'], ['month', lastMonth]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={range === id} onClick={() => setRange(id)}
            className={`min-h-11 rounded-lg text-sm font-semibold cursor-pointer ${range === id ? 'bg-white/15 text-white' : 'text-gray-400'}`}>
            {label}
          </button>
        ))}
      </div>

      <label className="flex items-center gap-3 min-h-11 text-sm text-gray-200 cursor-pointer">
        <input type="checkbox" checked={diary} onChange={(e) => setDiary(e.target.checked)} className="w-5 h-5 accent-emerald-500" />
        Yediklerimin listesini de ekle
      </label>

      <div>
        <label htmlFor="report-note" className="text-xs text-gray-400 block mb-1.5">Diyetisyenine notun (isteğe bağlı)</label>
        <textarea id="report-note" rows={3} maxLength={1500} value={note} onChange={(e) => setNote(e.target.value)}
          className="w-full bg-[#0F1117] border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-emerald-500 resize-none" />
      </div>

      {!doc ? (
        <button type="button" onClick={create} disabled={busy}
          className="w-full min-h-12 rounded-xl bg-emerald-500 text-black font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60">
          {busy ? <RefreshCw className="w-4 h-4 animate-spin" aria-hidden /> : <FileText className="w-4 h-4" aria-hidden />}
          {busy ? 'Hazırlanıyor...' : 'Raporu hazırla'}
        </button>
      ) : (
        <div className="space-y-3">
          <div data-no-swipe className="flex gap-3 overflow-x-auto pb-2">
            {doc.previews.map((u, i) => (
              <img key={u} src={u} alt={LOCALE === 'tr-TR' ? `Sayfa ${i + 1}` : `Page ${i + 1}`} className="h-72 w-auto rounded-lg border border-white/10 bg-white shrink-0" />
            ))}
          </div>
          <button type="button" onClick={share}
            className="w-full min-h-12 rounded-xl bg-emerald-500 text-black font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer">
            <Share2 className="w-4 h-4" aria-hidden /> Paylaş ya da kaydet
          </button>
        </div>
      )}
    </section>
  );
}
