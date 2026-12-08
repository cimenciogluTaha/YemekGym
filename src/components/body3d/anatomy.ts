// Önceden üretilmiş anatomik figürü (scripts/body/generate.ts → body.bin) yükler.
// Tek ve kesintisiz bir yüzey; her köşede kas bölgesi ve oluk gölgesi (AO) vardır.
// Renkler köşe rengiyle verilir: bölge durumu değişince yalnızca renk dizisi güncellenir.
import * as THREE from 'three';
import bodyUrl from './body.bin?url';
import { REGIONS, type RegionId } from '../../utils/bodyRegions';

export type Theme = 'light' | 'dark';

// Dinlenmiş kaslar gri (heykel gibi); çalışılanlar yorgunluğa göre sarıdan kırmızıya ısınır
export const PALETTE = {
  dark: { muscle: 0x7d838c, other: 0x676c74, base: 0x5c6168, skin: 0x8f949b },
  light: { muscle: 0xa3a9b1, other: 0x8d939b, base: 0x80868e, skin: 0xb4b9bf },
  selected: 0x18c98d,
};

const HEAT = [new THREE.Color(0xf5d142), new THREE.Color(0xf59a23), new THREE.Color(0xf0412c)];
/** Yorgunluk 0..1 → sarı → turuncu → kırmızı; yüksek yorgunluk hafif parlar. */
export function heatColor(f: number): { color: number; glow: number } {
  const x = Math.min(1, Math.max(0, f)) * 2;
  const c = x < 1 ? HEAT[0].clone().lerp(HEAT[1], x) : HEAT[1].clone().lerp(HEAT[2], x - 1);
  const g = new THREE.Color(0x000000).lerp(HEAT[2], 0.12 * f);
  return { color: c.getHex(), glow: g.getHex() };
}

const TAG_BASE = 200, TAG_SKIN = 201, TAG_OTHER = 202;

export interface Anatomy {
  mesh: THREE.Mesh;
  /** Köşe dizinindeki bölge (seçilemeyen parça için null) */
  regionAt: (vertex: number) => RegionId | null;
  setColors: (theme: Theme, colorOf: (id: RegionId) => { color: number; glow: number }) => void;
  dispose: () => void;
}

let cache: Promise<ArrayBuffer> | null = null;
const fetchBody = () => (cache ??= fetch(bodyUrl).then((r) => {
  if (!r.ok) throw new Error(`body_${r.status}`);
  return r.arrayBuffer();
}));

