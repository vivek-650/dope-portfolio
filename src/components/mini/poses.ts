import { Quaternion, Vector3, Matrix4 } from "three";
import { handRot, rot, STAND_Y, type Pose } from "./rig";

type V3 = [number, number, number];
const { sin, cos, PI, max, min, abs } = Math;
const TAU = PI * 2;
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => min(1, max(0, t));

const ANKLE = 0.095;
const FOOT_X = 0.112;
const NONE = new Quaternion();

/* ------------------------------------------------------------- standing --- */

function base(): Pose {
  return {
    hips: [0, STAND_Y - 0.006, 0],
    hipsRot: rot(),
    spine: rot(),
    chest: rot(),
    neck: rot(),
    head: rot(),
    handL: { at: [0.308, 0.590, 0.035], rot: NONE, pole: [0.5, 0, -1] },
    handR: { at: [-0.308, 0.590, 0.035], rot: NONE, pole: [-0.5, 0, -1] },
    loose: 1,
    footL: { at: [FOOT_X, ANKLE, 0], rot: rot(0, 0.12), pole: [0.12, 0, 1] },
    footR: { at: [-FOOT_X, ANKLE, 0], rot: rot(0, -0.12), pole: [-0.12, 0, 1] },
    curlL: [0.35, 0.45, 0.25],
    curlR: [0.35, 0.45, 0.25],
    phone: 0,
    phoneAt: [0, 0.78, 0.3],
    phoneRot: rot(),
  };
}

export function idle(t: number): Pose {
  const p = base();
  const breathe = sin(t * 1.9);
  const shift = sin(t * 0.55);
  p.hips = [shift * 0.013, STAND_Y - 0.008 + breathe * 0.0025, 0];
  p.hipsRot = rot(0, shift * 0.05, -shift * 0.03);
  p.spine = rot(-0.01 + breathe * 0.012, 0, shift * 0.035);
  p.chest = rot(breathe * 0.012, -shift * 0.03, 0);
  p.handL.at = [0.308 + breathe * 0.004, 0.590 + breathe * 0.003, 0.035 + shift * 0.01];
  p.handR.at = [-0.308 - breathe * 0.004, 0.590 + breathe * 0.003, 0.035 - shift * 0.01];
  return p;
}

/** phase counts strides, so feet stay planted whatever the speed. */
const STRIDE = 0.4;
/** Ground covered by one full cycle, in css px at scale 1. */
export const STRIDE_PX = 52;
export function walk(phase: number, energy = 1): Pose {
  const p = base();
  const a = phase * TAU;
  const foot = (o: number) => {
    const u = (((phase + o) % 1) + 1) % 1;
    const half = (STRIDE / 2) * energy;
    if (u < 0.56) {
      const k = u / 0.56;
      return { z: half * (1 - 2 * k), y: 0, pitch: k > 0.78 ? ease((k - 0.78) / 0.22) * 0.55 : k < 0.14 ? -0.28 * (1 - k / 0.14) : 0 };
    }
    const k = (u - 0.56) / 0.44;
    return { z: -half + 2 * half * ease(k), y: sin(k * PI) * 0.078 * energy, pitch: 0.55 * (1 - k) ** 1.5 - 0.28 * k ** 2 };
  };
  const l = foot(0);
  const r = foot(0.5);
  const heel = (pitch: number) => max(0, pitch) * 0.062;
  p.footL = { at: [0.082, ANKLE + l.y + heel(l.pitch), l.z], rot: rot(l.pitch, 0.06), pole: [0.05, 0, 1] };
  p.footR = { at: [-0.082, ANKLE + r.y + heel(r.pitch), r.z], rot: rot(r.pitch, -0.06), pole: [-0.05, 0, 1] };
  p.hips = [sin(a - 0.3) * 0.012, STAND_Y - 0.022 + cos(a * 2 - 0.6) * 0.012 * energy, 0];
  p.hipsRot = rot(0.03, cos(a) * -0.13, sin(a - 0.3) * -0.035);
  p.spine = rot(0.035, cos(a) * 0.10, sin(a) * 0.03);
  p.chest = rot(0.02, cos(a) * 0.14, 0);
  p.neck = rot(-0.03, cos(a) * -0.10, 0);
  p.head = rot(-0.02 + sin(a * 2) * 0.012, 0, sin(a) * -0.028);
  const swing = cos(a) * 0.13 * energy;
  p.handL.at = [0.285, 0.612 + abs(swing) * 0.22, 0.05 - swing];
  p.handR.at = [-0.285, 0.612 + abs(swing) * 0.22, 0.05 + swing];
  return p;
}

