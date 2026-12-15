// Small isolated block for checking the real city shaders without advancing a save.
import { CityLife } from '../src/story/CityLife.js';
import * as THREE from 'three';
import { Batch, cityMaterials, cityU } from '../src/city/Kit.js';
import { tower } from '../src/city/Tower.js';
import { building } from '../src/city/Building.js';
import { pbrMaterial, glowTexture } from '../src/fx/Textures.js';
import { CityStream, shopSpill } from '../src/city/Stream.js';
import { Gulls, beaconMaterial } from '../src/city/CoastAir.js';
import { SignPages } from '../src/city/Signs.js';
import { seeded } from '../src/city/Plan.js';
import { ktx2Support } from '../src/engine/Ktx2.js';

function checkWalkers() {
  const e = { len: 40, cross: true }, a = { x:0,z:0 }, b = { x:40,z:0 };
  const gestures = [];
  const walker = (from,to,z) => ({
    state:'roam', kind:'roamer', active:true, rm:{ from,to,e,u:20 }, pos:new THREE.Vector3(20,0,z),
    lane:.7, offset:.7, speed:1.2, anim:{ gesture: g => gestures.push(g) },
  });
  const one = walker(a,b,.7), two = walker(b,a,-.7);
  const city = Object.assign(Object.create(CityLife.prototype), {
    t:0, people:[one,two], story:{ player:{ position:new THREE.Vector3(-50,0,0) } },
  });
  city.meetWalkers(() => 0);
  if (one.chat) throw Error('Walkers stopped in a crossing');
  e.cross = false;
  city.meetWalkers(() => 0);
  city.t = 1.5;
  for (const p of city.people) if (city.roam(p,.016,70,false).speed !== 0) throw Error('Missed conversation');
  if (gestures.join() !== 'beat,nod') throw Error('Missing conversation gestures');
  two.trapped = {};
  if (!city.roam(one,.016,70,false).speed || one.chat || two.chat) throw Error('Conversation blocks rescue');
}

export async function checkCity() {
  checkWalkers();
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
  ctx.signs = new SignPages(renderer,ctx.mats,{ compress:false });
  ctx.shops = []; ctx.beacons = [];
  for (let i = -2; i <= 2; i++) {
    tower(ctx, { at: { x: i * 26 - 11, z: -23 }, yaw: 0, w: 22, d: 18, floors: 10 + i, crown: i === -1 ? 'mast' : i ? 'flat' : 'stepped' });
  }
  for (let i = -1; i <= 1; i++) {
    building(ctx, { at: { x: i * 15 - 7, z: 0 }, yaw: 0, w: 14, d: 12, floors: 3 + i,
      back: false, ac: 0.5, shops: [{ x0:.4, x1:13.6, awning: i === 0 ? 1 : undefined, door:'centre',
        sign:{ text:['Golden Wok','Marina Bakery','Buena Vista'][i+1], sub:['Chinese Food','Bread · Cakes · Coffee','Pizza'][i+1],
          style:'lightbox', bg:['#a63626','#204f4b','#293156'][i+1], fg:'#ffe6b3', font:'serif' } }], color: [0xe2c098, 0xbcc4bf, 0xe8d5b7][i + 1] });
  }
  if (ctx.shops.length !== 3 || !ctx.beacons.length || ctx.signs.cache.size < 5) throw Error('Missing shop or mast details');
  const beacon = beaconMaterial();
  scene.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(ctx.beacons),beacon));
  const gulls = new Gulls(scene,{ x1:-18, z:-45 },0);
  gulls.update(0,camera,0);
  const before = gulls.left.instanceMatrix.array.slice();
  gulls.update(.24,camera,0);
  if (before.every((v,i) => v === gulls.left.instanceMatrix.array[i])) throw Error('Static gull flock');
  ctx.mats.pavement = pbrMaterial('concrete_pavement', { repeat:[1/3,1/3], tint:new THREE.Color(1.08,1.05,1) });
  ctx.pads = [];
  const block = { x0:-22,x1:22,z0:-12,z1:0,north:true,west:false,east:false,j:1,r:1,seed:47,relief:0 };
  CityStream.prototype.street.call({},ctx,block,[]);
  const spill = new THREE.MeshBasicMaterial({
    map:glowTexture('rgba(255,255,255,1)','rgba(255,255,255,0.3)'), color:new THREE.Color(.63,.56,.49),
    vertexColors:true, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
  });
  for (const s of ctx.shops) scene.add(new THREE.Mesh(shopSpill(block,s),spill));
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
  while (maps.some(t => !t.mipmaps.length) || ctx.signs.pages.some(p => p.pending)) {
    if (performance.now() - start > 45000) throw Error('Timed out loading city textures');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  ctx.signs.flush();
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
  for (const [i,night] of [0,1,0,1].entries()) {
    if (i >= 2) {
      camera.position.set(11, 1.85, 9);
      camera.lookAt(-2, 3.1, 0);
    }
    spill.opacity = night * .8;
    beacon.uniforms.night.value = night;
    gulls.update(.2,camera,night);
    if (gulls.bodies.visible === !!night) throw Error('Gull visibility');
    ctx.mats.lamp.emissiveIntensity = night * 1.8;
    for (const m of ctx.signs.litMats) m.emissiveIntensity = .08 + night * 1.1;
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
