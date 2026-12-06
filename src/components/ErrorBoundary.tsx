import { Component, ErrorInfo, ReactNode } from 'react';
import { reportError } from '../utils/errorReport';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children?: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
    reportError(error, 'react');
  }

  public render() {
    if (this.state.hasError) {
      return (this as any).props.fallback || (
        <div className="min-h-screen bg-[#0A0C10] flex items-center justify-center p-6 text-center">
          <div className="bg-[#121620] border border-rose-500/20 p-8 rounded-3xl max-w-md w-full shadow-2xl space-y-6">
            <div className="w-16 h-16 bg-rose-500/10 rounded-full flex items-center justify-center mx-auto border border-rose-500/20">
              <AlertTriangle className="w-8 h-8 text-rose-500" />
            </div>
            
            <div>
              <h2 className="text-xl font-black text-white mb-2">Beklenmeyen Bir Hata Oluştu</h2>
              <p className="text-sm text-gray-400">
                Uygulama çalışırken kritik bir hata ile karşılaşıldı. Lütfen sayfayı yenileyerek tekrar deneyin.
              </p>
            </div>

            {this.state.error && (
              <div className="bg-black/50 p-3 rounded-xl border border-white/5 text-left overflow-x-auto">
                <code className="text-[10px] text-rose-400 font-mono">
                  {this.state.error.message}
                </code>
              </div>
            )}

            <button
              onClick={() => window.location.reload()}
              className="w-full py-3 bg-rose-500 hover:bg-rose-400 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Uygulamayı Yeniden Başlat
            </button>
          </div>
        </div>
      );
    }

    return (this as any).props.children;
  }
}
