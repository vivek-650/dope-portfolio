import { Quaternion, Vector3, Matrix4 } from "three";
import { handRot, J, rot, STAND_Y, type Pose } from "./rig";

type V3 = [number, number, number];
const { sin, cos, PI, max, min, abs } = Math;
const TAU = PI * 2;
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => min(1, max(0, t));

const ANKLE = J.footL[1];
const FOOT_X = 0.125;
const NONE = new Quaternion();
const PHONE_AT: V3 = [0, 1.395, 0.375];

/** A hand, measured from its own shoulder: how far out, down and forward. */
const reach = (side: 1 | -1, out: number, down: number, fwd: number): V3 => [side * (J.upperArmL[0] + out), J.upperArmL[1] - down, J.upperArmL[2] + fwd];

/* ------------------------------------------------------------- standing --- */

function base(): Pose {
  return {
    hips: [0, STAND_Y - 0.012, 0],
    hipsRot: rot(),
    spine: rot(),
    chest: rot(),
    neck: rot(),
    head: rot(),
    handL: { at: reach(1, 0.085, 0.545, 0.045), rot: NONE, pole: [0.35, 0, -1] },
    handR: { at: reach(-1, 0.085, 0.545, 0.045), rot: NONE, pole: [-0.35, 0, -1] },
    loose: 1,
    footL: { at: [FOOT_X, ANKLE, 0], rot: rot(0, 0.14), pole: [0.14, 0, 1] },
    footR: { at: [-FOOT_X, ANKLE, 0], rot: rot(0, -0.14), pole: [-0.14, 0, 1] },
    curlL: [0.22, 0.34, 0.2],
    curlR: [0.22, 0.34, 0.2],
    phone: 0,
    phoneAt: PHONE_AT,
    phoneRot: rot(),
  };
}

export function idle(t: number): Pose {
  const p = base();
  const breathe = sin(t * 1.7);
  const shift = sin(t * 0.5);
  p.hips = [shift * 0.026, STAND_Y - 0.014 + breathe * 0.002, 0];
  p.hipsRot = rot(0, shift * 0.05, -shift * 0.035);
  p.spine = rot(-0.02 + breathe * 0.006, 0, shift * 0.04);
  p.chest = rot(breathe * 0.008, -shift * 0.03, 0);
  p.neck = rot(0.02, 0, -shift * 0.01);
  p.handL.at = reach(1, 0.085 + breathe * 0.004, 0.543, 0.045 + shift * 0.012);
  p.handR.at = reach(-1, 0.085 + breathe * 0.004, 0.543, 0.045 - shift * 0.012);
  return p;
}

/** phase counts strides, so feet stay planted whatever the speed. */
const STRIDE = 0.66;
/** Ground covered by one full cycle, in figure units. */
export const CYCLE = STRIDE / 0.56;
export function walk(phase: number, energy = 1): Pose {
  const p = base();
  const a = phase * TAU;
  const foot = (o: number) => {
    const u = (((phase + o) % 1) + 1) % 1;
    const half = (STRIDE / 2) * energy;
    if (u < 0.56) {
      const k = u / 0.56;
      return { z: half * (1 - 2 * k), y: 0, pitch: k > 0.74 ? ease((k - 0.74) / 0.26) * 0.5 : k < 0.16 ? -0.24 * (1 - k / 0.16) : 0 };
    }
    const k = (u - 0.56) / 0.44;
    return { z: -half + 2 * half * ease(k), y: sin(k * PI) * 0.085 * energy, pitch: 0.5 * (1 - k) ** 1.3 - 0.24 * k ** 2 };
  };
  const l = foot(0);
  const r = foot(0.5);
  const heel = (pitch: number) => max(0, pitch) * 0.15;
  p.footL = { at: [0.075, ANKLE + l.y + heel(l.pitch), l.z], rot: rot(l.pitch, 0.07), pole: [0.05, 0, 1] };
  p.footR = { at: [-0.075, ANKLE + r.y + heel(r.pitch), r.z], rot: rot(r.pitch, -0.07), pole: [-0.05, 0, 1] };
  p.hips = [sin(a - 0.3) * 0.018, STAND_Y - 0.045 + cos(a * 2 - 0.6) * 0.016 * energy, 0];
  p.hipsRot = rot(0.03, cos(a) * -0.12, sin(a - 0.3) * -0.035);
  p.spine = rot(0.03, cos(a) * 0.09, sin(a) * 0.025);
  p.chest = rot(0.015, cos(a) * 0.12, 0);
  p.neck = rot(-0.02, cos(a) * -0.09, 0);
  p.head = rot(-0.02 + sin(a * 2) * 0.008, 0, sin(a) * -0.015);
  const swing = cos(a) * 0.19 * energy;
  p.handL.at = reach(1, 0.055, 0.535 - abs(swing) * 0.16, 0.06 - swing);
  p.handR.at = reach(-1, 0.055, 0.535 - abs(swing) * 0.16, 0.06 + swing);
  return p;
}

