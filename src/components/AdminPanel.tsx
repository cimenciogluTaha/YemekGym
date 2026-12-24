import { useEffect, useState, type ReactNode } from 'react';
import { X, Shield, Users, Crown, Ticket, Bug, MessageSquare, Flag, RefreshCw, Trash2, Copy, Search, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  fetchStats, searchUsers, getEntitlement, setPremium, listEntitlements, describeEntitlement,
  listCodes, createCode, deleteCode, listErrors, deleteErrors, listRecipes, listComments, deleteComment, deleteRecipe, listReports, closeReport,
  type UserRow, type EntRow, type CodeRow, type ErrRow, type RecipeRow, type CommentRow, type ReportRow,
} from '../utils/admin';
import { REPORT_REASONS } from '../utils/moderation';
import { LOCALE } from '../i18n';

type Section = 'stats' | 'premium' | 'codes' | 'errors' | 'community' | 'reports';

const SECTIONS: { id: Section; label: string; icon: any }[] = [
  { id: 'stats', label: 'Özet', icon: Users },
  { id: 'premium', label: 'Premium', icon: Crown },
  { id: 'codes', label: 'Kodlar', icon: Ticket },
  { id: 'errors', label: 'Hatalar', icon: Bug },
  { id: 'community', label: 'Topluluk', icon: MessageSquare },
  { id: 'reports', label: 'Şikâyetler', icon: Flag },
];