/** Kas lifi dokusu: üç düzlemden izdüşümle (UV gerektirmez) ince çizgiler. */
function fiberNoise(): THREE.DataTexture {
  const S = 128;
  const data = new Uint8Array(S * S * 4);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cols = Array.from({ length: S }, () => 0.5 + (rnd() - 0.5) * 0.9);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = Math.round(255 * Math.min(1, Math.max(0, cols[x] + (rnd() - 0.5) * 0.12)));
    const i = (y * S + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

export async function loadAnatomy(theme: Theme): Promise<Anatomy> {
  const buf = await fetchBody();
  const h = new Float32Array(buf, 0, 8);
  const vc = h[0], ic = Math.abs(h[1]);
  const deltaIndex = h[1] < 0; // yeni biçim: indeksler fark olarak saklanır
  const min = [h[2], h[3], h[4]], size = [h[5], h[6], h[7]];
  const HEADER = 32;
  const qp = new Uint16Array(buf, HEADER, vc * 3);
  const tags = new Uint8Array(buf, HEADER + vc * 6, vc);
  const ao = new Uint8Array(buf, HEADER + vc * 7, vc);
  const offIdx = HEADER + vc * 8;
  const idxStart = offIdx + ((4 - (offIdx % 4)) % 4);
  const stored = new Uint16Array(buf, idxStart, ic);
  // Önbellekteki arabellek birden çok kez okunabilir: yerinde değil, ayrı diziye açılır
  let index = stored;
  if (deltaIndex) {
    index = new Uint16Array(ic);
    let prev = 0;
    for (let i = 0; i < ic; i++) { prev = (prev + stored[i]) & 0xffff; index[i] = prev; }
  }

  const pos = new Float32Array(vc * 3), col = new Float32Array(vc * 3);
  for (let i = 0; i < vc; i++) {
    for (let a = 0; a < 3; a++) {
      pos[i * 3 + a] = min[a] + (qp[i * 3 + a] / 65535) * size[a];
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const colorAttr = new THREE.BufferAttribute(col, 3);
  geo.setAttribute('color', colorAttr);
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  // Seçili/yorgun bölgelerin parlaması: köşe başına ışıma rengi (özel öznitelik)
  const glow = new Float32Array(vc * 3);
  const glowAttr = new THREE.BufferAttribute(glow, 3);

  // Komşuluk (CSR): bölge sınırlarında renkleri yumuşatmak için
  const deg = new Uint32Array(vc + 1);
  for (let i = 0; i < ic; i++) deg[index[i] + 1] += 2;
  for (let i = 0; i < vc; i++) deg[i + 1] += deg[i];
  const nbr = new Uint32Array(deg[vc]);
  const fillAt = deg.slice(0, vc);
  for (let t = 0; t < ic; t += 3) {
    const a = index[t], b = index[t + 1], c2 = index[t + 2];
    nbr[fillAt[a]++] = b; nbr[fillAt[a]++] = c2;
    nbr[fillAt[b]++] = a; nbr[fillAt[b]++] = c2;
    nbr[fillAt[c2]++] = a; nbr[fillAt[c2]++] = b;
  }
  const tmp = new Float32Array(vc * 3);
  const smooth = (arr: Float32Array, passes: number) => {
    for (let pass = 0; pass < passes; pass++) {
      for (let i = 0; i < vc; i++) {
        let r = arr[i * 3] * 2, g = arr[i * 3 + 1] * 2, b = arr[i * 3 + 2] * 2, n = 2;
        for (let j = deg[i]; j < deg[i + 1]; j++) { const k = nbr[j] * 3; r += arr[k]; g += arr[k + 1]; b += arr[k + 2]; n++; }
        tmp[i * 3] = r / n; tmp[i * 3 + 1] = g / n; tmp[i * 3 + 2] = b / n;
      }
      arr.set(tmp);
    }
  };
  geo.setAttribute('glow', glowAttr);

  const fiber = fiberNoise();
  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.42, metalness: 0.05,
    sheen: 0.5, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xe8eef7),
    clearcoat: 0.3, clearcoatRoughness: 0.4,
  });
  // Shader eki: köşe ışıması + triplanar kas lifi dokusu (normali hafif bozar)
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.fiberMap = { value: fiber };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 glow;\nvarying vec3 vGlow;\nvarying vec3 vObjPos;\nvarying vec3 vObjNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;\nvObjPos = position;\nvObjNormal = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D fiberMap;\nvarying vec3 vGlow;\nvarying vec3 vObjPos;\nvarying vec3 vObjNormal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 w = abs(normalize(vObjNormal)); w = w / (w.x + w.y + w.z);
          // Lifler dikey (uzunlamasına): y ekseni boyunca uzanan çizgiler
          float fx = texture2D(fiberMap, vec2(vObjPos.z * 9.0, vObjPos.y * 1.2)).r;
          float fz = texture2D(fiberMap, vec2(vObjPos.x * 9.0, vObjPos.y * 1.2)).r;
          float fy = texture2D(fiberMap, vObjPos.xz * 9.0).r;
          float f = fx * w.x + fz * w.z + fy * w.y - 0.5;
          vec3 t = normalize(cross(normal, vec3(0.0, 1.0, 0.0)) + 1e-4);
          normal = normalize(normal + t * f * 0.32);
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;');
  };
  const mesh = new THREE.Mesh(geo, mat);

  const c = new THREE.Color();
  const setColors = (th: Theme, colorOf: (id: RegionId) => { color: number; glow: number }) => {
    const pal = PALETTE[th];
    const byTag: { color: THREE.Color; glow: THREE.Color }[] = [];
    REGIONS.forEach((r, i) => {
      const { color, glow: g } = colorOf(r.id);
      byTag[i] = { color: new THREE.Color(color), glow: new THREE.Color(g) };
    });
    const fixed = (hex: number) => ({ color: new THREE.Color(hex), glow: new THREE.Color(0) });
    const tagStyle = (t: number) => (t === TAG_BASE ? fixed(pal.base) : t === TAG_SKIN ? fixed(pal.skin) : t === TAG_OTHER ? fixed(pal.other) : byTag[t] ?? fixed(pal.muscle));
    const styles = new Map<number, ReturnType<typeof tagStyle>>();
    for (let i = 0; i < vc; i++) {
      let s = styles.get(tags[i]);
      if (!s) { s = tagStyle(tags[i]); styles.set(tags[i], s); }
      // Oluk gölgesi: AO rengi koyulaştırır
      const occ = 0.28 + 0.72 * (ao[i] / 255);
      c.copy(s.color).multiplyScalar(occ);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      glow[i * 3] = s.glow.r; glow[i * 3 + 1] = s.glow.g; glow[i * 3 + 2] = s.glow.b;
    }
    smooth(col, 3);
    smooth(glow, 2);
    colorAttr.needsUpdate = true;
    glowAttr.needsUpdate = true;
  };
  setColors(theme, () => ({ color: PALETTE[theme].muscle, glow: 0 }));

  return {
    mesh,
    regionAt: (v) => (tags[v] < REGIONS.length ? REGIONS[tags[v]].id : null),
    setColors,
    dispose: () => { geo.dispose(); mat.dispose(); fiber.dispose(); },
  };
}
