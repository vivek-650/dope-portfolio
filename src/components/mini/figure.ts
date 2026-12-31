import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  SkinnedMesh,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
  type Bone,
  type Object3D,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type Mouth = "smile" | "flat" | "open" | "oh" | "grin";

const HEAD_Y = 1.14; // the head bone's height; face parts are authored in body space

const INK = 0x15131a;

function superellipse(w: number, h: number, n: number, steps = 40) {
  return Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    return new Vector3(Math.sign(c) * Math.abs(c) ** (2 / n) * w, Math.sign(s) * Math.abs(s) ** (2 / n) * h, 0);
  });
}

function arc(points: [number, number, number][], r: number, seg = 18) {
  return new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), seg, r, 8);
}

/** A brush stroke: a tube that thins out at both ends. */
function stroke(points: [number, number, number][], r: number) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const seg = 20;
  const geo = new TubeGeometry(curve, seg, r, 8);
  const at = geo.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < at.count; i++) {
    const u = Math.floor(i / 9) / seg;
    const c = curve.getPointAt(u);
    v.fromBufferAttribute(at, i).sub(c).multiplyScalar(Math.max(0.02, Math.sin(Math.PI * (0.06 + 0.9 * u)) ** 0.5)).add(c);
    at.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildFace() {
  const face = new Group();
  face.position.y = -HEAD_Y;

  const black = new MeshPhysicalMaterial({ color: INK, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.12 });
  const matte = new MeshStandardMaterial({ color: INK, roughness: 0.7 });
  const shine = new MeshBasicMaterial({ color: 0xffffff });

  // Eyes, each in its own group so a blink is one scale.
  const eyes = [1, -1].map((s) => {
    const g = new Group();
    g.position.set(s * 0.124, 1.394, 0.318);
    g.rotation.y = s * 0.3;
    const ball = new Mesh(new SphereGeometry(1, 24, 20), black);
    ball.scale.set(0.033, 0.047, 0.017);
    const glint = new Mesh(new SphereGeometry(0.0105, 12, 10), shine);
    glint.position.set(0.011, 0.018, 0.0145);
    const glint2 = new Mesh(new SphereGeometry(0.005, 10, 8), shine);
    glint2.position.set(-0.011, -0.017, 0.0145);
    g.add(ball, glint, glint2);
    face.add(g);
    return g;
  });

  // Thick, dark and nearly straight, just above the glasses.
  const browHair = new MeshStandardMaterial({ color: 0x24150f, roughness: 0.8 });
  const brows = [1, -1].map((s) => {
    const g = new Group();
    g.position.set(s * 0.124, 1.501, 0.317);
    g.rotation.y = s * 0.32;
    const bar = new Mesh(stroke([[-0.066, -0.004, 0], [-0.02, 0.006, 0.004], [0.026, 0.009, 0.001], [0.074, -0.010, -0.010]], 0.0165), browHair);
    bar.scale.x = s;
    g.add(bar);
    face.add(g);
    return g;
  });

  // Mouths: one shape per mood, only one visible at a time.
  const lip = new MeshStandardMaterial({ color: 0xa8503f, roughness: 0.5 });
  const inside = new MeshStandardMaterial({ color: 0x4a1220, roughness: 0.6 });
  const tongue = new MeshStandardMaterial({ color: 0xe0607a, roughness: 0.5 });
  const teeth = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
  const mouths = {} as Record<Mouth, Group>;
  const mouth = (name: Mouth, ...parts: Mesh[]) => {
    const g = new Group();
    g.position.set(0, 1.256, 0.316);
    g.add(...parts);
    g.visible = name === "smile";
    mouths[name] = g;
    face.add(g);
  };
  mouth("smile", new Mesh(arc([[-0.042, 0.012, -0.004], [-0.022, -0.004, 0.001], [0.004, -0.008, 0.002], [0.026, -0.002, 0.001], [0.046, 0.018, -0.005]], 0.0062), lip));
  mouth("flat", new Mesh(arc([[-0.032, 0, -0.002], [0, 0.002, 0.001], [0.032, 0, -0.002]], 0.0062), lip));
  const open = new Mesh(new SphereGeometry(1, 20, 14), inside);
  open.scale.set(0.034, 0.028, 0.008);
  const openTongue = new Mesh(new SphereGeometry(1, 16, 10), tongue);
  openTongue.scale.set(0.021, 0.011, 0.005);
  openTongue.position.set(0, -0.014, 0.0055);
  mouth("open", open, openTongue);
  const oh = new Mesh(new SphereGeometry(1, 18, 12), inside);
  oh.scale.set(0.016, 0.019, 0.007);
  mouth("oh", oh);
  const grinShape = new Shape();
  grinShape.moveTo(-0.052, 0.016);
  grinShape.quadraticCurveTo(0, 0.004, 0.052, 0.016);
  grinShape.quadraticCurveTo(0.036, -0.036, 0, -0.037);
  grinShape.quadraticCurveTo(-0.036, -0.036, -0.052, 0.016);
  const grinBack = new Mesh(new ShapeGeometry(grinShape, 20), inside);
  const teethShape = new Shape();
  teethShape.moveTo(-0.045, 0.0125);
  teethShape.quadraticCurveTo(0, 0.002, 0.045, 0.0125);
  teethShape.quadraticCurveTo(0.03, -0.013, 0, -0.0135);
  teethShape.quadraticCurveTo(-0.03, -0.013, -0.045, 0.0125);
  const grinTeeth = new Mesh(new ShapeGeometry(teethShape, 20), teeth);
  grinTeeth.position.z = 0.0015;
  mouth("grin", grinBack, grinTeeth);
  mouths.grin.position.z = 0.32;

  // Glasses: clear acetate, rounder at the bottom than the top, with small steel pins.
  const glasses = new Group();
  const frame = new MeshPhysicalMaterial({
    color: 0xf3e9e4, transparent: true, opacity: 0.86, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6,
  });
  const lens = new MeshPhysicalMaterial({
    color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.5, depthWrite: false,
  });
  const steel = new MeshStandardMaterial({ color: 0xc9c7cd, metalness: 1, roughness: 0.25 });
  const outline = superellipse(0.113, 0.100, 2.25).map((v) => new Vector3(v.x * (1 + v.y * 0.75), v.y > 0 ? v.y * 0.9 : v.y, 0));
  const rim = new TubeGeometry(new CatmullRomCurve3(outline, true), 72, 0.0092, 8, true);
  const glass = new ShapeGeometry(new Shape(outline as never), 24);
  const pin = new SphereGeometry(0.0062, 10, 8);
  for (const s of [1, -1]) {
    const g = new Group();
    g.position.set(s * 0.134, 1.396, 0.366);
    g.rotation.set(-0.04, s * 0.24, 0);
    const pane = new Mesh(glass, lens);
    pane.renderOrder = 2;
    const stud = new Mesh(pin, steel);
    stud.position.set(s * 0.114, 0.052, 0.007);
    g.add(new Mesh(rim, frame), pane, stud);
    glasses.add(g);
    glasses.add(new Mesh(arc([[s * 0.247, 1.446, 0.336], [s * 0.304, 1.440, 0.24], [s * 0.328, 1.436, 0.10], [s * 0.340, 1.432, 0.0]], 0.0084), frame));
  }
  glasses.add(new Mesh(arc([[-0.028, 1.418, 0.379], [-0.012, 1.434, 0.383], [0.012, 1.434, 0.383], [0.028, 1.418, 0.379]], 0.0092), frame));
  face.add(glasses);

  const dark = new Color(0x141217);
  let current: Mouth = "smile";
  return {
    group: face,
    eyes,
    brows,
    glasses,
    setMouth(next: Mouth) {
      if (next === current) return;
      mouths[current].visible = false;
      mouths[next].visible = true;
      current = next;
    },
    /** 0 is clear glass, 1 is full sunglasses. */
    setShades(t: number) {
      lens.opacity = 0.07 + t * 0.92;
      lens.color.setRGB(1 - t * 0.985, 1 - t * 0.985, 1 - t * 0.98);
      lens.depthWrite = t > 0.6;
      frame.color.setHex(0xf3e9e4).lerp(dark, t);
      frame.opacity = 0.86 + t * 0.14;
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
  const body = new Mesh(new RoundedBoxGeometry(0.33, 0.158, 0.019, 4, 0.0095), new MeshPhysicalMaterial({ color: 0x23222b, roughness: 0.35, metalness: 0.3, clearcoat: 0.6 }));
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 148;
  const ctx = canvas.getContext("2d")!;
  drawMatch(ctx, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const screen = new Mesh(new RoundedBoxGeometry(0.312, 0.142, 0.001, 2, 0.0005), new MeshBasicMaterial({ map: texture, toneMapped: false }));
  screen.position.z = 0.0098;
  const bump = new Mesh(new RoundedBoxGeometry(0.05, 0.062, 0.008, 3, 0.004), new MeshStandardMaterial({ color: 0x35343f, roughness: 0.4 }));
  bump.position.set(0.118, 0.034, -0.0115);
  phone.add(body, screen, bump);
  for (const dy of [0.015, -0.015]) {
    const eye = new Mesh(new CircleGeometry(0.0105, 20), new MeshStandardMaterial({ color: 0x0b0b10, roughness: 0.1, metalness: 0.6 }));
    eye.position.set(0.118, 0.034 + dy, -0.0158);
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

export async function loadFigure(url = "/models/vivek.glb") {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);

  const root = new Group();
  root.add(gltf.scene);

  const bones: Record<string, Bone> = {};
  const parts: Record<string, SkinnedMesh> = {};
  const finish: Record<string, Partial<MeshPhysicalMaterial>> = {
    head: { roughness: 0.6 },
    hands: { roughness: 0.6 },
    hair: { roughness: 0.66, sheen: 0.5, sheenRoughness: 0.45, sheenColor: new Color(0x6b4630) },
    beard: { roughness: 0.85 },
    shirt: { roughness: 0.95, sheen: 0.35, sheenRoughness: 0.7, sheenColor: new Color(0xfff1df) },
    tee: { roughness: 0.95 },
    buttons: { roughness: 0.35, clearcoat: 0.5 },
    pants: { roughness: 0.95 },
    socks: { roughness: 0.95 },
    slides: { roughness: 0.5 },
    phones: { roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.3 },
  };
  gltf.scene.traverse((o: Object3D) => {
    if ((o as Bone).isBone) bones[o.name] = o as Bone;
    const mesh = o as SkinnedMesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as MeshStandardMaterial).name;
    parts[name] = mesh;
    mesh.material = new MeshPhysicalMaterial({ vertexColors: true, ...finish[name] });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
  });

  const face = buildFace();
  bones.head.add(face.group);
  // Brushed discs on the headphone cups. They live on the head bone, which sits at HEAD_Y.
  const disc = new CylinderGeometry(0.060, 0.060, 0.008, 40);
  const brushed = new MeshStandardMaterial({ color: 0x9a97a4, metalness: 0.75, roughness: 0.35 });
  const discs = [1, -1].map((s) => {
    const m = new Mesh(disc, brushed);
    const axis = new Vector3(s, -0.06, 0.05).normalize();
    m.position.set(s * 0.428, 1.4 - HEAD_Y, -0.012).addScaledVector(axis, 0.0305);
    m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), axis);
    bones.head.add(m);
    return m;
  });
  const setHeadphones = (on: boolean) => {
    parts.phones.visible = on;
    for (const d of discs) d.visible = on;
  };
  setHeadphones(false);

  const phone = buildPhone();
  root.add(phone.group);

  // A loose pair of slides for the floor: shoes come off before you sit down.
  // The geometry is quantised for skinning, so undo that with the rest pose.
  root.updateMatrixWorld(true);
  const { skeleton } = parts.slides;
  const foot = skeleton.bones.indexOf(bones.footL);
  const kicked = new Mesh(parts.slides.geometry, parts.slides.material);
  kicked.matrixAutoUpdate = false;
  kicked.matrix.multiplyMatrices(bones.footL.matrixWorld, skeleton.boneInverses[foot]);
  kicked.castShadow = true;
  const slidesOff = new Group();
  slidesOff.position.set(-0.47, 0, 0.16);
  slidesOff.rotation.y = 0.5;
  slidesOff.visible = false;
  slidesOff.add(kicked);
  root.add(slidesOff);

  return {
    root,
    bones,
    parts,
    face,
    phone,
    /** From the portfolio portrait. He only puts them on for a match. */
    setHeadphones,
    setSlides(on: boolean) {
      parts.slides.visible = on;
      slidesOff.visible = !on;
    },
    dispose() {
      root.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        (mesh.geometry as BufferGeometry).dispose();
        const mat = mesh.material as MeshBasicMaterial;
        mat.map?.dispose();
        mat.dispose();
      });
    },
  };
}