export function wave(t: number): Pose {
  const p = idle(t);
  const w = sin(t * 11);
  p.handR = { at: [-0.372 + w * 0.028, 1.085, 0.075], rot: handRot([-0.1 + w * 0.40, 1, 0.08], [0.1, 0, 1], -1), pole: [-0.45, -1, -0.15] };
  p.loose = 0;
  p.handL.rot = rot(0, 0, 0.25);
  p.curlR = [-0.05, -0.02, -0.1];
  p.spine = rot(0, 0, -0.05);
  p.head = rot(0, 0.05, 0.10 + w * 0.015);
  return p;
}

export function think(t: number): Pose {
  const p = idle(t);
  p.handR = { at: [-0.055, 1.045 + sin(t * 2.1) * 0.006, 0.300], rot: handRot([0.38, 0.92, 0.05], [0.2, 0.1, -1], -1), pole: [-0.55, -1, 0.1] };
  p.handL = { at: [0.06, 0.755, 0.235], rot: handRot([-1, 0.12, 0.05], [0, -0.1, -1], 1), pole: [0.8, -1, -0.1] };
  p.loose = 0;
  p.curlR = [0.15, 1.5, 0.1];
  p.curlL = [0.6, 0.7, 0.2];
  p.head = rot(-0.10, 0.20, -0.09);
  p.neck = rot(-0.03, 0.05, 0);
  return p;
}

export function point(t: number, dir: 1 | -1): Pose {
  const p = idle(t);
  const bob = sin(t * 5) * 0.012;
  const hand = { at: [dir * (0.47 + bob), 1.0, 0.10] as V3, rot: handRot([dir, 0.18, 0.12], [0, -0.3, 1], dir), pole: [dir * 0.2, -1, -0.3] as V3 };
  if (dir === 1) {
    p.handL = hand;
    p.curlL = [0, 1.5, 0.5];
    p.handR.rot = rot(0, 0, -0.25);
  } else {
    p.handR = hand;
    p.curlR = [0, 1.5, 0.5];
    p.handL.rot = rot(0, 0, 0.25);
  }
  p.loose = 0;
  p.head = rot(-0.03, dir * 0.32, -dir * 0.05);
  p.spine = rot(0, dir * 0.08, -dir * 0.04);
  return p;
}

export function shrug(t: number): Pose {
  const p = idle(t);
  const up = 0.02 + sin(t * 3) * 0.006;
  p.handL = { at: [0.37, 0.86 + up, 0.17], rot: handRot([0.75, 0.25, 0.55], [0, 1, 0.1], 1), pole: [0.4, -1, -0.5] };
  p.handR = { at: [-0.37, 0.86 + up, 0.17], rot: handRot([-0.75, 0.25, 0.55], [0, 1, 0.1], -1), pole: [-0.4, -1, -0.5] };
  p.loose = 0;
  p.curlL = p.curlR = [0.1, 0.15, 0];
  p.head = rot(-0.04, 0, 0.13);
  return p;
}

/** Hands push the glasses, then drop. u runs 0 to 1. */
export function fixGlasses(t: number, u: number): Pose {
  const p = idle(t);
  const k = ease(clamp(min(u / 0.3, (1 - u) / 0.3)));
  p.handR = { at: [-0.308 + 0.19 * k, 0.590 + 0.650 * k, 0.035 + 0.335 * k], rot: rot(0, 0, 0).slerp(handRot([0.45, 0.85, 0.05], [0.1, 0, -1], -1), k), pole: [-0.9, -0.6, -0.3] };
  p.loose = 1 - k;
  p.handL.rot = rot(0, 0, 0.25);
  p.curlR = [0.05, 1.4, 0.4];
  p.head = rot(0.06 * k + (u > 0.42 && u < 0.6 ? -0.05 : 0), 0, 0);
  return p;
}

/* --------------------------------------------------------------- jumping --- */