export function wave(t: number): Pose {
  const p = idle(t);
  const w = sin(t * 9);
  p.handR = { at: reach(-1, 0.225 - w * 0.03, -0.235, 0.12), rot: handRot([-0.12 + w * 0.34, 1, 0.08], [0.1, 0, 1], -1), pole: [-0.6, -1, -0.15] };
  p.loose = 0;
  p.handL.rot = rot(0, 0, 0.16);
  p.curlR = [0.02, 0.06, -0.1];
  p.spine = rot(0, 0, -0.04);
  p.head = rot(0, 0.05, 0.07 + w * 0.01);
  return p;
}

export function think(t: number): Pose {
  const p = idle(t);
  p.handR = { at: [-0.085, 1.555 + sin(t * 1.8) * 0.004, 0.235], rot: handRot([0.42, 0.9, -0.12], [0.1, 0.2, -1], -1), pole: [-0.4, -1, 0.15] };
  p.handL = { at: [-0.06, 1.265, 0.215], rot: handRot([-1, 0.1, 0.02], [0, -0.2, -1], 1), pole: [0.8, -1, -0.1] };
  p.loose = 0;
  p.curlR = [0.35, 1.25, 0.1];
  p.curlL = [0.5, 0.6, 0.2];
  p.head = rot(0.02, 0.16, -0.07);
  p.neck = rot(0.02, 0.05, 0);
  return p;
}

export function shrug(t: number): Pose {
  const p = idle(t);
  const up = 0.02 + sin(t * 3) * 0.008;
  p.handL = { at: reach(1, 0.215, 0.27 - up, 0.24), rot: handRot([0.75, 0.1, 0.6], [-0.1, 1, 0.15], 1), pole: [0.15, -1, -0.6] };
  p.handR = { at: reach(-1, 0.215, 0.27 - up, 0.24), rot: handRot([-0.75, 0.1, 0.6], [0.1, 1, 0.15], -1), pole: [-0.15, -1, -0.6] };
  p.loose = 0;
  p.curlL = p.curlR = [0.12, 0.2, 0];
  p.head = rot(-0.03, 0, 0.11);
  return p;
}

/** Pushes the glasses back up. u runs 0 to 1. */
export function fixGlasses(t: number, u: number): Pose {
  const p = idle(t);
  const k = ease(clamp(min(u / 0.3, (1 - u) / 0.3)));
  const down = reach(-1, 0.085, 0.543, 0.045);
  const up: V3 = [-0.175, 1.655, 0.225];
  p.handR = { at: [down[0] + (up[0] - down[0]) * k, down[1] + (up[1] - down[1]) * k, down[2] + (up[2] - down[2]) * k + sin(k * PI) * 0.12], rot: rot().slerp(handRot([0.42, 0.9, 0.0], [0.25, 0, -1], -1), k), pole: [-0.7, -0.8, -0.2] };
  p.loose = 1 - k;
  p.handL.rot = rot(0, 0, 0.16);
  p.curlR = [0.22 - 0.1 * k, 0.34 + 0.9 * k, 0.2 + 0.2 * k];
  p.head = rot(0.05 * k + (u > 0.42 && u < 0.6 ? -0.03 : 0), 0, 0);
  return p;
}

/* --------------------------------------------------------------- jumping --- */

