import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(reg => console.log('PWA: Service Worker registered successfully:', reg.scope))
      .catch(err => console.error('PWA: Service Worker registration failed:', err));
  });
}

import { Toaster } from 'react-hot-toast';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Toaster position="bottom-center" toastOptions={{
      style: {
        background: '#1e293b',
        color: '#fff',
        borderRadius: '12px',
        border: '1px solid rgba(59,130,246,0.3)',
      }
    }} />
  </StrictMode>,
);
