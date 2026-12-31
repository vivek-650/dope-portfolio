import {
  DirectionalLight,
  HemisphereLight,
  NeutralToneMapping,
  PCFShadowMap,
  PMREMGenerator,
  SRGBColorSpace,
  WebGLRenderer,
  type Scene,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export function makeRenderer(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}

/** Soft studio light: warm key from the front left, cool rim from behind. */
export function studio(renderer: WebGLRenderer, scene: Scene) {
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.45;
  pmrem.dispose();

  const key = new DirectionalLight(0xfff1e2, 2.1);
  key.position.set(-1.6, 3.2, 2.8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.018;
  Object.assign(key.shadow.camera, { left: -1, right: 1, top: 1.6, bottom: -1, near: 0.5, far: 8 });
  key.target.position.set(0, 0.9, 0);

  const rim = new DirectionalLight(0xbfd4ff, 1.8);
  rim.position.set(2.2, 2.4, -2.2);
  rim.target.position.set(0, 1, 0);

  const sky = new HemisphereLight(0xffffff, 0xe9c9c0, 0.6);
  scene.add(key, key.target, rim, rim.target, sky);
  return { key, rim, sky, env };
}