/** u runs 0 to 1 over the whole hop; the engine moves him through the air. */
export function jump(u: number): Pose {
  const p = base();
  const air = clamp((u - 0.16) / 0.68);
  const crouch = u < 0.16 ? ease(u / 0.16) : u > 0.84 ? ease((1 - u) / 0.16) : 0;
  const fly = sin(air * PI);
  p.hips = [0, STAND_Y - 0.21 * crouch - 0.02, -0.05 * crouch];
  p.spine = rot(0.38 * crouch + 0.04 * fly, 0, 0);
  p.head = rot(-0.25 * crouch + 0.06 * fly, 0, 0);
  const lift = fly * 0.2;
  p.footL = { at: [0.12, ANKLE + lift * 1.25, 0.08 * fly], rot: rot(0.4 * fly, 0.12), pole: [0.2, 0, 1] };
  p.footR = { at: [-0.12, ANKLE + lift * 0.5, -0.16 * fly], rot: rot(0.75 * fly, -0.12), pole: [-0.2, 0, 1] };
  const arms = fly * 0.42;
  p.handL.at = reach(1, 0.12 + fly * 0.13, 0.52 - arms, 0.04 - crouch * 0.26 + fly * 0.08);
  p.handR.at = reach(-1, 0.12 + fly * 0.13, 0.52 - arms, 0.04 - crouch * 0.26 + fly * 0.08);
  p.handL.pole = [0.8, -0.5, -0.8];
  p.handR.pole = [-0.8, -0.5, -0.8];
  return p;
}

/** Held by the collar, limbs swinging. */
export function dangle(t: number, swing: number): Pose {
  const p = base();
  const k = sin(t * 7);
  p.hips = [-swing * 0.16, STAND_Y - 0.01, 0];
  p.hipsRot = rot(0.08, 0, swing * 0.32);
  p.footL = { at: [0.13 - swing * 0.34, ANKLE + 0.05 + k * 0.05, 0.06 + k * 0.13], rot: rot(0.6, 0.1), pole: [0.15, 0, 1] };
  p.footR = { at: [-0.13 - swing * 0.34, ANKLE + 0.05 - k * 0.05, 0.06 - k * 0.13], rot: rot(0.6, -0.1), pole: [-0.15, 0, 1] };
  p.handL.at = reach(1, 0.33, 0.12 - k * 0.07, 0.16);
  p.handR.at = reach(-1, 0.33, 0.12 + k * 0.07, 0.16);
  p.handL.pole = [0.4, -1, -0.4];
  p.handR.pole = [-0.4, -1, -0.4];
  p.curlL = p.curlR = [0.1, 0.15, 0];
  p.head = rot(0.06, 0, -swing * 0.25);
  return p;
}

/* --------------------------------------------------------------- sitting --- */

const SEAT = 0.165;

/** Palthi: both legs folded, knees out, on the floor. */
function palthi(p: Pose) {
  p.hips = [0, SEAT, -0.04];
  p.footL = { at: [-0.085, 0.085, 0.335], rot: rot(0.25, -1.35, 0.5), pole: [1, 0.16, 0.35] };
  p.footR = { at: [0.095, 0.080, 0.215], rot: rot(0.25, 1.35, -0.5), pole: [-1, 0.16, 0.35] };
}

// The phone, held landscape in front of his chest and tipped back towards him.
const TILT = 0.42;
const pu = new Vector3(0, cos(TILT), sin(TILT)); // towards the phone's top edge
const pn = new Vector3(0, sin(TILT), -cos(TILT)); // out of the screen, towards his face
const PHONE_ROT = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(-1, 0, 0), pu, pn));

/**
 * Four-finger claw: both index fingers arch over the top edge onto the glass,
 * both thumbs work the front, the other fingers carry the weight behind.
 */
