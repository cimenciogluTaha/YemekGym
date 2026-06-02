import { useState } from 'react';
import { Watch, RefreshCw, CheckCircle2, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';

export default function DeviceSync({ theme = 'dark', onSyncComplete }: { theme?: 'light' | 'dark', onSyncComplete: (steps: number) => void }) {
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(() => localStorage.getItem('vitacore_last_sync'));

  const handleSync = () => {
    setSyncing(true);
    
    // Simulate network/device connection delay
    setTimeout(() => {
      // Generate a realistic step count if none exists, or just simulate adding steps
      const newSteps = Math.floor(Math.random() * 4000) + 3000; // Random steps between 3k-7k
      onSyncComplete(newSteps);
      
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setLastSync(now);
      localStorage.setItem('vitacore_last_sync', now);
      
      setSyncing(false);
      toast.success("Cihaz senkronizasyonu tamamlandı!");
    }, 2500);
  };

  return (
    <div className={`w-full relative overflow-hidden rounded-3xl p-5 transition-all group ${
      theme === 'light' 
        ? 'bg-gradient-to-br from-indigo-50 to-white border border-indigo-100 shadow-sm' 
        : 'bg-gradient-to-br from-indigo-900/20 to-black/40 border border-indigo-500/10'
    }`}>
      {/* Decorative background blur */}
      <div className="absolute -top-10 -right-10 w-32 h-32 bg-indigo-500/20 rounded-full blur-3xl group-hover:bg-indigo-500/30 transition-all"></div>
      
      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className={`p-3 rounded-2xl ${theme === 'light' ? 'bg-indigo-100 text-indigo-600' : 'bg-indigo-500/20 text-indigo-400'}`}>
            <Watch className="w-6 h-6" />
          </div>
          <div>
            <h4 className={`font-black text-lg ${theme === 'light' ? 'text-zinc-900' : 'text-white'}`}>Cihaz Senkronizasyonu</h4>
            <p className={`text-xs mt-0.5 flex items-center gap-1.5 ${theme === 'light' ? 'text-zinc-500' : 'text-gray-400'}`}>
              <Smartphone className="w-3 h-3" />
              Apple Health & Google Fit
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 w-full sm:w-auto">
          {lastSync && (
            <div className={`text-xs text-right hidden sm:block ${theme === 'light' ? 'text-zinc-500' : 'text-gray-500'}`}>
              Son Eşitleme: <br/> <strong className={theme === 'light' ? 'text-zinc-800' : 'text-gray-300'}>{lastSync}</strong>
            </div>
          )}
          
          <button
            onClick={handleSync}
            disabled={syncing}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold transition-all ${
              syncing 
                ? 'bg-indigo-500/50 cursor-not-allowed text-white' 
                : 'bg-indigo-500 hover:bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 hover:-translate-y-0.5'
            }`}
          >
            {syncing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Eşitleniyor...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Verileri Çek
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
