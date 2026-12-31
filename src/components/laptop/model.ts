import {
  BoxGeometry,
  CanvasTexture,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  Shape,
  ExtrudeGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/** Rounded slab lying flat, thin edges softened. Origin at its centre. */
function slab(w: number, d: number, h: number, r: number, bevel = 0.016) {
  const x = w / 2 - bevel;
  const y = d / 2 - bevel;
  const c = r - bevel;
  const s = new Shape();
  s.moveTo(-x + c, -y);
  s.lineTo(x - c, -y);
  s.quadraticCurveTo(x, -y, x, -y + c);
  s.lineTo(x, y - c);
  s.quadraticCurveTo(x, y, x - c, y);
  s.lineTo(-x + c, y);
  s.quadraticCurveTo(-x, y, -x, y - c);
  s.lineTo(-x, -y + c);
  s.quadraticCurveTo(-x, -y, -x + c, -y);
  const g = new ExtrudeGeometry(s, { depth: h - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 14 });
  g.translate(0, 0, -(h / 2 - bevel));
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Same outline, flat, with 0..1 texture coordinates. */
function sheet(w: number, d: number, r: number) {
  const g = slab(w, d, 0.0021, r, 0.001);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, 0.5 - p.getZ(i) / d);
  return g;
}

const STICKERS: [icon: string, x: number, y: number, size: number, turn: number][] = [
  ["react/react-original", 0.145, 0.24, 210, -12],
  ["typescript/typescript-original", 0.32, 0.17, 140, 7],
  ["nextjs/nextjs-original", 0.262, 0.47, 180, 10],
  ["tailwindcss/tailwindcss-original", 0.10, 0.60, 170, -7],
  ["nodejs/nodejs-original", 0.845, 0.70, 200, 9],
  ["mongodb/mongodb-original", 0.925, 0.36, 160, -8],
  ["postgresql/postgresql-original", 0.735, 0.83, 150, -11],
  ["supabase/supabase-original", 0.80, 0.20, 150, 12],
  ["python/python-original", 0.155, 0.85, 160, 13],
  ["git/git-original", 0.36, 0.83, 130, -9],
];

const load = (src: string) =>
  new Promise<HTMLImageElement | null>((ok) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = src;
  });

/** White die-cut border: the artwork stamped around itself, then drawn on top. */
function dieCut(ctx: CanvasRenderingContext2D, draw: (c: CanvasRenderingContext2D) => void, x: number, y: number, size: number, turn: number, border = 13) {
  const pad = size * 0.4;
  const make = () => {
    const c = document.createElement("canvas");
    c.width = c.height = size + pad * 2;
    const g = c.getContext("2d")!;
    g.translate(c.width / 2, c.height / 2);
    return [c, g] as const;
  };
  const [art, a] = make();
  draw(a);
  const [white, w] = make();
  draw(w);
  w.setTransform(1, 0, 0, 1, 0, 0);
  w.globalCompositeOperation = "source-in";
  w.fillStyle = "#fff";
  w.fillRect(0, 0, white.width, white.height);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((turn * Math.PI) / 180);
  ctx.shadowColor = "rgba(20,19,24,.16)";
  ctx.shadowBlur = 5;
  for (let i = 0; i < 28; i++) {
    const t = (i / 28) * Math.PI * 2;
    ctx.drawImage(white, -white.width / 2 + Math.cos(t) * border, -white.height / 2 + Math.sin(t) * border);
  }
  ctx.shadowColor = "transparent";
  ctx.drawImage(art, -art.width / 2, -art.height / 2);
  ctx.restore();
}

async function stickerSheet(ratio: number, font: string) {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = Math.round(2048 / ratio);
  const ctx = c.getContext("2d")!;
  const { width: W, height: H } = c;
  const icons = await Promise.all(STICKERS.map(([src]) => load(`/Techicons/${src}.svg`)));
  await document.fonts?.ready;

  const words = (text: string, x: number, y: number, px: number, turn: number, bg: string, fg: string, wide = "100%") => {
    ctx.save();
    ctx.font = `650 ${px}px ${font}`;
    ctx.fontStretch = wide === "100%" ? "normal" : "condensed";
    const w = ctx.measureText(text).width + px * 0.9;
    const h = px * 1.42;
    ctx.translate(x * W, y * H);
    ctx.rotate((turn * Math.PI) / 180);
    ctx.shadowColor = "rgba(20,19,24,.18)";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.roundRect(-w / 2 - 12, -h / 2 - 12, w + 24, h + 24, 34);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 24);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, px * 0.06);
    ctx.restore();
  };

  STICKERS.forEach(([, x, y, size, turn], i) => {
    const im = icons[i];
    if (!im) return;
    dieCut(ctx, (g) => g.drawImage(im, -size / 2, -size / 2, size, size), x * W, y * H, size, turn);
  });
  words("GG", 0.60, 0.17, 88, -6, "#141318", "#ffffff");
  words("Dumka 0 km", 0.505, 0.835, 56, 4, "#ffffff", "#141318");
  words("one more match", 0.545, 0.475, 80, -7, "#a5161f", "#ffffff", "75%");

  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Bead-blasted metal: the faintest random grain, never a flat colour. */
