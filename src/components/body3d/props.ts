// Hareket gösteriminde kullanılan ekipman: bar, dumbbell, sehpa, kablo.
import * as THREE from 'three';
import type { Prop } from './moves';
import type { Solved } from './rig';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

/** Ekipmanı kurar; `place` her karede ellere göre yerleştirir. */
export function buildProps(first: Prop[]) {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8bec8, metalness: 0.85, roughness: 0.3 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2b303a, metalness: 0.35, roughness: 0.55 });
  const pad = new THREE.MeshStandardMaterial({ color: 0x39414f, roughness: 0.75 });
  const geos: THREE.BufferGeometry[] = [];
  const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => { geos.push(g); const o = new THREE.Mesh(g, m); parent.add(o); return o; };
  const rod = (parent: THREE.Object3D, r: number, len: number, x: number, m: THREE.Material) => {
    const g = new THREE.CylinderGeometry(r, r, len, 28); g.rotateZ(Math.PI / 2); add(parent, g, m).position.x = x;
  };
  const dumbbell = (l: number, r: number) => { const o = new THREE.Group(); rod(o, 0.014, l, 0, steel); for (const s of [-1, 1]) rod(o, r, 0.075, s * (l / 2), iron); return o; };
  const items = first.map((p) => {
    const o = new THREE.Group();
    if (p.k === 'barbell') { rod(o, 0.014, 1.75, 0, steel); for (const s of [-1, 1]) { rod(o, 0.17, 0.035, s * 0.66, iron); rod(o, 0.125, 0.03, s * 0.7, iron); rod(o, 0.025, 0.03, s * 0.63, steel); } }
    else if (p.k === 'bar') rod(o, 0.015, 1.15, 0, steel);
    else if (p.k === 'dumbbells') { if (p.only !== 'R') o.add(dumbbell(0.18, 0.05)); if (p.only !== 'L') o.add(dumbbell(0.18, 0.05)); }
    else if (p.k === 'goblet') { const d = dumbbell(0.17, 0.065); d.rotation.z = Math.PI / 2; o.add(d); }
    else if (p.k === 'cable') add(o, new THREE.CylinderGeometry(0.005, 0.005, 1, 8), steel);
    else add(o, new THREE.BoxGeometry(...p.s), p.s[0] > 0.2 ? pad : steel);
    group.add(o);
    return o;
  });
  const place = (list: Prop[], s: Solved) => list.forEach((p, i) => {
    const o = items[i], mid = s.grip.L.clone().add(s.grip.R).multiplyScalar(0.5);
    if (p.k === 'barbell' || p.k === 'bar') { o.position.copy(mid); o.quaternion.setFromUnitVectors(X, s.grip.L.clone().sub(s.grip.R).normalize()); }
    else if (p.k === 'goblet') o.position.copy(mid);
    else if (p.k === 'dumbbells') (p.only ? [p.only] : (['L', 'R'] as const)).forEach((h, j) => { o.children[j].position.copy(s.grip[h]); o.children[j].quaternion.setFromUnitVectors(X, s.axis[h]); });
    else if (p.k === 'cable') { const to = new THREE.Vector3(...p.to), d = to.clone().sub(mid); o.position.copy(mid).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(Y, d.clone().normalize()); o.scale.y = d.length(); }
    else { o.position.set(...p.p); o.rotation.x = p.rx ?? 0; }
  });
  return { group, place, dispose: () => { geos.forEach((g) => g.dispose()); [steel, iron, pad].forEach((m) => m.dispose()); } };
}
