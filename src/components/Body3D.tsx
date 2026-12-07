// three.js ile kaslarına dokunulabilen anatomik insan figürü: ön ve arka görünüm yan yana.
// Figür scripts/body/generate.ts ile kodla üretilir (body3d/body.bin; dış model/lisans yok). Gerçekçi görünüm için
// ortam ışığı (RoomEnvironment), film tonlaması, oluk gölgesi ve kas lifi dokusu kullanılır.
// Sürüklenince iki figür birlikte döner, bırakınca ön/arka duruşa geri yerleşir.
// Pil için sürekli çizim yapılmaz; yalnızca döndürme/değişiklikte kare çizilir.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { fatigueScore, REGION_BY_ID, type RegionId, type LoadMap } from '../utils/bodyRegions';
import { volumeLevel } from '../utils/training';
import { loadAnatomy, PALETTE, heatColor, type Anatomy } from './body3d/anatomy';
import { contactShadow } from './body3d/shadow';

export interface Body3DProps {
  theme: 'light' | 'dark';
  selected: Set<RegionId>;
  load: LoadMap;
  /** 'fatigue': toparlanma ısısı; 'volume': son 7 günün set sayısı */
  mode?: 'fatigue' | 'volume';
  volume?: Partial<Record<RegionId, number>>;
  onToggle: (id: RegionId) => void;
  onError?: () => void;
}

const GAP = 0.44; // iki figürün merkezden uzaklığı (m)
const VOLUME_COLOR = { low: 0x5b9cf0, ideal: 0xa3e635, high: 0xc084fc } as const;
const MAX_ZOOM = 2.6;
type PaintArgs = [theme: 'light' | 'dark', selected: Set<RegionId>, load: LoadMap, mode: 'fatigue' | 'volume', volume: Partial<Record<RegionId, number>>];

