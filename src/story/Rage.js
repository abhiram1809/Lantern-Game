import { RageSave } from '../engine/Save.js';
import { Fear } from './Fear.js';
import { createRing } from '../characters/Characters.js';
import { ConvoyChapter } from './Convoy.js';
import { StrayChapter } from './Stray.js';
import { RemnantsChapter } from './Remnants.js';
import { VerdictChapter } from './Verdict.js';
import { OdymChapter } from './Odym.js';
import { BloodlakeChapter } from './Bloodlake.js';
import { RedringChapter } from './Redring.js';
import { HopeChapter } from './Hope.js';
import { InterludeChapter } from './Interlude.js';
import { VegaChapter } from './Vega.js';
import { OkaaraChapter } from './Okaara.js';
import { AvariceChapter } from './Avarice.js';
import { StingChapter } from './Sting.js';
import { OrangeKit } from './Orange.js';

// Part Nine, "Rage" (the user's pick, 2026-11-28, from my pitch the same day; the name is mine). Its first act is Geoff
// Johns's "Rage of the Red Lanterns" (Green Lantern vol. 4 #26-28, Final Crisis: Rage of the Red Lanterns, #36-38): Laira
// expelled from the Corps and chosen by a red ring, Sinestro taken from his escort by Atrocitus, Saint Walker and the
// Blue Lanterns on Odym, Ysmault, Laira killed, a red ring on Hal and a blue one to free him. Its second is "Agent
// Orange" (#39-42): Larfleeze, Okaara, the blue ring that won't come off. Ours: a Coast City cold open (Dex-Starr) and an
// interlude between the acts (the user's go for both, 2026-11-28). Sayd is in, from the user's model. Black Hand is
// Part Ten's. The chapters are built out of order (the convoy, then the cold open: story/Stray.js) and listed in
// engine/Save.js as each is built.
export class Rage extends Fear {
  get save() { return RageSave; }

  steps() {
    return {
      stray: () => this.stray(),
      remnants: () => this.remnants(),
      verdict: () => this.verdict(),
      convoy: () => this.convoy(),
      odym: () => this.odym(),
      bloodlake: () => this.bloodlake(),
      redring: () => this.redring(),
      hope: () => this.hope(),
      interlude: () => this.interlude(),
      vega: () => this.vega(),
      okaara: () => this.okaara(),
      avarice: () => this.avarice(),
      ryut: () => this.ryut(),
    };
  }

  async prepare(id) {
    const { ui, player } = this;
    if (id === 'stray') {
      // Coast City at night, the cat, the two men and their wagon, the bridge's span made, compiled before the first picture
      await this.buildStray((k, x) => ui.loadStage(k, x));
    }
    if (id === 'remnants') await this.buildRemnants((k, x) => ui.loadStage(k, x)); // (Varva, Laira, Amon Sur)
    if (id === 'verdict') await this.buildVerdict((k, x) => ui.loadStage(k, x)); // (the Hall with the Corps, the way home)
    if (id === 'convoy') {
      // the lane to Korugar, the escort, the cage, both Corps' pools and Atrocitus, compiled before the first picture
      await this.buildConvoy((k, x) => ui.loadStage(k, x));
    }
    if (id === 'odym') await this.buildOdym((k, x) => ui.loadStage(k, x)); // (the plateau over the clouds, Walker, Sayd, Ganthet)
    if (id === 'bloodlake') await this.buildRedring((k, x) => ui.loadStage(k, x)); // (Ysmault's lake of blood, the Reds, Sinestro; the next chapter's constructs with it)
    if (id === 'redring') await this.buildRedring((k, x) => ui.loadStage(k, x));
    if (id === 'hope') await this.buildHope((k, x) => ui.loadStage(k, x)); // (Odym, Warth, Walker's new ring; Oa and the Guardians)
    if (id === 'interlude') await this.buildInterlude((k, x) => ui.loadStage(k, x)); // (the field and the town)
    if (id === 'vega') await this.buildVega((k, x) => ui.loadStage(k, x)); // (the Hall with the Corps, Stel, Scar; the Vega system, the squad, the Orange Lanterns)
    if (id === 'okaara') await this.buildOkaara((k, x) => ui.loadStage(k, x)); // (Okaara and its hoard, the squad, Larfleeze, the palace, the origin's figures)
    if (id === 'avarice') await this.buildAvarice((k, x) => ui.loadStage(k, x)); // (the palace again, Ophidian, Laira's vision, Larfleeze armed)
    if (id === 'ryut') await this.buildSting((k, x) => ui.loadStage(k, x)); // (Ryut, Ash and Saarek, the black battery, the hands)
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

Object.assign(Rage.prototype, ConvoyChapter, StrayChapter, RemnantsChapter, VerdictChapter, OdymChapter, BloodlakeChapter, RedringChapter, HopeChapter, InterludeChapter, VegaChapter, OkaaraChapter, AvariceChapter, StingChapter, OrangeKit);
