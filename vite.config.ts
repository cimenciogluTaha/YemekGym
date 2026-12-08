import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Hata raporlarında hangi sürüm olduğu görünsün: Vercel/GitHub commit kısaltması ya da derleme tarihi
const APP_VERSION = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '').slice(0, 7) || new Date().toISOString().slice(0, 10);

export default defineConfig(() => {
  return {
    define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(APP_VERSION) },
    plugins: [
      react(), 
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        // Kayıt src/main.tsx'te elle yapılır: telefon uygulamasında service worker kullanılmaz
        injectRegister: null,
        includeAssets: ['favicon.png', 'logo-apple.png', 'logo-192.png', 'logo-128.webp'],
        // 3D kas modeli: ön yüklemeye girmez (açmayan indirmesin), ilk açılışta önbelleğe alınır
        workbox: {
          runtimeCaching: [{ urlPattern: /\/assets\/[^/]+\.bin$/, handler: 'CacheFirst', options: { cacheName: 'yg-models', expiration: { maxEntries: 4 } } }],
        },
        manifest: {
          name: 'YemekGym',
          short_name: 'YemekGym',
          description: 'Sağlıklı Yemek ve Yaşam Asistanınız',
          theme_color: '#10b981',
          background_color: '#0A0C10',
          display: 'standalone',
          icons: [
            {
              src: 'logo-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'logo-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable'
            },
            {
              src: 'logo-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'logo-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            }
          ]
        }
      })
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rollupOptions: {
        output: {
          // Yalnızca bu paketler sabit parçalara gider. Nesne biçimi grafik kütüphanesinin ortak bağımlılıklarını
          // da "charts"a çekip açılışta yükletiyordu; grafikler artık yalnızca grafikli ekran açılınca iner.
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler|lucide-react|react-hot-toast)[\\/]/.test(id)) return 'vendor';
            if (/[\\/]node_modules[\\/](@firebase|firebase)[\\/]/.test(id)) return 'firebase';
            if (/[\\/]node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|recharts-scale)[\\/]/.test(id)) return 'charts';
            return undefined;
          }
        }
      }
    }
  };
});
