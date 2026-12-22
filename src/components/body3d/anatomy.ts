// Gerçek insan figürü (human.bin erkek, woman.bin kadın; scripts/body/generate.py, kaynak: MakeHuman CC0) ve 28 kemikli iskeleti.
// Dosyada kaba yüzey durur; burada bir kez Catmull-Clark ile inceltilir (köşe sırası üreticiyle aynıdır).
// Renkler köşe rengiyle verilir: bölge durumu değişince yalnızca renk dizisi güncellenir.
import * as THREE from 'three';
import manUrl from './human.bin?url';
import womanUrl from './woman.bin?url';
import { REGIONS, type RegionId } from '../../utils/bodyRegions';

export const SELECTED = 0x12c98a;

const HEAT = [new THREE.Color(0xf5c842), new THREE.Color(0xf58a23), new THREE.Color(0xe8321f)];
/** Yorgunluk 0..1 → sarı → turuncu → kırmızı; yüksek yorgunluk hafif parlar. */
export function heatColor(f: number): { color: number; glow: number } {
  const x = Math.min(1, Math.max(0, f)) * 2;
  const c = x < 1 ? HEAT[0].clone().lerp(HEAT[1], x) : HEAT[1].clone().lerp(HEAT[2], x - 1);
  const g = new THREE.Color(0x000000).lerp(HEAT[2], 0.12 * f);
  return { color: c.getHex(), glow: g.getHex() };
}

const SKIN = 0xa86f50, WARM = 0x8a3a28;
// Üreticideki boya kodları: göz akı, iris, göz bebeği, dudak
const EYE = [0, 0x9c938b, 0x3f2a1d, 0x0c0a09, 0x8f5243], LIP = 4;
const PLAIN = 200; // üreticideki OTHER: kas olmayan gövde yüzeyi
const HAIR = 0x1f1713, CLOTH = 0x20252e;

export type BoneName = string;
interface Data {
  pos: Float32Array; normal: Float32Array; index: Uint16Array; skinIndex: Uint8Array; skinWeight: Uint8Array;
  tags: Uint8Array; ao: Uint8Array; paint: Uint8Array; edges: Int8Array; coarseIndex: Uint16Array; nv: number; n: number;
  bones: [string, number, number, number, number][];
  across: [number, number, number][];
  thumb: [number, number, number][];
}

export type Sex = 'man' | 'woman';
const cache: Partial<Record<Sex, Promise<Data>>> = {};
const loadData = (sex: Sex) => (cache[sex] ??= fetch(sex === 'woman' ? womanUrl : manUrl).then((r) => {
  if (!r.ok) throw new Error(`body_${r.status}`);
  return r.arrayBuffer();
}).then(decode).catch((e) => { delete cache[sex]; throw e; }));

