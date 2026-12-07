// three.js ile döndürülebilir, bölgelerine dokunulabilen stilize insan gövdesi.
// Model dosyası yok: gövde basit geometrilerden kodla kurulur (lisans/indirme yok, küçük).
// Pil için sürekli çizim yapılmaz; yalnızca döndürme/değişiklikte kare çizilir.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { REGIONS, fatigueOf, type RegionId, type LoadMap } from '../utils/bodyRegions';

export interface Body3DProps {
  theme: 'light' | 'dark';
  selected: Set<RegionId>;
  load: LoadMap;
  /** 'front' | 'back' değişince gövde o yöne döner */
  view: 'front' | 'back';
  onToggle: (id: RegionId) => void;
  onViewChange?: (v: 'front' | 'back') => void;
  onError?: () => void;
}

const COLORS = {
  dark: { neutral: 0x22262d, ready: 0x6b7689, bg: 0x000000 },
  light: { neutral: 0xe8ebe9, ready: 0x98a49d, bg: 0xffffff },
  recovering: 0xf59e0b,
  fatigued: 0xef4444,
  selected: 0x10b981,
};

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

/** Gövdeyi kurar; bölge başına tek malzeme (sağ/sol aynı renk). */
function buildBody(theme: 'light' | 'dark') {
  const group = new THREE.Group();
  const neutralMat = new THREE.MeshStandardMaterial({ color: COLORS[theme].neutral, roughness: 0.75, metalness: 0.05 });
  const mats = Object.fromEntries(
    REGIONS.map((r) => [r.id, new THREE.MeshStandardMaterial({ color: COLORS[theme].ready, roughness: 0.6, metalness: 0.05 })]),
  ) as Record<RegionId, THREE.MeshStandardMaterial>;
  const geos: THREE.BufferGeometry[] = [];

  const add = (geo: THREE.BufferGeometry, region: RegionId | null, pos: THREE.Vector3, scale?: THREE.Vector3, quat?: THREE.Quaternion) => {
    geos.push(geo);
    const m = new THREE.Mesh(geo, region ? mats[region] : neutralMat);
    m.position.copy(pos);
    if (scale) m.scale.copy(scale);
    if (quat) m.quaternion.copy(quat);
    m.userData.region = region;
    group.add(m);
    return m;
  };
  const sphere = (r: number) => new THREE.SphereGeometry(r, 24, 16);
  const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, Math.max(0.01, len), 6, 16);
  /** a→b arasında kapsül; offset ile öne/arkaya kaydırılır (ön/arka kas ayrımı). */
  const limb = (a: THREE.Vector3, b: THREE.Vector3, r: number, region: RegionId | null, offset = V(0, 0, 0), scale?: THREE.Vector3) => {
    const dir = b.clone().sub(a);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize());
    return add(capsule(r, len - r), region, a.clone().add(b).multiplyScalar(0.5).add(offset), scale, q);
  };

  // Gövde (seçilemez taban hacimler)
  add(sphere(0.11), null, V(0, 1.665), V(0.88, 1.1, 0.95));
  add(capsule(0.05, 0.07), null, V(0, 1.535));
  add(capsule(0.15, 0.4), null, V(0, 1.16), V(1.22, 1, 0.72));
  add(sphere(0.16), null, V(0, 0.92), V(1.12, 0.7, 0.78));

  // Gövdenin ön/arka kasları
  add(sphere(0.12), 'trapez', V(0, 1.47, -0.055), V(1.45, 0.55, 0.5));
  add(capsule(0.08, 0.17), 'karin', V(0, 1.09, 0.088), V(1, 1, 0.45));

  for (const s of [-1, 1]) {
    const shoulder = V(s * 0.215, 1.43), elbow = V(s * 0.285, 1.16), wrist = V(s * 0.33, 0.92);
    const hip = V(s * 0.095, 0.86), knee = V(s * 0.1, 0.5), ankle = V(s * 0.095, 0.1);

    add(sphere(0.078), 'omuz', shoulder);
    add(sphere(0.1), 'gogus', V(s * 0.08, 1.32, 0.085), V(1.1, 0.75, 0.5));
    add(sphere(0.12), 'sirt_ust', V(s * 0.085, 1.27, -0.075), V(0.85, 1.2, 0.42));
    add(capsule(0.05, 0.14), 'yan_karin', V(s * 0.14, 1.07, 0.03), V(0.7, 1, 0.9));
    add(capsule(0.055, 0.1), 'bel', V(s * 0.05, 1.02, -0.085), V(1, 1, 0.5));
    add(sphere(0.1), 'kalca', V(s * 0.08, 0.875, -0.075), V(1, 1, 0.8));

    limb(shoulder, elbow, 0.045, 'biceps', V(0, 0, 0.02));
    limb(shoulder, elbow, 0.047, 'triceps', V(0, 0, -0.022));
    limb(elbow, wrist, 0.04, 'onkol');
    add(sphere(0.048), null, V(s * 0.345, 0.85), V(0.8, 1.2, 0.6));

    limb(hip, knee, 0.07, 'on_bacak', V(0, 0, 0.025));
    limb(hip, knee, 0.068, 'arka_bacak', V(0, 0, -0.025));
    limb(knee, ankle, 0.045, null);
    limb(V(s * 0.1, 0.46), V(s * 0.097, 0.2), 0.05, 'baldir', V(0, 0, -0.03));
    add(sphere(0.07), null, V(s * 0.095, 0.035, 0.045), V(0.6, 0.4, 1.4));
  }

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    neutralMat.dispose();
    Object.values(mats).forEach((m) => m.dispose());
  };
  return { group, mats, neutralMat, dispose };
}

