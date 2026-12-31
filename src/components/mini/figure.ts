import {
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  TubeGeometry,
  Vector2,
  Vector3,
  type Bone,
  type BufferGeometry,
  type Object3D,
  type SkinnedMesh,
  type Texture,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import measure from "./measure.json";

export type Mood = "blink" | "wide" | "browUp" | "browDown" | "worry" | "open" | "smile" | "oh";

const HEAD = new Vector3(...(measure.bones.head as [number, number, number])); // face parts are authored in body space
const EYE = measure.eye.at;
const GAP = measure.gap; // between the pupils; everything on the face is measured in it

function superellipse(w: number, h: number, n: number, steps = 48) {
  return Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    return new Vector3(Math.sign(c) * Math.abs(c) ** (2 / n) * w, Math.sign(s) * Math.abs(s) ** (2 / n) * h, 0);
  });
}

const wire = (points: [number, number, number][], r: number, seg = 24) =>
  new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), seg, r, 8);

/** An eyeball unrolled: white with a little warmth at the edges, dark brown iris, soft limbal ring. */
function eyeTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e4dcd4";
  g.fillRect(0, 0, 512, 256);
  // The iris looks along +Z, a quarter of the way round a three.js sphere's seam.
  const [x, y, rx, ry] = [128, 128, 45, 45];
  const white = g.createRadialGradient(x, y, 40, x, y, 130);
  white.addColorStop(0, "rgba(246,243,240,1)");
  white.addColorStop(1, "rgba(206,170,158,.6)");
  g.fillStyle = white;
  g.fillRect(0, 0, 256, 256);
  const disc = (r: number, fill: string | CanvasGradient) => {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(x, y, rx * r, ry * r, 0, 0, 7);
    g.fill();
  };
  disc(1.05, "rgba(40,22,14,.55)");
  const iris = g.createRadialGradient(x, y, rx * 0.36, x, y, rx);
  iris.addColorStop(0, "#5b3520");
  iris.addColorStop(0.55, "#472817");
  iris.addColorStop(1, "#1c0f09");
  disc(1, iris);
  g.strokeStyle = "rgba(150,96,58,.28)";
  g.lineWidth = 1.4;
  for (let i = 0; i < 60; i++) {
    const t = (i / 60) * Math.PI * 2 + (i % 3) * 0.03;
    g.beginPath();
    g.moveTo(x + Math.cos(t) * rx * 0.42, y + Math.sin(t) * ry * 0.42);
    g.lineTo(x + Math.cos(t) * rx * (0.72 + (i % 5) * 0.045), y + Math.sin(t) * ry * (0.72 + (i % 5) * 0.045));
    g.stroke();
  }
  disc(0.42, "#050304");
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function buildFace() {
  const face = new Group();
  face.position.copy(HEAD).negate();

  const wet = new MeshPhysicalMaterial({ map: eyeTexture(), roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.3 });
  const ball = new SphereGeometry(measure.eye.r * 0.985, 32, 24);
  const eyes = [1, -1].map((s) => {
    const m = new Mesh(ball, wet);
    m.position.set(s * EYE[0], EYE[1], EYE[2]);
    face.add(m);
    return m;
  });

  // The frames from his portrait: clear acetate, soft square on top, round below.
  const glasses = new Group();
  const frame = new MeshPhysicalMaterial({
    color: 0xdedad8, transparent: true, opacity: 0.5, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.9,
  });
  const lens = new MeshPhysicalMaterial({
    color: 0xffffff, transparent: true, opacity: 0.05, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4, depthWrite: false,
  });
  const steel = new MeshStandardMaterial({ color: 0xc9c7cd, metalness: 1, roughness: 0.22 });
  const y0 = EYE[1] - 0.10 * GAP;
  const z0 = EYE[2] + 0.42 * GAP;
  const outline = superellipse(0.445 * GAP, 0.40 * GAP, 2.35).map((v) => new Vector3(v.x * (1 + (v.y / GAP) * 0.26), v.y > 0 ? v.y * 0.92 : v.y, 0));
  const rim = new TubeGeometry(new CatmullRomCurve3(outline, true), 80, 0.026 * GAP, 8, true);
  const glass = new ShapeGeometry(new Shape(outline as never), 24);
  const pin = new SphereGeometry(0.022 * GAP, 10, 8);
  for (const s of [1, -1]) {
    const g = new Group();
    g.position.set(s * 0.60 * GAP, y0, z0);
    g.rotation.set(-0.06, s * 0.17, 0);
    const pane = new Mesh(glass, lens);
    pane.renderOrder = 3;
    const edge = new Mesh(rim, frame);
    edge.renderOrder = 2;
    const stud = new Mesh(pin, steel);
    stud.position.set(s * 0.475 * GAP, 0.19 * GAP, 0.02 * GAP);
    g.add(edge, pane, stud);
    glasses.add(g);
    const [ex, ey, ez] = measure.ear;
    glasses.add(new Mesh(wire([
      [s * 1.04 * GAP, y0 + 0.20 * GAP, z0 - 0.09 * GAP],
      [s * 1.20 * GAP, y0 + 0.21 * GAP, z0 - 0.42 * GAP],
      [s * (ex + 0.03 * GAP), ey + 0.14 * GAP, (z0 + ez) / 2],
      [s * ex, ey + 0.12 * GAP, ez],
    ], 0.024 * GAP), frame));
  }
  glasses.add(new Mesh(wire([[-0.16 * GAP, y0 + 0.13 * GAP, z0 + 0.06 * GAP], [-0.06 * GAP, y0 + 0.20 * GAP, z0 + 0.10 * GAP], [0.06 * GAP, y0 + 0.20 * GAP, z0 + 0.10 * GAP], [0.16 * GAP, y0 + 0.13 * GAP, z0 + 0.06 * GAP]], 0.032 * GAP), frame));
  face.add(glasses);

  const clear = new Color(0xdedad8);
  const dark = new Color(0x141217);
  return {
    group: face,
    glasses,
    /** Where his eyes point, in radians from straight ahead. */
    gaze(x: number, y: number) {
      for (const e of eyes) e.rotation.set(y, x, 0);
    },
    /** 0 is clear glass, 1 is full sunglasses. */
    setShades(t: number) {
      lens.opacity = 0.05 + t * 0.93;
      lens.color.setScalar(1 - t * 0.985);
      lens.depthWrite = t > 0.6;
      frame.color.copy(clear).lerp(dark, t);
      frame.opacity = 0.5 + t * 0.5;
    },
  };
}

