// three.js ile kaslarına dokunulabilen gerçekçi insan figürü: ön ve arka görünüm yan yana.
// Model MakeHuman'dan (CC0) scripts/body/generate.py ile üretilir (body3d/human.bin, woman.bin); 28 kemikli iskeleti vardır.
// Figür nefes alır; `demo` verilince tek figür o egzersizi yapar (body3d/moves.ts).
// Pil için: ekranda değilken, uygulama arka plandayken ve bir süre dokunulmayınca çizim durur; "hareketi azalt" açıksa figür sabittir.
import { useEffect, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { fatigueScore, REGION_BY_ID, type RegionId, type LoadMap } from '../utils/bodyRegions';
import { volumeLevel } from '../utils/training';
import { loadAnatomy, SELECTED, heatColor, type Anatomy, type Sex } from './body3d/anatomy';
import { idle, moveFor, phase, type Move } from './body3d/moves';
import { buildProps } from './body3d/props';
import { solve, type Solved } from './body3d/rig';
import { contactShadow } from './body3d/shadow';

export interface Body3DProps {
  /** Figür; değişince bileşen `key` ile yeniden kurulmalı */
  sex?: Sex;
  selected: Set<RegionId>;
  load: LoadMap;
  /** 'fatigue': toparlanma ısısı; 'volume': son 7 günün set sayısı */
  mode?: 'fatigue' | 'volume';
  volume?: Partial<Record<RegionId, number>>;
  onToggle: (id: RegionId) => void;
  onError?: () => void;
  /** Figürün göstereceği egzersiz (ilk bölge ana kastır) */
  demo?: { name: string; regions: RegionId[] } | null;
  /** Verilmezse hareketin adı ve "Haritaya dön" gösterilmez */
  onCloseDemo?: () => void;
  /** Hareketin saati (sn): canlı seansta sayaçla aynı tempo. Eksi değerde başlangıç duruşu, null iken serbest döngü */
  clock?: () => number | null;
  /** Model yüklenip çizilince bir kez çağrılır */
  onReady?: () => void;
  /** Figürün o anki görüntüsünü (saydam zemin) veren işlev buraya konur */
  captureRef?: RefObject<(() => HTMLCanvasElement | null) | null>;
}

const GAP = 0.44; // iki figürün merkezden uzaklığı (m)
const VOLUME_COLOR = { low: 0x5b9cf0, ideal: 0xa3e635, high: 0xc084fc } as const;
const MAX_ZOOM = 2.6;
const HELPER = 0x5b9cf0; // hareket gösteriminde yardımcı kas
const FRAME_MS = 31; // ~30 kare/sn
const REST_AFTER_MS = 15_000; // dokunulmazsa bekleme hareketi durur
type Demo = Body3DProps['demo'];
type PaintArgs = [selected: Set<RegionId>, load: LoadMap, mode: 'fatigue' | 'volume', volume: Partial<Record<RegionId, number>>];

export default function Body3D({ sex = 'man', selected, load, mode = 'fatigue', volume = {}, onToggle, onError, demo = null, onCloseDemo, clock, onReady, captureRef }: Body3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const api = useRef<{ paint: (...a: PaintArgs) => void; resetZoom: () => void; show: (d: Demo) => void } | null>(null);
  const [label, setLabel] = useState<{ text: string; x: number; y: number; key: number } | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const cb = useRef({ onToggle, setLabel, setZoomed, clock });
  cb.current = { onToggle, setLabel, setZoomed, clock };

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
    let body: Anatomy | null = null;
    let disposed = false;
    let pending: (() => void) | null = null;

    // Sahne: harita (iki figür) ile hareket gösterimi (tek figür) arasında yumuşak geçiş
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let move: Move | null = null;
    let props: ReturnType<typeof buildProps> | null = null;
    let from: { q: Record<string, THREE.Quaternion>; hips: THREE.Vector3; f: THREE.Vector3; yaw: number; bx: number; dist: number; cy: number } | null = null;
    let shownT = 0, poseAt = 0, blend = 1, started = 0, dist = 5, camY = 0.88, yaw = 0;
    const fit = (h: number, w: number) => { const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); return Math.max(h / 2 / t, w / 2 / (t * camera.aspect)); };
    const lerp = THREE.MathUtils.lerp;

    const pose = (now: number) => {
      if (!body) return;
      const sec = (now - started) / 1000, still = reduce.matches;
      const list = move?.props;
      const goal = !move ? 0 : still ? 1 : move.hold ? 0 : phase(Math.max(0, cb.current.clock?.() ?? sec - 0.7));
      // Saat başlayınca/durunca poz sıçramasın: evre en çok saniyede 2,5 birim değişir (hareketin kendi hızı ~1,1)
      const step = Math.min(0.1, Math.max(0, now - poseAt) / 1000) * 2.5;
      const t = shownT = still || blend < 1 ? goal : shownT + Math.min(step, Math.max(-step, goal - shownT));
      poseAt = now;
      const spec = move ? move.pose(t) : idle(still ? 0 : now / 1000);
      if (move?.hold && !still) spec.bend = (spec.bend ?? 0) - Math.sin(now / 640) * 0.012;
      const s: Solved = solve(body, spec);
      const k = blend >= 1 || !from ? 1 : 1 - Math.pow(1 - blend, 3);
      for (const b in s.q) { const bone = body.bones[b]; if (k < 1) bone.quaternion.slerpQuaternions(from!.q[b], s.q[b], k); else bone.quaternion.copy(s.q[b]); }
      if (k < 1) body.root.position.lerpVectors(from!.hips, s.hips, k); else body.root.position.copy(s.hips);
      body.update();
      if (props && list) { props.group.visible = k > 0.9; props.place(typeof list === 'function' ? list(t) : list, s); }
      // Figürlerin yeri ve kamera
      const goalYaw = move ? move.yaw : 0;
      const goalF = move ? new THREE.Vector3(...move.center).applyAxisAngle(front.up, move.yaw).negate().setY(0) : new THREE.Vector3(-GAP, 0, 0);
      // Hareket biraz yukarıda durur: alttaki renk açıklaması ayakları örtmesin
      const goalD = move ? fit(move.h * 1.2, move.w) : fit(2.12, 1.8);
      const goalY = move ? move.center[1] - 0.09 * goalD * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) : 0.81;
      yaw = k < 1 ? lerp(from!.yaw, goalYaw, k) : goalYaw;
      dist = k < 1 ? lerp(from!.dist, goalD, k) : goalD;
      camY = k < 1 ? lerp(from!.cy, goalY, k) : goalY;
      if (k < 1) front.position.lerpVectors(from!.f, goalF, k); else front.position.copy(goalF);
      back.position.x = k < 1 ? lerp(from!.bx, move ? 2.4 : GAP, k) : move ? 2.4 : GAP;
      back.visible = !move || k < 1;
      // Hareket gösteriminde figür kendi merkezinde döner
      if (move && rot) front.position.copy(new THREE.Vector3(...move.center).applyAxisAngle(front.up, yaw + rot).negate().setY(0));
      front.rotation.y = yaw + rot;
      back.rotation.y = rot + Math.PI;
      target.y = camY;
      camera.position.set(0, camY + (move ? 0.09 * dist : 0.07), dist);
      camera.lookAt(target);
    };

    // Tek çizim döngüsü: hareket varken ~30 kare/sn, yoksa yalnızca istenince
    let raf = 0, timer = 0, last = 0, onScreen = true, lastTouch = performance.now(), spin: { from: number; to: number; t0: number } | null = null;
    const moving = (now: number) => blend < 1 || !!spin || (!reduce.matches && (!!move || now - lastTouch < REST_AFTER_MS));
    const frame = (now: number) => {
      raf = 0;
      if (disposed || !onScreen || document.hidden) return;
      const began = performance.now(), animate = moving(now);
      if (blend < 1) blend = Math.min(1, blend + Math.min(60, now - last) / 700);
      if (spin) { const k = Math.min(1, (now - spin.t0) / 550); rot = spin.from + (spin.to - spin.from) * (1 - Math.pow(1 - k, 3)); if (k === 1) { rot = 0; spin = null; } }
      last = now;
      pose(now);
      renderer.render(scene, camera);
      // Ara karelerde (60/120 Hz) hiç uyanmadan bekler
      if (animate) timer = window.setTimeout(() => { timer = 0; if (!raf) raf = requestAnimationFrame(frame); }, Math.max(0, FRAME_MS - 10 - (performance.now() - began)));
    };
    const render = () => { clearTimeout(timer); if (!raf) raf = requestAnimationFrame(frame); };
    const wake = () => { lastTouch = performance.now(); render(); };
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) wake(); });
    io.observe(host);
    const onVisible = () => { if (!document.hidden) wake(); };
    document.addEventListener('visibilitychange', onVisible);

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
      camera.updateProjectionMatrix();
      applyView();
      render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // Bırakınca başlangıç duruşuna yumuşak dönüş
    const settle = () => { spin = { from: rot, to: Math.round(rot / (Math.PI * 2)) * Math.PI * 2, t0: performance.now() }; wake(); };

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
      spin = null; wake();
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
      }
      wake();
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
      lastTapRegion = null; // hareket gösteriminde çift dokunuş eski seçimi geri almasın
      if (!body || move) return;
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      // O anki pozun hafif kopyasında ara; önde seçilemeyen bir parça varsa arkasındaki kas seçilmez
      scene.updateMatrixWorld();
      const geo = body.bakePick(), mat = new THREE.MeshBasicMaterial();
      const twins = [front, back].map((g) => { const m = new THREE.Mesh(geo, mat); m.matrixWorld.copy(g.matrixWorld); return m; });
      const hit = ray.intersectObjects(twins, false)[0];
      const region = hit?.face ? body.regionNear(geo, hit.object.worldToLocal(hit.point.clone()), hit.face.a) : null;
      geo.dispose(); mat.dispose();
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
    let demoRegions: RegionId[] | null = null, lastPaint: PaintArgs | null = null;
    const paint = (sel: Set<RegionId>, ld: LoadMap, md: 'fatigue' | 'volume', vol: Partial<Record<RegionId, number>>) => {
      if (!body) { pending = () => paint(sel, ld, md, vol); return; }
      lastPaint = [sel, ld, md, vol];
      const now = Date.now();
      const fresh = new Set([...sel].filter((id) => !prevSel.has(id)));
      prevSel = new Set(sel);
      const colorOf = (bright: boolean) => (id: RegionId) => {
        if (demoRegions) return demoRegions[0] === id ? { color: SELECTED, glow: 0x053d2a } : demoRegions.includes(id) ? { color: HELPER, glow: 0 } : null;
        if (sel.has(id)) return { color: SELECTED, glow: bright && fresh.has(id) ? 0x1f8a5c : 0x053d2a };
        if (md === 'volume') {
          const lv = volumeLevel(vol[id]);
          return lv === 'none' ? null : { color: VOLUME_COLOR[lv], glow: 0 };
        }
        const f = fatigueScore(ld[id], now);
        return f > 0 ? heatColor(f) : null;
      };
      clearTimeout(pulseTimer);
      body.setColors(colorOf(fresh.size > 0));
      render();
      if (fresh.size) pulseTimer = window.setTimeout(() => { body?.setColors(colorOf(false)); render(); }, 260);
    };
    const show = (d: Demo) => {
      const next = moveFor(d?.name);
      demoRegions = next && d ? d.regions : null;
      if (next !== move && body) {
        from = { q: Object.fromEntries(Object.entries(body.bones).map(([n, b]) => [n, b.quaternion.clone()])), hips: body.root.position.clone(), f: front.position.clone(), yaw, bx: back.position.x, dist, cy: camY };
        blend = reduce.matches ? 1 : 0;
        if (props) { front.remove(props.group); props.dispose(); props = null; }
        move = next;
        started = performance.now(); last = started; spin = null; rot = 0;
        if (move?.props) { props = buildProps(typeof move.props === 'function' ? move.props(0) : move.props); props.group.visible = false; front.add(props.group); }
        zoom = 1; applyView(); setTouch();
      }
      if (lastPaint) paint(...lastPaint);
      wake();
    };
    let wanted: Demo = null;
    api.current = { paint, resetZoom, show: (d) => { wanted = d; if (body) show(d); } };

    loadAnatomy(sex).then((a) => {
      if (disposed) { a.dispose(); return; }
      body = a;
      front.add(a.mesh());
      back.add(a.mesh());
      if (pending) { pending(); pending = null; }
      if (wanted) show(wanted); else wake();
      if (captureRef) captureRef.current = () => {
        // Çizim tamponu saklanmadığı için aynı anda çizip kopyalanır
        renderer.render(scene, camera);
        const src = renderer.domElement, c = document.createElement('canvas');
        c.width = src.width; c.height = src.height;
        c.getContext('2d')?.drawImage(src, 0, 0);
        return c;
      };
      onReady?.();
    }).catch(() => onError?.());

    return () => {
      api.current = null;
      if (captureRef) captureRef.current = null;
      disposed = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearTimeout(pulseTimer);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisible);
      props?.dispose();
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

  useEffect(() => { api.current?.paint(selected, load, mode, volume); }, [selected, load, mode, volume]);

  useEffect(() => { api.current?.show(demo); }, [demo?.name]); // eslint-disable-line react-hooks/exhaustive-deps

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
          className="absolute pointer-events-none -translate-x-1/2 -translate-y-full px-2.5 py-1 rounded-full bg-black/75 text-[#fff] text-[11px] font-bold shadow animate-fade-in"
          style={{ left: label.x, top: label.y - 10 }}>
          {label.text}
        </span>
      )}
      {demo && onCloseDemo && (
        <div className="absolute top-2 left-2 right-2 flex items-start justify-between gap-2 pointer-events-none">
          <span className="px-3 py-2 rounded-full bg-black/60 text-[#fff] text-[11px] font-bold">{demo.name}</span>
          {!zoomed && <button type="button" onClick={onCloseDemo}
            className="pointer-events-auto shrink-0 px-3 min-h-[32px] rounded-full bg-black/60 text-[#fff] text-[11px] font-bold">Haritaya dön</button>}
        </div>
      )}
      {zoomed && (
        <button type="button" onClick={() => api.current?.resetZoom()}
          className="absolute top-2 right-2 px-3 min-h-[32px] rounded-full bg-black/60 text-[#fff] text-[11px] font-bold">
          Uzaklaştır
        </button>
      )}
    </>
  );
}
