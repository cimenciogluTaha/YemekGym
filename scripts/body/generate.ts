// Anatomik figür üretici: kasları işaretli mesafe alanları (SDF) olarak tanımlar, yumuşak birleştirir
// (heykel gibi kesintisiz yüzey, kaslar arasında oluklar kalır), marching cubes ile yüzeye çevirir,
// her köşeye kas bölgesi ve ortam kapatma (oluk gölgesi) yazar.
// Çıktı: src/components/body3d/body.bin (uygulama çalışırken hesap yapmaz, yalnızca okur).
//
// Çalıştır: node --import tsx scripts/body/generate.ts
// Tamamen bu koddan üretilir; dış model/lisans yoktur.
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { REGIONS, type RegionId } from '../../src/utils/bodyRegions';

type Tag = RegionId | 'base' | 'skin' | 'other';
export const TAG_CODE: Record<Tag, number> = Object.fromEntries([
  ...REGIONS.map((r, i) => [r.id, i]), ['base', 200], ['skin', 201], ['other', 202],
]) as Record<Tag, number>;

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

interface Part {
  tag: Tag;
  /** Yumuşak birleşme yarıçapı (büyük = daha kaynaşık) */
  k: number;
  sdf: (p: THREE.Vector3) => number;
  min: THREE.Vector3;
  max: THREE.Vector3;
}
const parts: Part[] = [];

// ─── SDF ilkelleri ───────────────────────────────────────────────
/** Döndürülmüş elipsoit (iq yaklaşık SDF). */
function ellipsoid(tag: Tag, c: THREE.Vector3, r: [number, number, number], rot: [number, number, number] = [0, 0, 0], k = 0.01) {
  const inv = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)).invert();
  const rv = V(...r);
  const tmp = V(0, 0);
  const m = Math.max(...r) + 0.03;
  parts.push({
    tag, k,
    sdf: (p) => {
      tmp.copy(p).sub(c).applyQuaternion(inv);
      const k0 = Math.hypot(tmp.x / rv.x, tmp.y / rv.y, tmp.z / rv.z);
      const k1 = Math.hypot(tmp.x / (rv.x * rv.x), tmp.y / (rv.y * rv.y), tmp.z / (rv.z * rv.z));
      return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
    },
    min: c.clone().subScalar(m), max: c.clone().addScalar(m),
  });
}

/**
 * İğ biçimli kas a→b. r: karın yarıçapı; bias: karnın konumu (0..1); tendon: uç oranı.
 * flat: ön-arka kalınlık oranı; wide: yan genişlik oranı.
 */
function spindle(tag: Tag, a: THREE.Vector3, b: THREE.Vector3, r: number,
  o: { bias?: number; tendon?: number; flat?: number; wide?: number; k?: number } = {}) {
  const ax = b.clone().sub(a);
  const len = ax.length();
  ax.normalize();
  // Ön yön (z) eksene dik izdüşümü: düzleştirme ön-arka yönde
  let e2 = V(0, 0, 1).sub(ax.clone().multiplyScalar(ax.z));
  if (e2.lengthSq() < 1e-6) e2 = V(1, 0, 0).sub(ax.clone().multiplyScalar(ax.x));
  e2.normalize();
  const e1 = ax.clone().cross(e2).normalize();
  const bias = Math.min(0.85, Math.max(0.15, o.bias ?? 0.5));
  const kexp = Math.log(0.5) / Math.log(bias);
  const tendon = o.tendon ?? 0.2, flat = o.flat ?? 1, wide = o.wide ?? 1;
  const prof = (t: number) => r * (tendon + (1 - tendon) * Math.pow(Math.sin(Math.PI * Math.pow(t, kexp)), 0.75));
  const d = V(0, 0);
  const m = r * Math.max(flat, wide, 1) + 0.03;
  parts.push({
    tag, k: o.k ?? 0.008,
    sdf: (p) => {
      d.copy(p).sub(a);
      const u = d.dot(ax);
      const t = Math.min(1, Math.max(0, u / len));
      const x = d.dot(e1) / wide, y = d.dot(e2) / flat;
      const radial = Math.hypot(x, y) * Math.min(wide, flat);
      const along = u < 0 ? -u : u > len ? u - len : 0;
      const rr = prof(t) * Math.min(wide, flat);
      return along > 0 ? Math.hypot(along, Math.max(0, radial - rr * 0.5)) - rr * 0.5 : radial - rr;
    },
    min: V(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z)).subScalar(m),
    max: V(Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z)).addScalar(m),
  });
}

