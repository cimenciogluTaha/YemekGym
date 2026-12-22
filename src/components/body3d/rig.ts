// Poz çözücü: "kalça burada, eller barda, ayaklar yerde" tarifini kemik açılarına çevirir (iki kemikli ters kinematik).
// Kemiklerin dinlenme açısı sıfırdır; bu yüzden her kemiğin dünya dönüşü doğrudan hesaplanıp ebeveyne göre yazılır.
import { Matrix4, Quaternion, Vector3 } from 'three';

export type V3 = [number, number, number];
export type Side = 'L' | 'R';
export const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1);

export interface ArmSpec {
  /** Tutuşta avucun ortası, düz elde bilek; omuz konumuna göre de verilebilir */
  at: Vector3 | ((shoulder: Vector3) => Vector3);
  /** Dirseğin baktığı yön */
  elbow: Vector3;
  /** Avucun baktığı yön (ön kol yönüne göre de verilebilir) */
  palm: Vector3 | ((fore: Vector3) => Vector3);
  /** Parmakların yönü; verilmezse ön kolun devamı */
  fingers?: Vector3;
  /** 0 açık el, 1 yumruk */
  curl?: number;
  /** Omuz kaldırma (m) */
  shrug?: number;
}
export interface LegSpec { ankle: Vector3; knee?: Vector3; /** Topuk kalkış açısı */ pitch?: number; yaw?: number; /** Ayak parmakları yere düz kalsın */ toesFlat?: boolean }
export interface Spec {
  hips: Vector3;
  /** Gövde açıları (radyan): öne eğilme, yana yatma, dönme */
  pitch?: number; roll?: number; yaw?: number;
  /** Omurga: öne bükülme, dönme, yana bükülme */
  bend?: number; twist?: number; side?: number;
  /** Başın gövdeye göre eğimi */
  nod?: number; turn?: number;
  L: ArmSpec; R: ArmSpec; legL: LegSpec; legR: LegSpec;
}
export interface Rest { rest: Record<string, Vector3>; across: V3[]; /** Başparmak ucunun dinlenme yönü */ thumb: V3[] }
/** Çözülmüş poz: yerel dönüşler, kalça konumu ve ellerin tuttuğu noktalar */
export interface Solved { q: Record<string, Quaternion>; hips: Vector3; grip: Record<Side, Vector3>; axis: Record<Side, Vector3>; world: Record<string, Vector3>; /** El ve ayağın hedefinden sapması (m); yalnızca denetim için */ miss: Record<string, number> }

const orth = (a: Vector3, n: Vector3) => a.clone().addScaledVector(n, -a.dot(n)).normalize();
const frame = (a: Vector3, h: Vector3) => { const o = orth(h, a); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(a, o, a.clone().cross(o))); };
/** (a0, h0) çiftini (a1, h1) çiftine götüren dönüş */
const between = (a0: Vector3, h0: Vector3, a1: Vector3, h1: Vector3) => frame(a1, h1).multiply(frame(a0, h0).invert());
export const rx = (a: number) => new Quaternion().setFromAxisAngle(X, a);
const ry = (a: number) => new Quaternion().setFromAxisAngle(Y, a);
const rz = (a: number) => new Quaternion().setFromAxisAngle(Z, a);

const PARENT: Record<string, string> = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck' };
for (const s of ['L', 'R']) Object.assign(PARENT, {
  [`clav${s}`]: 'chest', [`arm${s}`]: `clav${s}`, [`fore${s}`]: `arm${s}`, [`hand${s}`]: `fore${s}`, [`fing${s}`]: `hand${s}`, [`tips${s}`]: `fing${s}`, [`thum${s}`]: `hand${s}`, [`thut${s}`]: `thum${s}`,
  [`thigh${s}`]: 'hips', [`shin${s}`]: `thigh${s}`, [`foot${s}`]: `shin${s}`, [`toes${s}`]: `foot${s}`,
});

