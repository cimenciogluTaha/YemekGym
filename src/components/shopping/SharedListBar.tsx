// Ortak listenin kişileri: davetler, üyeler, arkadaş ekleme ve çıkma.
import { useState } from 'react';
import { Check, LogOut, Trash2, UserPlus, Users, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { acceptInvite, createList, deleteList, invite, kick, leaveList, loadFriends, type Person } from '../../utils/sharedList';
import { MAX_PEOPLE, type SharedList } from '../../utils/sharedListCore';
import { btn } from './ui';

interface Props { me: string; list: SharedList | null; lists: SharedList[] | null; invites: SharedList[]; nameOf: (uid: string) => string; onPick: (id: string) => void }

export default function SharedListBar({ me, list, lists, invites, nameOf, onPick }: Props) {
  const [friends, setFriends] = useState<Person[] | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = !!list && list.id === me;
  const hasOwn = !!lists?.some((l) => l.id === me);

  const openFriends = async () => {
    if (friends) { setFriends(null); return; }
    setBusy(true);
    try { setFriends(await loadFriends()); } catch { toast.error('Arkadaşların yüklenemedi.'); } finally { setBusy(false); }
  };
  const create = async () => {
    setBusy(true);
    try { await createList(); onPick(me); } catch { toast.error('Ortak liste açılamadı.'); } finally { setBusy(false); }
  };
  const canAdd = (friends ?? []).filter((f) => !list?.members.includes(f.uid) && !list?.invited.includes(f.uid));

  return (
    <div className="space-y-3 text-xs">
      {invites.map((l) => (
        <div key={l.id} className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
          <p className="text-gray-200"><b>{nameOf(l.id)}</b> <span>seni ortak alışveriş listesine çağırıyor.</span></p>
          <div className="flex gap-2">
            <button type="button" onClick={() => { acceptInvite(l); onPick(l.id); }} className={`${btn} bg-emerald-500 text-black`}><Check className="w-4 h-4" /> Katıl</button>
            <button type="button" onClick={() => leaveList(l)} className={`${btn} bg-white/5 text-gray-300`}>Reddet</button>
          </div>
        </div>
      ))}

      {(lists?.length ?? 0) > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Ortak listeler">
          {lists!.map((l) => (
            <button key={l.id} type="button" aria-pressed={list?.id === l.id} onClick={() => onPick(l.id)} className={`${btn} ${list?.id === l.id ? 'bg-emerald-500 text-black' : 'bg-white/5 text-gray-300'}`}>
              {l.id === me ? 'Benim açtığım' : nameOf(l.id)}
            </button>
          ))}
        </div>
      )}

      {list && (
        <ul className="space-y-1.5">
          {[...list.members, ...list.invited].map((uid) => (
            <li key={uid} className="flex items-center gap-2 min-h-9 text-gray-200">
              <Users className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden />
              <span className="font-bold truncate">{uid === me ? 'Sen' : nameOf(uid)}</span>
              {list.invited.includes(uid) && <span className="text-gray-400">davet edildi</span>}
              {mine && uid !== me && (
                <button type="button" onClick={() => kick(list, uid)} aria-label={`${nameOf(uid)} çıkar`} className="ml-auto w-9 h-9 grid place-items-center rounded-lg text-gray-400 cursor-pointer"><X className="w-4 h-4" /></button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        {lists && !hasOwn && <button type="button" disabled={busy} onClick={create} className={`${btn} bg-emerald-500 text-black`}><Users className="w-4 h-4" /> Ortak liste aç</button>}
        {mine && list.members.length + list.invited.length < MAX_PEOPLE && (
          <button type="button" disabled={busy} aria-expanded={!!friends} onClick={openFriends} className={`${btn} bg-emerald-500/15 text-emerald-300 border border-emerald-500/20`}><UserPlus className="w-4 h-4" /> Arkadaşını çağır</button>
        )}
        {mine && <button type="button" onClick={() => { if (window.confirm('Ortak liste herkes için silinsin mi?')) deleteList(list); }} className={`${btn} bg-white/5 text-gray-400`}><Trash2 className="w-4 h-4" /> Listeyi sil</button>}
        {list && !mine && <button type="button" onClick={() => { if (window.confirm('Bu ortak listeden çıkmak istiyor musun?')) leaveList(list); }} className={`${btn} bg-white/5 text-gray-400`}><LogOut className="w-4 h-4" /> Listeden çık</button>}
      </div>

      {friends && (canAdd.length ? (
        <ul className="space-y-1.5">
          {canAdd.map((f) => (
            <li key={f.uid} className="flex items-center justify-between gap-2 text-gray-200">
              <span className="font-bold truncate">{f.name}</span>
              <button type="button" onClick={async () => { if (await invite(list!, f.uid)) toast.success('Davet gönderildi. Kabul edince listeyi görecek.'); }} className={`${btn} bg-white/5 text-emerald-300`}>Çağır</button>
            </li>
          ))}
        </ul>
      ) : <p className="text-gray-400">Çağırabileceğin arkadaş yok. Sıralama ekranından arkadaş ekleyebilirsin.</p>)}

      <p className="text-gray-400">Listeyi ve adını yalnızca listedekiler ve çağrılan arkadaşlar görür.</p>
    </div>
  );
}
