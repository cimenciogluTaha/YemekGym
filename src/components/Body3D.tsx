// three.js ile kaslarına dokunulabilen anatomik insan figürü: ön ve arka görünüm yan yana.
// Figür scripts/body/generate.ts ile kodla üretilir (body3d/body.bin; dış model/lisans yok). Gerçekçi görünüm için
// ortam ışığı (RoomEnvironment), film tonlaması, oluk gölgesi ve kas lifi dokusu kullanılır.
// Sürüklenince iki figür birlikte döner, bırakınca ön/arka duruşa geri yerleşir.
// Pil için sürekli çizim yapılmaz; yalnızca döndürme/değişiklikte kare çizilir.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { fatigueScore, type RegionId, type LoadMap } from '../utils/bodyRegions';
import { loadAnatomy, PALETTE, heatColor, type Anatomy } from './body3d/anatomy';
import { contactShadow } from './body3d/shadow';

export interface Body3DProps {
  theme: 'light' | 'dark';
  selected: Set<RegionId>;
  load: LoadMap;
  onToggle: (id: RegionId) => void;
  onError?: () => void;
}

const GAP = 0.44; // iki figürün merkezden uzaklığı (m)

export default function Body3D({ theme, selected, load, onToggle, onError }: Body3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const api = useRef<{ paint: (theme: 'light' | 'dark', selected: Set<RegionId>, load: LoadMap) => void } | null>(null);
  const cb = useRef({ onToggle });
  cb.current = { onToggle };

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
    let down: { x: number; y: number; rot: number; id: number } | null = null;
    let dragged = false;
    const el = renderer.domElement;
    const onDown = (e: PointerEvent) => {
      cancelAnimationFrame(tween);
      down = { x: e.clientX, y: e.clientY, rot, id: e.pointerId };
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
        rot = down.rot + dx * 0.012;
        applyRot();
        render();
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const wasDrag = dragged;
      down = null;
      if (wasDrag) { settle(); return; }
      if (!body) return;
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      // İlk isabet: önde seçilemeyen bir parça varsa arkasındaki kas seçilmez
      const hit = ray.intersectObjects([front, back], true).find((h) => h.object.userData.anatomy);
      const region = hit?.face ? body.regionAt(hit.face.a) : null;
      if (region) cb.current.onToggle(region);
    };
    const onCancel = () => { if (down && dragged) settle(); down = null; };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);

    const paint = (th: 'light' | 'dark', sel: Set<RegionId>, ld: LoadMap) => {
      if (!body) { pending = () => paint(th, sel, ld); return; }
      const now = Date.now();
      body.setColors(th, (id) => {
        if (sel.has(id)) return { color: PALETTE.selected, glow: 0x053d2a };
        const f = fatigueScore(ld[id], now);
        return f > 0 ? heatColor(f) : { color: PALETTE[th].muscle, glow: 0 };
      });
      render();
    };
    api.current = { paint };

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

  return <div ref={hostRef} className="absolute inset-0 cursor-grab active:cursor-grabbing select-none" />;
}