/** Dosyayı açar ve yüzeyi inceltir. */
export function decode(buf: ArrayBuffer): Data {
  const jl = new Uint32Array(buf, 0, 1)[0];
  const m = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl)));
  const nv: number = m.nv, nf: number = m.nf, n: number = m.n;
  let o = 4 + jl;
  const qp = new Uint16Array(buf, o, nv * 3); o += nv * 6;
  const dq = new Uint16Array(buf, o, nf * 4); o += nf * 8;
  const bytes = (len: number) => { const a = new Uint8Array(buf, o, len); o += len; return a; };
  const si = bytes(nv * 4), sw = bytes(nv * 4), tags = bytes(n);
  const relief = new Int8Array(buf, o, n); o += n;
  const ao = bytes(n), paint = bytes(n);
  const edges = new Int8Array(n * 4); // saç, kaş, şort: kenardan işaretli uzaklık
  for (let k = 0; k < 3; k++) { const src = new Int8Array(buf, o, n); o += n; for (let i = 0; i < n; i++) edges[i * 4 + k] = src[i]; }

  const q = new Uint16Array(nf * 4);
  for (let i = 0, p = 0; i < q.length; i++) q[i] = p = (p + dq[i]) & 0xffff;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < nv * 3; i++) pos[i] = m.min[i % 3] + (qp[i] / 65535) * m.size[i % 3];

  // Kenarlar (ilk görülme sırasıyla) ve komşu yüzleri
  const edge = new Map<number, number>();
  const ea: number[] = [], eb: number[] = [], f0: number[] = [], f1: number[] = [];
  const qe = new Uint32Array(nf * 4);
  for (let f = 0; f < nf; f++) for (let k = 0; k < 4; k++) {
    const a = q[f * 4 + k], b = q[f * 4 + ((k + 1) & 3)];
    const key = Math.min(a, b) * 65536 + Math.max(a, b);
    let e = edge.get(key);
    if (e === undefined) { e = ea.length; edge.set(key, e); ea.push(Math.min(a, b)); eb.push(Math.max(a, b)); f0.push(f); f1.push(-1); }
    else f1[e] = f;
    qe[f * 4 + k] = e;
  }
  const ne = ea.length, fo = nv, eo = nv + nf;
  const cnt = new Float32Array(nv), ec = new Float32Array(nv), border = new Uint8Array(nv);
  const fs = new Float32Array(nv * 3), es = new Float32Array(nv * 3);
  for (let f = 0; f < nf; f++) for (let k = 0; k < 4; k++) cnt[q[f * 4 + k]]++;
  for (let c = 0; c < 3; c++) {
    for (let f = 0; f < nf; f++) {
      const i = f * 4, v = (pos[q[i] * 3 + c] + pos[q[i + 1] * 3 + c] + pos[q[i + 2] * 3 + c] + pos[q[i + 3] * 3 + c]) / 4;
      pos[(fo + f) * 3 + c] = v;
      for (let k = 0; k < 4; k++) fs[q[i + k] * 3 + c] += v;
    }
    for (let e = 0; e < ne; e++) {
      const s = pos[ea[e] * 3 + c] + pos[eb[e] * 3 + c];
      es[ea[e] * 3 + c] += s / 2; es[eb[e] * 3 + c] += s / 2;
      if (!c) { ec[ea[e]]++; ec[eb[e]]++; if (f1[e] < 0) border[ea[e]] = border[eb[e]] = 1; }
      pos[(eo + e) * 3 + c] = f1[e] < 0 ? s / 2 : (s + pos[(fo + f0[e]) * 3 + c] + pos[(fo + f1[e]) * 3 + c]) / 4;
    }
  }
  for (let i = 0; i < nv; i++) if (!border[i]) for (let c = 0; c < 3; c++) {
    const k = i * 3 + c;
    pos[k] = (fs[k] / cnt[i] + (2 * es[k]) / ec[i] + (cnt[i] - 3) * pos[k]) / cnt[i];
  }

  // Kemik ağırlıkları: yeni köşeler komşularının ortalaması (en güçlü dört kemik)
  const nb = m.bones.length;
  const skinIndex = new Uint8Array(n * 4), skinWeight = new Uint8Array(n * 4);
  skinIndex.set(si); skinWeight.set(sw);
  const acc = new Float32Array(nb);
  const mix = (dst: number, src: number[]) => {
    acc.fill(0);
    for (const v of src) for (let k = 0; k < 4; k++) acc[si[v * 4 + k]] += sw[v * 4 + k];
    let tot = 0; const pick: [number, number][] = [];
    for (let k = 0; k < 4; k++) {
      let b = 0; for (let j = 1; j < nb; j++) if (acc[j] > acc[b]) b = j;
      pick.push([b, acc[b]]); tot += acc[b]; acc[b] = 0;
    }
    let left = 255;
    for (let k = 3; k >= 0; k--) { const w = k ? Math.round((pick[k][1] / tot) * 255) : left; left -= w; skinIndex[dst * 4 + k] = pick[k][0]; skinWeight[dst * 4 + k] = w; }
  };
  for (let f = 0; f < nf; f++) mix(fo + f, [q[f * 4], q[f * 4 + 1], q[f * 4 + 2], q[f * 4 + 3]]);
  for (let e = 0; e < ne; e++) mix(eo + e, [ea[e], eb[e]]);

  const index = new Uint16Array(nf * 24), coarseIndex = new Uint16Array(nf * 6);
  for (let f = 0, t = 0, u = 0; f < nf; f++) {
    for (let k = 0; k < 4; k++) {
      const a = q[f * 4 + k], b = eo + qe[f * 4 + k], c = fo + f, d = eo + qe[f * 4 + ((k + 3) & 3)];
      index[t++] = a; index[t++] = b; index[t++] = c; index[t++] = a; index[t++] = c; index[t++] = d;
    }
    const i = f * 4;
    coarseIndex[u++] = q[i]; coarseIndex[u++] = q[i + 1]; coarseIndex[u++] = q[i + 2];
    coarseIndex[u++] = q[i]; coarseIndex[u++] = q[i + 2]; coarseIndex[u++] = q[i + 3];
  }

  // Kas kabartması normal yönünde uygulanır, sonra normaller yenilenir
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();
  const nrm = g.getAttribute('normal').array as Float32Array;
  for (let i = 0; i < n * 3; i++) pos[i] += nrm[i] * (relief[(i / 3) | 0] / 127) * m.relief;
  g.computeVertexNormals();
  return { pos, normal: nrm, index, skinIndex, skinWeight, tags, ao, paint, edges, coarseIndex, nv, n, bones: m.bones, across: m.across, thumb: m.thumb };
}