function grain() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const px = g.createImageData(256, 256);
  for (let i = 0; i < px.data.length; i += 4) {
    px.data[i] = px.data[i + 1] = px.data[i + 2] = 118 + Math.random() * 20;
    px.data[i + 3] = 255;
  }
  g.putImageData(px, 0, 0);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.setScalar(3);
  return t;
}

/** Screen is `sw` x 2 units. Hinge is the origin; the lid group rotates about X. */
export async function buildLaptop(ratio: number, font: string) {
  const SH = 2;
  const SW = SH * ratio;
  const rim = 0.075;
  const chin = 0.12;
  const W = SW + rim * 2;
  const D = SH + rim + chin;
  const T = 0.10;
  const LT = 0.055;

  const alu = new MeshStandardMaterial({ color: 0xd2d1d5, metalness: 1, roughness: 0.4, envMapIntensity: 1.35, bumpMap: grain(), bumpScale: 0.25 });
  const dark = new MeshPhysicalMaterial({ color: 0x08080a, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.7 });
  const root = new Group();

  const base = new Mesh(slab(W, D, T, 0.13), alu);
  base.position.set(0, -T / 2, D / 2);
  base.castShadow = base.receiveShadow = true;
  root.add(base);

  // Keyboard well and keys
  const kw = W * 0.86;
  const kd = D * 0.44;
  const well = new Mesh(sheet(kw, kd, 0.05), new MeshStandardMaterial({ color: 0x141317, roughness: 0.62 }));
  well.position.set(0, 0.0012, D * 0.31);
  well.receiveShadow = true;
  root.add(well);
  const rows = [14, 14, 13, 12, 9];
  const gap = 0.028;
  const kh = (kd - gap * 6) / 5;
  const keys = new InstancedMesh(new RoundedBoxGeometry(1, 0.030, kh, 4, 0.013), new MeshStandardMaterial({ color: 0x0c0c0f, roughness: 0.52 }), rows.reduce((a, b) => a + b));
  const m = new Matrix4();
  const q = new Quaternion();
  let k = 0;
  rows.forEach((n, r) => {
    const z = D * 0.31 - kd / 2 + gap + kh / 2 + r * (kh + gap);
    const wide = r === 4 ? 4.4 : 1;
    const u = (kw - gap * (n + 1)) / (n - 1 + wide);
    let x = -kw / 2 + gap;
    for (let i = 0; i < n; i++) {
      const w = u * (r === 4 && i === 4 ? wide : 1);
      keys.setMatrixAt(k++, m.compose(new Vector3(x + w / 2, 0.012, z), q, new Vector3(w, 1, 1)));
      x += w + gap;
    }
  });
  keys.castShadow = keys.receiveShadow = true;
  root.add(keys);
  const pad = new Mesh(sheet(W * 0.40, D * 0.30, 0.06), new MeshStandardMaterial({ color: 0xc4c4ca, metalness: 1, roughness: 0.27, envMapIntensity: 1.2 }));
  pad.position.set(0, 0.0012, D * 0.755);
  root.add(pad);
  const notch = new Mesh(new RoundedBoxGeometry(W * 0.16, 0.03, 0.05, 3, 0.012), new MeshStandardMaterial({ color: 0x98989f, metalness: 1, roughness: 0.42 }));
  notch.position.set(0, -0.004, D - 0.004);
  root.add(notch);
  const hinge = new Mesh(new RoundedBoxGeometry(W * 0.80, 0.05, 0.06, 3, 0.024), dark);
  hinge.position.set(0, -0.012, 0.012);
  root.add(hinge);

  // Lid, authored closed: outer face up, screen facing down
  const lid = new Group();
  lid.position.set(0, 0.006, 0);
  const shell = new Mesh(slab(W, D, LT, 0.13), alu);
  shell.position.set(0, LT / 2, D / 2);
  shell.castShadow = true;
  lid.add(shell);
  const art = new Mesh(sheet(W, D, 0.13), new MeshPhysicalMaterial({ map: await stickerSheet(W / D, font), transparent: true, roughness: 0.6, envMapIntensity: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }));
  art.position.set(0, LT + 0.0012, D / 2);
  lid.add(art);
  const bezel = new Mesh(slab(W - 0.02, D - 0.02, 0.008, 0.12, 0.003), dark);
  bezel.position.set(0, -0.001, D / 2);
  lid.add(bezel);
  const screen = new Mesh(new PlaneGeometry(SW, SH), new MeshBasicMaterial({ color: 0x050407 }));
  screen.rotation.x = Math.PI / 2;
  screen.position.set(0, -0.0062, chin + SH / 2);
  lid.add(screen);
  const lens = new Mesh(new BoxGeometry(0.028, 0.002, 0.028), new MeshBasicMaterial({ color: 0x23303f }));
  lens.position.set(0, -0.006, chin + SH + rim / 2);
  lid.add(lens);
  root.add(lid);

  return { root, lid, screen, SW, SH, W, D, chin };
}