export default function Body3D({ theme, selected, load, view, onToggle, onViewChange, onError }: Body3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const api = useRef<{
    render: () => void;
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
    renderer.domElement.style.touchAction = 'pan-y'; // dikey kaydırma sayfayı kaydırır, yatay sürükleme döndürür
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 0.75, 0.1, 20);
    camera.position.set(0, 0.95, 3.7);
    camera.lookAt(0, 0.9, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x30343c, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.7);
    key.position.set(1.5, 2.5, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffffff, 0.7);
    rim.position.set(-2, 1.5, -3);
    scene.add(rim);

    const body = buildBody(theme);
    scene.add(body.group);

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
      camera.position.z = w / h < 0.7 ? 3.7 / Math.max(0.55, (w / h) / 0.7) : 3.7;
      camera.updateProjectionMatrix();
      render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // Yumuşak dönüş (ön/arka düğmeleri)
    let tween = 0;
    const turnTo = (target: number) => {
      cancelAnimationFrame(tween);
      const start = body.group.rotation.y;
      // En kısa yoldan dön
      let delta = ((target - start) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 450);
        const e = 1 - Math.pow(1 - k, 3);
        body.group.rotation.y = start + delta * e;
        renderer.render(scene, camera);
        if (k < 1) tween = requestAnimationFrame(step);
      };
      tween = requestAnimationFrame(step);
    };

    // Sürükle → döndür, dokun → bölge seç
    const ray = new THREE.Raycaster();
    let down: { x: number; y: number; rot: number; id: number } | null = null;
    let dragged = false;
    const onDown = (e: PointerEvent) => {
      cancelAnimationFrame(tween);
      down = { x: e.clientX, y: e.clientY, rot: body.group.rotation.y, id: e.pointerId };
      dragged = false;
    };
    const onMove = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x;
      if (!dragged && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - down.y)) {
        dragged = true;
        renderer.domElement.setPointerCapture?.(e.pointerId);
      }
      if (dragged) {
        body.group.rotation.y = down.rot + dx * 0.012;
        render();
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const wasDrag = dragged;
      down = null;
      if (wasDrag) {
        // Hangi yüz görünüyorsa düğmeyi ona göre güncelle
        const a = ((body.group.rotation.y % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        cb.current.onViewChange?.(a > Math.PI / 2 && a < (Math.PI * 3) / 2 ? 'back' : 'front');
        return;
      }
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObjects(body.group.children, false).find((h) => h.object.userData.region);
      if (hit) cb.current.onToggle(hit.object.userData.region as RegionId);
    };
    const el = renderer.domElement;
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', () => { down = null; });

    const paint = (th: 'light' | 'dark', sel: Set<RegionId>, ld: LoadMap) => {
      body.neutralMat.color.setHex(COLORS[th].neutral);
      const now = Date.now();
      for (const r of REGIONS) {
        const m = body.mats[r.id];
        const f = fatigueOf(ld[r.id], now);
        const isSel = sel.has(r.id);
        m.color.setHex(isSel ? COLORS.selected : f === 'fatigued' ? COLORS.fatigued : f === 'recovering' ? COLORS.recovering : COLORS[th].ready);
        m.emissive.setHex(isSel ? 0x0a5c40 : 0x000000);
      }
      render();
    };

    api.current = { render, paint, turnTo };

    return () => {
      api.current = null;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(tween);
      ro.disconnect();
      body.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { api.current?.paint(theme, selected, load); }, [theme, selected, load]);
  useEffect(() => { api.current?.turnTo(view === 'back' ? Math.PI : 0); }, [view]);

  return <div ref={hostRef} className="absolute inset-0 cursor-grab active:cursor-grabbing select-none" />;
}