const when = (ms?: number) => ms ? new Date(ms).toLocaleString(LOCALE, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
const errMsg = (e: any) => (e?.code === 'permission-denied' ? 'Yetki yok (yönetici kuralı)' : e?.message || 'Hata');

function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-white/5 bg-[#121620] p-4 space-y-3">{children}</div>;
}
function Btn({ children, onClick, tone = 'base', disabled }: { children: ReactNode; onClick: () => void; tone?: 'base' | 'ok' | 'danger'; disabled?: boolean }) {
  const c = tone === 'ok' ? 'bg-emerald-500 text-black' : tone === 'danger' ? 'bg-rose-500/15 text-rose-400 border border-rose-500/20' : 'bg-white/5 text-gray-200 border border-white/10';
  return <button type="button" disabled={disabled} onClick={onClick} className={`px-3 py-2 rounded-xl text-xs font-bold active:scale-95 disabled:opacity-40 ${c}`}>{children}</button>;
}

/** Yalnızca admins/{uid} belgesi olan hesaba görünür; her işlem Firestore kurallarında yeniden denetlenir. */
export default function AdminPanel({ onClose }: { onClose: () => void }) {
  const [section, setSection] = useState<Section>('stats');
  return (
    <div className="fixed inset-0 z-[60] bg-[#0A0C10] flex flex-col" role="dialog" aria-modal="true" aria-label="Yönetici paneli">
      <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-emerald-400" aria-hidden />
          <h2 className="text-base font-black text-white">Yönetici paneli</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Kapat" className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-gray-300"><X className="w-5 h-5" /></button>
      </div>
      <div className="flex gap-1.5 px-3 py-2 overflow-x-auto border-b border-white/5" role="tablist">
        {SECTIONS.map(s => (
          <button key={s.id} type="button" role="tab" aria-selected={section === s.id} onClick={() => setSection(s.id)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${section === s.id ? 'bg-emerald-500 text-black' : 'bg-white/5 text-gray-300'}`}>
            <s.icon className="w-3.5 h-3.5" aria-hidden /> {s.label}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-4 pb-[max(env(safe-area-inset-bottom),24px)] space-y-4">
        {section === 'stats' && <Stats />}
        {section === 'premium' && <Premium />}
        {section === 'codes' && <Codes />}
        {section === 'errors' && <Errors />}
        {section === 'community' && <Community />}
        {section === 'reports' && <Reports />}
      </div>
    </div>
  );
}

function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const load = () => { setLoading(true); fn().then(setData).catch(e => toast.error(errMsg(e))).finally(() => setLoading(false)); };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, loading, reload: load, setData };
}

function Header({ title, loading, onReload }: { title: string; loading?: boolean; onReload?: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <h3 className="text-sm font-black text-white">{title}</h3>
      {onReload && <button type="button" onClick={onReload} aria-label="Yenile" className="text-gray-400 p-1">{loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}</button>}
    </div>
  );
}

function Stats() {
  const { data, loading, reload } = useLoad(fetchStats);
  const items: [string, number | null | undefined][] = [
    ['Liderlik profili (≈ kullanıcı)', data?.users], ['Premium/deneme/davet kaydı', data?.entitlements],
    ['Topluluk tarifi', data?.recipes], ['Hata raporu', data?.errors], ['Davet kodu', data?.codes],
  ];
  return (
    <Card>
      <Header title="Genel durum" loading={loading} onReload={reload} />
      <div className="grid grid-cols-2 gap-2">
        {items.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-white/[0.04] p-3">
            <div className="text-xl font-black text-white">{v == null ? '—' : v.toLocaleString(LOCALE)}</div>
            <div className="text-[11px] text-gray-400">{k}</div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-gray-500">Toplam hesap sayısı Firebase Konsolu → Authentication'da görünür; burada liderlik profili olanlar sayılır. Sağlık verileri panelden okunamaz.</p>
    </Card>
  );
}

function Premium() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<UserRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<UserRow | null>(null);
  const [ent, setEnt] = useState<any>(undefined);
  const list = useLoad(listEntitlements);

  const search = async () => {
    setBusy(true);
    try { setRows(await searchUsers(q)); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const pick = async (u: UserRow) => {
    setSel(u); setEnt(undefined);
    try { setEnt(await getEntitlement(u.uid)); } catch (e) { toast.error(errMsg(e)); }
  };
  const apply = async (days: number) => {
    if (!sel) return;
    if (!window.confirm(days > 0 ? `${sel.name} için ${days} gün premium eklensin mi? (Kalan süresi varsa üstüne eklenir, en çok 400 gün.)` : `${sel.name} kullanıcısının hakkı geri alınsın mı?`)) return;
    setBusy(true);
    try { const total = await setPremium(sel.uid, days); toast.success(days > 0 ? `Premium: toplam ${total} gün` : 'Hak geri alındı'); await pick(sel); list.reload(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <>
      <Card>
        <Header title="Kullanıcıya premium ver" />
        <div className="flex gap-2">
          <input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()} placeholder="Görünen ad ya da kullanıcı kimliği (UID)"
            className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white" />
          <Btn onClick={search} disabled={busy || !q.trim()}><Search className="w-4 h-4" /></Btn>
        </div>
        {rows.length > 0 && (
          <ul className="space-y-1">
            {rows.map(u => (
              <li key={u.uid}>
                <button type="button" onClick={() => pick(u)} className={`w-full text-left px-3 py-2 rounded-xl text-sm ${sel?.uid === u.uid ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/[0.03] text-gray-200'}`}>
                  {u.name} <span className="text-[10px] text-gray-500 font-mono">{u.uid.slice(0, 8)}…</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {sel && (
          <div className="rounded-xl bg-white/[0.04] p-3 space-y-2">
            <div className="text-sm text-white font-bold">{sel.name}</div>
            <div className="text-[11px] text-gray-400 font-mono break-all">{sel.uid}</div>
            <div className="text-xs text-gray-300">Şu an: {ent === undefined ? '…' : describeEntitlement(ent).label}</div>
            <div className="flex flex-wrap gap-2">
              {[30, 90, 365].map(d => <span key={d}><Btn tone="ok" disabled={busy || ent === undefined} onClick={() => apply(d)}>+{d} gün</Btn></span>)}
              <Btn tone="danger" disabled={busy || !ent} onClick={() => apply(0)}>Geri al</Btn>
            </div>
            <p className="text-[10px] text-gray-500">Etkin hakkın kalan günü korunur, eklenen gün üstüne yazılır. Geri alınan kullanıcı davet kodu kullanamaz; gerekirse buradan yeniden verilir.</p>
          </div>
        )}
      </Card>
      <Card>
        <Header title="Son haklar" loading={list.loading} onReload={list.reload} />
        <ul className="space-y-1">
          {(list.data ?? []).map((r: EntRow) => {
            const s = describeEntitlement(r.data);
            return (
              <li key={r.uid}>
                <button type="button" onClick={() => pick({ uid: r.uid, name: r.name })} className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] text-left">
                  <span className="text-sm text-gray-200 truncate">{r.name}</span>
                  <span className={`text-[11px] font-bold shrink-0 ${s.active ? 'text-emerald-400' : 'text-gray-500'}`}>{s.label}</span>
                </button>
              </li>
            );
          })}
          {list.data?.length === 0 && <li className="text-xs text-gray-500">Kayıt yok.</li>}
        </ul>
      </Card>
    </>
  );
}

function Codes() {
  const { data, loading, reload } = useLoad(listCodes);
  const [days, setDays] = useState(30);
  const [maxUses, setMaxUses] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const copy = (c: string) => navigator.clipboard?.writeText(c).then(() => toast.success('Kopyalandı'), () => toast(c));
  const create = async () => {
    setBusy(true);
    try { const id = await createCode(days, maxUses, note); setNote(''); copy(id); reload(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    if (!window.confirm(`${id} kodu silinsin mi? (Kullananların hakkı sürer.)`)) return;
    try { await deleteCode(id); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const num = (v: string, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || lo)));
  return (
    <>
      <Card>
        <Header title="Yeni davet kodu" />
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] text-gray-400">Süre (gün)
            <input type="number" inputMode="numeric" min={1} max={365} value={days} onChange={e => setDays(num(e.target.value, 1, 365))} className="mt-1 w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white" />
          </label>
          <label className="text-[11px] text-gray-400">Kullanım sınırı
            <input type="number" inputMode="numeric" min={1} max={1000} value={maxUses} onChange={e => setMaxUses(num(e.target.value, 1, 1000))} className="mt-1 w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white" />
          </label>
        </div>
        <input value={note} maxLength={80} onChange={e => setNote(e.target.value)} placeholder="Not (kime verildi), isteğe bağlı" className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white" />
        <Btn tone="ok" disabled={busy} onClick={create}>Kod oluştur ve kopyala</Btn>
      </Card>
      <Card>
        <Header title="Kodlar" loading={loading} onReload={reload} />
        <ul className="space-y-1.5">
          {(data ?? []).map((c: CodeRow) => (
            <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03]">
              <div className="min-w-0">
                <div className="font-mono text-sm text-white">{c.id}</div>
                <div className="text-[11px] text-gray-400 truncate">{c.days} gün · {c.uses}/{c.maxUses} kullanıldı{c.note ? ` · ${c.note}` : ''}</div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button type="button" aria-label="Kopyala" onClick={() => copy(c.id)} className="p-2 text-gray-300"><Copy className="w-4 h-4" /></button>
                <button type="button" aria-label="Sil" onClick={() => remove(c.id)} className="p-2 text-rose-400"><Trash2 className="w-4 h-4" /></button>
              </div>
            </li>
          ))}
          {data?.length === 0 && <li className="text-xs text-gray-500">Kod yok.</li>}
        </ul>
      </Card>
    </>
  );
}

function Errors() {
  const { data, loading, reload } = useLoad(listErrors);
  const [open, setOpen] = useState<string | null>(null);
  const del = async (ids: string[]) => {
    if (ids.length > 1 && !window.confirm(`Listelenen ${ids.length} hata raporu silinsin mi?`)) return;
    try { await deleteErrors(ids); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Card>
      <Header title="Son hata raporları" loading={loading} onReload={reload} />
      {!!data?.length && <Btn tone="danger" onClick={() => del(data.map(e => e.id))}>Listelenenlerin hepsini sil</Btn>}
      <ul className="space-y-1.5">
        {(data ?? []).map((e: ErrRow) => (
          <li key={e.id} className="rounded-xl bg-white/[0.03] px-3 py-2">
            <div className="flex items-start justify-between gap-2">
              <button type="button" onClick={() => setOpen(open === e.id ? null : e.id)} className="text-left min-w-0">
                <div className="text-sm text-white break-words">{e.message}</div>
                <div className="text-[10px] text-gray-500">{when(e.at)} · {e.where} · {e.platform} · {e.version} · {e.page}</div>
              </button>
              <button type="button" aria-label="Sil" onClick={() => del([e.id])} className="p-1 text-rose-400 shrink-0"><Trash2 className="w-4 h-4" /></button>
            </div>
            {open === e.id && <pre className="mt-2 text-[10px] text-gray-400 whitespace-pre-wrap break-all">{e.stack || '(yığın yok)'}</pre>}
          </li>
        ))}
        {data?.length === 0 && <li className="text-xs text-gray-500">Hata raporu yok.</li>}
      </ul>
    </Card>
  );
}

function Reports() {
  const { data, loading, reload, setData } = useLoad(listReports);
  const close = async (r: ReportRow) => {
    try { await closeReport(r.id); setData((d) => d?.filter((x) => x.id !== r.id) ?? null); } catch (e) { toast.error(errMsg(e)); }
  };
  const remove = async (r: ReportRow) => {
    if (!window.confirm('Şikâyet edilen içerik kalıcı olarak silinsin mi?')) return;
    try {
      if (r.commentId) await deleteComment(r.recipeId, r.commentId); else await deleteRecipe(r.recipeId);
      await closeReport(r.id);
      toast.success('İçerik silindi');
      reload();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Card>
      <Header title="Şikâyetler" loading={loading} onReload={reload} />
      <ul className="space-y-1.5">
        {(data ?? []).map((r) => (
          <li key={r.id} className="rounded-xl bg-white/[0.03] px-3 py-2 space-y-2">
            <div className="flex flex-wrap gap-x-2 text-[11px] text-gray-400">
              <span className="text-rose-400 font-bold">{REPORT_REASONS.find((x) => x.id === r.reason)?.label ?? r.reason}</span>
              <span>{r.kind === 'tarif' ? 'Tarif' : 'Yorum'}</span><span>{when(r.at)}</span>
            </div>
            {r.gone ? <p className="text-xs text-gray-500">İçerik zaten silinmiş.</p>
              : <p data-i18n-skip className="text-xs text-gray-300 break-words"><b className="text-gray-100">{r.author}:</b> {r.text}</p>}
            <div className="flex gap-2">
              {!r.gone && <Btn tone="danger" onClick={() => remove(r)}>İçeriği sil</Btn>}
              <Btn onClick={() => close(r)}>Şikâyeti kapat</Btn>
            </div>
          </li>
        ))}
        {data?.length === 0 && <li className="text-xs text-gray-500">Şikâyet yok.</li>}
      </ul>
    </Card>
  );
}

function Community() {
  const { data, loading, reload, setData } = useLoad(listRecipes);
  const [open, setOpen] = useState<string | null>(null);
  const [comments, setComments] = useState<CommentRow[] | null>(null);
  const toggle = async (id: string) => {
    if (open === id) { setOpen(null); return; }
    setOpen(id); setComments(null);
    try { setComments(await listComments(id)); } catch (e) { toast.error(errMsg(e)); }
  };
  const delRecipe = async (r: RecipeRow) => {
    if (!window.confirm(`"${r.title}" tarifi ve ${r.comments} yorumu kalıcı olarak silinsin mi?`)) return;
    try { await deleteRecipe(r.id); setData(d => d?.filter(x => x.id !== r.id) ?? null); toast.success('Tarif silindi'); } catch (e) { toast.error(errMsg(e)); }
  };
  const delComment = async (recipeId: string, c: CommentRow) => {
    if (!window.confirm(`${c.author} kullanıcısının yorumu silinsin mi?`)) return;
    try { await deleteComment(recipeId, c.id); setComments(cs => cs?.filter(x => x.id !== c.id) ?? null); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Card>
      <Header title="Son topluluk tarifleri" loading={loading} onReload={reload} />
      <ul className="space-y-1.5">
        {(data ?? []).map((r: RecipeRow) => (
          <li key={r.id} className="rounded-xl bg-white/[0.03] px-3 py-2">
            <div className="flex items-start justify-between gap-2">
              <button type="button" onClick={() => toggle(r.id)} className="text-left min-w-0">
                <div data-i18n-skip className="text-sm text-white font-bold break-words">{r.title}</div>
                <div className="text-[11px] text-gray-400 line-clamp-2 break-words">{r.description}</div>
                <div className="text-[10px] text-gray-500">{r.author} · {when(r.createdAt)} · {r.likes} beğeni · {r.comments} yorum</div>
              </button>
              <button type="button" aria-label="Tarifi sil" onClick={() => delRecipe(r)} className="p-1 text-rose-400 shrink-0"><Trash2 className="w-4 h-4" /></button>
            </div>
            {open === r.id && (
              <ul className="mt-2 space-y-1 border-t border-white/5 pt-2">
                {comments == null && <li className="text-xs text-gray-500">Yükleniyor…</li>}
                {comments?.map(c => (
                  <li key={c.id} className="flex items-start justify-between gap-2">
                    <span data-i18n-skip className="text-xs text-gray-300 break-words"><b className="text-gray-100">{c.author}:</b> {c.text}</span>
                    <button type="button" aria-label="Yorumu sil" onClick={() => delComment(r.id, c)} className="p-1 text-rose-400 shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
                  </li>
                ))}
                {comments?.length === 0 && <li className="text-xs text-gray-500">Yorum yok.</li>}
              </ul>
            )}
          </li>
        ))}
        {data?.length === 0 && <li className="text-xs text-gray-500">Tarif yok.</li>}
      </ul>
    </Card>
  );
}