export type ColorOf = (id: RegionId) => { color: number; glow: number } | null;

export interface Anatomy {
  /** Aynı iskelete bağlı yeni bir gövde (ön ve arka görünüm aynı pozu paylaşır) */
  mesh: () => THREE.SkinnedMesh;
  bones: Record<BoneName, THREE.Bone>;
  /** Kemiklerin dinlenme konumları (metre; ayak tabanı y=0) */
  rest: Record<BoneName, THREE.Vector3>;
  /** Sol ve sağ elde serçe → işaret parmağı yönü (avuç yönünü bulmak için) */
  across: [number, number, number][];
  thumb: [number, number, number][];
  root: THREE.Bone;
  /** Poz değişince çağrılır */
  update: () => void;
  /** Dokunma için: o anki pozda sabitlenmiş hafif kopya */
  bakePick: () => THREE.BufferGeometry;
  /** Dokunulan yerdeki bölge; kas olmayan yere (köprücük, kaval) denk gelirse 6 cm içindeki en yakın kas. Yüz, el ve ayak için null */
  regionNear: (pick: THREE.BufferGeometry, point: THREE.Vector3, vertex: number) => RegionId | null;
  /** null dönen bölge ten renginde kalır */
  setColors: (colorOf: ColorOf) => void;
  dispose: () => void;
}