// ─── Figür (metre; ayak tabanı y=0, boy ~1.80, hafif A duruşu) ────────
// Önce dolgun bir beden (taban) kurulur; kaslar onun üzerinde hafif kabarıklıklar olarak durur.
// Bu, "şişirilmiş balon" görünümünü önler ve gerçek insan silüetini verir.

// Taban: göğüs kafesi, bel, leğen (büyük k ile birbirine kaynaşır)
ellipsoid('base', V(0, 1.27, 0.0), [0.152, 0.19, 0.104], [0, 0, 0], 0.05);
ellipsoid('base', V(0, 1.35, -0.03), [0.15, 0.1, 0.072], [0, 0, 0], 0.05);
ellipsoid('base', V(0, 1.05, -0.005), [0.132, 0.12, 0.086], [0, 0, 0], 0.06);
// Yan gövde: koltuk altından bele dolgun geçiş (göğüs kafesi yanları içe çökmesin)
for (const s of [-1, 1]) ellipsoid('base', V(s * 0.115, 1.17, -0.005), [0.058, 0.17, 0.088], [0, 0, s * 0.08], 0.05);
ellipsoid('base', V(0, 0.925, -0.015), [0.148, 0.1, 0.092], [0, 0, 0], 0.05);
spindle('base', V(0, 1.42, -0.01), V(0, 1.6, -0.005), 0.058, { tendon: 0.95, k: 0.04 });
ellipsoid('base', V(0, 1.425, -0.015), [0.185, 0.05, 0.078], [0, 0, 0], 0.05);

// Baş: kafatası, çene, elmacık, kaş kemeri, hafif burun, kulak
ellipsoid('skin', V(0, 1.668, -0.008), [0.078, 0.1, 0.093], [0, 0, 0], 0.02);
ellipsoid('skin', V(0, 1.603, 0.028), [0.056, 0.045, 0.058], [0.15, 0, 0], 0.03);
for (const s of [-1, 1]) ellipsoid('skin', V(s * 0.078, 1.66, -0.008), [0.01, 0.022, 0.015], [0, 0, 0], 0.01);

// Boyun kasları
for (const s of [-1, 1]) spindle('other', V(s * 0.042, 1.605, -0.012), V(s * 0.018, 1.47, 0.05), 0.019, { tendon: 0.5, k: 0.015 });

// Trapez: boyundan omuza yumuşak eğim + sırt üstünde ince elmas
ellipsoid('trapez', V(0, 1.33, -0.105), [0.06, 0.13, 0.012], [-0.1, 0, 0], 0.03);
for (const s of [-1, 1]) {
  spindle('trapez', V(s * 0.028, 1.57, -0.03), V(s * 0.17, 1.462, -0.022), 0.036, { flat: 0.6, bias: 0.3, tendon: 0.35, k: 0.05 });
  spindle('trapez', V(s * 0.03, 1.5, -0.06), V(s * 0.11, 1.4, -0.08), 0.03, { flat: 0.45, bias: 0.4, tendon: 0.5, k: 0.05 });
}

// Karın: 3 sıra + alt karın, ortada linea alba; yassı, birbirine yakın
for (const s of [-1, 1]) {
  for (const y of [1.205, 1.128, 1.05]) ellipsoid('karin', V(s * 0.035, y, 0.08), [0.034, 0.035, 0.012], [0, 0, 0], 0.016);
  ellipsoid('karin', V(s * 0.032, 0.968, 0.075), [0.033, 0.048, 0.012], [0, 0, 0], 0.018);
}
ellipsoid('other', V(0, 0.885, 0.05), [0.055, 0.04, 0.025], [0, 0, 0], 0.03);

