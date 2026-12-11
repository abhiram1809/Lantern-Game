import { NightSave } from '../engine/Save.js';
import { Rage } from './Rage.js';
import { createRing } from '../characters/Characters.js';
import { WilliamChapter } from './William.js';
import { CryptChapter } from './Crypt.js';
import { RemembranceChapter } from './Remembrance.js';
import { KeptChapter } from './Kept.js';
import { ArinChapter } from './Arin.js';
import { LairaChapter } from './Laira.js';
import { WalkerChapter } from './Walker.js';
import { LarfleezeChapter } from './Larfleeze.js';
import { NekronChapter } from './Nekron.js';
import { EntityChapter } from './Entity.js';
import { VesselChapter } from './Vessel.js';
import { PastChapter } from './Past.js';
import { WhiteChapter } from './White.js';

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
      kept: () => this.keptOnZamaron(),
      arin: () => this.arinOnKorugar(),
      laira: () => this.lairaOnYsmault(),
      walker: () => this.walkerOnOdym(),
      larfleeze: () => this.larfleezeOnOkaara(),
      nekron: () => this.nekronComes(),
      entity: () => this.entityRises(),
      vessel: () => this.vesselChosen(),
      white: () => this.whiteLanterns(),
    };
  }

  async prepare(id) {
    const { ui, player } = this;
    if (id === 'william') await this.buildWilliam((k, x) => ui.loadStage(k, x)); // (the street, the basement, Ryut)
    if (id === 'crypt') await this.buildCrypt((k, x) => ui.loadStage(k, x)); // (the crypt under Oa, the Corps, the Guardians, the dead)
    if (id === 'remembrance') await this.buildRemembrance((k, x) => ui.loadStage(k, x)); // (Coast City, the memorial park's new graves, its people, the dead, Indigo-1)
    if (id === 'kept') await this.buildKept((k, x) => ui.loadStage(k, x)); // (Zamaron: the valley, the garden of the Kept, the citadel; Carol, Sinestro and his Corpsmen, Indigo-1, the dead)
    if (id === 'arin') await this.buildArin((k, x) => ui.loadStage(k, x)); // (Korugar at night, the statue down; Sinestro, Carol, Indigo-1; Abin and Arin Sur and the city's dead)
    if (id === 'white') await this.buildWhite((k, x) => ui.loadStage(k, x)); // (the island and the galaxies as the vessel's chapter leaves them; the lanterns' light, the White Lanterns)
    if (id === 'vessel') await this.buildVessel((k, x) => ui.loadStage(k, x)); // (the island under the two of them; Kilowog and Katma; the galaxies)
    if (id === 'entity') await this.buildEntity((k, x) => ui.loadStage(k, x)); // (the street as Nekron's coming leaves it; the Entity, its chrysalis, the tear; Hal's suit's white)
    if (id === 'nekron') await this.buildNekron((k, x) => ui.loadStage(k, x)); // (the Hand family's street; the black battery, Scar, the street's dead, Nekron and Hand; all the leaders)
    if (id === 'larfleeze') await this.buildLarfleeze((k, x) => ui.loadStage(k, x)); // (Okaara before the great heap; Larfleeze and his battery, his Orange Lanterns; all the leaders)
    if (id === 'walker') await this.buildWalker((k, x) => ui.loadStage(k, x)); // (Odym's plateau and battery; Walker, Ganthet, Sayd; Sinestro, Carol, Indigo-1, Atrocitus)
    if (id === 'laira') await this.buildLaira((k, x) => ui.loadStage(k, x)); // (Ysmault's lake of blood; Sinestro, Carol, Indigo-1; Kilowog's squad, Laira's body, Atrocitus and his Reds, the dead of the lake)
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

Object.assign(Night.prototype, WilliamChapter, CryptChapter, RemembranceChapter, KeptChapter, ArinChapter, LairaChapter, WalkerChapter, LarfleezeChapter, NekronChapter, EntityChapter, VesselChapter, WhiteChapter, PastChapter);
