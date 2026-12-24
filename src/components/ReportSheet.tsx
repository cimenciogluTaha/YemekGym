import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Ban, Flag, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useBackClose } from '../utils/backButton';
import { REPORT_REASONS, blockUser, hideContent, reportContent, type ReportReason } from '../utils/moderation';
import { rateWaitMessage, rateWaitSeconds } from '../utils/rateLimit';

export interface ReportTarget { recipeId: string; commentId: string; authorId: string; author: string }

/** Tarif ya da yorum için "Şikâyet et / Engelle" penceresi */
export default function ReportSheet({ target, uid, theme, onClose, onChange }: {
  target: ReportTarget; uid: string; theme: 'light' | 'dark'; onClose: () => void; onChange: () => void;
}) {
  const [busy, setBusy] = useState(false);
  useBackClose(true, onClose);
  const light = theme === 'light';

  const report = async (reason: ReportReason) => {
    const wait = rateWaitSeconds('reportAt');
    if (wait) { toast.error(rateWaitMessage(wait)); return; }
    setBusy(true);
    try {
      await reportContent(uid, target.recipeId, target.commentId, reason);
      hideContent(target.commentId || target.recipeId);
      toast.success('Şikâyetin alındı. Bu içeriği artık görmeyeceksin.');
      onChange(); onClose();
    } catch (e) {
      console.error(e);
      toast.error('Şikâyet gönderilemedi. Tekrar dene.');
      setBusy(false);
    }
  };

  const block = () => {
    blockUser(target.authorId, target.author);
    toast.success('Kişi engellendi. Tariflerini ve yorumlarını artık görmeyeceksin.');
    onChange(); onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] overflow-y-auto flex items-start justify-center p-4 pt-[max(env(safe-area-inset-top),16px)] pb-[max(env(safe-area-inset-bottom),16px)] bg-black/60 animate-fade-in" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Şikâyet et ya da engelle" onClick={(e) => e.stopPropagation()}
        className={`my-auto w-full max-w-sm p-5 rounded-3xl shadow-2xl relative ${light ? 'bg-white' : 'bg-[#15181F] border border-white/10'}`}>
        <button type="button" aria-label="Kapat" onClick={onClose} className="absolute top-3 right-3 p-2.5 rounded-full text-gray-400"><X className="w-5 h-5" /></button>
        <h3 className={`text-lg font-black mb-1 flex items-center gap-2 ${light ? 'text-zinc-900' : 'text-white'}`}><Flag className="w-5 h-5 text-rose-500" /> Şikâyet et</h3>
        <p className={`text-xs mb-4 pr-6 ${light ? 'text-zinc-600' : 'text-gray-400'}`}>Sorun ne? Şikâyetini yalnızca yönetici görür, paylaşan kişiye bildirilmez.</p>
        <div className="space-y-2">
          {REPORT_REASONS.map((r) => (
            <button key={r.id} type="button" disabled={busy} onClick={() => report(r.id)}
              className={`w-full min-h-[44px] px-4 rounded-xl text-sm font-bold text-left disabled:opacity-50 ${light ? 'bg-zinc-100 text-zinc-800' : 'bg-white/5 text-gray-200'}`}>{r.label}</button>
          ))}
        </div>
        {target.authorId && (
          <button type="button" disabled={busy} onClick={block}
            className="w-full min-h-[44px] mt-4 rounded-xl bg-rose-500/10 text-rose-500 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50">
            <Ban className="w-4 h-4" /> Bu kişiyi engelle
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
