import { MapPin } from 'lucide-react';
import { LANG } from '../i18n';

/** Yalnızca Türkiye verisiyle çalışan bölümlerde, İngilizce kullananlara görünen not. */
export default function TurkeyOnly({ text }: { text: string }) {
  if (LANG === 'tr') return null;
  return (
    <p className="text-[11px] text-sky-300 bg-sky-500/10 border border-sky-500/20 rounded-xl px-3 py-2 flex items-start gap-1.5">
      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden />
      <span>{text}</span>
    </p>
  );
}
