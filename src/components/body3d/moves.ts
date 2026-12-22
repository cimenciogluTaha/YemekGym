// Egzersiz hareketleri: her hareket, tekrarın evresine (0 başlangıç, 1 kasılma) göre bir poz tarif eder.
// Ölçüler metre; figür +z'ye bakar, sol taraf +x. Doğru gösterilemeyen hareket haritaya eklenmez (tests/moves.test.ts).
import { REP_SEC } from '../../utils/setPace';
import { Vector3 } from 'three';
import { rx, v, type ArmSpec, type LegSpec, type Spec, type V3 } from './rig';

export type Prop =
  | { k: 'barbell' } | { k: 'bar' } | { k: 'dumbbells'; only?: 'L' | 'R' } | { k: 'goblet' }
  | { k: 'cable'; to: V3 }
  | { k: 'box'; p: V3; s: V3; rx?: number };
export interface Move {
  pose: (t: number) => Spec;
  props?: Prop[] | ((t: number) => Prop[]);
  /** Kamera: figürün dönüşü, bakılan merkez, görünen yükseklik ve genişlik */
  yaw: number; center: V3; h: number; w: number;
  /** Sabit duruş (plank): tekrar yerine yalnızca nefes */
  hold?: boolean;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mv = (a: V3, b: V3, t: number) => v(mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t));
const mir = (a: Vector3) => v(-a.x, a.y, a.z);
const arms = (l: ArmSpec): { L: ArmSpec; R: ArmSpec } => ({
  L: l,
  R: {
    ...l, elbow: mir(l.elbow), fingers: l.fingers && mir(l.fingers),
    at: typeof l.at === 'function' ? ((f) => (s: Vector3) => mir(f(mir(s))))(l.at) : mir(l.at),
    palm: typeof l.palm === 'function' ? ((f) => (d: Vector3) => mir(f(mir(d))))(l.palm) : mir(l.palm),
  },
});
const legs = (l: LegSpec): { legL: LegSpec; legR: LegSpec } => ({ legL: l, legR: { ...l, ankle: mir(l.ankle), knee: l.knee && mir(l.knee), yaw: l.yaw === undefined ? undefined : -l.yaw } });

const HIP = 0.955, ANKLE = 0.074;
const stand = (x = 0.13, yaw = 0.16) => legs({ ankle: v(x, ANKLE, 0), knee: v(0.18, 0, 1), yaw });
/** Ayak topu yerdeyken topuğu kaldırılmış ayağın bileği */
const onBall = (x: number, z: number, pitch: number, y = 0): Vector3 => v(0, ANKLE - 0.018, -0.14).applyQuaternion(rx(pitch)).add(v(x, y + 0.018, z + 0.14));
const DOWN = v(0, -1, 0), UP = v(0, 1, 0), FWD = v(0, 0, 1), BACK = v(0, 0, -1), IN = v(-1, 0, 0), OUT = v(1, 0, 0);
const supine = (d: Vector3) => d.clone().cross(OUT); // avuç yukarı/öne
const prone = (d: Vector3) => OUT.clone().cross(d); // avuç aşağı/arkaya
const hang = (x = 0.06, z = 0.03): ArmSpec => ({ at: (s) => s.clone().add(v(x, -0.6, z)), elbow: v(0.35, 0, -1), palm: IN, curl: 1 });
const relaxed: ArmSpec = { at: (s) => s.clone().add(v(0.085, -0.515, 0.045)), elbow: v(0.45, 0, -1), palm: v(-1, 0, -0.25), curl: 0.28 };

/** Omuz merkezi, verilen kalça ve eğimde */
const shoulderMid = (hips: Vector3, pitch: number) => v(0, 0.481, 0.026).applyQuaternion(rx(pitch)).add(hips);
const FLAT_BENCH: Prop[] = [{ k: 'box', p: [0, 0.4, -0.36], s: [0.3, 0.1, 1.2] }, { k: 'box', p: [0, 0.18, -0.8], s: [0.07, 0.35, 0.07] }, { k: 'box', p: [0, 0.18, 0.08], s: [0.07, 0.35, 0.07] }];
const seat = (y: number, z = 0): Prop[] => [{ k: 'box', p: [0, y - 0.05, z], s: [0.36, 0.1, 0.4] }, { k: 'box', p: [0, (y - 0.1) / 2, z], s: [0.08, y - 0.1, 0.08] }];
const lying = legs({ ankle: v(0.24, ANKLE, 0.42), knee: v(0.25, 1, 0.3), yaw: 0.2 });
const onBench = { hips: v(0, 0.565, 0.02), pitch: -Math.PI / 2, nod: 0.1, ...lying };

