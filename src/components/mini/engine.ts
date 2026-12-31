import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Scene, ShadowMaterial, CanvasTexture } from "three";
import { mini, type MiniEvent } from "./bus";
import { loadFigure, type Mood } from "./figure";
import { makeRenderer, studio } from "./light";
import { LINES, MATCHES, ROAD_LINES } from "./lines";
import { bgmi, chickenDinner, CYCLE, dangle, fixGlasses, idle, jump, knocked, shrug, think, walk, wave } from "./poses";
import measure from "./measure.json";
import { makeRig, mixPose, rot, type Pose } from "./rig";

/*
 * He lives in viewport space and stands on "perches": page elements marked
 * data-perch="<scene>", whose top edge is ground. No perch in view means he
 * uses the bottom of the window. Scenes are sections marked data-scene.
 */

export type Bubble = { text: string; thought: boolean; id: number } | null;
type Ground = { el: HTMLElement; rel: number } | null;
type Act = "idle" | "walk" | "jump" | "wave" | "think" | "shrug" | "glasses" | "sit" | "held" | "fall";

const BOX_W = 260; // css px of the canvas at scale 1
const BOX_H = 284;
const FOOT = 34; // from the canvas bottom up to the soles
const TALL = 208; // css px from soles to the top of his hair
const STRIDE_PX = (CYCLE * TALL) / measure.top; // css px he covers in one full cycle

const { min, max, abs, sin, hypot, random, PI } = Math;
const clamp = (v: number, a: number, b: number) => min(b, max(a, v));
const pick = <T>(a: readonly T[]) => a[Math.floor(random() * a.length)];
const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);

