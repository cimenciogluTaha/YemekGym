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
        background: '#1B1E19',
        color: '#fff',
        borderRadius: '14px',
        fontSize: '13px',
      }
    }} />
  </StrictMode>,
);