export default function Body3D({ theme, selected, load, mode = 'fatigue', volume = {}, onToggle, onError }: Body3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const api = useRef<{ paint: (...a: PaintArgs) => void; resetZoom: () => void } | null>(null);
  const [label, setLabel] = useState<{ text: string; x: number; y: number; key: number } | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const cb = useRef({ onToggle, setLabel, setZoomed });
  cb.current = { onToggle, setLabel, setZoomed };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      onError?.();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.domElement.style.touchAction = 'pan-y'; // dikey kaydırma sayfayı kaydırır, yatay sürükleme döndürür
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.5;

    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
    const target = new THREE.Vector3(0, 0.88, 0);

    // Stüdyo ışığı: üst anahtar ışık, iki yandan kontur (kas hatlarını belirginleştirir)
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(0.8, 3, 3);
    scene.add(key);
    const rimL = new THREE.DirectionalLight(0xcfe0ff, 1.3);
    rimL.position.set(-3, 1.5, -1.5);
    scene.add(rimL);
    const rimR = new THREE.DirectionalLight(0xffe7d6, 1.0);
    rimR.position.set(3, 1.2, -1.5);
    scene.add(rimR);

    // Ön (solda) ve arka (sağda) figür; aynı model ve renkleri paylaşır
    const front = new THREE.Group(), back = new THREE.Group();
    front.position.x = -GAP;
    back.position.x = GAP;
    front.add(contactShadow());
    back.add(contactShadow());
    scene.add(front, back);
    let rot = 0;
    const applyRot = () => { front.rotation.y = rot; back.rotation.y = rot + Math.PI; };
    applyRot();

    let body: Anatomy | null = null;
    let disposed = false;
    let pending: (() => void) | null = null;

    let raf = 0;
    const render = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; renderer.render(scene, camera); });
    };

    // Yakınlaştırma: görüntünün bir alt dikdörtgeni gösterilir (setViewOffset); ışın atma bunu hesaba katar
    let zoom = 1, vx = 0, vy = 0; // vx, vy: görünen alanın sol üstü (0..1 oranı)
    const applyView = () => {
      const w = host.clientWidth, h = host.clientHeight;
      if (zoom <= 1.001) { zoom = 1; vx = 0; vy = 0; camera.clearViewOffset(); }
      else {
        const f = 1 / zoom;
        vx = Math.min(1 - f, Math.max(0, vx)); vy = Math.min(1 - f, Math.max(0, vy));
        camera.setViewOffset(w, h, vx * w, vy * h, w * f, h * f);
      }
      cb.current.setZoomed(zoom > 1);
    };

    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = `${w}px`;
      renderer.domElement.style.height = `${h}px`;
      camera.aspect = w / h;
      // İki figür yan yana sığsın: dikeyde ~1.95 m, yatayda ~1.75 m
      const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const d = Math.max(1.02 / t, 0.9 / (t * camera.aspect));
      camera.position.set(0, 0.95, d);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      applyView();
      render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // Bırakınca ön/arka duruşa yumuşak dönüş
    let tween = 0;
    const settle = () => {
      cancelAnimationFrame(tween);
      const start = rot;
      const goal = Math.round(rot / (Math.PI * 2)) * Math.PI * 2;
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 550);
        rot = start + (goal - start) * (1 - Math.pow(1 - k, 3));
        applyRot();
        renderer.render(scene, camera);
        if (k < 1) tween = requestAnimationFrame(step);
        else rot = 0;
      };
      tween = requestAnimationFrame(step);
    };

    // Sürükle → döndür, dokun → kas seç
    const ray = new THREE.Raycaster();
    const el = renderer.domElement;
    // Dokunmalar: tek parmak yatay sürükleme → döndür (yakınken → kaydır), iki parmak → yakınlaştır, dokunuş → kas seç
    const pts = new Map<number, { x: number; y: number }>();
    let down: { x: number; y: number; rot: number; vx: number; vy: number; id: number; t: number } | null = null;
    let dragged = false;
    let pinch: { d: number; zoom: number } | null = null;
    let lastTap = 0;
    let lastTapRegion: RegionId | null = null;
    const setTouch = () => { el.style.touchAction = zoom > 1 ? 'none' : 'pan-y'; };

    const zoomAt = (z: number, cx: number, cy: number) => {
      // (cx, cy): eleman içinde 0..1; o noktanın altındaki görüntü yerinde kalır
      const f0 = 1 / zoom, nz = Math.min(MAX_ZOOM, Math.max(1, z)), f1 = 1 / nz;
      const px = vx + cx * f0, py = vy + cy * f0;
      zoom = nz; vx = px - cx * f1; vy = py - cy * f1;
      applyView(); setTouch(); render();
    };
    const resetZoom = () => { zoom = 1; applyView(); setTouch(); render(); };

    const onDown = (e: PointerEvent) => {
      cancelAnimationFrame(tween);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom };
        down = null; dragged = true;
        return;
      }
      down = { x: e.clientX, y: e.clientY, rot, vx, vy, id: e.pointerId, t: performance.now() };
      dragged = false;
    };
    const onMove = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const r = el.getBoundingClientRect();
        zoomAt(pinch.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d), ((a.x + b.x) / 2 - r.left) / r.width, ((a.y + b.y) / 2 - r.top) / r.height);
        return;
      }
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!dragged && Math.hypot(dx, dy) > 6 && (zoom > 1 || Math.abs(dx) > Math.abs(dy))) {
        dragged = true;
        el.setPointerCapture?.(e.pointerId);
      }
      if (!dragged) return;
      if (zoom > 1) {
        const r = el.getBoundingClientRect();
        vx = down.vx - dx / r.width / zoom; vy = down.vy - dy / r.height / zoom;
        applyView();
      } else {
        rot = down.rot + dx * 0.012;
        applyRot();
      }
      render();
    };
    const onUp = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pinch) { if (pts.size < 2) pinch = null; return; }
      if (!down || e.pointerId !== down.id) return;
      const wasDrag = dragged;
      down = null;
      if (wasDrag) { if (zoom <= 1) settle(); return; }
      // Çift dokunuş: yakınlaştır / sıfırla
      const t = performance.now();
      const r = el.getBoundingClientRect();
      if (t - lastTap < 300) {
        lastTap = 0;
        // İlk dokunuşun seçimini geri al: çift dokunuş yalnızca yakınlaştırır
        if (lastTapRegion) { cb.current.onToggle(lastTapRegion); lastTapRegion = null; cb.current.setLabel(null); }
        if (zoom > 1) resetZoom(); else zoomAt(2, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
        return;
      }
      lastTap = t;
      if (!body) return;
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      // İlk isabet: önde seçilemeyen bir parça varsa arkasındaki kas seçilmez
      const hit = ray.intersectObjects([front, back], true).find((h) => h.object.userData.anatomy);
      const region = hit?.face ? body.regionAt(hit.face.a) : null;
      lastTapRegion = region;
      if (region) {
        cb.current.onToggle(region);
        cb.current.setLabel({ text: REGION_BY_ID[region].label, x: e.clientX - r.left, y: e.clientY - r.top, key: t });
      }
    };
    const onCancel = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (down && dragged && zoom <= 1) settle();
      down = null;
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);

    // Boyama: yeni seçilen kas kısa bir an daha parlak yanar
    let prevSel = new Set<RegionId>();
    let pulseTimer = 0;
    const paint = (th: 'light' | 'dark', sel: Set<RegionId>, ld: LoadMap, md: 'fatigue' | 'volume', vol: Partial<Record<RegionId, number>>) => {
      if (!body) { pending = () => paint(th, sel, ld, md, vol); return; }
      const now = Date.now();
      const fresh = new Set([...sel].filter((id) => !prevSel.has(id)));
      prevSel = new Set(sel);
      const colorOf = (bright: boolean) => (id: RegionId) => {
        if (sel.has(id)) return { color: PALETTE.selected, glow: bright && fresh.has(id) ? 0x1f8a5c : 0x053d2a };
        if (md === 'volume') {
          const lv = volumeLevel(vol[id]);
          return lv === 'none' ? { color: PALETTE[th].muscle, glow: 0 } : { color: VOLUME_COLOR[lv], glow: 0 };
        }
        const f = fatigueScore(ld[id], now);
        return f > 0 ? heatColor(f) : { color: PALETTE[th].muscle, glow: 0 };
      };
      clearTimeout(pulseTimer);
      body.setColors(th, colorOf(fresh.size > 0));
      render();
      if (fresh.size) pulseTimer = window.setTimeout(() => { body?.setColors(th, colorOf(false)); render(); }, 260);
    };
    api.current = { paint, resetZoom };

    loadAnatomy(theme).then((a) => {
      if (disposed) { a.dispose(); return; }
      body = a;
      a.mesh.userData.anatomy = true;
      const twin = a.mesh.clone();
      twin.userData.anatomy = true;
      front.add(a.mesh);
      back.add(twin);
      if (pending) { pending(); pending = null; } else render();
    }).catch(() => onError?.());

    return () => {
      api.current = null;
      disposed = true;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(tween);
      clearTimeout(pulseTimer);
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      body?.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      el.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { api.current?.paint(theme, selected, load, mode, volume); }, [theme, selected, load, mode, volume]);

  // Dokunulan kasın adı kısa süre görünür
  useEffect(() => {
    if (!label) return;
    const t = setTimeout(() => setLabel(null), 1400);
    return () => clearTimeout(t);
  }, [label]);

  return (
    <>
      <div ref={hostRef} className="absolute inset-0 cursor-grab active:cursor-grabbing select-none" />
      {label && (
        <span key={label.key} aria-hidden
          className="absolute pointer-events-none -translate-x-1/2 -translate-y-full px-2.5 py-1 rounded-full bg-black/75 text-white text-[11px] font-bold shadow animate-fade-in"
          style={{ left: label.x, top: label.y - 10 }}>
          {label.text}
        </span>
      )}
      {zoomed && (
        <button type="button" onClick={() => api.current?.resetZoom()}
          className="absolute top-2 right-2 px-3 min-h-[32px] rounded-full bg-black/60 text-white text-[11px] font-bold">
          Uzaklaştır
        </button>
      )}
    </>
  );
}
