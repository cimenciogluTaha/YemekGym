// three.js ile döndürülebilir, kaslarına dokunulabilen anatomik insan figürü.
// Figür scripts/body/generate.ts ile kodla üretilir (body3d/body.bin; dış model/lisans yok). Gerçekçi görünüm için
// ortam ışığı (RoomEnvironment), film tonlaması ve kas lifi dokusu kullanılır.
// Pil için sürekli çizim yapılmaz; yalnızca döndürme/değişiklikte kare çizilir.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { fatigueOf, type RegionId, type LoadMap } from '../utils/bodyRegions';
import { loadAnatomy, PALETTE, type Anatomy } from './body3d/anatomy';
import { contactShadow } from './body3d/shadow';

export interface Body3DProps {
  theme: 'light' | 'dark';
  selected: Set<RegionId>;
  load: LoadMap;
  /** 'front' | 'back' değişince figür o yöne döner */
  view: 'front' | 'back';
  onToggle: (id: RegionId) => void;
  onViewChange?: (v: 'front' | 'back') => void;
  onError?: () => void;
}

export default function Body3D({ theme, selected, load, view, onToggle, onViewChange, onError }: Body3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const api = useRef<{
    paint: (theme: 'light' | 'dark', selected: Set<RegionId>, load: LoadMap) => void;
    turnTo: (angle: number) => void;
  } | null>(null);
  const cb = useRef({ onToggle, onViewChange });
  cb.current = { onToggle, onViewChange };

  // Sahne bir kez kurulur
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
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.touchAction = 'pan-y'; // dikey kaydırma sayfayı kaydırır, yatay sürükleme döndürür
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;

    const camera = new THREE.PerspectiveCamera(28, 0.75, 0.1, 20);
    const target = new THREE.Vector3(0, 0.8, 0);
    camera.position.set(0, 0.95, 4.5);
    camera.lookAt(target);

    // Stüdyo ışığı: üst-ön anahtar ışık, yandan dolgu, arkadan kontur
    const key = new THREE.DirectionalLight(0xfff3ea, 2.2);
    key.position.set(1.6, 3, 2.4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfe8ff, 0.6);
    fill.position.set(-2.5, 1.2, 1.5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 1.4);
    rim.position.set(-1, 2.2, -3);
    scene.add(rim);

    const pivot = new THREE.Group();
    pivot.add(contactShadow());
    scene.add(pivot);
    let body: Anatomy | null = null;
    let disposed = false;
    let pending: (() => void) | null = null;

    let raf = 0;
    const render = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; renderer.render(scene, camera); });
    };

    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = `${w}px`;
      renderer.domElement.style.height = `${h}px`;
      camera.aspect = w / h;
      // Dar ekranda tüm boy sığsın
      camera.position.z = 4.5 * Math.max(1, 0.72 / (w / h));
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // Yumuşak dönüş (ön/arka düğmeleri)
    let tween = 0;
    const turnTo = (angle: number) => {
      cancelAnimationFrame(tween);
      const start = pivot.rotation.y;
      const delta = ((angle - start) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI; // en kısa yol
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 500);
        pivot.rotation.y = start + delta * (1 - Math.pow(1 - k, 3));
        renderer.render(scene, camera);
        if (k < 1) tween = requestAnimationFrame(step);
      };
      tween = requestAnimationFrame(step);
    };

    // Sürükle → döndür, dokun → kas seç
    const ray = new THREE.Raycaster();
    let down: { x: number; y: number; rot: number; id: number } | null = null;
    let dragged = false;
    const el = renderer.domElement;
    const onDown = (e: PointerEvent) => {
      cancelAnimationFrame(tween);
      down = { x: e.clientX, y: e.clientY, rot: pivot.rotation.y, id: e.pointerId };
      dragged = false;
    };
    const onMove = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x;
      if (!dragged && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - down.y)) {
        dragged = true;
        el.setPointerCapture?.(e.pointerId);
      }
      if (dragged) {
        pivot.rotation.y = down.rot + dx * 0.012;
        render();
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const wasDrag = dragged;
      down = null;
      if (wasDrag) {
        const a = ((pivot.rotation.y % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        cb.current.onViewChange?.(a > Math.PI / 2 && a < (Math.PI * 3) / 2 ? 'back' : 'front');
        return;
      }
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      // İlk isabet: önde seçilemeyen bir parça varsa arkasındaki kas seçilmez
      if (!body) return;
      const hit = ray.intersectObject(body.mesh, false)[0];
      const region = hit?.face ? body.regionAt(hit.face.a) : null;
      if (region) cb.current.onToggle(region);
    };
    const onCancel = () => { down = null; };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);

    const paint = (th: 'light' | 'dark', sel: Set<RegionId>, ld: LoadMap) => {
      if (!body) { pending = () => paint(th, sel, ld); return; }
      const now = Date.now();
      body.setColors(th, (id) => {
        if (sel.has(id)) return { color: PALETTE.selected, glow: 0x05402b };
        const f = fatigueOf(ld[id], now);
        if (f === 'fatigued') return { color: PALETTE.fatigued, glow: 0x3a0503 };
        if (f === 'recovering') return { color: PALETTE.recovering, glow: 0x2a1800 };
        return { color: PALETTE[th].muscle, glow: 0x000000 };
      });
      render();
    };

    api.current = { paint, turnTo };

    loadAnatomy(theme).then((a) => {
      if (disposed) { a.dispose(); return; }
      body = a;
      pivot.add(a.mesh);
      if (pending) { pending(); pending = null; } else render();
    }).catch(() => onError?.());

    return () => {
      api.current = null;
      disposed = true;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(tween);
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

  useEffect(() => { api.current?.paint(theme, selected, load); }, [theme, selected, load]);
  useEffect(() => { api.current?.turnTo(view === 'back' ? Math.PI : 0); }, [view]);

  return <div ref={hostRef} className="absolute inset-0 cursor-grab active:cursor-grabbing select-none" />;
}
