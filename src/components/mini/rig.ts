import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { Figure } from "./figure";
import measure from "./measure.json";

/*
 * Every bone rests with no rotation, so "figure space" (feet at 0, facing +Z,
 * his left is +X) is the only frame to think in. A pose says where the hands
 * and feet should be; two-bone IK works out the elbows and knees.
 */

type V3 = [number, number, number];
type Limb = { at: V3; rot: Quaternion; pole: V3 };

export type Pose = {
  hips: V3;
  hipsRot: Quaternion;
  spine: Quaternion;
  chest: Quaternion;
  neck: Quaternion;
  head: Quaternion;
  /** Hands live in chest space, so they travel with the body. */
  handL: Limb;
  handR: Limb;
  /** 1 lets the wrist follow the forearm, 0 uses `rot`. */
  loose: number;
  footL: Limb;
  footR: Limb;
  /** Finger curl in radians: index, rest, thumb. */
  curlL: V3;
  curlR: V3;
  phone: number;
  phoneAt: V3;
  phoneRot: Quaternion;
};

const e = new Euler();
export const rot = (x = 0, y = 0, z = 0) => new Quaternion().setFromEuler(e.set(x, y, z, "YXZ"));

/** Orientation from two directions in hand space: where fingers point, where the palm faces. */
export function handRot(fingers: V3, palm: V3, side: 1 | -1) {
  const y = new Vector3(...fingers).normalize().negate();
  const p = new Vector3(...palm);
  const x = p.multiplyScalar(-side);
  x.addScaledVector(y, -x.dot(y)).normalize();
  const z = new Vector3().crossVectors(x, y);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}

const ARM = (38 * Math.PI) / 180;
/** Turns the A-pose hand back to hanging straight down. */
const REST_INV = { L: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -ARM), R: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), ARM) };

const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mixLimb = (a: Limb, b: Limb, t: number): Limb => ({ at: mix(a.at, b.at, t), rot: a.rot.clone().slerp(b.rot, t), pole: mix(a.pole, b.pole, t) });

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const q = (k: "hipsRot" | "spine" | "chest" | "neck" | "head" | "phoneRot") => a[k].clone().slerp(b[k], t);
  return {
    hips: mix(a.hips, b.hips, t),
    hipsRot: q("hipsRot"),
    spine: q("spine"),
    chest: q("chest"),
    neck: q("neck"),
    head: q("head"),
    handL: mixLimb(a.handL, b.handL, t),
    handR: mixLimb(a.handR, b.handR, t),
    loose: a.loose + (b.loose - a.loose) * t,
    footL: mixLimb(a.footL, b.footL, t),
    footR: mixLimb(a.footR, b.footR, t),
    curlL: mix(a.curlL, b.curlL, t),
    curlR: mix(a.curlR, b.curlR, t),
    phone: a.phone + (b.phone - a.phone) * t,
    phoneAt: mix(a.phoneAt, b.phoneAt, t),
    phoneRot: q("phoneRot"),
  };
}

/** Joints of the rest pose, as built by tools/mini-vivek. */
export const J = measure.bones as unknown as Record<string, V3>;
const HIPS_Y = J.hips[1];
const CHEST = J.chest;
const FINGERS = ["index", "middle", "ring", "pinky"] as const;

const X = new Vector3();
const Y = new Vector3();
const Z = new Vector3();
const M = new Matrix4();

/** Rotation that carries the frame (dir, pole) onto (dir2, pole2). */
function frame(dir: Vector3, pole: Vector3, out: Quaternion) {
  Y.copy(dir).normalize();
  Z.copy(pole).addScaledVector(Y, -pole.dot(Y));
  if (Z.lengthSq() < 1e-8) Z.set(0, 0, 1).addScaledVector(Y, -Y.z);
  Z.normalize();
  X.crossVectors(Y, Z);
  return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}