function claw(side: 1 | -1) {
  const out = new Vector3(side, 0, 0);
  const fingers = pu.clone().multiplyScalar(0.70).addScaledVector(out, -0.71);
  const at = new Vector3(...PHONE_AT).addScaledVector(out, 0.168).addScaledVector(pu, -0.098).addScaledVector(pn, -0.026);
  return {
    at: at.toArray() as V3,
    rot: handRot(fingers.toArray() as V3, pn.toArray() as V3, side),
    pole: [side * 0.8, -1, -0.15] as V3,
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
  const lean = sin(t * 0.9) * 0.04 + sin(t * 2.3) * 0.07 * heat;
  const breathe = sin(t * 1.7) * 0.008;
  p.hipsRot = rot(-0.14, 0, 0);
  p.spine = rot(0.22 + 0.06 * heat + breathe, lean * 0.4, -lean * 0.7);
  p.chest = rot(0.12 + 0.04 * heat, lean * 0.3, -lean * 0.5);
  p.neck = rot(0.12, 0, lean * 0.2);
  p.head = rot(0.13 + 0.03 * heat, sin(t * 1.4) * 0.02, lean * 0.5);
  const tap = 0.4 + heat * 0.6;
  p.phone = 1;
  p.phoneAt = [PHONE_AT[0] + lean * 0.12, PHONE_AT[1] + sin(t * 3.1) * 0.003 * heat, PHONE_AT[2]];
  p.phoneRot = rot(0, 0, lean * 0.9).multiply(PHONE_ROT);
  const l = claw(1);
  const r = claw(-1);
  const shift = lean * 0.12;
  l.at = [l.at[0] + shift, l.at[1] - lean * 0.15, l.at[2]];
  r.at = [r.at[0] + shift, r.at[1] + lean * 0.15, r.at[2]];
  p.handL = l;
  p.handR = r;
  p.loose = 0;
  p.curlL = [0.86 + beat(t, 7.3, 0, 4) * 0.2 * tap, 0.5, 0.95 + sin(t * 4.1) * 0.14 * tap];
  p.curlR = [0.86 + beat(t, 9.1, 1.7, 3) * 0.22 * tap, 0.5, 0.95 + sin(t * 5.3 + 1) * 0.16 * tap];
  return p;
}

/** Still folded up, phone in one hand, the other in the air. u runs 0 to 1. */
export function chickenDinner(t: number, u: number): Pose {
  const p = bgmi(t, 0);
  const pump = abs(sin(t * 6));
  const k = ease(clamp(u * 6)) * ease(clamp((1 - u) * 5));
  p.spine = rot(0.22 - 0.26 * k, 0, 0.04 * k * sin(t * 3));
  p.chest = rot(0.12 - 0.12 * k, 0, 0);
  p.neck = rot(0.12 - 0.1 * k, 0, 0);
  p.head = rot(0.13 - 0.2 * k, 0, 0.05 * k * sin(t * 3));
  p.hips = [0, SEAT + pump * 0.012 * k, -0.04];
  const r = p.handR;
  const up = reach(-1, 0.13, -0.40 - pump * 0.07, 0.10);
  p.handR = {
    at: [r.at[0] + (up[0] - r.at[0]) * k, r.at[1] + (up[1] - r.at[1]) * k, r.at[2] + (up[2] - r.at[2]) * k],
    rot: r.rot.clone().slerp(handRot([0, 1, 0.1], [0.5, 0, 1], -1), k),
    pole: [-1, -0.5, -0.2],
  };
  p.curlR = [0.86 + 0.5 * k, 0.5 + 0.9 * k, 0.95 - 0.1 * k];
  return p;
}

/** Knocked. Phone sinks, head drops, one palm out: how did that not hit? */
export function knocked(t: number, u: number): Pose {
  const p = bgmi(t, 0);
  const k = ease(clamp(u * 7)) * ease(clamp((1 - u) * 5));
  p.spine = rot(0.22 - 0.08 * k, 0, 0);
  p.head = rot(0.13 - 0.22 * k, sin(t * 5) * 0.09 * k, 0.09 * k);
  const l = p.handL;
  const out = reach(1, 0.24, 0.20, 0.30);
  p.handL = {
    at: [l.at[0] + (out[0] - l.at[0]) * k, l.at[1] + (out[1] - l.at[1]) * k, l.at[2] + (out[2] - l.at[2]) * k],
    rot: l.rot.clone().slerp(handRot([0.75, 0.15, 0.6], [-0.1, 1, 0.15], 1), k),
    pole: [0.6, -1, -0.3],
  };
  p.curlL = [0.86 - 0.72 * k, 0.5 - 0.3 * k, 0.95 * (1 - k)];
  return p;
}
