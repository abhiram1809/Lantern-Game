// Small isolated block for checking the real city shaders without advancing a save.
import * as THREE from 'three';
import { Batch, cityMaterials, cityU } from '../src/city/Kit.js';
import { tower } from '../src/city/Tower.js';
import { building } from '../src/city/Building.js';
import { CityStream } from '../src/city/Stream.js';
import { seeded } from '../src/city/Plan.js';
import { ktx2Support } from '../src/engine/Ktx2.js';

export async function checkCity() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(900, 540);
  ktx2Support(renderer);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(51, 5 / 3, 0.2, 1000);
  const light = new THREE.DirectionalLight(0xffedd7, 3.3);
  light.position.set(12, 18, 7);
  renderer.shadowMap.enabled = true;
  light.castShadow = true;
  light.position.multiplyScalar(4);
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 210 });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.normalBias = 0.04;
  const ambient = new THREE.HemisphereLight(0xc6dfff, 0x897564, 1.45);
  scene.add(light, ambient);
  const ctx = { batch: new Batch(), mats: cityMaterials(), rnd: seeded(47), props: false, solids: [], parapets: [], lamps: [], objects: [] };
  for (let i = -2; i <= 2; i++) {
    tower(ctx, { at: { x: i * 26 - 11, z: -23 }, yaw: 0, w: 22, d: 18, floors: 10 + i, crown: i ? 'flat' : 'stepped' });
  }
  for (let i = -1; i <= 1; i++) {
    building(ctx, { at: { x: i * 15 - 7, z: 0 }, yaw: 0, w: 14, d: 12, floors: 3 + i,
      back: false, ac: 0.5, groundWindows: [2, 5, 9, 12], color: [0xe2c098, 0xbcc4bf, 0xe8d5b7][i + 1] });
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({color: 0x777573}));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.position.y = -0.02;
  scene.add(ground);
  const group = ctx.batch.build(ctx.mats);
  const maps = Array.from(ctx.batch.parts.keys()).flatMap(key => {
    const mat = ctx.mats[key];
    return [mat.map, mat.normalMap, mat.roughnessMap].filter(t => t?.isCompressedTexture);
  });
  const start = performance.now();
  while (maps.some(t => !t.mipmaps.length)) {
    if (performance.now() - start > 45000) throw Error('Timed out loading city textures');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  scene.add(group);
  const far = Object.create(CityStream.prototype);
  far.root = new THREE.Group();
  far.index = { boxes: [{ x0: -13, x1: 13, z0: -20, z1: 0, y0: 0, y1: 65,
    spec: { at: { y: 0 }, kind: 'tower', lobby: 6, fh: 3.8, glass: 0x678398, crown: 'mast' } }] };
  far.buildFar();
  far.root.position.z = -far.far.position.z - 90;
  scene.add(far.root);
  camera.position.set(23, 8, 34);
  camera.lookAt(0, 14, -5);
  const gl = renderer.getContext(), samples = [];
  const frames = [];
  for (const night of [0, 1]) {
    cityU.uNight.value = night;
    light.intensity = night ? 0.16 : 3.3;
    ambient.intensity = night ? 0.2 : 1.45;
    scene.background = new THREE.Color(night ? 0x172039 : 0x88b7df);
    renderer.render(scene, camera);
    const pixels = new Uint8Array(128 * 128 * 4);
    gl.readPixels(386, 206, 128, 128, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const colors = new Set(new Uint32Array(pixels.buffer));
    if (colors.size < 24 || gl.getError() || gl.isContextLost()) throw Error('Invalid city render');
    samples.push(colors.size);
    frames.push(renderer.domElement.toDataURL('image/png').split(',')[1]);
  }
  const triangles = renderer.info.render.triangles;
  renderer.dispose();
  return { triangles, samples, frames };
}
