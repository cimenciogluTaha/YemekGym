import type { ReactNode } from 'react';
import { EXPLICIT_CONSENT_URL } from '../utils/account';

export interface Consents { health: boolean; transfer: boolean }
export const NO_CONSENT: Consents = { health: false, transfer: false };
export const allConsented = (c: Consents) => c.health && c.transfer;

/** KVKK: her amaç için ayrı kutu (işleme ve yurt dışına aktarma tek seçenekle alınmaz); hiçbiri önceden işaretli gelmez. */
export default function ConsentChecks({ value, onChange }: { value: Consents; onChange: (c: Consents) => void }) {
  const link = <a href={EXPLICIT_CONSENT_URL} target="_blank" rel="noopener noreferrer" className="text-emerald-400 font-bold underline">açık rıza</a>;
  const row = (k: keyof Consents, text: ReactNode) => (
    <label className="flex items-start gap-2 py-1 cursor-pointer">
      <input type="checkbox" checked={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.checked })} className="mt-0.5 w-4 h-4 accent-emerald-500 shrink-0" />
      <span>{text} {link} veriyorum.</span>
    </label>
  );
  return (
    <>
      {row('health', 'Sağlık verilerimin (kilo, boy, beslenme, adım, uyku, nabız, girersem vücut ölçüleri ve regl) işlenmesine')}
      {row('transfer', 'Bu verilerin hizmet için yurt dışındaki sunuculara aktarılmasına')}
    </>
  );
}
