import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { Capacitor } from '@capacitor/core';
import { installErrorReporting } from './utils/errorReport';
import { LANG, loadLanguage } from './i18n';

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

// Telefon klavyesi açıkken alt menüyü gizle (yoksa klavyenin üstüne çıkıp ekranı daraltıyor).
// Klavye, pencere yüksekliğinin belirgin biçimde azalmasından ve odakta bir yazı alanı olmasından anlaşılır.
{
  let maxH = window.innerHeight, lastW = window.innerWidth;
  const typing = () => {
    const el = document.activeElement as HTMLElement | null;
    return !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable
      || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range', 'file'].includes((el as HTMLInputElement).type)));
  };
  const check = () => {
    if (window.innerWidth !== lastW) { lastW = window.innerWidth; maxH = window.innerHeight; } // yön değişti
    maxH = Math.max(maxH, window.innerHeight);
    document.documentElement.classList.toggle('yg-kb', typing() && window.innerHeight < maxH * 0.8);
  };
  window.addEventListener('resize', check);
  document.addEventListener('focusin', () => setTimeout(check, 300));
  document.addEventListener('focusout', () => setTimeout(check, 100));
}

// İngilizce modda sözlük ve ekran çevirmeni ilk çizimden önce kurulur (Türkçe metin görünüp kaybolmasın)
async function boot() {
  if (LANG === 'en') {
    try {
      await loadLanguage();
      const { startDomTranslation } = await import('./i18n/domTranslate');
      startDomTranslation();
    } catch (e) {
      console.warn('[i18n] yüklenemedi', e);
    }
  }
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
}
boot();

// Yazı tipi ekranı bekletmez: ilk çizimden sonra iner (yavaş internette açılış takılmasın), gelene kadar telefonun yazı tipi görünür
{
  const font = document.createElement('link');
  font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap';
  requestAnimationFrame(() => setTimeout(() => document.head.append(font), 0));
}
