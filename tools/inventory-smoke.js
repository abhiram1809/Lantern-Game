// Runs in an isolated Playwright context, never against a player's save.
import * as THREE from 'three';
import { LifeSave } from '../src/engine/Save.js';
import { Activity, distanceLabel } from '../src/story/Activity.js';
import { Life } from '../src/story/Life.js';
import { Inventory } from '../src/story/Inventory.js';
import { InventoryUI } from '../src/ui/Inventory.js';
import { RingPowers } from '../src/powers/RingPowers.js';
import { Roam } from '../src/story/Roam.js';
import { PRODUCTS, shapeOf } from '../src/city/Stock.js';
import { loadProps } from '../src/props/Props.js';
import { caseItem } from '../src/story/Shopping.js';

export async function checkInventory() {
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const story = {
    activity: new Activity(LifeSave), playerActive: true, engine: {},
    player: { control: true, flying: true, vel: new THREE.Vector3(3, 4, 0) },
    current: { scene: new THREE.Scene() },
  };
  const powers = Object.create(RingPowers.prototype);
  powers.live = [];
  powers.onConstruct = () => story.activity.add(story.life, 'constructs');
  LifeSave.update(d => { d.tally = { flown: 10, constructs: 2 }; });
  powers.addConstruct({});
  story.activity.tick(story, 2);
  story.drv = { enabled: true, speed: -12 };
  story.activity.tick(story, 1);
  story.activity.flush();
  story.activity.flush();
  check(LifeSave.load().money == null, 'activity initialized the wallet');
  const life = story.life = new Life(story);
  check(life.count('flown') === 20 && distanceLabel(20) === '20 m', 'short flights');
  check(life.count('driven') === 12 && life.count('constructs') === 3, 'story counters');
  const inv = story.inventory = new Inventory(story);
  inv.add({key: 'flashlight'});
  inv.add({key: caseItem('An espresso')}, 2);
  Roam.prototype.toggleFlashlight.call(story);
  check(story.flashlight?.isSpotLight, 'flashlight on');
  Roam.prototype.toggleFlashlight.call(story);
  check(!story.flashlight && !story.current.scene.children.length, 'flashlight off');
  powers.addConstruct({});
  story.activity.flush(life);
  check(new Life(story).count('constructs') === 4 && new Inventory(story).count('coffeeCup') === 2, 'reload inventory and activity');
  const names = ['daily_key', 'daily_bag', 'daily_cup', 'daily_light'];
  await loadProps(names);
  for (const key of ['flashlight', 'coffeeCup']) {
    const p = PRODUCTS[key], shape = shapeOf(p);
    check(shape.parts.length && shape.dims.every((v,i) => Math.abs(v-p.size[i]) < 0.01), key + ' shelf dimensions');
  }
  const ui = Object.create(InventoryUI.prototype);
  story.engine.renderer = new THREE.WebGLRenderer();
  Object.assign(ui, {story, thumbs: new Map()});
  for (const name of names) check(ui.thumb(name)?.startsWith('data:image/'), name + ' thumbnail');
  story.engine.renderer.dispose();
  return 'story, free roam, reload, four props and flashlight';
}