for (const s of [-1, 1]) {
  const shoulder = V(s * 0.185, 1.455), elbow = V(s * 0.25, 1.18, -0.012), wrist = V(s * 0.29, 0.94, 0.02);
  const hip = V(s * 0.088, 0.92), knee = V(s * 0.098, 0.51, 0.012), ankle = V(s * 0.09, 0.085, -0.01);

  // Göğüs: yassı yelpaze + üst lifler
  ellipsoid('gogus', V(s * 0.08, 1.33, 0.072), [0.1, 0.068, 0.026], [0.18, s * 0.18, s * -0.08], 0.016);
  spindle('gogus', V(s * 0.02, 1.36, 0.082), V(s * 0.165, 1.41, 0.04), 0.028, { flat: 0.4, k: 0.016 });

  // Omuz (deltoid): ön/yan/arka başlar
  ellipsoid('omuz', V(s * 0.2, 1.43, 0.0), [0.058, 0.08, 0.06], [0, 0, s * 0.4], 0.016);
  spindle('omuz', shoulder.clone().add(V(-s * 0.02, 0.02, 0.038)), shoulder.clone().add(V(s * 0.028, -0.115, 0.028)), 0.03, { k: 0.014, bias: 0.35 });
  spindle('omuz', shoulder.clone().add(V(-s * 0.02, 0.02, -0.038)), shoulder.clone().add(V(s * 0.028, -0.115, -0.028)), 0.03, { k: 0.014, bias: 0.35 });

  // Kasık bağı / kalça bükücü
  spindle('other', V(s * 0.13, 0.98, 0.04), V(s * 0.05, 0.86, 0.055), 0.024, { flat: 0.7, k: 0.02 });
  // Yan karın + serratus
  spindle('yan_karin', V(s * 0.13, 1.2, 0.03), V(s * 0.118, 0.97, 0.03), 0.048, { flat: 0.6, k: 0.03 });
  for (let i = 0; i < 4; i++) {
    const y = 1.3 - i * 0.04;
    spindle('yan_karin', V(s * 0.152, y, 0.0), V(s * 0.122, y - 0.035, 0.055), 0.012, { flat: 0.7, tendon: 0.35, k: 0.02 });
  }

  // Sırt: kanat (V biçimi), kürek kemiği kasları
  spindle('sirt_ust', V(s * 0.115, 1.33, -0.082), V(s * 0.055, 1.02, -0.088), 0.058, { flat: 0.45, bias: 0.3, tendon: 0.25, k: 0.022 });
  // Koltuk altı: kanadın yan kenarı kola bağlanır (kol-gövde arası boşluk dolar)
  spindle('sirt_ust', V(s * 0.168, 1.38, -0.035), V(s * 0.12, 1.16, -0.055), 0.034, { tendon: 0.4, k: 0.05 });
  spindle('base', V(s * 0.16, 1.4, 0.005), V(s * 0.135, 1.26, 0.0), 0.04, { tendon: 0.6, k: 0.055 });
  spindle('sirt_ust', V(s * 0.03, 1.38, -0.11), V(s * 0.15, 1.34, -0.09), 0.024, { flat: 0.5, k: 0.04 });
  ellipsoid('sirt_ust', V(s * 0.1, 1.37, -0.098), [0.05, 0.035, 0.01], [0, 0, s * -0.3], 0.03);

  // Bel: omurga boyunca iki sütun
  spindle('bel', V(s * 0.03, 1.22, -0.098), V(s * 0.036, 0.95, -0.092), 0.028, { flat: 0.6, bias: 0.6, tendon: 0.45, k: 0.025 });

  // Kalça: ölçülü büyük kalça + küçük orta kalça
  ellipsoid('kalca', V(s * 0.07, 0.875, -0.062), [0.074, 0.08, 0.05], [0.1, 0, s * -0.12], 0.03);
  ellipsoid('kalca', V(s * 0.122, 0.935, -0.032), [0.035, 0.048, 0.038], [0, 0, 0], 0.028);

  // Kol
  spindle('base', shoulder, elbow, 0.042, { tendon: 0.85, k: 0.03 });
  spindle('base', elbow, wrist, 0.031, { tendon: 0.85, k: 0.025 });
  spindle('biceps', shoulder.clone().add(V(0, -0.07, 0.026)), elbow.clone().add(V(0, 0.03, 0.026)), 0.044, { bias: 0.55, flat: 0.95, k: 0.012 });
  spindle('triceps', shoulder.clone().add(V(0, -0.04, -0.026)), elbow.clone().add(V(0, 0.04, -0.028)), 0.043, { bias: 0.4, k: 0.012 });
  spindle('triceps', shoulder.clone().add(V(s * 0.018, -0.06, -0.01)), elbow.clone().add(V(s * 0.01, 0.06, -0.02)), 0.032, { bias: 0.35, k: 0.012 });
  spindle('onkol', elbow.clone().add(V(-s * 0.008, 0.02, 0.013)), wrist.clone().add(V(0, 0.005, 0.006)), 0.037, { bias: 0.28, flat: 0.85, k: 0.012 });
  spindle('onkol', elbow.clone().add(V(s * 0.015, 0.03, -0.01)), wrist.clone().add(V(s * 0.005, 0.005, -0.005)), 0.032, { bias: 0.25, flat: 0.85, k: 0.012 });
  spindle('onkol', elbow.clone().add(V(s * 0.02, 0.05, 0.0)), elbow.clone().add(V(s * 0.028, -0.12, 0.01)), 0.027, { bias: 0.4, k: 0.012 });
  // El: avuç, dört parmak, başparmak
  ellipsoid('skin', wrist.clone().add(V(s * 0.006, -0.045, 0.004)), [0.03, 0.045, 0.015], [0, 0, s * 0.06], 0.016);
  for (let f = 0; f < 4; f++) {
    const fx = s * (0.016 - f * 0.011), len = [0.07, 0.078, 0.074, 0.06][f];
    spindle('skin', wrist.clone().add(V(fx + s * 0.006, -0.08, 0.004)), wrist.clone().add(V(fx + s * 0.01, -0.08 - len, 0.01)), 0.0085, { tendon: 0.85, k: 0.006 });
  }
  spindle('skin', wrist.clone().add(V(-s * 0.02, -0.025, 0.016)), wrist.clone().add(V(-s * 0.032, -0.085, 0.03)), 0.011, { tendon: 0.75, k: 0.01 });

  // Bacak tabanı: kalçadan dize dolgun, dizden bileğe incelen
  spindle('base', hip.clone().add(V(0, 0.05)), knee.clone().add(V(0, -0.02)), 0.062, { tendon: 0.72, bias: 0.3, k: 0.035 });
  spindle('base', knee.clone().add(V(0, 0.03)), ankle, 0.04, { tendon: 0.8, bias: 0.3, k: 0.025 });

  // Ön bacak: quadriceps (3 baş) + adduktorlar + sartorius
  spindle('on_bacak', hip.clone().add(V(0, -0.03, 0.045)), knee.clone().add(V(0, 0.07, 0.036)), 0.046, { bias: 0.45, flat: 0.9, k: 0.014 });
  spindle('on_bacak', hip.clone().add(V(s * 0.034, -0.05, 0.01)), knee.clone().add(V(s * 0.024, 0.06, 0.006)), 0.05, { bias: 0.55, k: 0.014 });
  ellipsoid('on_bacak', knee.clone().add(V(-s * 0.028, 0.1, 0.026)), [0.038, 0.058, 0.032], [0, 0, 0], 0.014);
  spindle('on_bacak', hip.clone().add(V(-s * 0.042, -0.04, 0.006)), knee.clone().add(V(-s * 0.028, 0.14, 0.0)), 0.044, { bias: 0.3, k: 0.016 });
  spindle('on_bacak', hip.clone().add(V(s * 0.048, 0.0, 0.045)), knee.clone().add(V(-s * 0.033, 0.03, 0.018)), 0.013, { tendon: 0.6, k: 0.008 });
  ellipsoid('other', knee.clone().add(V(0, 0.01, 0.04)), [0.028, 0.032, 0.016], [0, 0, 0], 0.016);

  // Arka bacak: hamstring iki baş
  spindle('arka_bacak', hip.clone().add(V(s * 0.017, -0.08, -0.046)), knee.clone().add(V(s * 0.028, 0.05, -0.032)), 0.041, { bias: 0.45, k: 0.014 });
  spindle('arka_bacak', hip.clone().add(V(-s * 0.017, -0.08, -0.046)), knee.clone().add(V(-s * 0.028, 0.05, -0.032)), 0.039, { bias: 0.45, k: 0.014 });

  // Baldır: gastroknemius iki baş + soleus; önde kaval kası
  spindle('baldir', knee.clone().add(V(s * 0.019, -0.03, -0.032)), knee.clone().add(V(s * 0.012, -0.26, -0.034)), 0.047, { bias: 0.3, k: 0.014 });
  spindle('baldir', knee.clone().add(V(-s * 0.019, -0.03, -0.032)), knee.clone().add(V(-s * 0.012, -0.24, -0.034)), 0.049, { bias: 0.3, k: 0.014 });
  spindle('baldir', knee.clone().add(V(0, -0.13, -0.02)), ankle.clone().add(V(0, 0.07, -0.02)), 0.04, { bias: 0.35, tendon: 0.35, k: 0.016 });
  spindle('other', knee.clone().add(V(s * 0.014, -0.05, 0.024)), ankle.clone().add(V(0, 0.07, 0.026)), 0.026, { bias: 0.3, k: 0.014 });

  // Ayak: topuk, taban, parmak ucu
  ellipsoid('skin', V(s * 0.09, 0.05, -0.022), [0.03, 0.045, 0.034], [0, 0, 0], 0.025);
  ellipsoid('skin', V(s * 0.092, 0.035, 0.04), [0.04, 0.032, 0.085], [0.15, 0, 0], 0.03);
  ellipsoid('skin', V(s * 0.095, 0.018, 0.11), [0.04, 0.016, 0.03], [0, 0, 0], 0.02);
}