function squat(depth: number, arm: (hips: Vector3, pitch: number) => ArmSpec, lean = 0.62) {
  return (t: number): Spec => {
    const d = 1 - t; // 0 evre: ayakta; tekrar aşağı inip kalkar
    const k = 1 - d;
    const hips = v(0, mix(HIP - 0.012, depth, k), mix(-0.01, -0.25, k)), pitch = mix(0.03, lean, k);
    return { hips, pitch, nod: -pitch * 0.55, ...arms(arm(hips, pitch)), ...legs({ ankle: v(0.19, ANKLE, 0), knee: v(0.42, 0, 1), yaw: 0.35 }) };
  };
}
function hinge(deep: number, knee: number, arm: ArmSpec | ((t: number) => ArmSpec), fixed?: boolean) {
  return (t: number): Spec => {
    const k = fixed ? 1 : t;
    const pitch = mix(0.02, deep, k);
    return { hips: v(0, mix(HIP - 0.01, HIP - knee, k), mix(0, -0.2, k)), pitch, bend: -0.05 * k, nod: -pitch * 0.45, ...arms(typeof arm === 'function' ? arm(t) : arm), ...stand(0.13, 0.12) };
  };
}
/** Yüzüstü düz gövde: ayak topu yerde, omuz istenen yükseklikte */
function plank(shoulderY: number, x = 0.1) {
  let lo = 0.6, hi = 1.75;
  const at = (th: number) => { const ankle = onBall(x, -0.95, th - 0.25, 0.016); const hips = v(0, 0.882, 0).applyQuaternion(rx(th)).add(v(0, ankle.y, ankle.z)); return { th, ankle, hips, sh: shoulderMid(hips, th) }; };
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (at(m).sh.y > shoulderY) lo = m; else hi = m; }
  const b = at(lo);
  return { sh: b.sh, body: { hips: b.hips, pitch: b.th, nod: -0.35, ...legs({ ankle: b.ankle, knee: v(0, -1, 0.2), pitch: b.th - 0.25, yaw: 0, toesFlat: true }) } };
}
const press = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, palm: Vector3, elbow: Vector3) => (t: number): ArmSpec =>
  ({ at: mv([x0, y0, z0], [x1, y1, z1], t), elbow, palm, curl: 1 });

const standing = (arm: (t: number) => ArmSpec, extra: (t: number) => Partial<Spec> = () => ({})) => (t: number): Spec =>
  ({ hips: v(0, HIP - 0.006, 0), ...arms(arm(t)), ...stand(), ...extra(t) });
const seated = (y: number) => ({ hips: v(0, y + 0.105, 0), pitch: -0.05, ...legs({ ankle: v(0.16, ANKLE, 0.44), knee: v(0.1, 1, 0.6), yaw: 0.12 }) });

const curl = (palm: ArmSpec['palm'], front = 0) => standing((t) => {
  const a = mix(0.12, 2.35, t); // ön kol açısı: 0 aşağı, π yukarı
  return { at: (s) => s.clone().add(v(0.05, -0.262, mix(front, 0.03, t))).add(v(0.02, -Math.cos(a) * 0.35, Math.sin(a) * 0.35)), elbow: v(0.12, -0.35, -1), palm, curl: 1 };
}, (t) => ({ pitch: mix(0.0, -0.03, t) }));

const row = (palm: ArmSpec['palm'], x: number) => hinge(0.95, 0.075, (t) => ({
  at: (s) => s.clone().add(mv([x, -0.6, 0.02], [x + 0.03, -0.32, -0.1], t)), elbow: v(0.4, 0.75, -0.6), palm, curl: 1,
}), true);

const calf: Move['pose'] = (t) => {
  const p = mix(0, 0.62, t), ankle = onBall(0.11, 0, p, 0.007 * t);
  return { hips: v(0, HIP - 0.008 + ankle.y - ANKLE, 0.0 + ankle.z * 0.6), ...arms(relaxed), ...legs({ ankle, pitch: p, yaw: 0, toesFlat: true }) };
};
const bridge = (y0: number, y1: number, shoulder: Vector3, foot: number, arm: ArmSpec) => (t: number): Spec => {
  const hy = mix(y0, y1, t), dy = hy - shoulder.y, len = 0.482, dz = Math.sqrt(Math.max(0, len * len - dy * dy));
  const pitch = -Math.PI / 2 - Math.asin(Math.max(-1, Math.min(1, dy / len))) + 0.054;
  return { hips: v(0, hy, shoulder.z + dz), pitch, nod: mix(0.15, 0.75, t), ...arms(arm), ...legs({ ankle: v(0.15, ANKLE, foot), knee: v(0.12, 1, 0.3), yaw: 0.1 }) };
};