export function solve(body: Rest, p: Spec): Solved {
  const { rest } = body;
  const Q: Record<string, Quaternion> = {}, P: Record<string, Vector3> = {};
  const place = (b: string) => { const a = PARENT[b]; P[b] = rest[b].clone().sub(rest[a]).applyQuaternion(Q[a]).add(P[a]); return P[b]; };
  P.hips = p.hips.clone();
  Q.hips = ry(p.yaw ?? 0).multiply(rx(p.pitch ?? 0)).multiply(rz(p.roll ?? 0));
  const bend = () => ry((p.twist ?? 0) / 2).multiply(rx((p.bend ?? 0) / 2)).multiply(rz((p.side ?? 0) / 2));
  Q.spine = Q.hips.clone().multiply(bend()); place('spine');
  Q.chest = Q.spine.clone().multiply(bend()); place('chest');
  const nod = () => ry((p.turn ?? 0) / 2).multiply(rx((p.nod ?? 0) / 2));
  Q.neck = Q.chest.clone().multiply(nod()); place('neck');
  Q.head = Q.neck.clone().multiply(nod()); place('head');

  const miss: Record<string, number> = {};
  const grip = {} as Record<Side, Vector3>, axis = {} as Record<Side, Vector3>;
  for (const [i, s] of (['L', 'R'] as Side[]).entries()) {
    const sg = s === 'L' ? 1 : -1, arm = p[s];
    const [cl, ar, fo, ha, fi, ti] = ['clav', 'arm', 'fore', 'hand', 'fing', 'tips'].map((n) => n + s);
    place(cl);
    const up0 = rest[fo].clone().sub(rest[ar]), fo0 = rest[ha].clone().sub(rest[fo]);
    const l1 = up0.length(), l2 = fo0.length();
    const dir0 = rest[ha].clone().sub(rest[ar]).normalize(), hinge0 = orth(up0, dir0).cross(dir0).normalize();
    const d0 = rest[fi].clone().sub(rest[ha]).normalize();
    const n0 = d0.clone().cross(v(...body.across[i])).multiplyScalar(sg).normalize();
    // Dinlenme omzuna göre hedef; kol kalktıkça köprücük kemiği de kalkar
    const chestInv = Q.chest.clone().invert();
    Q[cl] = Q.chest.clone(); place(ar);
    const goal = typeof arm.at === 'function' ? arm.at(P[ar].clone()) : arm.at.clone();
    const local = goal.clone().sub(P[ar]).applyQuaternion(chestInv).normalize();
    const lift = 0.42 * Math.max(0, local.y + 0.45) / 1.45 + (arm.shrug ?? 0) / 0.17;
    const fwd = 0.22 * Math.max(-0.7, local.z) * (1 - Math.abs(local.y) * 0.5);
    Q[cl].multiply(rz(sg * lift)).multiply(ry(-sg * fwd)); place(ar);

    const curl = arm.curl ?? 0;
    let wrist = goal.clone(), hq = new Quaternion(), f = v(0, -1, 0);
    const palmOff = d0.clone().multiplyScalar(0.085).addScaledVector(n0, 0.03);
    for (let k = 0; k < (curl > 0.5 ? 24 : 1); k++) {
      const to = wrist.clone().sub(P[ar]);
      const D = Math.min(to.length(), (l1 + l2) * 0.998), dir = to.normalize();
      const hinge = orth(arm.elbow, dir).cross(dir).normalize();
      const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D))));
      const u = dir.clone().applyAxisAngle(hinge, -a); // dirsek, "elbow" yönüne kaçar
      P[fo] = P[ar].clone().addScaledVector(u, l1);
      P[ha] = P[ar].clone().addScaledVector(dir, D);
      f = P[ha].clone().sub(P[fo]).normalize();
      Q[ar] = between(up0.clone().normalize(), hinge0, u, hinge);
      Q[fo] = between(fo0.clone().normalize(), hinge0, f, hinge);
      const d = arm.fingers?.clone().normalize() ?? f.clone();
      const n = typeof arm.palm === 'function' ? arm.palm(f) : arm.palm;
      hq = between(d0, n0, d, n);
      // Sönümlü yineleme: çok bükülü dirsekte salınmadan tutuş noktasına oturur
      if (curl > 0.5 && k < 23) wrist.lerp(goal.clone().sub(palmOff.clone().applyQuaternion(hq)), k ? 0.5 : 1);
    }
    // Avuç dönüşünün yarısı ön kola yayılır (bilek burkulmasın)
    const rel = Q[fo].clone().invert().multiply(hq), ax = fo0.clone().normalize();
    let tw = 2 * Math.atan2(v(rel.x, rel.y, rel.z).dot(ax), rel.w);
    if (tw > Math.PI) tw -= 2 * Math.PI; if (tw < -Math.PI) tw += 2 * Math.PI;
    Q[fo].multiply(new Quaternion().setFromAxisAngle(ax, tw * 0.5));
    // Üst kol da bir bölümünü alır: dirsek menteşesi korunurken omuzdaki kırılma azalır
    Q[ha] = hq;
    const c0 = d0.clone().cross(n0).normalize();
    Q[fi] = hq.clone().multiply(new Quaternion().setFromAxisAngle(c0, 0.12 + curl * 1.25));
    Q[ti] = Q[fi].clone().multiply(new Quaternion().setFromAxisAngle(c0, 0.15 + curl * 1.55));
    // Başparmak: tutuşta barın önünden dolanıp parmakların üstüne kapanır
    const ac = orth(v(...body.across[i]), d0), b0 = rest[`thut${s}`].clone().sub(rest[`thum${s}`]).normalize(), b1 = v(...body.thumb[i]);
    const wrap = (from: Vector3, to: Vector3) => new Quaternion().slerp(new Quaternion().setFromUnitVectors(from, to.normalize()), Math.min(1, curl));
    Q[`thum${s}`] = hq.clone().multiply(wrap(b0, d0.clone().multiplyScalar(0.6).addScaledVector(n0, 0.62).addScaledVector(ac, -0.45)));
    Q[`thut${s}`] = hq.clone().multiply(wrap(b1, d0.clone().multiplyScalar(0.1).addScaledVector(n0, 0).addScaledVector(ac, -1)));
    grip[s] = palmOff.clone().applyQuaternion(hq).add(P[ha]);
    axis[s] = c0.clone().applyQuaternion(hq);
    miss[ha] = (curl > 0.5 ? grip[s] : P[ha]).distanceTo(goal);

    // Bacak
    const leg = s === 'L' ? p.legL : p.legR;
    const [th, sh, ft, tp] = ['thigh', 'shin', 'foot', 'toes'].map((n) => n + s);
    place(th);
    const t0 = rest[sh].clone().sub(rest[th]), s0 = rest[ft].clone().sub(rest[sh]), m1 = t0.length(), m2 = s0.length();
    const to = leg.ankle.clone().sub(P[th]), D = Math.min(to.length(), (m1 + m2) * 0.9985), dir = to.normalize();
    const hinge = orth(leg.knee ?? Z, dir).cross(dir).normalize();
    const a = Math.acos(Math.max(-1, Math.min(1, (m1 * m1 + D * D - m2 * m2) / (2 * m1 * D))));
    const u = dir.clone().applyAxisAngle(hinge, -a);
    P[sh] = P[th].clone().addScaledVector(u, m1); P[ft] = P[th].clone().addScaledVector(dir, D);
    Q[th] = between(t0.clone().normalize(), X, u, hinge);
    Q[sh] = between(s0.clone().normalize(), X, P[ft].clone().sub(P[sh]).normalize(), hinge);
    miss[ft] = P[ft].distanceTo(leg.ankle);
    Q[ft] = ry(leg.yaw ?? sg * 0.12).multiply(rx(leg.pitch ?? 0));
    Q[tp] = leg.toesFlat ? ry(leg.yaw ?? sg * 0.12) : Q[ft].clone();
  }
  const q: Record<string, Quaternion> = { hips: Q.hips };
  for (const [b, a] of Object.entries(PARENT)) q[b] = Q[a].clone().invert().multiply(Q[b]);
  return { q, hips: P.hips, grip, axis, world: P, miss };
}