// ─── Alan: tüm parçaların yumuşak birleşimi ─────────────────────────
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

const N = 220;             // ızgara çözünürlüğü (her eksen)
const HALF = 0.95;         // küp yarı boyu (m)
const CENTER = V(0, 0.92, 0);
const toWorld = (i: number) => ((i - N / 2) / (N / 2)) * HALF;

const field = new Float32Array(N * N * N).fill(-1); // -SDF; dışarısı negatif
const dist = new Float32Array(N * N * N).fill(1);
const p = V(0, 0);
const idx = (x: number, y: number, z: number) => N * N * z + N * y + x;
const toCell = (w: number, c: number) => Math.round(((w - c) / HALF) * (N / 2) + N / 2);

console.time('alan');
for (const part of parts) {
  const x0 = Math.max(1, toCell(part.min.x, CENTER.x)), x1 = Math.min(N - 2, toCell(part.max.x, CENTER.x));
  const y0 = Math.max(1, toCell(part.min.y, CENTER.y)), y1 = Math.min(N - 2, toCell(part.max.y, CENTER.y));
  const z0 = Math.max(1, toCell(part.min.z, CENTER.z)), z1 = Math.min(N - 2, toCell(part.max.z, CENTER.z));
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    p.set(toWorld(x) + CENTER.x, toWorld(y) + CENTER.y, toWorld(z) + CENTER.z);
    const d = part.sdf(p);
    const i = idx(x, y, z);
    dist[i] = smin(dist[i], d, part.k);
  }
}
for (let i = 0; i < field.length; i++) field[i] = -dist[i] * 100;
console.timeEnd('alan');