const SIDE = -Math.PI / 2, Q3 = -0.75;
const M: Record<string, Move> = {
  squat: { pose: squat(0.44, () => ({ at: (s) => s.clone().add(v(-0.06, -0.06, 0.5)), elbow: v(0.6, -0.8, 0), palm: DOWN, curl: 0.05 })), yaw: Q3, center: [0, 0.88, 0], h: 2.0, w: 1.3 },
  backSquat: {
    pose: squat(0.46, (hips, pitch) => ({ at: v(0.4, 0.545, -0.075).applyQuaternion(rx(pitch)).add(hips), elbow: v(0.35, -1, -0.45), palm: FWD, curl: 1 }), 0.6),
    props: [{ k: 'barbell' }], yaw: Q3, center: [0, 0.9, 0], h: 2.05, w: 1.7,
  },
  goblet: { pose: squat(0.44, (hips, pitch) => ({ at: v(0.06, 0.37, 0.24).applyQuaternion(rx(pitch * 0.9)).add(hips), elbow: v(0.45, -1, 0), palm: v(-1, 0.6, 0), curl: 0.55 }), 0.5), props: [{ k: 'goblet' }], yaw: Q3, center: [0, 0.88, 0], h: 2.0, w: 1.3 },
  lunge: {
    pose: (t) => {
      const back = onBall(-0.1, -0.62, mix(0.75, 1.05, t), 0.015);
      return { hips: v(0, mix(0.86, 0.53, t), -0.05), pitch: 0.06, ...arms(relaxed),
        legL: { ankle: v(0.1, ANKLE, 0.36), knee: v(0.05, 0, 1), yaw: 0.03 }, legR: { ankle: back, knee: v(-0.05, -0.3, 1), pitch: mix(0.75, 1.05, t), yaw: 0, toesFlat: true } };
    }, yaw: -1.1, center: [0, 0.86, 0], h: 1.95, w: 1.3,
  },
  deadlift: { pose: (t) => hinge(1.02, 0.3, (k) => hang(0.05, mix(0.17, 0.05, k)))(1 - t), props: [{ k: 'barbell' }], yaw: Q3, center: [0, 0.85, 0], h: 2.0, w: 1.7 },
  rdl: { pose: hinge(1.2, 0.09, hang(0.02, 0.06)), props: [{ k: 'dumbbells' }], yaw: -1.1, center: [0, 0.88, 0], h: 2.0, w: 1.3 },
  barbellRow: { pose: row(prone, 0.07), props: [{ k: 'barbell' }], yaw: Q3, center: [0, 0.75, 0.05], h: 1.75, w: 1.7 },
  oneArmRow: {
    pose: (t) => ({ hips: v(0, 0.86, -0.32), pitch: 1.22, twist: mix(-0.05, 0.12, t), nod: -0.45,
      L: { at: (s) => s.clone().add(mv([0.02, -0.6, 0.02], [0.04, -0.26, -0.27], t)), elbow: v(0.12, 1, -0.7), palm: IN, curl: 1 },
      R: { at: v(-0.16, 0.5, 0.2), elbow: v(-1, 0, 0), palm: DOWN, fingers: FWD, curl: 0 },
      legL: { ankle: v(0.17, ANKLE, -0.3), yaw: 0.15 }, legR: { ankle: v(-0.12, 0.53, -0.72), knee: v(0, -0.6, 1), pitch: 1.5, yaw: 0 } }),
    props: [{ k: 'dumbbells', only: 'L' }, { k: 'box', p: [-0.14, 0.4, -0.2], s: [0.3, 0.1, 1.2] }, { k: 'box', p: [-0.14, 0.17, -0.65], s: [0.07, 0.35, 0.07] }, { k: 'box', p: [-0.14, 0.17, 0.25], s: [0.07, 0.35, 0.07] }],
    yaw: -1.0, center: [0, 0.6, -0.1], h: 1.5, w: 1.6,
  },
  pushup: { pose: (t) => { const top = plank(0.545), b = plank(mix(0.2, 0.545, 1 - t)); return { ...b.body, ...arms({ at: v(0.27, 0.06, top.sh.z - 0.02), elbow: v(0.75, 0.35, -1), palm: DOWN, fingers: v(0.1, 0, 1) }) }; }, yaw: -1.15, center: [0, 0.3, 0.02], h: 1.15, w: 2.05 },
  pike: {
    pose: (t) => { const p = mix(2.15, 2.3, t), sh = mv([0, 0.56, 0.35], [0, 0.31, 0.45], t); const hips = sh.clone().sub(v(0, 0.481, 0.026).applyQuaternion(rx(p)));
      return { hips, pitch: p, nod: -0.1, ...arms({ at: v(0.24, 0.067, 0.52), elbow: v(1, 0.4, -0.3), palm: DOWN, fingers: v(0.1, 0, 1) }), ...legs({ ankle: onBall(0.12, -0.55, 0.55), pitch: 0.55, yaw: 0, toesFlat: true }) }; },
    yaw: -1.15, center: [0, 0.45, 0], h: 1.35, w: 1.6,
  },
  plank: { pose: () => { const b = plank(0.33); return { ...b.body, ...arms({ at: v(0.17, 0.074, b.sh.z + 0.25), elbow: v(0.1, -1, -0.4), palm: DOWN, fingers: FWD, curl: 0.1 }) }; }, hold: true, yaw: -1.15, center: [0, 0.25, 0.1], h: 1.1, w: 2.05 },
  sidePlank: {
    pose: () => ({ hips: v(0, 0.375, 0), roll: 1.36, turn: 0,
      R: { at: v(-0.5, 0.067, 0.27), elbow: v(0, -1, -0.5), palm: DOWN, fingers: FWD, curl: 0.05 },
      L: { at: (s) => s.clone().add(v(0.02, 0.52, 0)), elbow: v(1, 0, -1), palm: FWD, curl: 0 },
      legL: { ankle: v(0.85, 0.2, 0.05), knee: FWD, yaw: 0, pitch: 0 }, legR: { ankle: v(0.845, 0.085, -0.03), knee: FWD, yaw: 0, pitch: 0 } }),
    hold: true, yaw: 0.15, center: [0.1, 0.5, 0], h: 1.35, w: 2.1,
  },
  bench: { pose: (t) => ({ ...onBench, ...arms(press(0.38, 0.33, 0.77, 1.17, -0.36, -0.44, FWD, v(0.8, -1, 0.35))(1 - (1 - t))) }), props: [...FLAT_BENCH, { k: 'barbell' }], yaw: -0.95, center: [0, 0.6, -0.15], h: 1.45, w: 1.9 },
  dbBench: { pose: (t) => ({ ...onBench, ...arms(press(0.44, 0.22, 0.76, 1.17, -0.38, -0.46, FWD, v(0.8, -1, 0.35))(t)) }), props: [...FLAT_BENCH, { k: 'dumbbells' }], yaw: -0.95, center: [0, 0.6, -0.15], h: 1.45, w: 1.8 },
  fly: { pose: (t) => { const a = mix(0.12, 1.42, t); return { ...onBench, ...arms({ at: v(0.17 + Math.cos(a) * 0.56, 0.6 + Math.sin(a) * 0.57, -0.44), elbow: v(0.4, -1, 0.1), palm: v(-Math.sin(a), Math.cos(a), 0), curl: 1 }) }; }, props: [...FLAT_BENCH, { k: 'dumbbells' }], yaw: -0.6, center: [0, 0.6, -0.15], h: 1.45, w: 1.8 },
  ohp: { pose: standing((t) => ({ ...press(0.27, 0.27, 1.5, 2.04, 0.17, 0.01, FWD, v(0.35, -1, 0.35))(t), fingers: v(0, 1, -0.15) })), props: [{ k: 'barbell' }], yaw: -0.5, center: [0, 1.11, 0], h: 2.3, w: 1.75 },
  dbOhp: { pose: standing((t) => ({ ...press(0.36, 0.17, 1.56, 2.04, 0.06, 0.01, FWD, v(0.8, -1, 0.1))(t), fingers: UP })), props: [{ k: 'dumbbells' }], yaw: -0.4, center: [0, 1.11, 0], h: 2.3, w: 1.4 },
  lateral: { pose: standing((t) => { const a = mix(0.14, 1.52, t); return { at: (s) => s.clone().add(v(Math.sin(a) * 0.59, -Math.cos(a) * 0.59, 0.07)), elbow: v(0.1, 0.35, -1), palm: v(-Math.cos(a), -Math.sin(a), 0), curl: 1 }; }), props: [{ k: 'dumbbells' }], yaw: -0.3, center: [0, 0.92, 0], h: 2.05, w: 1.75 },
  facePull: { pose: standing((t) => ({ at: mv([0.07, 1.5, 0.62], [0.24, 1.6, 0.17], t), elbow: v(1, 0.1, -0.2), palm: mv([-0.3, -1, 0], [0.2, 0, 1], t), curl: 1 })), props: [{ k: 'cable', to: [0, 1.62, 1.25] }], yaw: -1.0, center: [0, 0.92, 0.25], h: 2.05, w: 1.6 },
  shrug: { pose: standing((t) => ({ ...hang(0.09, 0.03), at: (s) => s.clone().add(v(0.07, -0.6 + t * 0.055, 0.03)), shrug: t * 0.06 })), props: [{ k: 'dumbbells' }], yaw: -0.35, center: [0, 0.92, 0], h: 2.05, w: 1.3 },
  pullup: {
    pose: (t) => { const y = mix(1.02, 1.4, t); return { hips: v(0, y, mix(0, -0.1, t)), pitch: mix(0, -0.16, t), nod: -0.1, ...arms({ at: v(0.3, 2.1, 0.03), elbow: v(0.7, -1, 0.15), palm: FWD, curl: 1 }), ...legs({ ankle: v(0.08, y - 0.72, -0.42), knee: v(0.05, 0, 1), pitch: 1.0, yaw: 0 }) }; },
    props: [{ k: 'bar' }], yaw: -2.6, center: [0, 1.2, 0], h: 2.5, w: 1.5,
  },
  tableRow: {
    pose: (t) => { const sh = mv([0, 0.3, -0.52], [0, 0.6, -0.42], t), an = v(0, 0.09, 0.84); const a = Math.atan2(sh.y - an.y, an.z - sh.z), pitch = -Math.PI / 2 + a; const hips = v(0, 0.481, 0.026).applyQuaternion(rx(pitch)).negate().add(sh);
      return { hips, pitch, nod: 0.25, ...arms({ at: v(0.26, 0.86, -0.42), elbow: v(0.5, -1, 0.4), palm: FWD, curl: 1 }), ...legs({ ankle: v(0.1, 0.07, 0.84), knee: v(0, 1, 0.1), pitch: -1.1, yaw: 0.1 }) }; },
    props: [{ k: 'bar' }], yaw: -1.0, center: [0, 0.5, 0.1], h: 1.4, w: 1.9,
  },
  pulldown: { pose: (t) => ({ ...seated(0.46), pitch: mix(-0.06, -0.24, t), ...arms({ at: mv([0.36, 1.66, 0.14], [0.36, 1.12, 0.19], t), elbow: v(0.7, -1, -0.1), palm: FWD, curl: 1 }) }), props: [...seat(0.46), { k: 'bar' }, { k: 'cable', to: [0, 2.3, 0.14] }], yaw: -0.8, center: [0, 0.93, 0.1], h: 2.2, w: 1.5 },
  curl: { pose: curl(supine), props: [{ k: 'dumbbells' }], yaw: Q3, center: [0, 0.92, 0], h: 2.05, w: 1.3 },
  barbellCurl: { pose: curl(supine, 0.1), props: [{ k: 'barbell' }], yaw: Q3, center: [0, 0.92, 0], h: 2.05, w: 1.7 },
  hammer: { pose: curl(IN), props: [{ k: 'dumbbells' }], yaw: Q3, center: [0, 0.92, 0], h: 2.05, w: 1.3 },
  dips: { pose: (t) => { const y = mix(1.185, 0.93, 1 - t); return { hips: v(0, y, mix(0, -0.06, 1 - t)), pitch: mix(0.12, 0.34, 1 - t), nod: -0.15, ...arms({ at: v(0.27, 1.06, 0.02), elbow: v(0.35, 0.2, -1), palm: DOWN, fingers: v(0, -0.75, 0.65), curl: 0.9 }), ...legs({ ankle: v(0.07, y - 0.66, -0.48), knee: v(0, 0, 1), pitch: 1.1, yaw: 0 }) }; }, props: [{ k: 'box', p: [0.29, 0.965, 0], s: [0.045, 0.045, 0.8] }, { k: 'box', p: [-0.29, 0.965, 0], s: [0.045, 0.045, 0.8] }, { k: 'box', p: [0.29, 0.48, -0.36], s: [0.045, 0.95, 0.045] }, { k: 'box', p: [-0.29, 0.48, -0.36], s: [0.045, 0.95, 0.045] }], yaw: -0.95, center: [0, 1.0, 0], h: 2.35, w: 1.4 },
  chairDips: { pose: (t) => ({ hips: v(0, mix(0.25, 0.49, t), 0.08), pitch: -0.02, ...arms({ at: v(0.23, 0.5, -0.1), elbow: v(0.15, 0.2, -1), palm: DOWN, fingers: v(0, -0.5, 1), curl: 0.2 }), ...legs({ ankle: v(0.12, 0.08, 0.88), knee: v(0, 1, 0.2), pitch: -0.5, yaw: 0.1 }) }), props: [{ k: 'box', p: [0, 0.42, -0.24], s: [0.62, 0.07, 0.34] }, { k: 'box', p: [0, 0.2, -0.34], s: [0.5, 0.38, 0.05] }], yaw: -1.05, center: [0, 0.66, 0.25], h: 1.65, w: 1.95 },
  ohTriceps: { pose: standing((t) => { const a = mix(-2.2, 0.05, t); return { at: v(0.05, 1.7 + Math.cos(a) * 0.35, 0.0 + Math.sin(a) * 0.33), elbow: v(0.3, 1, 0.35), palm: (d) => OUT.clone().cross(d).multiplyScalar(-1).add(v(-0.8, 0, 0)), curl: 0.8 }; }), props: [{ k: 'goblet' }], yaw: -1.1, center: [0, 1.11, 0], h: 2.3, w: 1.4 },
  pushdown: { pose: standing((t) => { const a = mix(1.75, 0.18, t); return { at: (s) => s.clone().add(v(-0.06, -0.262 - Math.cos(a) * 0.34, 0.01 + Math.sin(a) * 0.34)), elbow: v(0.12, -0.2, -1), palm: prone, curl: 1 }; }, () => ({ pitch: 0.1, nod: -0.05 })), props: [{ k: 'bar' }, { k: 'cable', to: [0, 2.1, 0.42] }], yaw: -1.0, center: [0, 1.02, 0.1], h: 2.25, w: 1.3 },
  wristCurl: { pose: (t) => { const a = mix(-0.6, 0.75, t); return { ...seated(0.46), pitch: 0.42, nod: 0.1, ...arms({ at: v(0.17, 0.67, 0.5).add(v(0, Math.sin(a) * 0.09, Math.cos(a) * 0.09)), elbow: v(0.5, -0.4, -1), palm: v(0, Math.cos(a), -Math.sin(a)), fingers: v(0, Math.sin(a), Math.cos(a)), curl: 1 }) }; }, props: [...seat(0.46), { k: 'dumbbells' }], yaw: -0.95, center: [0, 0.68, 0.15], h: 1.7, w: 1.3 },
  superman: { pose: (t) => ({ hips: v(0, 0.155, 0), pitch: Math.PI / 2, bend: mix(-0.06, -0.42, t), nod: -0.45, ...arms({ at: (s) => s.clone().add(mv([0.03, -0.05, 0.52], [0.03, 0.12, 0.5], t)), elbow: v(1, 0, 0), palm: DOWN, curl: 0 }), ...legs({ ankle: mv([0.11, 0.1, -0.885], [0.11, 0.34, -0.862], t), knee: v(0, -1, 0), pitch: 2.6, yaw: 0 }) }), yaw: -1.15, center: [0, 0.25, 0.1], h: 1.1, w: 2.4 },
  backExt: { pose: (t) => { const p = mix(2.35, 0.95, t); return { hips: v(0, 0.95, 0.05), pitch: p, nod: -0.1, ...arms({ at: (s) => s.clone().add(v(-0.15, -0.02, 0.24).applyQuaternion(rx(p))), elbow: v(1, -0.2, 0), palm: v(0, 0, -1).applyQuaternion(rx(p)), fingers: v(-1, 0.5, 0).applyQuaternion(rx(p)), curl: 0 }), ...legs({ ankle: v(0.11, 0.3, -0.55), knee: v(0, 0, 1), pitch: 0.65, yaw: 0 }) }; }, props: [{ k: 'box', p: [0, 0.78, 0.14], s: [0.42, 0.24, 0.09], rx: -0.75 }, { k: 'box', p: [0, 0.35, 0.05], s: [0.06, 0.7, 0.06] }, { k: 'box', p: [0, 0.2, -0.52], s: [0.42, 0.04, 0.3], rx: 0.65 }, { k: 'box', p: [0, 0.05, -0.22], s: [0.06, 0.06, 0.75] }], yaw: -1.2, center: [0, 0.82, 0.05], h: 1.85, w: 1.6 },
  crunch: { pose: (t) => { const bend = mix(0.05, 0.55, t), nod = mix(0.1, 0.35, t), q = rx(-Math.PI / 2 + bend + nod * 0.6); // eller başın eğimini izler
    return { hips: v(0, 0.115, 0), pitch: -Math.PI / 2, bend, nod, ...arms({ at: (s) => s.clone().add(v(-0.07, 0.235, mix(0.0, 0.03, t)).applyQuaternion(q)), elbow: v(1, 0, mix(0.15, 0.3, t)).applyQuaternion(q), palm: v(-0.75, 0, 0.6).applyQuaternion(q), fingers: v(-0.6, 0.3, -0.75).applyQuaternion(q), curl: 0.12 }), ...legs({ ankle: v(0.13, ANKLE, 0.47), knee: v(0.05, 1, 0.2), yaw: 0.08 }) }; }, yaw: -1.15, center: [0, 0.32, -0.05], h: 1.15, w: 1.75 },
  legRaise: { pose: (t) => { const a = mix(0.07, 1.45, t); return { hips: v(0, 0.115, 0), pitch: -Math.PI / 2 - t * 0.02, nod: 0.24, ...arms({ at: v(0.3, 0.068, -0.02), elbow: v(1, 0.2, 0), palm: DOWN, fingers: FWD, curl: 0 }), ...legs({ ankle: v(0.07, 0.115 + Math.sin(a) * 0.87, Math.cos(a) * 0.87), knee: v(0, Math.cos(a), -Math.sin(a)), pitch: -a - 0.5, yaw: 0 }) }; }, yaw: -1.15, center: [0, 0.45, 0.12], h: 1.35, w: 2.15 },
  twist: { pose: (t) => { const a = mix(-0.75, 0.75, t); const at = v(Math.sin(a) * 0.36, 0.44, -0.06 + Math.cos(a) * 0.26); return { hips: v(0, 0.12, -0.1), pitch: -0.62, bend: 0.25, twist: a * 0.9, nod: 0.15, L: { at: at.clone().add(v(0.05, 0, 0)), elbow: v(1, -0.7, 0), palm: v(-1, 0, 0), curl: 0.6 }, R: { at: at.clone().add(v(-0.05, 0, 0)), elbow: v(-1, -0.7, 0), palm: v(1, 0, 0), curl: 0.6 }, ...legs({ ankle: v(0.1, 0.22, 0.6), knee: v(0.08, 1, 0.1), pitch: -0.3, yaw: 0.05 }) }; }, props: [{ k: 'goblet' }], yaw: -0.6, center: [0, 0.42, 0.15], h: 1.3, w: 1.5 },
  chop: { pose: (t) => { const a = mix(-0.7, 0.75, t); const at = mv([-0.38, 1.72, 0.3], [0.27, 0.98, 0.33], t); return { hips: v(mix(-0.03, 0.03, t), HIP - 0.05, -0.02), pitch: 0.08, yaw: a * 0.25, twist: a * 0.7, L: { at: at.clone().add(v(0.03, 0.03, 0)), elbow: v(1, -0.6, 0), palm: mv([-0.4, -1, 0], [-1, 0, -0.3], t), curl: 1 }, R: { at: at.clone().add(v(-0.03, -0.03, 0)), elbow: v(-1, -0.6, 0), palm: mv([0.4, -1, 0], [1, 0, -0.3], t), curl: 1 }, ...stand(0.24, 0.25) }; }, props: [{ k: 'cable', to: [-1.0, 2.05, 0.25] }], yaw: -0.25, center: [-0.15, 1.02, 0], h: 2.25, w: 1.7 },
  legPress: { pose: (t) => { const e = mix(0.46, 0.8, t), dir = v(0, 0.55, 0.835); const c = v(0, 0.42, 0).addScaledVector(dir, e); return { hips: v(0, 0.38, 0), pitch: -0.75, nod: 0.3, ...arms({ at: v(0.27, 0.33, 0.02), elbow: v(0.6, 0, -1), palm: IN, curl: 1 }), ...legs({ ankle: v(0.15, c.y, c.z), knee: v(0.3, 1, -0.6), pitch: -2.15, yaw: 0.1 }) }; }, props: (t) => { const e = mix(0.46, 0.8, t) + 0.1; return [{ k: 'box', p: [0, 0.2, -0.02], s: [0.42, 0.1, 0.42], rx: -0.15 }, { k: 'box', p: [0, 0.48, -0.44], s: [0.42, 0.85, 0.1], rx: -0.75 }, { k: 'box', p: [0, 0.42 + 0.55 * e, 0.835 * e], s: [0.62, 0.05, 0.42], rx: 0.988 }, { k: 'box', p: [0, 0.07, -0.05], s: [0.1, 0.14, 0.5] }]; }, yaw: -1.2, center: [0, 0.6, 0.15], h: 1.6, w: 2.05 },
  legExt: { pose: (t) => { const a = mix(-0.15, 1.42, t); return { ...seated(0.55), pitch: -0.2, ...arms({ at: v(0.24, 0.57, 0.02), elbow: v(0.4, 0, -1), palm: IN, curl: 1 }), ...legs({ ankle: v(0.12, 0.655 - Math.cos(a) * 0.44, 0.44 + Math.sin(a) * 0.44), knee: v(0, 1, 0.35), pitch: -a * 0.85, yaw: 0.05 }) }; }, props: (t) => { const a = mix(-0.15, 1.42, t); return [...seat(0.55, 0.06), { k: 'box', p: [0, 0.9, -0.27], s: [0.36, 0.7, 0.08], rx: -0.2 }, { k: 'box', p: [0, 0.655 - Math.cos(a) * 0.38 + Math.sin(a) * 0.09, 0.44 + Math.sin(a) * 0.38 + Math.cos(a) * 0.09], s: [0.4, 0.08, 0.08] }]; }, yaw: -1.1, center: [0, 0.72, 0.2], h: 1.7, w: 1.8 },
  legCurl: { pose: (t) => { const a = mix(0.05, 1.75, t); return { hips: v(0, 0.565, 0), pitch: Math.PI / 2, nod: -0.2, ...arms({ at: v(0.24, 0.36, 0.55), elbow: v(1, 0, 0.2), palm: IN, curl: 1 }), ...legs({ ankle: v(0.12, 0.555 + Math.sin(a) * 0.44, -0.44 - Math.cos(a) * 0.44), knee: v(0, -1, -0.05), pitch: 2.4 + a * 0.6, yaw: 0 }) }; }, props: (t) => { const a = mix(0.05, 1.75, t); return [{ k: 'box', p: [0, 0.4, 0.12], s: [0.4, 0.1, 1.15] }, { k: 'box', p: [0, 0.18, 0.5], s: [0.08, 0.35, 0.08] }, { k: 'box', p: [0, 0.18, -0.3], s: [0.08, 0.35, 0.08] }, { k: 'box', p: [0, 0.555 + Math.sin(a) * 0.36 + Math.cos(a) * 0.09, -0.44 - Math.cos(a) * 0.36 + Math.sin(a) * 0.09], s: [0.4, 0.08, 0.08] }]; }, yaw: -1.2, center: [0, 0.6, 0], h: 1.3, w: 2.2 },
  bridge: { pose: bridge(0.115, 0.37, v(0, 0.125, -0.48), 0.38, { at: v(0.32, 0.067, -0.02), elbow: v(1, 0.2, 0), palm: DOWN, fingers: FWD, curl: 0 }), yaw: -1.2, center: [0, 0.3, -0.05], h: 1.1, w: 1.75 },
  hipThrust: { pose: (t) => { const s = bridge(0.27, 0.52, v(0, 0.53, -0.48), 0.42, relaxed)(t); return { ...s, nod: 0.5, ...arms({ at: v(0.27, s.hips.y + 0.16, s.hips.z + 0.03), elbow: v(0.8, -0.3, -0.5), palm: DOWN, curl: 1 }) }; }, props: [{ k: 'barbell' }, { k: 'box', p: [0, 0.37, -0.63], s: [1.0, 0.1, 0.3] }, { k: 'box', p: [0, 0.16, -0.63], s: [0.7, 0.32, 0.07] }], yaw: -1.05, center: [0, 0.45, -0.05], h: 1.25, w: 2.05 },
  calf: { pose: calf, yaw: -2.1, center: [0, 0.95, 0], h: 2.1, w: 1.2 },
  dbCalf: { pose: (t) => ({ ...calf(t), ...arms(hang()) }), props: [{ k: 'dumbbells' }], yaw: -2.1, center: [0, 0.95, 0], h: 2.1, w: 1.2 },
};

