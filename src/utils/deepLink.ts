// Uygulama içi derin bağlantı: bildirimden "Ekstralar → Alışveriş & Kiler → Menü" gibi iç içe bir ekrana gitmek.
// Yol oturum deposuna yazılır ve olay yayınlanır; her seviye kendi parçasını okur, en derindeki siler.
// Böylece ekran o anda açık olsa da, sekme değişince sonradan yüklense de çalışır.
import { useEffect } from 'react';

const KEY = 'yemekgym_open';
const EVT = 'yemekgym-open';

export function openPath(path: string) {
  try { sessionStorage.setItem(KEY, path); } catch { /* yok say */ }
  window.dispatchEvent(new Event(EVT));
}

/** level: yolun kaçıncı parçası (0'dan). last: en derin seviyeyse yolu tüketir. */
export function useDeepLink(level: number, last: boolean, onOpen: (segment: string) => void) {
  useEffect(() => {
    const check = () => {
      let path: string | null = null;
      try { path = sessionStorage.getItem(KEY); } catch { return; }
      const seg = path?.split('/')[level];
      if (!seg) return;
      if (last) { try { sessionStorage.removeItem(KEY); } catch { /* yok say */ } }
      onOpen(seg);
    };
    check();
    window.addEventListener(EVT, check);
    return () => window.removeEventListener(EVT, check);
    // onOpen her çizimde yeni olabilir; yalnızca bağlanırken okunur
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, last]);
}