/** u runs 0 to 1 over the whole hop; the engine moves him through the air. */
export function jump(u: number): Pose {
  const p = base();
  const air = clamp((u - 0.16) / 0.68);
  const crouch = u < 0.16 ? ease(u / 0.16) : u > 0.84 ? ease((1 - u) / 0.16) : 0;
  const fly = sin(air * PI);
  p.hips = [0, STAND_Y - 0.115 * crouch - 0.01, -0.01];
  p.spine = rot(0.34 * crouch + 0.05 * fly, 0, 0);
  p.head = rot(-0.22 * crouch + 0.08 * fly, 0, 0);
  const lift = fly * 0.10;
  p.footL = { at: [0.115, ANKLE + lift * 1.25, 0.05 * fly], rot: rot(0.45 * fly, 0.15), pole: [0.25, 0, 1] };
  p.footR = { at: [-0.115, ANKLE + lift * 0.55, -0.09 * fly], rot: rot(0.75 * fly, -0.15), pole: [-0.25, 0, 1] };
  const arms = fly * 0.42;
  p.handL.at = [0.33 + fly * 0.05, 0.62 + arms, 0.04 - crouch * 0.18];
  p.handR.at = [-0.33 - fly * 0.05, 0.62 + arms, 0.04 - crouch * 0.18];
  p.handL.pole = [1, -0.4, -0.7];
  p.handR.pole = [-1, -0.4, -0.7];
  return p;
}

/** Held by the hood, limbs swinging. */
export function dangle(t: number, swing: number): Pose {
  const p = base();
  const k = sin(t * 9);
  p.hips = [-swing * 0.10, STAND_Y - 0.01, 0];
  p.hipsRot = rot(0.1, 0, swing * 0.35);
  p.footL = { at: [0.12 - swing * 0.22, ANKLE + 0.02 + k * 0.03, 0.05 + k * 0.06], rot: rot(0.7, 0.1), pole: [0.2, 0, 1] };
  p.footR = { at: [-0.12 - swing * 0.22, ANKLE + 0.02 - k * 0.03, 0.05 - k * 0.06], rot: rot(0.7, -0.1), pole: [-0.2, 0, 1] };
  p.handL.at = [0.40, 0.90 + k * 0.05, 0.10];
  p.handR.at = [-0.40, 0.90 - k * 0.05, 0.10];
  p.handL.pole = [0.4, -1, -0.4];
  p.handR.pole = [-0.4, -1, -0.4];
  p.curlL = p.curlR = [0.1, 0.1, 0];
  p.head = rot(0.08, 0, -swing * 0.3);
  return p;
}

/* --------------------------------------------------------------- sitting --- */

/** Palthi: both legs folded, knees out, on the floor. */
function palthi(p: Pose) {
  p.hips = [0, 0.158, -0.03];
  p.footL = { at: [-0.058, 0.074, 0.235], rot: rot(0.12, -1.42, 0.35), pole: [1, 0.10, 0.12] };
  p.footR = { at: [0.062, 0.070, 0.150], rot: rot(0.12, 1.42, -0.35), pole: [-1, 0.10, 0.12] };
}

// The phone, held landscape just under his chin and tipped back towards him.
const TILT = 0.2;
const pu = new Vector3(0, cos(TILT), sin(TILT)); // towards the phone's top edge
const pn = new Vector3(0, sin(TILT), -cos(TILT)); // out of the screen, towards his face
const PHONE_AT: V3 = [0, 0.845, 0.285];
const PHONE_ROT = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(-1, 0, 0), pu, pn));

/**
 * Four-finger claw: both index fingers arch over the top edge onto the glass,
 * both thumbs work the front, the other fingers carry the weight behind.
 */
function claw(side: 1 | -1) {
  const out = new Vector3(side, 0, 0);
  const fingers = pu.clone().multiplyScalar(0.72).addScaledVector(out, -0.69);
  const at = new Vector3(...PHONE_AT).addScaledVector(out, 0.150).addScaledVector(pu, -0.029).addScaledVector(pn, -0.040);
  return {
    at: at.toArray() as V3,
    rot: handRot(fingers.toArray() as V3, pn.toArray() as V3, side),
    pole: [side * 0.95, -0.75, -0.25] as V3,
  };
}

const beat = (t: number, f: number, o: number, sharp = 6) => max(0, sin(t * f + o)) ** sharp;

