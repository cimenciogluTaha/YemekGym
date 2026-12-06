import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { Capacitor } from '@capacitor/core';
import { installErrorReporting } from './utils/errorReport';

installErrorReporting();

// Service worker yalnızca web'de (PWA). Telefon uygulaması dosyaları zaten içinde taşır;
// orada önbellek eski sürümü açtırdığı için varsa kaldırılır.
if ('serviceWorker' in navigator) {
  if (Capacitor.isNativePlatform()) {
    navigator.serviceWorker.getRegistrations().then(async (regs) => {
      if (!regs.length) return;
      await Promise.all(regs.map((r) => r.unregister()));
      if ('caches' in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
      location.reload();
    }).catch(() => {});
  } else if (import.meta.env.PROD) {
    import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {});
  }
}

import { Toaster } from 'react-hot-toast';

import { ErrorBoundary } from './components/ErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    <Toaster position="bottom-center" toastOptions={{
      style: {
        background: '#1B1E19',
        color: '#fff',
        borderRadius: '14px',
        fontSize: '13px',
      }
    }} />
  </StrictMode>,
);
