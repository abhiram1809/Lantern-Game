import { NightSave } from '../engine/Save.js';
import { Rage } from './Rage.js';
import { createRing } from '../characters/Characters.js';
import { WilliamChapter } from './William.js';
import { CryptChapter } from './Crypt.js';
import { RemembranceChapter } from './Remembrance.js';

// Part Ten, "Blackest Night" (the user's go, 2026-12-06, from my outline of the day before): Geoff Johns's Blackest Night
// (Green Lantern vol. 4 #43-52, Blackest Night #0-8), Green Lantern only. Act One, Rise: Black Hand's origin (the cold open,
// story/William.js), the dead rising in the Corps' crypt on Oa and Scar's betrayal (story/Crypt.js), Coast City's day of
// remembrance and Indigo-1 (story/Remembrance.js); Act Two, Indigo-1 and the leaders of the Corps; Act Three, Coast City,
// Nekron, the white light. Listed in engine/Save.js as each chapter is built. The dead are FearCorps' fifth side
// (enemies/FearCorps.js, 'death').
export class Night extends Rage {
  get save() { return NightSave; }

  steps() {
    return {
      william: () => this.handRises(),
      crypt: () => this.crypt(),
      remembrance: () => this.remembrance(),
    };
  }

  async prepare(id) {
    const { ui, player } = this;
    if (id === 'william') await this.buildWilliam((k, x) => ui.loadStage(k, x)); // (the street, the basement, Ryut)
    if (id === 'crypt') await this.buildCrypt((k, x) => ui.loadStage(k, x)); // (the crypt under Oa, the Corps, the Guardians, the dead)
    if (id === 'remembrance') await this.buildRemembrance((k, x) => ui.loadStage(k, x)); // (Coast City, the memorial park's new graves, its people, the dead, Indigo-1)
    ui.clock(this.save.info(id).clock);
    this.ring = createRing();
    this.attachRing(this.ring, this.hal);
    this.powers.ring = this.ring;
    Object.assign(this.powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    player.setTired(0);
    this.lanternUp();
  }
}

Object.assign(Night.prototype, WilliamChapter, CryptChapter, RemembranceChapter);
