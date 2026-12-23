import { Bell } from 'lucide-react';

interface NotificationBannerProps {
  message: string | null;
  onClose: () => void;
  isFixed?: boolean;
}

export function NotificationBanner({ message, onClose, isFixed = false }: NotificationBannerProps) {
  if (!message) return null;

  return (
    <div 
      id="toast-banner" 
      className={`${isFixed ? 'fixed top-0 left-0 right-0 z-[60]' : 'relative z-50 mb-[calc(-1*env(safe-area-inset-top,0px))]'} bg-gradient-to-r from-emerald-600 to-teal-800 text-white pt-[calc(env(safe-area-inset-top,0px)+12px)] pb-3 px-6 text-sm flex items-center justify-between shadow-2xl transition-all duration-500 border-b border-white/10 shrink-0`}
    >
      <div className="flex items-center gap-3 mx-auto">
        <Bell className="w-5 h-5 text-yellow-300 shrink-0" />
        <span className="font-semibold tracking-wide font-display">{message}</span>
      </div>
      <button 
        type="button" 
        onClick={onClose} 
        className="text-white/80 hover:text-white font-bold text-xs bg-black/20 hover:bg-black/40 px-2.5 py-1 rounded-lg transition-colors"
      >
        Kapat
      </button>
    </div>
  );
}
