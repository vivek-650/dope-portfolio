"use client";

import { useEffect, useRef, useState } from "react";
import type { PerspectiveCamera as Cam } from "three";
import { getPhase, setPhase, usePhase } from "@/lib/stage";

const { min, max, sin, cos, tan, PI, exp } = Math;
const rad = (d: number) => (d * PI) / 180;
const clamp01 = (t: number) => min(1, max(0, t));
const inOut = (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2);
const outSoft = (t: number) => 1 - (1 - t) ** 4;

const OPEN_FOR = 4.5; // seconds
const CLOSE_FOR = 3.4;
const LID_LOW = 21; // half closed
const LID_UP = 107;
const FOV = 26;

type Shot = { yaw: number; elev: number; dist: number; y: number; z: number };

/** matrix3d that maps a w by h box onto four screen points (tl, tr, br, bl). */
function homography(w: number, h: number, p: [number, number][]) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const k = (dx1 * sy - sx * dy1) / det;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + k * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + k * y3;
  const n = (v: number) => v.toFixed(9);
  return `matrix3d(${n(a / w)},${n(d / w)},0,${n(g / w)},${n(b / h)},${n(e / h)},0,${n(k / h)},0,0,1,0,${n(x0)},${n(y0)},0,1)`;
}

/**
 * The laptop itself is WebGL, but its screen is the real page: the live DOM is
 * projected onto the lid every frame. When the camera arrives the projection
 * is the identity, so there is no cut between the film and the site.
 */
