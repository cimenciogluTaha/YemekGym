import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import '../styles/intro.css';

/**
 * Açılış animasyonu (~3 sn):
 *  1. Izgaralı koyu zemin, ışıklı nokta
 *  2. Logonun hatları teknik çizim gibi çizilir (yaprak, kalp, dambıl, kavis, yıldız) + yapı noktaları
 *  3. Gerçek logo parlayarak çizimin üstüne gelir
 *  4. Logo yukarı kayar, "YemekGym" harf harf ve slogan belirir
 *  5. Logo ekrana doğru büyüyerek "içinden geçilir", uygulama açılır
 * Tam animasyon yalnızca ilk açılışta (kurulumdan sonra) oynar; sonraki açılışlarda ~0,7 sn'lik
 * kısa logo geçişi gösterilir. Oturum başına bir kez; dokununca geçilir; "hareketi azalt" açıksa hiç gösterilmez.
 */

const SEEN_KEY = 'yemekgym_intro_seen';
const FULL_SEEN_KEY = 'yemekgym_intro_full_seen';
const TOTAL_MS = 3300;
const QUICK_MS = 700;

// Logonun 1024×1024 görseline göre elle çıkarılmış hatlar (yalnızca çizim aşaması için)
const PATHS: { d: string; delay: number; dur: number; color?: string }[] = [
  // Yaprak ve damarı
  { d: 'M290 322 C 248 410 278 520 410 556 C 446 468 402 360 290 322 Z', delay: 0.25, dur: 0.75 },
  { d: 'M300 352 C 342 420 380 480 410 552', delay: 0.55, dur: 0.5 },
  // Kalp
  { d: 'M380 388 C 424 356 486 372 510 430 C 540 368 612 360 642 402', delay: 0.4, dur: 0.6 },
  // Dambıl (sap + plakalar)
  { d: 'M612 330 L 742 356', delay: 0.7, dur: 0.35 },
  { d: 'M624 268 L 606 344 M648 282 L 632 350 M760 318 L 744 388 M782 334 L 768 392', delay: 0.85, dur: 0.4 },
  // Ana kavis (J)
  { d: 'M312 598 C 296 684 420 694 520 642 C 604 594 652 480 656 336', delay: 0.5, dur: 0.8 },
  // Mavi dış kontur
  { d: 'M692 462 C 704 562 622 652 500 736 L 458 692', delay: 0.75, dur: 0.6, color: '#6D7CFF' },
  // Yıldız
  { d: 'M510 456 L 522 498 L 564 510 L 522 522 L 510 564 L 498 522 L 456 510 L 498 498 Z', delay: 1.0, dur: 0.45 },
];

// Yapı noktaları (vektör çizim kulpları)
const NODES: [number, number, number][] = [
  [290, 322, 0.3], [410, 556, 0.6], [380, 388, 0.45], [642, 402, 0.8], [510, 430, 0.7],
  [612, 330, 0.75], [742, 356, 0.95], [312, 598, 0.55], [656, 336, 1.1], [500, 736, 1.05], [510, 510, 1.2],
];

const WORD = 'YemekGym';

function shouldShow() {
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  } catch { /* depolama kapalıysa yine göster */ }
  return true;
}

function isQuick() {
  try { return !!localStorage.getItem(FULL_SEEN_KEY); } catch { return false; }
}

export default function SplashIntro() {
  const [show, setShow] = useState(shouldShow);
  const [quick] = useState(isQuick);
  const [leaving, setLeaving] = useState(false);

  // Açılışta konan koyu zemini, animasyon yoksa hemen, varsa bitince kaldır
  useEffect(() => {
    if (!show) document.documentElement.classList.remove('yg-boot');
  }, [show]);

  useEffect(() => {
    if (!show) return;
    try { sessionStorage.setItem(SEEN_KEY, '1'); localStorage.setItem(FULL_SEEN_KEY, '1'); } catch { /* yok say */ }
    const t = setTimeout(() => setShow(false), quick ? QUICK_MS : TOTAL_MS);
    // Geçiş başlarken alttaki sayfa kendi temasına dönsün
    const z = setTimeout(() => document.documentElement.classList.remove('yg-boot'), quick ? 400 : 2750);
    return () => { clearTimeout(t); clearTimeout(z); };
  }, [show, quick]);

  if (!show) return null;

  const skip = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(() => setShow(false), 320);
  };

  return createPortal(
    <div
      className={`yg-intro ${quick ? 'yg-intro--quick' : ''} ${leaving ? 'yg-intro--leave' : ''}`}
      onClick={skip}
      role="presentation"
      aria-hidden="true"
    >
      <div className="yg-intro__grid" />
      <div className="yg-intro__spark" />

      <div className="yg-intro__stage">
        <div className="yg-intro__mark">
          <svg viewBox="0 0 1024 1024" className="yg-intro__sketch">
            <defs>
              <filter id="yg-glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="6" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>
            <circle cx="290" cy="322" r="2" className="yg-intro__spot" />
            {/* Yardımcı çizgiler */}
            <g className="yg-intro__guides">
              <circle cx="512" cy="512" r="390" />
              <line x1="120" y1="512" x2="904" y2="512" />
              <line x1="512" y1="120" x2="512" y2="904" />
              <line x1="220" y1="804" x2="804" y2="220" />
            </g>
            <g filter="url(#yg-glow)">
              {PATHS.map((p, i) => (
                <path
                  key={i}
                  d={p.d}
                  pathLength={1}
                  className="yg-intro__path"
                  style={{ animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, stroke: p.color }}
                />
              ))}
            </g>
            {NODES.map(([x, y, d], i) => (
              <rect key={i} x={x - 7} y={y - 7} width={14} height={14} className="yg-intro__node" style={{ animationDelay: `${d}s` }} />
            ))}
          </svg>
          <img src="/logo-512.webp" alt="" className="yg-intro__logo" draggable={false} />
        </div>

        <div className="yg-intro__word">
          {WORD.split('').map((ch, i) => (
            <span key={i} style={{ animationDelay: `${1.75 + i * 0.045}s` }} className={i >= 5 ? 'yg-intro__accent' : ''}>{ch}</span>
          ))}
        </div>
        <div className="yg-intro__rule" />
        <p className="yg-intro__tag">Beslenme · Antrenman · Yapay zekâ koçun</p>
      </div>
    </div>,
    document.body,
  );
}