/** The game on his phone. Original artwork: hills, a drop zone, a HUD. */
function drawMatch(ctx: CanvasRenderingContext2D, t: number) {
  const { width: w, height: h } = ctx.canvas;
  const sway = Math.sin(t * 1.3) * 14;
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
  sky.addColorStop(0, "#7fb4d8");
  sky.addColorStop(1, "#f3dcae");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  for (const [base, amp, col, k] of [[0.46, 16, "#8fa36f", 0.4], [0.56, 12, "#6f8a4c", 0.8], [0.7, 8, "#54703a", 1.4]] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * base + Math.sin(x * 0.03 * k + k * 5 + t * 0.35 * k + sway * 0.02) * amp);
    ctx.lineTo(w, h);
    ctx.fill();
  }
  ctx.fillStyle = "#b9a27a";
  ctx.fillRect(w * 0.62 - sway * 2, h * 0.42, 46, 34);
  ctx.fillStyle = "#7d3b2c";
  ctx.fillRect(w * 0.62 - sway * 2 - 4, h * 0.38, 54, 9);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ctx.moveTo(w / 2 + dx * 6, h / 2 + dy * 6);
    ctx.lineTo(w / 2 + dx * 15, h / 2 + dy * 15);
  }
  ctx.stroke();
  ctx.fillStyle = "rgba(0,0,0,.35)";
  ctx.beginPath();
  ctx.arc(46, h - 44, 30, 0, 7);
  ctx.arc(w - 40, h - 46, 24, 0, 7);
  ctx.fill();
  ctx.fillRect(w - 62, 8, 54, 40);
  ctx.fillStyle = "#ffc21a";
  ctx.fillRect(w * 0.34, h - 14, w * 0.32 * (0.62 + 0.3 * Math.sin(t * 0.7)), 6);
  if (Math.sin(t * 17) > 0.72 && Math.sin(t * 0.9) > 0) {
    ctx.fillStyle = "rgba(255,226,150,.85)";
    ctx.beginPath();
    ctx.arc(w * 0.6, h * 0.78, 20, 0, 7);
    ctx.fill();
  }
}