/** Bir noktada birleşik SDF ve en yakın parçanın etiketi. */
function sample(q: THREE.Vector3): { d: number; tag: Tag } {
  let d = 1, best = 1, tag: Tag = 'base';
  for (const part of parts) {
    if (q.x < part.min.x || q.x > part.max.x || q.y < part.min.y || q.y > part.max.y || q.z < part.min.z || q.z > part.max.z) continue;
    const v = part.sdf(q);
    d = smin(d, v, part.k);
    // Etiket: yüzeye en yakın (en dışta) seçilebilir kas önce; taban yalnızca başka parça yoksa
    const score = part.tag === 'base' ? v + 0.01 : v;
    if (score < best) { best = score; tag = part.tag; }
  }
  return { d, tag };
}

// ─── Yüzey ──────────────────────────────────────────────────────────
console.time('yüzey');
const mc = new MarchingCubes(N, new THREE.MeshBasicMaterial(), false, false, 400_000);
mc.isolation = 0;
mc.field.set(field);
mc.update();
const count = (mc.geometry.drawRange.count as number);
const soup = new THREE.BufferGeometry();
soup.setAttribute('position', new THREE.BufferAttribute(mc.positionArray.slice(0, count * 3), 3));
soup.deleteAttribute('normal');
const geo = mergeVertices(soup, 1e-5);
geo.computeVertexNormals();
console.timeEnd('yüzey');