export function makeRig(fig: Figure) {
  const { bones } = fig;
  const at = (n: string) => bones[n].position.clone();

  const limbs = (["L", "R"] as const).map((n) => {
    const s = n === "L" ? 1 : -1;
    const make = (a: string, b: string, c: string, pole: V3) => {
      const d1 = at(b);
      const d2 = at(c);
      const p = new Vector3(...pole);
      return {
        a: bones[a], b: bones[b], c: bones[c],
        l1: d1.length(), l2: d2.length(),
        inv1: frame(d1, p, new Quaternion()).invert(),
        inv2: frame(d2, p, new Quaternion()).invert(),
      };
    };
    return {
      n, s,
      arm: make(`upperArm${n}`, `lowerArm${n}`, `hand${n}`, [0, 0, -1]),
      leg: make(`upperLeg${n}`, `lowerLeg${n}`, `foot${n}`, [0, 0, 1]),
      fingers: FINGERS.map((f) => [1, 2, 3].map((j) => bones[`${f}${j}${n}`])),
      thumb: [1, 2, 3].map((j) => bones[`thumb${j}${n}`]),
      along: new Vector3(-s * Math.sin(ARM), Math.cos(ARM), 0),
    };
  });

  const chestQ = new Quaternion();
  const chestP = new Vector3();
  const hipsQ = new Quaternion();
  const hipsP = new Vector3();
  const spineQ = new Quaternion();
  const joint = new Vector3();
  const goal = new Vector3();
  const pole = new Vector3();
  const dir = new Vector3();
  const mid = new Vector3();
  const q1 = new Quaternion();
  const q2 = new Quaternion();
  const q3 = new Quaternion();
  const zAxis = new Vector3(0, 0, 1);
  const restChest = new Vector3(...CHEST);

  type Chain = (typeof limbs)[number]["arm"];

  /** Points a limb at `goal`; all quaternions in and out are figure space. */
  function solve(c: Chain, parentQ: Quaternion, parentP: Vector3, end: Quaternion | null) {
    joint.copy(c.a.position).applyQuaternion(parentQ).add(parentP);
    dir.copy(goal).sub(joint);
    const reach = Math.min(dir.length(), (c.l1 + c.l2) * 0.999);
    dir.normalize();
    const cos = Math.min(1, Math.max(-1, (c.l1 * c.l1 + reach * reach - c.l2 * c.l2) / (2 * c.l1 * reach)));
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    mid.copy(dir).multiplyScalar(cos * c.l1).addScaledVector(pole, Math.sqrt(1 - cos * cos) * c.l1);

    frame(mid, pole, q1).multiply(c.inv1);
    const low = dir.multiplyScalar(reach).sub(mid);
    frame(low, pole, q2).multiply(c.inv2);

    c.a.quaternion.copy(parentQ).invert().multiply(q1);
    c.b.quaternion.copy(q1).invert().multiply(q2);
    if (end) c.c.quaternion.copy(q2).invert().multiply(end);
  }

  return function apply(p: Pose) {
    hipsP.set(...p.hips);
    hipsQ.copy(p.hipsRot);
    bones.hips.position.copy(hipsP);
    bones.hips.quaternion.copy(hipsQ);
    bones.spine.quaternion.copy(p.spine);
    bones.chest.quaternion.copy(p.chest);
    bones.neck.quaternion.copy(p.neck);
    bones.head.quaternion.copy(p.head);

    spineQ.copy(hipsQ).multiply(p.spine);
    chestP.copy(bones.spine.position).applyQuaternion(hipsQ).add(hipsP);
    chestP.add(joint.copy(bones.chest.position).applyQuaternion(spineQ));
    chestQ.copy(spineQ).multiply(p.chest);

    const toFigure = (v: V3, out: Vector3) => out.set(...v).sub(restChest).applyQuaternion(chestQ).add(chestP);

    for (const l of limbs) {
      const hand = l.n === "L" ? p.handL : p.handR;
      toFigure(hand.at, goal);
      pole.set(...hand.pole).applyQuaternion(chestQ);
      solve(l.arm, chestQ, chestP, null);
      q3.copy(chestQ).multiply(hand.rot).multiply(REST_INV[l.n]);
      l.arm.c.quaternion.copy(q2).invert().multiply(q3).slerp(IDENTITY, p.loose);

      const curl = l.n === "L" ? p.curlL : p.curlR;
      l.fingers.forEach((f, i) => {
        // The index bends mostly at the far joints, so it can hook over an edge.
        const c = i === 0 ? curl[0] : curl[1] * (0.92 + i * 0.05);
        const [a, b, d] = i === 0 ? [0.42, 1.0, 0.62] : [0.86, 1.06, 0.7];
        f[0].quaternion.setFromAxisAngle(zAxis, -l.s * c * a);
        f[1].quaternion.setFromAxisAngle(zAxis, -l.s * c * b);
        f[2].quaternion.setFromAxisAngle(zAxis, -l.s * c * d);
      });
      // The thumb swings across the palm instead of folding into it.
      l.thumb[0].quaternion.setFromAxisAngle(l.along, -l.s * curl[2] * 0.55);
      l.thumb[1].quaternion.setFromAxisAngle(l.along, -l.s * curl[2] * 0.45);
      l.thumb[2].quaternion.setFromAxisAngle(l.along, -l.s * curl[2] * 0.6);

      const foot = l.n === "L" ? p.footL : p.footR;
      goal.set(...foot.at);
      pole.set(...foot.pole);
      solve(l.leg, hipsQ, hipsP, foot.rot);
    }

    const ph = fig.phone.group;
    ph.visible = p.phone > 0.02;
    if (ph.visible) {
      toFigure(p.phoneAt, ph.position);
      ph.quaternion.copy(chestQ).multiply(p.phoneRot);
      ph.scale.setScalar(p.phone);
    }
  };
}

const IDENTITY = new Quaternion();

export const STAND_Y = HIPS_Y;
