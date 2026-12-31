import {
  DirectionalLight,
  EquirectangularReflectionMapping,
  NeutralToneMapping,
  PCFShadowMap,
  PMREMGenerator,
  SRGBColorSpace,
  WebGLRenderer,
  type Scene,
} from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

export function makeRenderer(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}

/** Lit by a real photo studio (Poly Haven, CC0), plus one lamp that casts the shadow. */
export async function studio(renderer: WebGLRenderer, scene: Scene) {
  const photo = await new HDRLoader().loadAsync("/models/studio.hdr");
  photo.mapping = EquirectangularReflectionMapping;
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(photo).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.8;
  pmrem.dispose();
  photo.dispose();

  const key = new DirectionalLight(0xfff3e6, 1.9);
  key.position.set(-1.7, 3.6, 2.8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.010;
  Object.assign(key.shadow.camera, { left: -1.05, right: 1.05, top: 1.35, bottom: -1.2, near: 0.5, far: 8 });
  key.target.position.set(0, 0.95, 0);

  const rim = new DirectionalLight(0xffffff, 1.5);
  rim.position.set(2.2, 2.6, -2.2);
  rim.target.position.set(0, 1.1, 0);

  scene.add(key, key.target, rim, rim.target);
  return { key, rim, env };
}