/**
 * Playing. `heat` is how intense the fight is (0 looting, 1 last circle).
 * He leans into turns the way everyone swears they do not.
 */
export function bgmi(t: number, heat: number): Pose {
  const p = base();
  palthi(p);
  const lean = sin(t * 0.9) * 0.05 + sin(t * 2.3) * 0.085 * heat;
  const breathe = sin(t * 1.7) * 0.01;
  p.hipsRot = rot(-0.10, 0, 0);
  p.spine = rot(0.12 + 0.07 * heat + breathe, lean * 0.4, -lean * 0.7);
  p.chest = rot(0.08 + 0.04 * heat, lean * 0.3, -lean * 0.5);
  p.neck = rot(0.07, 0, lean * 0.2);
  p.head = rot(0.09 + 0.03 * heat, sin(t * 1.4) * 0.02, lean * 0.5);
  const tap = 0.4 + heat * 0.6;
  p.phone = 1;
  p.phoneAt = [PHONE_AT[0] + lean * 0.10, PHONE_AT[1] + sin(t * 3.1) * 0.003 * heat, PHONE_AT[2]];
  p.phoneRot = rot(0, 0, lean * 0.9).multiply(PHONE_ROT);
  const l = claw(1);
  const r = claw(-1);
  const shift = lean * 0.10;
  l.at = [l.at[0] + shift, l.at[1] - lean * 0.12, l.at[2]];
  r.at = [r.at[0] + shift, r.at[1] + lean * 0.12, r.at[2]];
  p.handL = l;
  p.handR = r;
  p.loose = 0;
  p.curlL = [1.0 + beat(t, 7.3, 0, 4) * 0.22 * tap, 0.14, 1.42 + sin(t * 4.1) * 0.20 * tap];
  p.curlR = [1.0 + beat(t, 9.1, 1.7, 3) * 0.24 * tap, 0.14, 1.42 + sin(t * 5.3 + 1) * 0.24 * tap];
  return p;
}

/** Still folded up, phone in one hand, the other in the air. u runs 0 to 1. */
export function chickenDinner(t: number, u: number): Pose {
  const p = bgmi(t, 0);
  const pump = abs(sin(t * 7));
  const k = ease(clamp(u * 6)) * ease(clamp((1 - u) * 5));
  p.spine = rot(0.12 - 0.18 * k, 0, 0.05 * k * sin(t * 3.5));
  p.chest = rot(0.08 - 0.10 * k, 0, 0);
  p.head = rot(0.09 - 0.20 * k, 0, 0.06 * k * sin(t * 3.5));
  p.hips = [0, 0.158 + pump * 0.018 * k, -0.03];
  const r = p.handR;
  const up: V3 = [-0.31, 1.14 + pump * 0.07, 0.10];
  p.handR = {
    at: [r.at[0] + (up[0] - r.at[0]) * k, r.at[1] + (up[1] - r.at[1]) * k, r.at[2] + (up[2] - r.at[2]) * k],
    rot: r.rot.clone().slerp(handRot([0, 1, 0.1], [0.5, 0, 1], -1), k),
    pole: [-1, -0.5, -0.2],
  };
  p.curlR = [1.0 + 0.5 * k, 0.14 + 1.4 * k, 1.42 - 0.4 * k];
  return p;
}

/** Knocked. Phone sinks, head drops, one palm out: how did that not hit? */
export function knocked(t: number, u: number): Pose {
  const p = bgmi(t, 0);
  const k = ease(clamp(u * 7)) * ease(clamp((1 - u) * 5));
  p.spine = rot(0.12 - 0.04 * k, 0, 0);
  p.head = rot(0.09 - 0.24 * k, sin(t * 6) * 0.10 * k, 0.12 * k);
  const l = p.handL;
  const out: V3 = [0.40, 0.90, 0.20];
  p.handL = {
    at: [l.at[0] + (out[0] - l.at[0]) * k, l.at[1] + (out[1] - l.at[1]) * k, l.at[2] + (out[2] - l.at[2]) * k],
    rot: l.rot.clone().slerp(handRot([0.75, 0.3, 0.5], [0, 1, 0.1], 1), k),
    pole: [0.7, -0.9, -0.3],
  };
  p.curlL = [1.0 - 0.9 * k, 0.14 + 0.06 * k, 1.42 * (1 - k)];
  return p;
}