export async function loadAnatomy(sex: Sex = 'man'): Promise<Anatomy> {
  const d = await loadData(sex);
  const { n } = d;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(d.skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(d.skinWeight, 4, true));
  geo.setIndex(new THREE.BufferAttribute(d.index, 1));
  // Ten ve göz rengi sabittir (gölge dahil); bölge rengi ayrı bir öznitelikte tutulur, yalnızca o güncellenir
  const col = new Float32Array(n * 3), tint = new Uint8Array(n * 4), glow = new Uint8Array(n * 4);
  const skin = new THREE.Color(SKIN), warm = new THREE.Color(WARM), eye = EYE.map((h) => new THREE.Color(h)), cc = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const p = d.paint[i], occ = d.ao[i] / 255;
    cc.copy(p ? eye[p] : skin);
    if (!p) cc.lerp(warm, (1 - occ) * 0.4); // çukurlarda ten sıcak koyulaşır
    cc.toArray(col, i * 3);
    glow[i * 4 + 3] = p && p !== LIP ? 255 : d.ao[i];
  }
  const tintAttr = new THREE.BufferAttribute(tint, 4, true), glowAttr = new THREE.BufferAttribute(glow, 4, true);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('tint', tintAttr); geo.setAttribute('glowAo', glowAttr);
  geo.setAttribute('edges', new THREE.BufferAttribute(d.edges, 4, true));

  const bones: Record<string, THREE.Bone> = {}, rest: Record<string, THREE.Vector3> = {};
  const list = d.bones.map(([name, parent, x, y, z]) => {
    const b = new THREE.Bone();
    b.name = name; bones[name] = b; rest[name] = new THREE.Vector3(x, y, z);
    b.position.copy(rest[name]);
    if (parent >= 0) { const pn = d.bones[parent][0]; b.position.sub(rest[pn]); bones[pn].add(b); }
    return b;
  });
  const root = list[0];
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const lin = (h: number) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`; };
  mat.onBeforeCompile = (sh) => {
    const v = 'varying vec4 vTint;\nvarying vec4 vGlowAo;\nvarying vec3 vEdges;';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 tint;\nattribute vec4 glowAo;\nattribute vec4 edges;\n${v}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint; vGlowAo = glowAo; vEdges = edges.xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${v}\nfloat edgeMask(float d) { float w = max(fwidth(d), 1e-4); return smoothstep(-w, w, d); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mHair = max(edgeMask(vEdges.x), 0.8 * smoothstep(0.0, 0.5, vEdges.y)), mCloth = edgeMask(vEdges.z);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, ${lin(HAIR)}, mHair), ${lin(CLOTH)}, mCloth);
        // Şortun bel ve paça bandı
        diffuseColor.rgb *= 1.0 + 1.1 * mCloth * (1.0 - smoothstep(0.2, 0.26, vEdges.z));
        diffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb / max(vTint.a, 0.01), vTint.a * mix(0.9, 0.7, mCloth) * (1.0 - mHair));
        diffuseColor.rgb *= 0.2 + 0.8 * vGlowAo.a;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vColor.r > 0.6 ? 0.15 : 0.5, 0.9, max(mHair, mCloth));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlowAo.rgb * 0.25;');
  };

  // Bölge sınırında renk yumuşasın: her bölgenin köşe ağırlığı bir kez hesaplanır (tag → komşuluk ortalaması)
  const smooth = (arr: Float32Array, w: number, passes: number) => {
    const sum = new Float32Array(n * w), c = new Float32Array(n), a = d.index;
    for (let p = 0; p < passes; p++) {
      sum.set(arr); c.fill(1);
      for (let t = 0; t < a.length; t += 3) for (let k = 0; k < 3; k++) {
        const i = a[t + k], j = a[t + ((k + 1) % 3)];
        for (let q = 0; q < w; q++) sum[i * w + q] += arr[j * w + q];
        c[i]++;
      }
      for (let i = 0; i < n; i++) for (let q = 0; q < w; q++) arr[i * w + q] = sum[i * w + q] / c[i];
    }
  };
  const buf = new Float32Array(n * 7);
  const setColors = (colorOf: ColorOf) => {
    const st = REGIONS.map((r) => { const s = colorOf(r.id); if (!s) return null; const c = new THREE.Color(s.color), g = new THREE.Color(s.glow); return [c.r, c.g, c.b, 1, g.r, g.g, g.b]; });
    buf.fill(0);
    if (st.some(Boolean)) {
      for (let i = 0; i < n; i++) { const s = st[d.tags[i]]; if (s) for (let q = 0; q < 7; q++) buf[i * 7 + q] = s[q]; }
      smooth(buf, 7, 2);
    }
    for (let i = 0; i < n; i++) {
      for (let q = 0; q < 4; q++) tint[i * 4 + q] = Math.round(buf[i * 7 + q] * 255);
      for (let q = 0; q < 3; q++) glow[i * 4 + q] = Math.round(Math.min(1, buf[i * 7 + 4 + q] * 4) * 255);
    }
    tintAttr.needsUpdate = glowAttr.needsUpdate = true;
  };

  return {
    bones, rest, root, setColors, across: d.across, thumb: d.thumb,
    mesh: () => {
      const m = new THREE.SkinnedMesh(geo, mat);
      m.bindMode = THREE.DetachedBindMode; // iskelet sahneden bağımsız: iki gövde aynı pozu farklı yerde gösterir
      m.bind(skeleton, new THREE.Matrix4());
      m.frustumCulled = false;
      return m;
    },
    update: () => root.updateMatrixWorld(true),
    bakePick: () => {
      const g = new THREE.BufferGeometry(), out = new Float32Array(d.nv * 3), v = new THREE.Vector3();
      const mats = list.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, skeleton.boneInverses[i]));
      const t = new THREE.Vector3();
      for (let i = 0; i < d.nv; i++) {
        v.set(0, 0, 0);
        for (let k = 0; k < 4; k++) { const w = d.skinWeight[i * 4 + k]; if (w) v.addScaledVector(t.fromArray(d.pos, i * 3).applyMatrix4(mats[d.skinIndex[i * 4 + k]]), w / 255); }
        v.toArray(out, i * 3);
      }
      g.setAttribute('position', new THREE.BufferAttribute(out, 3));
      g.setIndex(new THREE.BufferAttribute(d.coarseIndex, 1));
      return g;
    },
    regionNear: (pick, point, vertex) => {
      if (d.tags[vertex] < REGIONS.length) return REGIONS[d.tags[vertex]].id;
      if (d.tags[vertex] !== PLAIN) return null;
      const p = pick.getAttribute('position');
      let best = 0.06 ** 2, tag = -1;
      for (let i = 0; i < d.nv; i++) {
        if (d.tags[i] >= REGIONS.length) continue;
        const q = (p.getX(i) - point.x) ** 2 + (p.getY(i) - point.y) ** 2 + (p.getZ(i) - point.z) ** 2;
        if (q < best) { best = q; tag = d.tags[i]; }
      }
      return tag < 0 ? null : REGIONS[tag].id;
    },
    dispose: () => { geo.dispose(); mat.dispose(); skeleton.dispose(); },
  };
}