export default function Laptop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phase = usePhase();
  const [run, setRun] = useState<"none" | "opening" | "closing" | "closed">("none");
  const skip = useRef(false);

  useEffect(() => {
    if (document.documentElement.dataset.intro === "wait") {
      setPhase("intro");
      setRun("opening");
    }
  }, []);

  useEffect(() => {
    if (phase === "closing" && run === "none") setRun("closing");
  }, [phase, run]);

  useEffect(() => {
    if (run !== "opening" && run !== "closing") return;
    const canvas = canvasRef.current!;
    const root = document.documentElement;
    const stage = document.getElementById("stage")!;
    const shade = document.getElementById("stage-shade")!;
    let raf = 0;
    let dead = false;
    let cleanup = () => {};
    skip.current = false;

    const release = () => {
      const top = stage.scrollTop;
      stage.removeAttribute("style");
      shade.removeAttribute("style");
      delete root.dataset.intro;
      delete root.dataset.stage;
      scrollTo({ top, behavior: "instant" });
    };

    (async () => {
      const [T, { studio }, { buildLaptop }] = await Promise.all([import("three"), import("@/components/mini/light"), import("./model")]);
      if (dead) return;
      let vw = root.clientWidth;
      let vh = innerHeight;
      const ratio = min(1.78, max(1.5, vw / vh));
      const font = getComputedStyle(document.body).fontFamily;

      const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
      renderer.toneMapping = T.NeutralToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFShadowMap;
      renderer.setPixelRatio(min(devicePixelRatio || 1, 2));
      const scene = new T.Scene();
      const { key, rim, env } = await studio(renderer, scene);
      key.position.set(-3.2, 6, 4.5);
      Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 16 });
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.radius = 12;
      key.shadow.normalBias = 0.03;
      key.intensity = 1.7;
      rim.intensity = 0.9;
      scene.environmentIntensity = 0.8;

      const mac = await buildLaptop(ratio, font);
      if (dead) return renderer.dispose();
      scene.add(mac.root);
      const floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: 0.2, color: 0x0c0b0e }));
      floor.rotation.x = -PI / 2;
      floor.position.y = -0.112;
      floor.receiveShadow = true;
      scene.add(floor);
      // The soft dark edge where metal meets the desk.
      const pool = document.createElement("canvas");
      pool.width = pool.height = 512;
      const ink = pool.getContext("2d")!;
      ink.shadowColor = "#000";
      ink.shadowOffsetX = 1024; // only the shadow lands on the canvas
      for (const [grow, blur, alpha] of [[0, 90, 0.26], [4, 34, 0.32], [6, 12, 0.34]] as const) {
        ink.globalAlpha = alpha;
        ink.shadowBlur = blur;
        ink.fillRect(-1024 + 112 - grow, 112 - grow, 288 + grow * 2, 288 + grow * 2);
      }
      const ground = new T.Mesh(
        new T.PlaneGeometry((mac.W * 512) / 288, (mac.D * 512) / 288),
        new T.MeshBasicMaterial({ map: new T.CanvasTexture(pool), transparent: true, depthWrite: false, toneMapped: false }),
      );
      ground.rotation.x = -PI / 2;
      ground.position.set(0.04, -0.111, mac.D / 2 + 0.05);
      scene.add(ground);
      const spill = new T.PointLight(0xffffff, 0, 5, 1.2);
      scene.add(spill);

      const cam: Cam = new T.PerspectiveCamera(FOV, vw / vh, 0.05, 60);

      // The page is fitted inside the screen; its paper colour covers the rest.
      let pageW = 0;
      let pageH = 0;
      const measure = () => {
        vw = root.clientWidth;
        vh = innerHeight;
        renderer.setSize(vw, vh, false);
        cam.aspect = vw / vh;
        cam.updateProjectionMatrix();
        [pageW, pageH] = vw / vh > mac.SW / mac.SH ? [mac.SW, (mac.SW * vh) / vw] : [(mac.SH * vw) / vh, mac.SH];
      };
      measure();
      addEventListener("resize", measure);

      const wide = vw / vh;
      // Far enough back to see the whole machine, whatever the window's shape.
      const far = max(6.6, 2.35 / tan(rad(FOV / 2)) / min(1, wide / 1.32));
      const start: Shot = { yaw: -26, elev: 37, dist: far * 1.02, y: 0.15, z: 1.05 };
      const beat: Shot = { yaw: -9, elev: 13, dist: far * 1.0, y: 0.86, z: 0.55 };
      const up = rad(LID_UP);
      const arm = mac.chin + mac.SH / 2;
      const end: Shot = { yaw: 0, elev: LID_UP - 90, dist: 0, y: sin(up) * arm + 0.006 - cos(up) * 0.0062, z: cos(up) * arm + sin(up) * 0.0062 };
      const corner = new T.Vector3();

      const closing = run === "closing";
      const top = closing ? scrollY : 0;
      root.dataset.stage = "on";
      Object.assign(stage.style, { position: "fixed", inset: "0", height: `${vh}px`, overflow: "hidden", transformOrigin: "0 0", willChange: "transform", zIndex: "80", visibility: "hidden" });
      stage.scrollTop = top;
      delete root.dataset.intro;

      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
      const mix = (a: Shot, b: Shot, t: number): Shot => ({ yaw: lerp(a.yaw, b.yaw, t), elev: lerp(a.elev, b.elev, t), dist: a.dist * (b.dist / a.dist) ** t, y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });

      /** Everything on screen is a function of p, so closing is opening in reverse. */
      const draw = (p: number, idle: number) => {
        const lift = clamp01((p - 0.10) / 0.40);
        const settle = lift * PI * 2.2;
        const swing = lift <= 0 ? 0 : lift >= 1 ? 1 : 1 - exp(-4.6 * lift) * cos(settle) * (1 - lift) ** 0.6;
        const angle = lerp(LID_LOW + sin(idle * 1.5) * 0.7, LID_UP, swing);
        mac.lid.rotation.x = -rad(angle);

        end.dist = pageH / 2 / tan(rad(FOV / 2));
        const orbit = inOut(clamp01((p - 0.04) / 0.60));
        const push = inOut(clamp01((p - 0.42) / 0.58));
        const s = mix(mix(start, beat, orbit), end, push);
        cam.position.set(
          sin(rad(s.yaw)) * cos(rad(s.elev)) * s.dist,
          s.y + sin(rad(s.elev)) * s.dist,
          s.z + cos(rad(s.yaw)) * cos(rad(s.elev)) * s.dist,
        );
        cam.lookAt(0, s.y, s.z);
        cam.updateMatrixWorld();
        mac.root.updateMatrixWorld(true);

        const wake = outSoft(clamp01((p - 0.20) / 0.26));
        spill.position.set(0, 0.75, 0.75);
        spill.intensity = wake * 0.5;

        // Project the page. PlaneGeometry's +Y points away from the hinge.
        const pts = ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([sx, sy]): [number, number] => {
          corner.set((sx * pageW) / 2, (sy * pageH) / 2, 0).applyMatrix4(mac.screen.matrixWorld).project(cam);
          return [((corner.x + 1) / 2) * vw, ((1 - corner.y) / 2) * vh];
        });
        const area = (pts[1][0] - pts[0][0]) * (pts[3][1] - pts[0][1]) - (pts[3][0] - pts[0][0]) * (pts[1][1] - pts[0][1]);
        if (area < 40) stage.style.visibility = "hidden";
        else {
          stage.style.visibility = "visible";
          stage.style.transform = homography(vw, vh, pts);
          const bx = ((mac.SW / pageW - 1) / 2) * vw + 1;
          const by = ((mac.SH / pageH - 1) / 2) * vh + 1;
          const lit = `color-mix(in srgb, var(--paper) ${(wake * 100).toFixed(1)}%, #08060a)`;
          stage.style.background = wake < 0.03 ? "#08060a" : "";
          // Each shadow is a copy of the page's own box, so step outwards until the lid is covered.
          const spread = (d: number, size: number) => Array.from({ length: Math.ceil(d / size) }, (_, i) => min(d, (i + 1) * size * 0.98));
          stage.style.boxShadow = [...spread(bx, vw).flatMap((d) => [`${d}px 0 0 0 ${lit}`, `-${d}px 0 0 0 ${lit}`]), ...spread(by, vh).flatMap((d) => [`0 ${d}px 0 0 ${lit}`, `0 -${d}px 0 0 ${lit}`])].join(",");
          shade.style.opacity = String(1 - wake);
        }
        renderer.render(scene, cam);
      };

      let p = closing ? 1 : 0;
      let idle = 0;
      let rate = 1;
      draw(p, 0);
      canvas.style.opacity = "1";
      let last = performance.now();
      const loop = (now: number) => {
        if (dead) return;
        const dt = min(0.05, (now - last) / 1000);
        last = now;
        idle += dt;
        if (skip.current) rate = min(5, rate + dt * 14);
        p = closing ? max(0, p - (dt * rate) / CLOSE_FOR) : min(1, p + (dt * rate) / OPEN_FOR);
        draw(p, idle);
        if (!closing && p >= 1) {
          release();
          canvas.style.opacity = "0";
          setRun("none");
          setPhase("open");
          return;
        }
        if (closing && p <= 0) {
          setRun("closed");
          setPhase("closed");
          return;
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);

      cleanup = () => {
        removeEventListener("resize", measure);
        env.dispose();
        scene.traverse((o) => {
          const mesh = o as import("three").Mesh;
          mesh.geometry?.dispose();
          for (const mat of [mesh.material].flat().filter(Boolean)) {
            (mat as import("three").MeshBasicMaterial).map?.dispose();
            mat.dispose();
          }
        });
        renderer.dispose();
      };
    })().catch(() => {
      // No film, no problem: just show the page.
      release();
      setRun("none");
      setPhase("open");
    });

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, [run]);

  // Any sign of impatience speeds it up.
  useEffect(() => {
    if (run !== "opening" && run !== "closing") return;
    const hurry = () => (skip.current = true);
    const events = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
    events.forEach((e) => addEventListener(e, hurry, { passive: true }));
    return () => events.forEach((e) => removeEventListener(e, hurry));
  }, [run]);

  const reopen = () => {
    const stage = document.getElementById("stage");
    if (stage) stage.scrollTop = 0;
    scrollTo({ top: 0, behavior: "instant" });
    setPhase("intro");
    setRun("opening");
  };

  if (run === "none" && getPhase() !== "intro") return null;

  return (
    <div className="laptop-film">
      <canvas ref={canvasRef} aria-hidden style={{ opacity: 0 }} />
      {run === "closed" && (
        <div className="laptop-bye">
          <p>That&apos;s me. Thanks for visiting.</p>
          <button type="button" className="btn" onClick={reopen} autoFocus>
            Open it again
          </button>
        </div>
      )}
    </div>
  );
}