function buildPhone() {
  const phone = new Group();
  const body = new Mesh(new RoundedBoxGeometry(0.206, 0.096, 0.0105, 4, 0.0052), new MeshPhysicalMaterial({ color: 0x1b1b20, roughness: 0.28, metalness: 0.65, clearcoat: 0.6 }));
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 144;
  const ctx = canvas.getContext("2d")!;
  drawMatch(ctx, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const screen = new Mesh(new RoundedBoxGeometry(0.198, 0.088, 0.0008, 2, 0.0004), new MeshBasicMaterial({ map: texture, toneMapped: false }));
  screen.position.z = 0.0054;
  const bump = new Mesh(new RoundedBoxGeometry(0.036, 0.040, 0.004, 3, 0.002), new MeshPhysicalMaterial({ color: 0x26262c, roughness: 0.2, clearcoat: 1 }));
  bump.position.set(0.077, 0.022, -0.0062);
  phone.add(body, screen, bump);
  for (const [dx, dy] of [[0.008, 0.009], [0.008, -0.009], [-0.008, 0]]) {
    const eye = new Mesh(new CircleGeometry(0.0068, 20), new MeshPhysicalMaterial({ color: 0x07070b, roughness: 0.05, metalness: 0.4, clearcoat: 1 }));
    eye.position.set(0.077 + dx, 0.022 + dy, -0.00835);
    eye.rotation.y = Math.PI;
    phone.add(eye);
  }
  phone.visible = false;
  return {
    group: phone,
    play(t: number) {
      drawMatch(ctx, t);
      texture.needsUpdate = true;
    },
  };
}

export type Figure = Awaited<ReturnType<typeof loadFigure>>;

export async function loadFigure(base = "/models") {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const images = new TextureLoader();
  const weave = (t: Texture, n: number) => {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.setScalar(n);
    t.anisotropy = 4;
    return t;
  };
  const [gltf, skin, linen, twill] = await Promise.all([
    loader.loadAsync(`${base}/vivek.glb`),
    images.loadAsync(`${base}/vivek-face.jpg`),
    images.loadAsync(`${base}/linen-n.webp`).then((t) => weave(t, 7)),
    images.loadAsync(`${base}/denim-n.webp`).then((t) => weave(t, 7)),
  ]);
  skin.colorSpace = SRGBColorSpace;
  skin.flipY = false;
  skin.anisotropy = 8;

  const root = new Group();
  root.add(gltf.scene);

  const bones: Record<string, Bone> = {};
  const parts: Record<string, SkinnedMesh> = {};
  const flesh = { roughness: 0.56, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new Color(0x7a2f1c) };
  const cloth = (normalMap: Texture, k: number) => ({ roughness: 0.94, normalMap, normalScale: new Vector2(k, k), sheen: 0.4, sheenRoughness: 0.65 });
  const finish: Record<string, Partial<MeshPhysicalMaterial>> = {
    head: { ...flesh, map: skin },
    skin: flesh,
    // Scene light cannot tell that this is indoors, so it is told here.
    mouth: { roughness: 1, specularIntensity: 0, envMapIntensity: 0.25, emissive: new Color(0x2a0806) },
    hair: { roughness: 0.44, side: DoubleSide },
    beard: { roughness: 0.7, side: DoubleSide },
    shirt: { ...cloth(linen, 0.9), sheenColor: new Color(0x6b6257), side: DoubleSide },
    tee: { ...cloth(linen, 0.25), sheenColor: new Color(0x5a4334) },
    denim: { ...cloth(twill, 0.8), sheenColor: new Color(0x24324a) },
    buttons: { roughness: 0.3, clearcoat: 0.5 },
    socks: { roughness: 0.95 },
    shoes: { roughness: 0.48, clearcoat: 0.12, clearcoatRoughness: 0.5 },
    phones: { roughness: 0.34, clearcoat: 0.4, clearcoatRoughness: 0.3 },
  };
  gltf.scene.traverse((o: Object3D) => {
    if ((o as Bone).isBone) bones[o.name] = o as Bone;
    const mesh = o as SkinnedMesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as MeshStandardMaterial).name;
    parts[name] = mesh;
    mesh.material = new MeshPhysicalMaterial({ vertexColors: true, ...finish[name] });
    mesh.castShadow = name !== "beard";
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
  });

  const face = buildFace();
  bones.head.add(face.group);
  parts.phones.visible = false;

  const phone = buildPhone();
  root.add(phone.group);

  // A loose pair of trainers for the floor: shoes come off before you sit down.
  // The geometry is quantised for skinning, so undo that with the rest pose.
  root.updateMatrixWorld(true);
  const { skeleton } = parts.shoes;
  const foot = skeleton.bones.indexOf(bones.footL);
  const kicked = new Mesh(parts.shoes.geometry, parts.shoes.material);
  kicked.matrixAutoUpdate = false;
  kicked.matrix.multiplyMatrices(bones.footL.matrixWorld, skeleton.boneInverses[foot]);
  kicked.castShadow = kicked.receiveShadow = true;
  const shoesOff = new Group();
  shoesOff.position.set(-0.66, 0, 0.02);
  shoesOff.rotation.y = 0.45;
  shoesOff.scale.setScalar(0.96);
  shoesOff.visible = false;
  shoesOff.add(kicked);
  root.add(shoesOff);

  const lively = Object.values(parts).filter((m) => m.morphTargetDictionary && Object.keys(m.morphTargetDictionary).length);

  return {
    root,
    bones,
    parts,
    face,
    phone,
    /** How much of an expression is on his face, 0 to 1. */
    mood(name: Mood, k: number) {
      for (const m of lively) {
        const i = m.morphTargetDictionary![name];
        if (i !== undefined) m.morphTargetInfluences![i] = k;
      }
    },
    /** From the portfolio portrait. He only puts them on for a match. */
    setHeadphones(on: boolean) {
      parts.phones.visible = on;
    },
    setShoes(on: boolean) {
      parts.shoes.visible = on;
      parts.socks.visible = !on;
      shoesOff.visible = !on;
    },
    dispose() {
      root.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        (mesh.geometry as BufferGeometry).dispose();
        const mat = mesh.material as MeshPhysicalMaterial;
        mat.map?.dispose();
        mat.normalMap?.dispose();
        mat.dispose();
      });
    },
  };
}