/** Egzersiz adı → hareket. Listede olmayan egzersizde figür haritada kalır. */
export const MOVE_OF: Record<string, keyof typeof M> = {
  'Şınav': 'pushup', 'Dumbbell Bench Press': 'dbBench', 'Bench Press': 'bench', 'Dumbbell Fly': 'fly', 'Dips': 'dips',
  'Pike Şınav': 'pike', 'Dumbbell Overhead Press': 'dbOhp', 'Lateral Raise': 'lateral', 'Overhead Press': 'ohp', 'Face Pull': 'facePull',
  'Dumbbell Shrug': 'shrug', 'Barfiks': 'pullup', 'Ters Kürek (Masa altı)': 'tableRow', 'Tek Kol Dumbbell Row': 'oneArmRow',
  'Lat Pulldown': 'pulldown', 'Barbell Row': 'barbellRow', 'Superman': 'superman', 'Back Extension': 'backExt', 'Deadlift': 'deadlift',
  'Dumbbell Biceps Curl': 'curl', 'Hammer Curl': 'hammer', 'Barbell Curl': 'barbellCurl', 'Sandalye Dips': 'chairDips',
  'Dumbbell Triceps Extension': 'ohTriceps', 'Triceps Pushdown': 'pushdown', 'Bilek Curl': 'wristCurl', 'Plank': 'plank', 'Crunch': 'crunch',
  'Leg Raise': 'legRaise', 'Russian Twist': 'twist', 'Side Plank': 'sidePlank', 'Cable Woodchop': 'chop', 'Squat (Vücut ağırlığı)': 'squat',
  'Lunge': 'lunge', 'Goblet Squat': 'goblet', 'Romanian Deadlift': 'rdl', 'Squat': 'backSquat', 'Leg Press': 'legPress', 'Leg Curl': 'legCurl',
  'Leg Extension': 'legExt', 'Glute Köprü': 'bridge', 'Hip Thrust': 'hipThrust', 'Calf Raise': 'calf', 'Dumbbell Calf Raise': 'dbCalf',
};
export const moveFor = (name: string | null | undefined): Move | null => (name && Object.hasOwn(MOVE_OF, name) ? M[MOVE_OF[name]] : null);

/** Bekleme: nefes, hafif ağırlık aktarma ve baş hareketi */
export function idle(sec: number): Spec {
  const b = Math.sin(sec * 1.55), w = Math.sin(sec * 0.43), l = Math.sin(sec * 0.31 + 1);
  return {
    hips: v(w * 0.012, HIP - 0.012, 0), pitch: 0.01, roll: w * 0.012, bend: -0.012 - b * 0.014, side: -w * 0.02, nod: 0.02 + b * 0.012, turn: l * 0.09,
    ...arms({ ...relaxed, shrug: 0.004 + b * 0.004 }), ...stand(0.115, 0.17),
  };
}

const ease = (x: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, x)))) / 2;
/** Tekrarın evresi (0..1..0): kontrollü, uçlarda kısa bekleme */
export function phase(sec: number): number {
  const s = sec % REP_SEC;
  return s < 0.35 ? 0 : s < 1.75 ? ease((s - 0.35) / 1.4) : s < 2.05 ? 1 : 1 - ease((s - 2.05) / 1.55);
}
