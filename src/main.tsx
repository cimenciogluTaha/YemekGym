import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

import { Toaster } from 'react-hot-toast';

import { ErrorBoundary } from './components/ErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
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