export async function createMini(wrap: HTMLElement, canvas: HTMLCanvasElement, onBubble: (b: Bubble, side: 1 | -1) => void) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = makeRenderer(canvas);
  const scene = new Scene();
  const [{ key }, fig] = await Promise.all([studio(renderer, scene), loadFigure()]);
  const apply = makeRig(fig);
  const body = new Group();
  body.add(fig.root);
  scene.add(body);

  const cam = new PerspectiveCamera(20, BOX_W / BOX_H, 0.1, 30);
  const unit = TALL / measure.top; // css px per model unit at his depth
  const dist = BOX_H / unit / 2 / Math.tan((10 * PI) / 180);
  const midY = (BOX_H / 2 - FOOT) / unit;
  cam.position.set(0, midY + 0.42, dist);
  cam.lookAt(0, midY, 0);

  const ground = new Mesh(new PlaneGeometry(5, 3), new ShadowMaterial({ opacity: 0.13, color: 0x0c0b0e }));
  ground.rotation.x = -PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const blob = contactBlob();
  scene.add(blob);
  const glow = new PointLight(0xcfe6ff, 0, 1.6, 1.4);
  body.add(glow);

  /* ---------------------------------------------------------------- state */
  let vw = innerWidth;
  let vh = innerHeight;
  let baseScale = vw < 720 ? 0.74 : 1;
  let scale = baseScale;
  let drawn = 0;
  let x = vw + 120;
  let y = vh - 12;
  let on: Ground = null;
  let act: Act = "idle";
  let since = 0; // seconds in this act
  let length = 0;
  let goalX = 0;
  let after: (() => void) | null = null;
  let hop = { x0: 0, y0: 0, high: 0, to: null as Ground, toX: 0 };
  let phase = 0;
  let speed = 0;
  let yaw = 0;
  let facing: 1 | -1 = -1;
  let where = "";
  let restless = 2.5;
  let shades = 0;
  let shadesFor = 0;
  let squash = 0;
  let vy = 0;
  let swing = 0;
  let match: { beats: (typeof MATCHES)[number]; i: number; t: number } | null = null;
  let heat = 0;
  let sitting = false;
  let lastPlayed = -40;
  let nextMatch = Math.floor(random() * MATCHES.length);
  let look = { x: 0, y: 0 };
  let cursor = { x: vw / 2, y: vh / 3, at: -9 };
  let blink = 2;
  let bubbleFor = 0;
  let talkFor = 0;
  let bubbleId = 0;
  let side: 1 | -1 = 1;
  let clock = 0;
  let from: Pose = idle(0);
  let shown: Pose = from;
  let fade = 1;
  let fadeFor = 0.25;
  let roadStop = -1;
  let used: string[] = [];
  let lastScroll = scrollY;
  let mouthNext = 0;

  /* --------------------------------------------------------------- talking */
  function speak(line: string) {
    if (!on && y > vh) return; // out of sight
    const thought = line.startsWith(">");
    const text = thought ? line.slice(1) : line;
    side = x > vw - 250 * scale || (x > vw * 0.55 && x > 250) ? -1 : 1;
    onBubble({ text, thought, id: ++bubbleId }, side);
    bubbleFor = 1.7 + text.length * 0.055;
    talkFor = thought ? 0 : min(2.4, text.length * 0.045);
  }
  function hush() {
    if (bubbleFor <= 0) return;
    bubbleFor = 0;
    talkFor = 0;
    onBubble(null, side);
  }
  function lineFor(sceneName: string) {
    const all = LINES[sceneName] ?? LINES.page;
    const fresh = all.filter((l) => !used.includes(l));
    const line = pick(fresh.length ? fresh : all);
    used = [...used, line].slice(-10);
    return line;
  }

  /* ---------------------------------------------------------------- moving */
  function begin(next: Act, seconds = 0, blend = 0.25, then: (() => void) | null = null) {
    from = shown;
    fade = 0;
    fadeFor = blend;
    act = next;
    since = 0;
    length = seconds;
    after = then;
    if (next !== "sit" && sitting) {
      sitting = false;
      match = null;
      lastPlayed = clock;
    }
  }
  const rest = () => {
    begin("idle", 0, 0.3);
    restless = 2.2 + random() * 3.5;
  };

  const span = (g: Ground): [number, number] => {
    if (!g) return [60 * scale, vw - 60 * scale];
    const r = g.el.getBoundingClientRect();
    const pad = Number(g.el.dataset.pad ?? 46) * scale;
    return [max(r.left + pad, 40), min(r.right - pad, vw - 40)];
  };
  // With nothing to stand on he uses the bottom of the window. On a phone that would
  // cover what you are reading, so he drops out of sight until there is a floor again.
  const floorOf = (g: Ground) => (g ? g.el.getBoundingClientRect().top + Number(g.el.dataset.sink ?? 0) : vw < 720 ? vh + 190 : vh - 10);

  function walkTo(tx: number, then?: () => void) {
    const [a, b] = span(on);
    goalX = clamp(tx, a, b);
    if (abs(goalX - x) < 6) return then?.();
    facing = goalX > x ? 1 : -1;
    begin("walk", 0, 0.18, then ?? rest);
  }

  function hopTo(g: Ground, tx: number, then?: () => void) {
    const [a, b] = span(g);
    x = clamp(x, -90, vw + 90);
    y = clamp(y, -60, vh + 190);
    const ty = floorOf(g);
    hop = { x0: x, y0: y, high: 46 * scale + min(120, abs(ty - y) * 0.22), to: g, toX: clamp(tx, a, b) };
    if (abs(hop.toX - x) > 8) facing = hop.toX > x ? 1 : -1;
    on = null;
    begin("jump", clamp(0.55 + hypot(hop.toX - x, ty - y) / 1500, 0.6, 1.05), 0.1, then ?? rest);
  }

  /** The best thing to stand on for a scene, if any of it is on screen. */
  function perchFor(name: string): HTMLElement | null {
    const need = TALL * baseScale * 0.9;
    let best: HTMLElement | null = null;
    let score = 1e9;
    for (const el of document.querySelectorAll<HTMLElement>(`[data-perch="${name}"]`)) {
      const r = el.getBoundingClientRect();
      if (r.width < 60 || r.top < need || r.top > vh - 2) continue;
      const s = abs(r.top - vh * 0.7);
      if (s < score) [best, score] = [el, s];
    }
    return best;
  }
  const spotX = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return r.left + r.width * Number(el.dataset.at ?? 0.7);
  };

  function sceneNow() {
    let name = "page";
    for (const el of document.querySelectorAll<HTMLElement>("[data-scene]")) {
      const r = el.getBoundingClientRect();
      if (r.top < vh * 0.62 && r.bottom > vh * 0.38) name = el.dataset.scene!;
    }
    return name;
  }

  function sit() {
    begin("sit", 0, 0.5);
    sitting = true;
    match = { beats: MATCHES[nextMatch++ % MATCHES.length], i: -1, t: 0 };
    heat = 0.1;
  }

  function arrive(name: string) {
    const el = perchFor(name);
    const g: Ground = el ? { el, rel: 0 } : null;
    const greet = () => {
      if (name === "games") return sit();
      if (name === "contact" || (name === "hero" && !used.length)) {
        speak(name === "hero" ? "Hi, I'm Vivek. The small one." : lineFor(name));
        used.push("hello");
        return begin("wave", 2.4, 0.25, rest);
      }
      if (name !== "road") speak(lineFor(name));
      rest();
    };
    if (g && on && g.el === on.el) return greet();
    if (!g && !on && act !== "held") {
      if (name === "games") return; // wait until his mat scrolls into view
      return walkTo(vw * (random() < 0.5 ? 0.12 : 0.88), greet);
    }
    hopTo(g, el ? spotX(el) : x, greet);
  }

  /** Something small to do when nobody is asking. */
  function fidget() {
    const [a, b] = span(on);
    const r = random();
    if (!calm && where !== "road" && clock - lastPlayed > 75 && clock > 40 && r < 0.22) return sit();
    if (r < 0.46) return calm ? rest() : walkTo(a + random() * (b - a));
    if (r < 0.62) {
      speak(lineFor(where));
      return begin("think", 3.4, 0.35, rest);
    }
    if (r < 0.74) return begin("glasses", 1.5, 0.1, rest);
    if (r < 0.84) {
      shadesFor = 5;
      return begin("glasses", 1.5, 0.1, rest);
    }
    speak(lineFor(where));
    return r < 0.92 ? begin("shrug", 1.7, 0.25, rest) : rest();
  }

  /* ----------------------------------------------------------------- input */
  const hit = wrap.querySelector<HTMLElement>("[data-hit]")!;
  const say = wrap.querySelector<HTMLElement>("[data-say]")!;
  let press: { x: number; y: number; id: number } | null = null;
  let grab = { x: 0, y: 0 };
  const down = (e: PointerEvent) => {
    press = { x: e.clientX, y: e.clientY, id: e.pointerId };
    hit.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (press && act !== "held" && hypot(e.clientX - press.x, e.clientY - press.y) > 8) {
      on = null;
      grab = { x: 0, y: TALL * scale * 0.62 };
      begin("held", 0, 0.15);
      speak(pick(LINES.held));
    }
    if (e.pointerType === "mouse" || press) cursor = { x: e.clientX, y: e.clientY, at: clock };
  };
  const up = () => {
    if (!press) return;
    press = null;
    if (act === "held") {
      vy = 0;
      return begin("fall", 0, 0.2);
    }
    if (act === "jump" || act === "fall") return;
    speak(pick(LINES.poke));
    if (!sitting) hopTo(on, x);
  };
  hit.addEventListener("pointerdown", down);
  hit.addEventListener("pointerup", up);
  hit.addEventListener("pointercancel", up);
  addEventListener("pointermove", move, { passive: true });

  const told = (e: Event) => {
    const d = (e as CustomEvent<MiniEvent>).detail;
    if (act === "held" || act === "fall") return;
    if (d.say) speak(d.say);
    if (d.think) speak(`>${d.think}`);
    if (d.act === "shades") shadesFor = 4;
    if (sitting || act === "jump" || act === "walk") return;
    if (d.act === "wave") begin("wave", 2.2, 0.25, rest);
    if (d.act === "shrug") begin("shrug", 1.7, 0.25, rest);
    if (d.act === "jump" || d.act === "cheer") hopTo(on, x);
  };
  addEventListener("mini", told);
  const sized = () => {
    vw = innerWidth;
    vh = innerHeight;
    baseScale = vw < 720 ? 0.74 : 1;
  };
  addEventListener("resize", sized);

  /* ------------------------------------------------------------- each frame */
  function fit() {
    const target = on?.el.dataset.scale ? Number(on.el.dataset.scale) * (vw < 720 ? 0.8 : 1) : hop.to?.el.dataset.scale && act === "jump" ? Number(hop.to.el.dataset.scale) * (vw < 720 ? 0.8 : 1) : baseScale;
    scale = abs(scale - target) < 0.004 ? target : damp(scale, target, 6, 1 / 60);
    if ((scale === target && drawn !== target) || drawn === 0) {
      drawn = target;
      renderer.setPixelRatio(min(devicePixelRatio || 1, 2));
      renderer.setSize(BOX_W * drawn, BOX_H * drawn, false);
    }
  }

  function step(dt: number) {
    since += dt;
    const dScroll = scrollY - lastScroll;
    lastScroll = scrollY;

    // Has the page moved to another part of the story?
    const name = sceneNow();
    const free = act !== "jump" && act !== "held" && act !== "fall";
    if (name !== where && free) {
      where = name;
      hush();
      arrive(name);
    }

    const roadEl = on && on.el.dataset.perch === "road" ? on.el : null;

    if (on && free) {
      const ty = floorOf(on);
      const gone = ty < TALL * baseScale * 0.55 || ty > vh + 30;
      if (gone) {
        const el = perchFor(where);
        y = ty;
        hopTo(el && el !== on.el ? { el, rel: 0 } : null, el && el !== on.el ? spotX(el) : clamp(x, 80, vw - 80));
      } else {
        y = ty;
      }
    } else if (!on && free) {
      y = floorOf(null);
      const el = perchFor(where);
      if (el && act !== "walk") hopTo({ el, rel: 0 }, spotX(el), where === "games" ? sit : undefined);
    }

    switch (act) {
      case "idle":
        if (roadEl) {
          // On the road, the visitor's scroll is his legs.
          speed = damp(speed, clamp(dScroll / max(dt, 0.008), -1500, 1500), 9, dt);
          if (abs(speed) > 25) {
            facing = speed > 0 ? 1 : -1;
            phase += min(2.7, abs(speed) / (STRIDE_PX * scale * 1.9)) * dt;
          }
          const stop = Number(roadEl.dataset.stop ?? 0);
          if (stop !== roadStop && ROAD_LINES[stop]) {
            roadStop = stop;
            speak(ROAD_LINES[stop]);
          }
          const home = roadEl.getBoundingClientRect().left + vw * Number(roadEl.dataset.at ?? 0.3);
          x = damp(x, home, 5, dt);
        } else {
          speed = 0;
          restless -= dt;
          if (restless < 0 && bubbleFor <= 0) fidget();
        }
        break;
      case "walk": {
        const [a, b] = span(on);
        goalX = clamp(goalX, a, b);
        const left = goalX - x;
        const v = min(118 * scale, 24 + abs(left) * 2.2) * min(1, since * 4);
        x += clamp(left, -v * dt, v * dt);
        phase += (v * dt) / (STRIDE_PX * scale);
        if (abs(goalX - x) < 1.5) after?.();
        break;
      }
      case "jump": {
        const u = min(1, since / length);
        const air = clamp((u - 0.16) / 0.68, 0, 1);
        const [a, b] = span(hop.to);
        const ty = floorOf(hop.to);
        x = hop.x0 + (clamp(hop.toX, a, b) - hop.x0) * air;
        y = hop.y0 + (ty - hop.y0) * air - 4 * hop.high * air * (1 - air);
        if (u >= 1) {
          on = hop.to;
          squash = 1;
          after?.();
        }
        break;
      }
      case "held": {
        const tx = cursor.x - grab.x;
        const nx = damp(x, tx, 16, dt);
        swing = damp(swing, clamp((nx - x) / max(dt, 0.008) / 700, -1, 1), 7, dt);
        x = nx;
        y = damp(y, cursor.y + grab.y, 16, dt);
        break;
      }
      case "fall": {
        vy += 2600 * dt;
        const before = y;
        y += vy * dt;
        let land: Ground = null;
        let ty = floorOf(null);
        for (const el of document.querySelectorAll<HTMLElement>("[data-perch]")) {
          const r = el.getBoundingClientRect();
          if (x > r.left && x < r.right && r.top >= before - 4 && r.top < ty && r.top > TALL * 0.6) [land, ty] = [{ el, rel: 0 }, r.top];
        }
        if (y >= ty) {
          y = ty;
          on = land;
          squash = 1.6;
          speak(pick(LINES.landed));
          rest();
        }
        break;
      }
      case "sit":
        playMatch(dt);
        break;
      default:
        if (since > length) after?.();
    }
    squash = damp(squash, 0, 9, dt);
  }

  function playMatch(dt: number) {
    if (!match) return;
    match.t -= dt;
    const beat = match.beats[match.i];
    heat = damp(heat, beat?.heat ?? 0.1, 3, dt);
    if (match.t > 0) return;
    match.i++;
    const next = match.beats[match.i];
    if (next) {
      match.t = next.for;
      if (next.say) speak(next.say);
      return;
    }
    // Match over. On his mat he queues again; anywhere else he gets back up.
    if (where === "games" && on) match = { beats: MATCHES[nextMatch++ % MATCHES.length], i: -1, t: 5 + random() * 4 };
    else rest();
  }

  function pose(): Pose {
    const t = clock;
    switch (act) {
      case "walk": return walk(phase);
      case "jump": return jump(min(1, since / length));
      case "wave": return wave(t);
      case "think": return think(t);
      case "shrug": return shrug(t);
      case "glasses": return fixGlasses(t, min(1, since / length));
      case "held": return dangle(t, swing);
      case "fall": return dangle(t * 1.4, 0);
      case "sit": {
        const beat = match?.beats[match.i];
        if (beat?.end) {
          const u = clamp(1 - match!.t / beat.for, 0, 1);
          return beat.end === "win" ? chickenDinner(t, u) : knocked(t, u);
        }
        return bgmi(t, heat);
      }
      default:
        return abs(speed) > 25 ? mixPose(idle(t), walk(phase, clamp(abs(speed) / 300, 0.55, 1.1)), clamp(abs(speed) / 160, 0, 1)) : idle(t);
    }
  }

  const mood: Record<Mood, number> = { blink: 0, wide: 0, browUp: 0, browDown: 0, worry: 0, open: 0, smile: 0.3, oh: 0 };
  let word: Partial<Record<Mood, number>> = {};
  function faceUp(dt: number) {
    const beat = match?.beats[match.i];
    blink -= dt;
    if (blink < -0.12) blink = 1.8 + random() * 3.8;
    const happy = (act === "sit" && beat?.end === "win") || act === "fall";

    const want: Partial<Record<Mood, number>> = { smile: 0.3 };
    if (sitting) Object.assign(want, { browDown: 0.7 * heat, smile: 0.25 * (1 - heat) });
    if (act === "think") Object.assign(want, { browUp: 0.55, smile: 0.1 });
    if (act === "wave") Object.assign(want, { browUp: 0.35, smile: 1 });
    if (act === "shrug") Object.assign(want, { worry: 0.4, browUp: 0.5 });
    if (act === "jump") Object.assign(want, { browUp: 0.4, open: 0.25 });
    if (act === "held") Object.assign(want, { wide: 1, browUp: 0.8, oh: 0.8, smile: 0 });
    if (beat?.end === "lose" && sitting) Object.assign(want, { worry: 1, open: 0.35, smile: 0, browDown: 0 });
    if (happy) Object.assign(want, { smile: 1, open: 0.55, browUp: 0.6, browDown: 0 });
    if (shades > 0.5) want.smile = 0.9;
    if (talkFor > 0) {
      talkFor -= dt;
      mouthNext -= dt;
      if (mouthNext <= 0) {
        mouthNext = 0.08 + random() * 0.07;
        word = pick([{ open: 0.6 }, { open: 0.3 }, { oh: 0.8 }, { open: 0.15 }, { open: 0.5, smile: 0.5 }] as const);
      }
      Object.assign(want, { open: 0, oh: 0 }, word);
    }
    want.blink = blink < 0 ? 1 : happy ? 0.35 : sitting ? 0.18 : 0;
    for (const k of Object.keys(mood) as Mood[]) {
      mood[k] = damp(mood[k], want[k] ?? 0, k === "blink" ? 42 : k === "open" || k === "oh" ? 26 : 10, dt);
      fig.mood(k, mood[k]);
    }
  }

  let last = performance.now();
  let raf = 0;
  let alive = true;
  let odd = false;

  function frame(now: number) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = min(0.1, (now - last) / 1000);
    // Standing still does not need every frame.
    odd = !odd;
    if (odd && act === "idle" && abs(speed) < 5 && fade >= 1 && bubbleFor <= 0) return;
    last = now;
    clock += dt;
    if (bubbleFor > 0 && (bubbleFor -= dt) <= 0) onBubble(null, side);

    step(dt);
    fit();

    fade = min(1, fade + dt / fadeFor);
    const k = fade * fade * (3 - 2 * fade);
    shown = mixPose(from, pose(), k);

    // He looks at the cursor, unless he has something better to look at.
    const seated = act === "sit";
    const watching = !seated && act !== "walk" && act !== "think" && act !== "held" && clock - cursor.at < 6 && abs(speed) < 60;
    const headY = y - TALL * scale * 0.72;
    look.x = damp(look.x, watching ? clamp((cursor.x - x) / 420, -0.75, 0.75) : seated ? 0 : sin(clock * 0.6) * 0.12, 5, dt);
    look.y = damp(look.y, watching ? clamp((cursor.y - headY) / 620, -0.34, 0.30) : 0, 5, dt);

    const moving = act === "walk" || (abs(speed) > 25 && act === "idle");
    const aim = moving ? facing * 1.12 : act === "jump" && abs(hop.toX - hop.x0) > 20 ? facing * 0.9 : seated ? Number(on?.el.dataset.turn ?? 0.32) : look.x * 0.35;
    yaw = damp(yaw, aim, 9, dt);
    body.rotation.y = yaw;
    const turn = clamp(look.x - yaw * (moving ? 0 : 0.6), -0.7, 0.7);
    const head = rot(look.y * 0.75, turn * 0.8);
    fig.face.gaze(clamp(turn * 0.45, -0.4, 0.4), seated ? 0.32 : clamp(look.y * 0.6, -0.25, 0.25));
    apply({ ...shown, head: shown.head.clone().multiply(head) });

    const down = shown.hips[1] < 0.6;
    fig.setShoes(!down);
    fig.setHeadphones(down);
    const s = 1 + squash * -0.09;
    body.scale.set(1 + squash * 0.055, s, 1 + squash * 0.055);

    shadesFor -= dt;
    shades = damp(shades, shadesFor > 0 && shadesFor < 4.4 ? 1 : 0, 9, dt);
    fig.face.setShades(shades);
    faceUp(dt);
    if (shown.phone > 0.05) {
      fig.phone.play(clock * (0.6 + heat));
      glow.position.copy(fig.phone.group.position);
      glow.position.z -= 0.12;
      glow.position.y += 0.06;
      glow.intensity = shown.phone * (0.5 + 0.35 * sin(clock * 13) * heat);
    } else glow.intensity = 0;

    const inAir = act === "jump" || act === "held" || act === "fall";
    const lift = inAir ? 1 : 0;
    (ground.material as ShadowMaterial).opacity = damp((ground.material as ShadowMaterial).opacity, lift ? 0 : 0.13, 14, dt);
    (blob.material as MeshBasicMaterial).opacity = damp((blob.material as MeshBasicMaterial).opacity, lift ? 0 : 0.34, 14, dt);
    blob.scale.setScalar(damp(blob.scale.x, down ? 1.9 : 1, 8, dt));

    renderer.render(scene, cam);
    const w = BOX_W * scale;
    const h = BOX_H * scale;
    wrap.style.transform = `translate3d(${(x - w / 2).toFixed(2)}px,${(y - h + FOOT * scale).toFixed(2)}px,0)`;
    wrap.style.setProperty("--s", scale.toFixed(4));
    if (bubbleFor > 0) {
      // Keep the whole bubble in the window,
      const box = say.firstElementChild as HTMLElement | null;
      const wide = box ? box.offsetWidth : 0;
      const edge = x + side * (34 * scale + wide);
      const nudge = side === 1 ? min(0, vw - 10 - edge) : max(0, 10 - edge);
      wrap.style.setProperty("--nudge", `${nudge.toFixed(1)}px`);
      // and out from under the menu.
      const top = y + FOOT * scale - 0.8 * h + 10 - (box ? box.offsetHeight : 0);
      wrap.style.setProperty("--drop", `${max(0, 76 - top).toFixed(1)}px`);
    }
    mini.x = x;
    mini.y = y;
    mini.walking = moving;
  }

  key.shadow.needsUpdate = true;
  apply(idle(0));
  renderer.compile(scene, cam);
  raf = requestAnimationFrame(frame);

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    removeEventListener("pointermove", move);
    removeEventListener("mini", told);
    removeEventListener("resize", sized);
    mini.x = -1;
    fig.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}

function contactBlob() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  r.addColorStop(0, "rgba(12,11,14,.9)");
  r.addColorStop(0.45, "rgba(12,11,14,.38)");
  r.addColorStop(1, "rgba(12,11,14,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const m = new Mesh(new PlaneGeometry(0.74, 0.50), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, opacity: 0.34, depthWrite: false }));
  m.rotation.x = -PI / 2;
  m.position.set(0, 0.002, 0.03);
  return m;
}