// Yerel küp koordinatı → dünya
const pos = geo.getAttribute('position') as THREE.BufferAttribute;
for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * HALF + CENTER.x, pos.getY(i) * HALF + CENTER.y, pos.getZ(i) * HALF + CENTER.z);
geo.computeVertexNormals();
const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;

// ─── Etiket + ortam kapatma ──────────────────────────────────────────
console.time('etiket+AO');
const tags = new Uint8Array(pos.count);
const ao = new Uint8Array(pos.count);
const q = V(0, 0), n = V(0, 0);
for (let i = 0; i < pos.count; i++) {
  p.fromBufferAttribute(pos, i);
  n.fromBufferAttribute(nrm, i);
  // Etiket: yüzeyin biraz içinden örnekle
  tags[i] = TAG_CODE[sample(q.copy(p).addScaledVector(n, -0.004)).tag];
  // SDF tabanlı AO: normal boyunca adımlarda alanın beklenenden ne kadar yakın olduğu
  let occ = 0, w = 1;
  for (let s = 1; s <= 5; s++) {
    const h = 0.012 * s;
    occ += w * (h - sample(q.copy(p).addScaledVector(n, h)).d);
    w *= 0.55;
  }
  ao[i] = Math.round(255 * Math.min(1, Math.max(0, 1 - occ * 9)));
}
console.timeEnd('etiket+AO');

// ─── Paketle ────────────────────────────────────────────────────────
// Başlık (Float32 × 8): köşe sayısı, indeks sayısı, min xyz, ölçek xyz
// Ardından: Uint16 konum ×3 (nicemlenmiş), Uint8 etiket, Uint8 AO, Uint16 indeks (köşe < 65536).
// Normaller dosyada yok: istemci hesaplar (boyut küçük kalır).
const index = geo.getIndex()!;
geo.computeBoundingBox();
const bb = geo.boundingBox!;
const size = bb.max.clone().sub(bb.min);
const vc = pos.count, ic = index.count;
const headerBytes = 32;
const posBytes = vc * 6, nrmBytes = 0, tagBytes = vc, aoBytes = vc;
const pad = (n: number) => (4 - (n % 4)) % 4;
const offIdx = headerBytes + posBytes + nrmBytes + tagBytes + aoBytes;
if (vc > 65535) throw new Error('Köşe sayısı Uint16 sınırını aşıyor; N değerini düşür');
const buf = new ArrayBuffer(offIdx + pad(offIdx) + ic * 2);
const head = new Float32Array(buf, 0, 8);
// ic negatif yazılır: indeksler bir öncekinden fark olarak saklanır (Brotli ~%25 daha iyi sıkıştırır)
head.set([vc, -ic, bb.min.x, bb.min.y, bb.min.z, size.x, size.y, size.z]);
const qp = new Uint16Array(buf, headerBytes, vc * 3);
for (let i = 0; i < vc; i++) {
  qp[i * 3] = Math.round(((pos.getX(i) - bb.min.x) / size.x) * 65535);
  qp[i * 3 + 1] = Math.round(((pos.getY(i) - bb.min.y) / size.y) * 65535);
  qp[i * 3 + 2] = Math.round(((pos.getZ(i) - bb.min.z) / size.z) * 65535);
}
new Uint8Array(buf, headerBytes + posBytes + nrmBytes, vc).set(tags);
new Uint8Array(buf, headerBytes + posBytes + nrmBytes + tagBytes, vc).set(ao);
{
  const src = index.array as ArrayLike<number>;
  const dst = new Uint16Array(buf, offIdx + pad(offIdx), ic);
  let prev = 0;
  for (let i = 0; i < ic; i++) { dst[i] = (src[i] - prev) & 0xffff; prev = src[i]; }
}

const out = new URL('../../src/components/body3d/body.bin', import.meta.url);
writeFileSync(out, new Uint8Array(buf));
console.log(`köşe ${vc}, üçgen ${ic / 3}, ${(buf.byteLength / 1024).toFixed(0)} KB`);
