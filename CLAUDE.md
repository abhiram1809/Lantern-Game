# CLAUDE.md — Green Lantern: Awakening

The agent-facing guide: how the game is put together, how the user likes to work, and the traps
that have already cost time. `README.md` is the player-facing overview (controls, chapters, story).

## Keeping this file useful

- Keep it short. Edit the section a change affects so it describes the game as it is now, and
  delete what's no longer true.
- When a bug teaches something non-obvious, add one or two lines to **Gotchas**.
- History goes in commit messages, not here: no change log, no lists of what was verified.
  The long version of this file, with its change log, is in git history (`git log -p -- CLAUDE.md`).
- If players would notice a change (controls, checkpoints, story beats), update `README.md` too.

## What the game is

A browser story game in Three.js about Hal Jordan becoming Green Lantern, in parts. Each part is a
story class with its own save store and checkpoints. Checkpoint ids are unique across parts, so
`#id` in the URL jumps straight to one.

| Part | Class (`src/story/`) | Save key | Checkpoints |
| --- | --- | --- | --- |
| One, Awakening | `Story` (`Story.js`) | `gl_awakening_v1` | home bedroom light question crash abin lantern powers free |
| Two, The Corps | `Corps` (`Corps.js`, `Voyage.js`) | `gl_corps_v1` | summons voyage oa livefire sinestro duel guardians homeward range earth |
| Three, Coast City | `Coast` (`Coast.js`) | `gl_coast_v1` | morning drive ferris carol after wreck test catch hector grave |
| Four, The Prisoner | `Prisoner` (`Prisoner.js`) | `gl_prisoner_v1` | pilot cell site ysmault trial |
| Five, Probation | `Probation` (`Probation.js`) | `gl_probation_v1` | rent commute advance testflight pickup korugar patrol rebels report |
| Six, Exile | `Exile` (`Exile.js`), run as `Roam` (`Roam.js`) | `gl_exile_v1` | dawn palace tribunal firstnight qward yellow |
| Seven, Sapphire | `Sapphire` (`Sapphire.js`) | `gl_sapphire_v1` | ask pier strike hold trail zamaron queen predator return wheel hangar hand |
| Eight, Fear | `Fear` (`Fear.js`, `Siege.js`, `Inside.js`, `Invasion.js`, `Rematch.js`, `Laws.js`) | `gl_fear_v1` | monday hunted amon rings capture siege parallax invasion rematch laws |
| Nine, Rage | `Rage` (`Rage.js`, `Stray.js`, `Remnants.js`, `Verdict.js`, `Convoy.js`, `Odym.js`, `Bloodlake.js`, `Redring.js`, `Hope.js`, `Interlude.js`, `Vega.js`, `Okaara.js`, `Avarice.js`, `Sting.js`, `Orange.js`) | `gl_rage_v1` | stray remnants verdict convoy odym bloodlake redring hope interlude vega okaara avarice ryut |
| Ten, Blackest Night | `Night` (`Night.js`, `William.js`, `Crypt.js`, `Remembrance.js`, `Kept.js`, `Arin.js`, `Laira.js`, `Walker.js`, `Larfleeze.js`, `Nekron.js`, `Entity.js`, `Vessel.js`, `White.js`, `Past.js`) | `gl_night_v1` | william crypt remembrance kept arin laira walker larfleeze nekron entity vessel white |
| Free roam (after Six) | `FreeRoam` (`Roam.js`) | `gl_roam_v1` | world |

- `world` is **free roam**, a feature of the game, not a part's chapter: opened by Part Six's end and there for every
  part after it, with what each one adds (Zamaron, after Seven). **Every part's ending sends the player to it
  (`RoamSave.resumeAfterReload('world')`), never back into the part that introduced it** (it used to be Part Six's
  last checkpoint: finishing Part Seven landed you "in Part Six"). It has its own store (`RoamSave`) and its own
  title button; it runs as `FreeRoam`, which is `Roam` (so what a new part adds to `Roam`, free roam has). A new
  part's hook in free roam (Carol in Hangar Two, for Seven) stops offering it once that part is finished.
  Free roam covers every world the story has visited (Earth's valley and Coast City, the
  lake, Oa, Korugar, Ysmault, Qward), travel by star chart or menu, Hal in the suit or his clothes,
  his car, a job at Ferris, money, XP, public opinion, traffic, emergencies, a day and weather cycle.
  `range` and `earth` are Part Two's free flight.
- **Part Seven is built**, end to end: `trail` (the breach's wake flown through space: `scenes/Wake.js`),
  `zamaron` (the valley, the Kept, the wardens, Carol over the dais: `scenes/Zamaron.js`), `queen` (Aga'po, the
  user's model, comes down out of the battery's light; Hal crosses her light on foot, the shield up for each
  wave; she seals him in crystal at the dais's foot; Carol, played, holds on to one voice and frees him),
  `predator` (the boss on the plaza, Carol beside him: `enemies/Predator.js`, `SapphireAlly`; then the queen's
  farewell: the gem becomes a violet ring on Carol's hand, the Kept are to be asked, the ring charts Zamaron),
  `return` (Earth's night side, the race to the pier, both out of their light on the deck), `wheel` (the pier at
  one in the morning: the hot dog stand, her father's bench, the wheel turned by one construct and ridden to the
  top), `hangar` (the morning after: he's fired, seven o'clock, rehired Monday) and `hand` (the sting: William
  Hand, the user's model, in the basement of his family's funeral home, `scenes/Mortuary.js`, with the heart of
  Atrocitus's machine; then the end card). Black Hand's story is Part Ten's (the user, 2026-11-25).
- **Part Eight, "Fear", is built** (the user's go, 2026-11-25; its last chapter 2026-11-26) but for the hunt in Coast
  City: "Wanted: Hal Jordan" (Abin Sur's son Amon Sur puts bounty hunters on Hal), then the Sinestro Corps War. Its
  beats, as checkpoints: `monday` (built), `hunted`
  (built: the Faceless Hunter at Ferris), the hunt in Coast City (not built: `halAmon0` covers it in a line, so revisit
  that line when it is), `amon` (built: the lake by night, `CrashSite.cold()`; Amon Sur derived from Abin Sur's scan,
  `createAmonSur`, his emblem painted out and its relief lit flat; Hal lights the drained ring by holding; a yellow ring
  chooses Amon, `yellowLantern`), `rings` (built: the drained ring's whole oath at the lantern, Kilowog's call as a light
  figure out of the ring, `createLightFigure`; yellow rings in the hyperspace transit, `voyage({ yellow })`,
  `Hyperspace.yellow`; Oa with the Corps called in, `buildCorps`: rank and file from Abin Sur's scan, `createCorpsman`,
  and two from Katma's, `createCorpswoman`, standing and hovering round the Hall, the hovering ones flying in from all
  over the sky; the briefing, Ganthet (`gs[4]`, his own voice `ganthet`) silenced; the three sent through a rift over the
  dais), `capture` (built: Qward with the Sinestro Corps' battery, Oa's built again in yellow at 0.18, `scenes/Battery.js`
  `powerBattery`, `Qward.addBattery`; Kilowog and Katma flying with Hal, `Fear.companion`; Korugar's jailers taking the
  Weaponers' rings, `createKorugarian` guards turned by `yellowLantern`; the Sinestro Corps, `createSinestroCorpsman`;
  Arkillo, the user's model, `createArkillo` and the boss `enemies/Arkillo.js`, Atrocitus's frame with a charge, a slam, a
  fan of shards and a construct hammer, balanced by `tools/arkillo-bot.js`; Kilowog and Katma caged in yellow light;
  Sinestro takes Hal and sends them home with his word),
  `siege` (built, `story/Siege.js`, mixed into `Fear`: Kilowog's rookies on the battery's crown, three of its nine towers
  made meshes of their own with colliders, decks and a wreck in their light, `scenes/Crown.js` `buildCrown`, and the
  battery solid at last; the Sinestro Corps through antimatter rifts; Sinestro brings Hal in his bands and lets him go;
  the air battle, `enemies/FearCorps.js`: their fighters (a bolt volley and a lance, each with its tell) and wreckers
  chaining the towers, ours at their posts, the beaten caged in green and taken off, the towers' bars `hud.towers`, two
  down fails it; balanced by `tools/siege-bot.js`; Sinestro at the lens, its light going over to fear's; Parallax out of
  its heart; Hal held off it on his shield, and it pours into him: `halTaken`, the suit's light gone gold, `uGlowCol`),
  `parallax` (built, `story/Inside.js`, mixed into `Fear`: Part One's dream as Parallax keeps it, `scenes/Inside.js` (the
  Dream with ground, walls and the crash brought near, `WRECK`); his father's lines replayed, the last flight down beyond
  the runway, Parallax over the sky at 24 times its size; Hal in his clothes walks to the crash under his father's jet
  thrown at him as yellow constructs, Sinestro's `fearJet` again (shield, parry), the memory going gold as he goes,
  `fearGrade`; Part Six's "Because I go anyway" at the wreck, the ring's blaze; on Oa it pours out of him, Kilowog's net
  catches him, Ganthet (`makeGanthet`, the Hall's fifth) chains it, `ganChains`, and drags it back into the lens, which
  goes green again; the Sinestro Corps gone for Earth, and Coast City; `tools/inside-bot.js`), `invasion` (built,
  `story/Invasion.js`, mixed into `Fear`: the transit from Oa, Coast City at 1 AM, `invNight` over the city's night (an
  amber skyline, warm haze, exposure 1.12); the two Corps over it, `fx/SkyWar.js` (streaks in one instanced draw, flashes,
  the fires' glows from far off), antimatter rifts, two dozen street fires on `streetSegments()`, their lights adopted by
  the city's `LampPool`; three sites in any order, each a `FearCorps` fight with one of ours: the pier with Carol, her
  violet ring and `sapFlight` (Fear's scans include `sapphire`), Rocketbox people cowering on the deck; St. Mary's dome,
  a `held` post its keepers feed (blows at a fifth, it regrows), solid while it stands; the Bay Bridge's towers, posts with
  `slot` (east and west, clear of the stays), `reach` 22 m and `drain` 0.5, Kilowog at the south one, one down fails it;
  then Amon Sur at Ferris on Sinestro's duel AI with his own rig (`Sinestro({ rig })`), the burning hangar behind him;
  his yield, the yellow ring taking him; Hal up over the hangars to see Sinestro's pillar over Civic Plaza, on into the
  rematch; `tools/invasion-bot.js`; the city's ground colliders, `Ferris.roadGround()`, built with its set), `rematch`
  (built, `story/Rematch.js`, mixed into `Fear`: up the plaza between the towers to Sinestro in the foot of his light, a
  dogfight over it (a second `SkyWar`); the duel over Civic Plaza on Part Six's fight with `extra` (enemies/Sinestro.js:
  the vice, two walls closing on Hal, shield one or get out; the rain, spears falling where he was, keep moving), the
  downtown towers as `blocks` sampled from `city.solidAt`; halfway the Guardians' new law (`rmLaw`); at his yield the
  beam lock (`rmClash`: hold the button), both rings dry (`rmDim`), the fall into the street down the plaza's west side;
  the fist fight, `story/Brawl.js` (two boxers on the gym's `Body`, Gym.js: block, parry as his punch comes, then
  strike; spam and turtling get nowhere; Hal knocked down, not out), under a pool lamp; Kilowog's "Finish it", the
  arrest in green bands, Katma, Sinestro's "I've already won"; the Corps leaving, and on to Oa with him;
  `tools/rematch-bot.js`), `laws` (built, `story/Laws.js`, mixed into `Fear`, the part's last chapter: the Sciencells,
  `scenes/Sciencells.js`, a well of cells in a tower of Oa's (twelve tiers of twenty round an open shaft, each cell's
  front a wall of light, `strike` and `setOpen`, one instanced draw; far prisoners as instanced figures, the near ones
  rigs: the Sinestro Corps' rank and file at their walls, `lwPrisoner`, and Arkillo); Hal flies him down in a cage of light,
  his Corps chanting and pounding, Arkillo's word for Kilowog, and locks him in; the Hall (`lwHall`): the Book of Oa as
  two pages of light written as the laws are spoken (`lwBook`), Sinestro sentenced to die on Korugar, the prophecy's page
  burned, Ganthet banished (his pillar put out, `lwPillarOut`), Hal's choice to speak for him (`ui.pick`, `lwSpoke`), the
  Corps away; at the Hall's edge Ganthet's blue light (`lwHope`), and he goes; back to the tower (`buildCellTower`, a
  platform of Oa's with the shaft for its hole) and down to the cell: Sinestro's answer and his question; Ysmault,
  Atrocitus pulling at his chains, the red kindled in him (`rig.ru.uRage`); the end card, to free roam;
  `tools/laws-bot.js`). Part Eight is finished at `laws`; the hunt in Coast City (between `hunted` and `amon`) is
  the one stretch of it not built. Models: the Faceless
  Hunter and Arkillo are the user's (2026-11-25, `assets/raw/Faceless-Hunter.glb`, `Arkillo.glb`; built as
  `faceless_hunter`, 2.0 m, and `arkillo`, 2.6 m, their arms given in `rig.arms`, Arkillo's hands bound with their
  claws and his chin given: `rig.chin`; `hunted` shows a card offering the next chapter if the hunter's model is
  missing). Parallax is the user's model, `assets/raw/Parallax.glb` (2026-11-25: a coiled gold body with a horned
  head, insect wings and two pairs of clawed arms; 90 parts, 1.07 M triangles, colour factors and a small normal map,
  no rig; 38.8 MB, so the original is git-ignored and `assets/raw/Parallax-meshopt.glb`, the same triangles compressed
  to 10 MB, is the committed source). `npm run parallax` (`tools/build-parallax.mjs`) cuts it into hinged pieces (body;
  neck > jaw; the wings; each arm shoulder > elbow > wrist), each a node at its joint, one vertex-coloured gold
  material, 432 k triangles in 20 draws, 11.9 MB; `characters/Parallax.js` moves them (no skin: the coil bends in the
  shader, the head looks, the wings beat, `burn`, `dissolve`, `clip` at the lens). Amon Sur and the Sinestro
  Corps' rank and file are to be derived from scans we have. Sayd is left out of Eight (a woman: ask). Free roam has Zamaron once Part Seven charts it (`Roam.zamaronRoam`: two of the Kept gone home, the
  queen over her dais); the Zamaron scene's people are built in `Roam` for both (`setupZamaron`, `keptFigures`,
  `zamSapphires`; `Sapphire.zamSapphires` adds Carol and hides the queen till `queen`). The user's graphics and
  map rework (2026-11-23, their brief: a GTA-style Coast City peninsula, warm haze, a glowing suit) began with the
  performance pass (counter, palms, cars, Korugar's lights), the light pass (each scene lit by its own sky,
  warmer coastal light, Korugar's wet neon nights) and a polish pass measured step by step (softer, wider sun
  shadows and a cooler fill, contact shadows, worn roads and a kerb, roof silhouettes and wall-foot shade, night
  emissives and sodium lamps), and the map (2026-11-24, below: "Coast City's map").
- **Part Nine, "Rage", is built** (the user's go, 2026-11-28: both acts, from my pitch, checked against Wikipedia; its last chapter 2026-11-29):
  Johns's "Rage of the Red Lanterns" then "Agent Orange". The beats agreed, in order (ids to come after
  `convoy`): **`stray` (built**, `story/Stray.js`: the cold open, ours on the comics' beat: Dexter, a stray cat, played
  in the west alley behind Hal's block at 1:40 AM (`HalsBlock.js` `ALLEYS.hals`; WASD about the camera, Shift runs, E
  sniffs the bins and the cart), two men (Rocketbox `male-adult-04`, `-18`) and their wagon with a tin of fish (`tuna`),
  the trash bag (`trashbag`, both Poly Haven's), the Bay Bridge's main span (`Bridge.js` `deckAt`, the east railing), the
  red ring out of the sky before the water, the two left in the dark, "Dex-Starr" and "Rage" over the bridge;
  `tools/stray-bot.js`), **`remnants` (built**, `story/Remnants.js`, `scenes/Varva.js`: Ke'Haan's world at dusk, Hal and
  Laira come to tell his family; the homestead (domes, the yard's wall, the well), the big house she goes into alone, the
  ring tracing yellow light to the rocks; Amon Sur, whom Part Eight let go, in the Sinestro Corps' colours, on Sinestro's
  duel AI with Laira firing from the air; his yield to Hal, her blade, the burning, his ring leaving him; the Guardians'
  summons), **`verdict` (built**, `story/Verdict.js`: the Hall, Laira in a column of light, the choice of what Hal says
  for her, `ui.choice`; her ring off her hand to the eldest, her uniform gone grey, `setGrey`; the way home in Hannu's
  bubble, Hannu a Corpsman from Abin Sur's scan, stone-grey; the red ring breaks it and chooses her, `setRed`, her spew,
  and she's away toward Sector 666; `tools/remnants-bot.js` drives both), **`convoy` (built**, `story/Convoy.js`, `scenes/Lane.js`: open space in Sector 1417 with Korugar
  ahead, a broken moon's rubble; the cage towed by the escort, Katma leading, Lantern Torvin and Ysa ours; the Sinestro
  Corps' ambush, wreckers chaining the cage as a FearCorps post; the Reds kill Torvin and a Sinestro Corpsman, the rest
  flee into their rifts; the Reds' fight; Atrocitus takes Sinestro by the throat and spews on Hal, and on into `odym` with
  Hal where it leaves him; `tools/convoy-bot.js`), **`odym` (built**, `story/Odym.js`, `scenes/Odym.js`: adrift in the
  lane (the convoy's, or its own from `#odym`), Saint Walker's light out of the rubble, his ring filling Hal's; Katma
  (the comics' John Stewart) and Korugar free in his light; the flight after him through the rubble, his pace Hal's, and a
  blue transit (`Hyperspace.blue`); Odym, a plateau over a sea of cloud, the Blue Lanterns' battery (`powerBattery`'s
  `'blue'` palette, 46 m) on its summit, a grove of Poly Haven's quiver trees grown tall, their maps painted blue by
  brightness (`Odym.js` `hueTo`); the walk up with Walker at his side (`odBeside`), Ganthet and Sayd, the battery's light
  in his ring, the choice of what Hal asks, what Walker says to Sayd as Hal goes, and on into `bloodlake`;
  `tools/odym-bot.js`, `skipLane` straight to Odym), **`bloodlake` (built**, `story/Bloodlake.js`, `scenes/Bloodlake.js`:
  the blue transit; Ysmault's lake of blood, a winding canyon up to a crater, the lake a shader surface, the Reds' battery
  built (a lobed glossy globe, gyre bands, the symbol in its lens), forked posts round it; Brother Warth waiting at the
  canyon's mouth; the canyon under the Reds' sentries (`SEEN_Y`: too high for `SEEN_TIME` and two come down);
  Sinestro hung on a slim post on the spit (`blHang`: `POSES.hang`, the height from his own arms, red bands); the Reds out
  of the blood, a fight that can't be won (`powers.health` floored); the ring brings Hal down onto the dais by his own
  post (`blDry`, `glideTo`), standing; Atrocitus (`cvMakeAtrocitus`, framed by his facing: `blAtroShot`), his blood in
  Hal's light, Hal hung on his post (in the gap of the Reds' ring of posts facing the lake, `HAL_POST`); Laira called
  down from over the lake onto her feet before him (her own stances, `LAIRA_STANCES`), given him; every camera there
  chosen clear of the posts and trees (`blShot`); the Sinestro Corps through rifts; on into `redring` with everyone where
  it leaves them (`bl.captive`; started from `#redring`, `rrSetup` puts them there); `tools/bloodlake-bot.js`),
  **`redring` (built**, `story/Redring.js`, on the lake's set: Walker breaks Hal's bands, his shield against Atrocitus's
  blood, Warth's wall between the Corps; the run to Sinestro's post with both Corps at him, E breaks his bands; his ring
  thrown to him, his blade through Laira; her ring onto Hal's left hand, his suit red, `rrRage`; the chase over the lake,
  flight only; Walker's ring onto Hal's right hand, the red ring burst; the blue wave, both Corps away; the blue ring
  won't come off, on into `hope`; cameras by the figures' own line, `rrTwo`; the lake's bot `toPost`, `rage`), **`hope` (built**,
  `story/Hope.js`, the first act's last chapter, on Odym's set (`odFor`) and Oa's Hall (`setupOa`, `addGuardians`): in over the
  clouds, Walker ringless in a bubble of Warth's light (`hpPlace` puts everyone on the terrace); Sayd's light on the blue ring
  (`blueOn`, `hpBlue`: Walker's from `redring`, or made again); a wall that comes apart in blue (`hpFizzle`, the new
  constructs in `powers.live` watched); Walker's new ring drawn from the lantern and lit by Hal's beam held on it, his aim pulled
  off it (`hpForge`: on it by where the camera's turned, not where it's eased to; `powers.reticleOverride`; `hud.towers` as its
  bar); the next wall holds, a blue rim; Ganthet's word, the ring's question (`bringHp1`, the voice `bring`, `ui.choice`,
  `hpHoped`); the jump to Oa (`hpTransit`), the Guardians' light thrown off his hand, Kilowog at the Hall's edge, on into the
  interlude; `tools/hope-bot.js`), **`interlude` (built**, `story/Interlude.js`, ours, the user's yes: Ferris at seven,
  `Fear.stageField` and `addCrew`; Carol and the two rings lit by each other, `inGlow`, the blue's glow `inSpark`; the
  prototype's test card on Part Five's flight (`seatInJet`, `Jet`, `radio`), its steady leg with the blue ring in the HUD (a
  CSS hue on `vhud.canvas` and `panel`) and its question; low over the Bay Bridge (`SPAN`, in the field's frame: Layout's
  coordinates are the city's, `LOT.z` 6000 on); the apron at dusk (`f.dusk()`, `parkJet`), Laira, the call, `suitUp` out of
  the flight suit (`this.hal` put back to his clothes after: `wearFlightSuit` makes the kit `this.hal`), on into `vega`;
  `tools/interlude-bot.js`, which flies the card by the jet's own `aim` and `throttle`), **`vega` (built**, `story/Vega.js`,
  `scenes/Vega.js`, Act Two's first, *Agent Orange*, defaults of mine for the pitch's unanswered questions: four chapters and a
  sting, `H`, Scar now, Stel downloaded): played on, the voyage from Earth (its flash dipped to black); the Hall with the Corps
  (`oaForCorps`), Stel on the dais (the `stel` prop, isramtz's robot painted dark and the Corps' green: `vgMakeStel`), the
  Orange Lanterns' symbol on his chest (`drawOrangeLanternSymbol`), Larfleeze's image out of it (his scan as orange light,
  `createLightFigure(..., { light: 'orange' })`, ×1.6); Scar (`createScar`, from Sayd's scan: a woman, as in the comics) on
  Ganthet's dark pillar, her beam (`createShaft`) puts it out; the orders, the jump; the Vega system (`scenes/Vega.js`: no ground,
  Okaara pushed out as Lane does Korugar, `Space.buildOkaara`, `OKAARA`; the pact's markers, `MARKERS`, pylons with colliders,
  their crowns' light `markerLight`); Kilowog, Katma and two Corpsmen in formation (`vgFormation`); the Orange Lanterns
  (FearCorps' `avarice` side, below; figures from five scans as orange light, `SHAPES`, dissolved in, `vgSpawn`) in two waves,
  Hal's health floored (`vgFloor`); the hope key (`story/Orange.js` `OrangeKit`, below) shown by an automatic first pulse; Okaara
  ahead, on into `okaara`; `tools/vega-bot.js`), **`okaara` (built**, `story/Okaara.js`, `scenes/Okaara.js`: down out of the dust
  with the squad (a tracking shot, then flown), Gretti one of Vega's two Corpsmen; the hoard (below); the Orange Lanterns up
  out of the heaps (`okSpawn` at `topAt`), the squad's bolts eaten too (FearCorps `allyHit`; their shooters are light
  stand-ins for FearCorps members, `okSquadFire`); Larfleeze over the great heap's mouth (his own figure,
  `createCharacter` with `JAW.larfleeze`, his battery in his arms: `createOrangeBattery`, `okHug`); Gretti drawn in by
  his light (`createShaft`s from his hands), dissolved, his copy a light figure of Abin Sur's scan made a FearCorps
  member (`ok.copy`); into the mouth after him, the cave-in (`Okaara.collapse`: a plug and its collider, loose boxes,
  dust); the palace, Larfleeze's encounter (`okLarfUpdate`, ours: he circles out past the blue's reach, `LARF.keep`,
  dodges when Hal closes, lunges with a tell; guarded he's thrown off, parried he reels close by, reaching Hal he drinks
  the ring; the blue lit with him in reach ends it); his origin acted in his light over the floor (`okTableau`: light
  figures of his scan young and grown, the thieves, Sayd's shape as the Guardians, Stel's robot as the Manhunters, the
  box, Krona's map, Parallax small out of the box: `beat`s with poses); the battery's voice (`olight`), Hal's hand on it,
  on into `avarice`; cameras through `okSafe` (pulled out of the hoard toward what they look at); `tools/okaara-bot.js`),
  **`avarice` (built**, `story/Avarice.js`, on Okaara's palace (`aoSetup` puts everyone where Okaara leaves them; played on,
  no loading screen): the battery in Hal's hands (`ao.carry`), the light up through him (`aoOrange(k)`: the suit's glow
  and seams orange, the Orange Lanterns' symbol painted over his emblem, `paintEmblem` on the suit at 0 till then);
  Ophidian (a serpent construct coiled round him, `ao.oph`, its own voice `ophidian`); Laira as the light shows her (a
  light figure of her scan, `ao.laira`: the user's pick); the blue ring's question; Larfleeze tears it back (`okHug`);
  the fight (`aoBoss`, ours on the comics' beat: a dynamic capsule steered at `BOSS.keep`, a third bigger with a light
  on him, `ao.key`; `LUNGE` (guarded thrown off, parried `reel`, reaching Hal drinks the ring), `CLAWS` (a volley, a
  parry throws them back into him), `HOARD` (two stolen things' shapes thrown, `shapeOf`); a green blow eaten unless he's
  open (`aoHit`: `reel`, `stun` from H near him, or `ao.blue`), his health held at `ASK.floor` till the right answer);
  the ring asks in the middle (`aoAsk`, `ui.choice`, again every `ASK.again` s or at the floor): the third answer,
  "that you stop asking", is the comics' and the blue goes out through the palace (`aoBlaze`: Hal's blows land, the green
  full); him down on his gold, the mouth blown open (`Okaara.unplug`), Kilowog and Katma in, the blue ring off his hand and
  away (`blueGone`), on into the sting; `tools/avarice-bot.js` (`fight({ answers, parry, hope })`), **`ryut` (built**, the sting,
  `story/Sting.js`, `scenes/Ryut.js`, the part's last: the comics' prelude to Blackest Night set where the source sets it,
  Ryut in Sector 666, not Ysmault as I'd pitched; Ash (purple, `createCorpsman` seed 658) and Saarek (pale), Scar's errand;
  a plain of ash, black cliffs, dead Manhunters (Stel's robot blackened), the Black Central Battery (`powerBattery`'s
  `'black'` palette at `BATTERY_SCALE`, sunk to its globe in a crater, `LENS_AT`); Saarek's hand on it, the dead, the
  hands (`stHand`: a downloaded skeletal hand, `HANDS_PROP`, or one built of bone, `curl(k)`) up under them; their rings
  in the ash going out; THE END of Part Nine, to free roam). The thread is ours:
  Sinestro's "Will you?" from `laws`, tested. Free roam offers Part Nine from the Guardians on Oa (`Roam.js` `nineOpen`).
  Models: **Laira, Saint Walker, Sayd, Larfleeze and Brother Warth are the user's** (2026-11-28/29, Tripo, 4.8 M triangles; built and
  rigged as `laira` 1.78 m, `saint_walker` 1.95, `sayd` 1.3, `larfleeze` 1.7, `warth` 2.35 (2026-11-29: his trunk, tusks and ears
  bound to the head, his coat's flaps to the hips, `armRadius` for his thick arms), their arms and necks given; registered in
  `Characters.js` `SCANS`, Laira, Walker, Sayd and Warth in Part Nine's list (`PART_SCANS.rage`, with Larfleeze and the Faceless Hunter for `vega`'s light figures), their mouths in `JAW`; Laira's figure is `createLaira`, its `setRed(k)` her uniform and light going
  the Red Lanterns' red; `tools/figure-test.html` `sheet(name)` makes a review sheet of one), built from committed 2 M-triangle copies (`assets/raw/*-2m.glb`,
  `tools/shrink-raw.mjs`: the originals are git-ignored, over 25 MB; `Sayd.glb` is a copy of Larfleeze's, hers is
  `Sayd-Correct.glb`). Dex-Starr is a download (`characters/Cat.js`, below).
- **Part Ten, "Blackest Night", is built** (the user's go, 2026-12-06: my three-act outline, their answers and the four
  models they made, Nekron, Indigo-1, Arin Sur and the Entity, are in memory's `part-ten-plan`; Green Lantern only, no
  other DC heroes). Built: **`william`** (`story/William.js`, `scenes/HandHouse.js`: the Hand family's funeral home from the
  street at 2 AM, a Spanish Revival house built, not downloaded, its upstairs windows put out one at a time, `setWindow`; the
  killing never shown, the user's choice; the basement (Part Seven's `Mortuary`), Hand on his table with the heart, Scar
  out of the dark, the first black ring hung in the air before her and onto his hand, `blackHand(rig, k)` up him; on Ryut
  the battery's rings out in their hundreds, `whRingStream`) and **`crypt`** (`story/Crypt.js`, `scenes/Crypt.js`: the
  crypt of the Corps under Oa, a well of eight tiers of vaults, each a niche with its veil of light, `setFace`, its body,
  `empty`, and the seal's eight leaves over the mouth, `setSeal`; Torvin's funeral, the black rings down the well,
  `crRingRain`, Torvin risen by `blackLantern`'s sweep; Scar kills a Guardian and takes the other; the fight on the floor,
  the climb past Abin Sur's empty vault, the seal held while Kilowog closes it, Hal out through it last, and on (black) into
  `remembrance`; `crRingRain(set, { from })` rains from anywhere; `tools/crypt-bot.js`) and **`remembrance`** (`story/Remembrance.js`, prefix `mp`:
  Coast City's memorial park (`Ferris.cemetery()`) on the day it remembers the Sinestro Corps' night; six new graves of the
  night's dead across the path from Martin Jordan's (`PLOTS`: mounds, markers built with the names' cards (no download exists),
  the props agent's bouquets, glass candles with flames of ours, photo frames each holding a portrait of the dead as they were,
  drawn once into a target, `mpPortrait`), the memorial with the night's 31 names, a bell; Rocketbox mourners at the ceremony
  (the mayor reads the last names), some staying at the graves, overheard as Hal passes; after dark (`mpNight`: the moon raised,
  the night sky's was 6° up) a black ring at his father's stone: "At peace"; the dead out of the earth, the city's people as
  Black Lanterns (`deadPerson`, below); a fight they come back from; through a fade to an open patch of lawn (`GRAB`: every
  camera after a fight near the cypresses was in their branches) two of them have him; Indigo-1 (the user's model) in a flash,
  her staff to his ring hand, `mpBeam`; then the two lights with her as one of ours in the battle (`kind: 'indigo'`, loosed by
  `kpLoose` to fight her own way: Styles.js `blinker`), the marks shown, `mpMarks`; the end
  staged by the graves (`END`), Abin Sur's name, her hand, her flash, on into `kept`; `tools/remembrance-bot.js`) and **`kept`**
  (`story/Kept.js`, prefix `kp`, Act Two's first, the step `keptOnZamaron` (Fear has a `kept`): Zamaron as Part Seven built it,
  its Sapphires and prompts put away; out of Indigo-1's flash in the garden, the Korugarians' crystals broken (`kpOpen`: a
  stump left, `FREED`); up the stair; Sinestro over the plaza before the dais, his Corpsmen, the freed Korugarians behind him
  (companions of the Kept's own figures); Carol's crystal over him (Part Seven's `crossCrystal`, `anim.freeze`), dropped onto
  the plaza; the Corpsmen's yellow and bands on her (`kpBands`, `kpBeam`); one black ring hung before a crystal and into it,
  the rest down on the garden (`crRingRain`); the Rocketbox Kept who died in their crystals (`RAISED`, `deadPerson`) black up
  them inside the glass and thrown out (Rising.js); Amon Sur (`createAmonSur` + `blackLantern`) down hard on the plaza; the
  Corpsmen killed, Carol free; the fight (Carol's violet and Indigo-1's light as the second lights: `kpLoose`, each her own
  way, below); the truce (her light breaks the glass); the two
  Corpsmen raised as Amon's; Amon ended by four pairs of green and Sinestro's yellow (`AMON_PAIRS`, a wrapped `lightHit`);
  him on his back, Sinestro on a knee by him, "Father…"; Indigo-1's word, all four in her flash, on into `arin`;
  `tools/kept-bot.js`) and **`arin`** (`story/Arin.js`, prefix `ar`, the step `arinOnKorugar`: Korugar's plaza at night, the
  statue fallen (`kor.fallen()`), the night lifted for it (sun, fill and exposure: Part Six's was black on black), the
  Sinestro Corps' last in the sky with the dead on their tails (a `SkyWar`, `chaseCol`), fires the city's lamps adopt; every
  place east of the statue and out past the pedestal's steps (9.4 m from the middle: Arin and the dead first stood in
  them); Arin Sur (the user's model, `createArinDead`) out of the dark to Sinestro, a dolly before her walk; Abin Sur risen
  (`createBlackAbin`: Sinestro's layer with his own face back, `blackLantern`) down hard before Hal; a light each on the two
  of them, in front and above (`abinLight`, `arinLight`: black on the black plaza, only their eyes showed); the fight, Korugar's
  dead and the two of them, back up from any two lights (`FIGHT.pairs`, a wrapped `lightHit`); Sinestro won't put his light
  on her till he's said so (`sinStays`); the four lights (`arFour`): Indigo-1's word, then all four beams into one ball pushed
  in to them while the button's held (`HOLD`, the HUD's bar; from behind our arc, then back from beside them at 0.6); the
  burst (the grade's flash made white), their rings away, their last words, down; Sinestro and Hal on a knee by them (from
  the bodies' far sides, the lit towers behind); the black rings up off the city's dead past Hal (`crRingRain` with `from`
  and `dur` per ring and a `streak` of light behind each: from the plaza only the sky overhead is open); Indigo-1 to his
  side in a flash, on into `laira`; `tools/arin-bot.js`) and **`laira`** (`story/Laira.js`, prefix `ly`, the step `lairaOnYsmault`:
  Part Nine's lake of blood built again for it (`Bloodlake`, figures of its own, not `blFor`'s); Kilowog and two rookies come
  for Laira's body on the spit (`spit(d, x)`: along it from the shore and across), a dome of green over her that's a FearCorps
  post (`ly.post`: the Reds' burners spew at it, the rookies' `thinkAlly` keeps them off, held over 32%); Hal flies to it
  through them; the standoff (Kilowog's word, Atrocitus down onto the spit, at Sinestro); the black rings into the lake,
  one hung over her with a glint (`ly.ringGlint`) and onto her hand; Laira's Black Lantern layer (`createLaira`'s
  `setDead(k)`: a line up her from her feet, her uniform black, the skin a corpse's, her hair dulled, her green eyes white
  light, the Black Lanterns' symbol on her chest) climbing her while she's seized (`seize`), then up into the air and
  upright; what she reads in Hal, Sinestro and Atrocitus; the dead of the lake up out of the blood (`createBlackLantern`); the
  fight, the Reds made ours (dropped and added again as 'will' with `bolt: 'rage'`, Styles.js `red`), Atrocitus one of ours
  (`kpLooseAtro`, back with `kpBackAtro`), her back up from any two lights (`FIGHT.pairs`); her own two at the end, his green held on her as Hope's ring was
  (`lyHold`, `HOLD`: the aim pulled off her, the bar) with Atrocitus's red on her while it's on; the black off her, a word in
  her own voice, down into Kilowog's arms (`lyCatch`: she falls limp, tipping back; his arms under her back and her knees by
  IK, his knees giving; `ly.carry` holds her off his chest after); Atrocitus's oath (he'll kill the Guardians after), Sinestro's "wait your turn";
  Indigo-1 shows them Odym, on into `walker`; `tools/laira-bot.js`), **`walker`** (`story/Walker.js`, prefix `wk`, short: Odym
  built again (`Odym`, figures of its own, not `odFor`'s: that one builds the lane too); the walk up the plateau to Walker,
  Ganthet and Sayd on the terrace (every close-up a cut: 1 s moves between them panned over the battery's base); the black
  battery leaving Ryut for Earth; Walker's ring to Hal's by E (a scene interaction), the blue across to the green and his
  charge at 200%; Sayd's bargain with Larfleeze offered; `tools/walker-bot.js`) and **`larfleeze`** (`story/Larfleeze.js`,
  prefix `lz`, Act Two's last, a cutscene: Okaara before the great heap's mouth, everyone placed by `topAt` (`lz.at`: a
  height in its offset is lost, add it after); Larfleeze out of the tunnel with his battery (`lzHug`); his Orange Lanterns,
  light figures held over the heaps; Sayd's bargain, Ganthet's word; the black battery coming down on Coast City; an "Act
  Three" card that goes on; `tools/larfleeze-bot.js`) and **`nekron`** (`story/Nekron.js`, prefix `nk` (`Mo` is Monday's), Act
  Three's first: the Hand family's street (`HandHouse`, its house a group now, `house`, so it can be crushed) lifted a little
  for a fight; the black battery (`powerBattery`'s black at 0.05, 19 m, its no-falloff lamp taken out) down out of the sky
  onto the house, lit by a lamp beside it as it falls, the house hidden and rubble round its foot, a box collider for the
  foot; Scar (`createScar`) before its lens; the fight in the street while its charge climbs to 100% on a clock
  (`FIGHT.time`, 60 s, the HUD's bar), the street's dead Rocketbox people (`deadPerson`) up out of the yards and four of the
  Corps' from the sky, four more when the street's thinning (`wave` 2), ours loose (`nkLoose`/`nkBack`: Walker's light `hope`,
  Atrocitus and Larfleeze among them, his battery the snatch's source, `batteryAt`), Scar throwing him back across the street
  when he flies at her (`player.dash`); at 100% the battle held and its dead dropped, the black lightning (`nkBolt`: wide
  shafts, not `kpBeam`'s), Nekron (the user's model, `JAW.nekron` measured between the teeth, his sockets lit (`Characters.js` `socketGlow`:
  their floors brightest, by a depth map of the model's face, `NEK_EYES`) and a spark on each floor on the head bone, his scythe stood at his right with his hand on it by IK, his close-ups from his left) up the street;
  at 100% (the user's rework, 2026-12-11) death out of the battery over the street (`nkDeath`: fx/Field.js's field, the grass
  and flowers going, the colour draining, the ground cracking, the lights out as it reaches them, `nk.lights`), Nekron's own
  death round him as he walks (`nk.nekDeath`); and the street torn up into the sky as an island (`nkUplift`, scenes/Island.js:
  the world drops away under it, `isle.lift(drop)`, 300 m; Coastville's lights going out under it, `isle.darkness(r)`);
  William Hand (`blackHand`) out of the rubble to a knee before him; the green through him; "Rise", the street's dead
  up out of the ground again (death where each comes up); on (played on) into `entity`; `nkAfter` puts the island as it
  leaves it for a chapter started from its own checkpoint; `tools/nekron-bot.js`) and **`entity`** (`story/Entity.js`, prefix
  `et`, on the island as `nekron` leaves it: every leader's beam through Nekron for nothing (their ring arms up by IK, `etAim`;
  Indigo-1's staff aimed, `staff.aim`); his scythe through Scar, and her held up in the air before him while her blood's
  drawn out of her in streams (dark things in them) into a ring that writes itself over the street (`etBloodFx`, `etBleed`:
  the Guardians' glyphs round it, the Black Lanterns' mark in it), her body to ash; the ring flares and tears open
  (fx/Breach.js: a ragged opening and through it a pocket of its own, a scene drawn with the game's camera into a target and
  shown by the screen's place, roots of light in to the chrysalis deep inside; `field.keep` leaves its colour alone); his
  chains (`crDarkBeam`, both sides of the opening) dragging it out while you can't stop him (played, `etDrag`: a target that
  does nothing and says so, `etNoEffect`; close to him he throws you off, `etThrow`); the chrysalis down on the street, the
  cage cracking, the Entity forced out of it screaming, its life thrown over the street (`etForced`); and both growing past
  the houses and up off the island into the sky (`etGrow`; `etGiants` keeps them there, 3 km tall, 2.3 km off, out of the
  fog, a dark sprite behind him and a halo behind it); on into `vessel`; `tools/vessel-bot.js`) and **`vessel`**
  (`story/Vessel.js`, prefix `vs`: Kilowog and Katma down out of the sky; the Entity's light lashing out over the island,
  life where it strikes; its column down onto the street, the Entity's shape going out of the sky; Hal to it and Sinestro
  shoving him out of it (`throwTo`); Sinestro white (`whiteLantern`) up it, growing; out among the galaxies (scenes/Cosmos.js,
  `vsCosmosIn`/`vsCosmosOut`: the street's rigs carried there and back, `vsTitan`) his hand into Nekron's ribs for his heart
  (`vsHeart`), the black up his arm, the light leaving him (his palette back, `et.palette`), him down onto the street; the
  light to Hal (`setWhite`, `vsWhite`: the aura, the tethers, the shield and every construct white each frame) and up it;
  the fight among the galaxies, played: Nekron three times his size (`TITAN`), a dynamic body the blows find (`vs.tg`),
  four moves with tells (`vsBossStart`: the scythe's sweep, black bolts, his hand, a nova), every move killing stars where it
  goes; `sealed` he barely marks and heals at once; `player.camExtra` puts the camera back for something that big; Ganthet's
  word, through the ring: Hand is his anchor) and **`white`** (`story/White.js`, prefix `wt`, the part's last: every lantern
  on the island round Hand, their lights into one ball over him (`wtGather`), held off him among the galaxies while it fills
  (played, `wtHoldOff`); white, into him: "William Hand of Earth… live", the black off him, his tether up to Nekron snapping
  (`wtLive`); Nekron hurt now, slowly (played, `cut`); six white rings out of Hal's to Carol, Indigo-1, Atrocitus, Walker,
  Kilowog and Katma (the user's six), each whitened (`wtWhiten`) and up into the sky (`wtRings`); seven beams on him, held
  (played, `wtBanish`: Laira's hold's way); into the dark between the galaxies (`wtBanished`), the life wave after him
  (`cosmos.wave`); the island: life out over it from the street, the dead at rest (`wtRest`), the city's lights back
  (`isle.relight`), the dawn (`street.dawn`), the six back round him; THE END, to free roam (the banishment ends the part,
  the user's); `tools/vessel-bot.js` `fight`, `hold`). Atrocitus's telling of the Guardians' lie in `laira` is
  `story/Past.js` (prefix `fb`, `fbTell`: scenes/Primordial.js, the young Earth from orbit and its shore; six Guardians
  bury the first light in the crack; the Book of Oa, `lwBook`, written in orbit before the world; his red at the edges). The ally mind's floor is the
  chapter's (`kp.floorY`: Kept's plaza is 6 m up, and on Korugar ours hovered over it).
  **Indigo-1**: `createIndigo`, her staff (`indigo_staff`, the sheet's piece) through her right fist each frame after the IK
  (`mpStaff`: the gym's `fingerBones` and `grip` round the shaft, the hand turned thumb up by `showHand`), her ring
  `indigoRing` on her left (`drawIndigoSymbol`, traced from her ring: a ring in a tall diamond); her tongue is ours, the ring
  "unable to translate"; her light is FearCorps' `indigo`. Her flash (`mpBlink(set, p, into, also)`) takes whoever goes in it
  with her (the user: it was hers alone): each dissolved out, or in, in her light a moment apart, her staff gone with her at its
  height (`S.hidden`); an arrival's company is hidden first (`mpReady`), before the picture fades up, a Guardian (his robe
  can't dissolve) shown or hidden at the flash's height. **The screams** (the user's): the Entity's `audio.cosmicScream(dur,
  peak, far)` (a choir of detuned voices through a vowel, stars of high partials, a sub, the vast reverb `vastOut`) over the
  island while it and Nekron are giants (`et.skyFight`: its halo flaring and its wings thrown out, his dark swelling back),
  at its lash, torn out of its cage, through Hal when Nekron reels and as the white fills; Nekron's `audio.nekronScream`
  (distorted, rattling, falling, closing off) as the white drags him into the dark, his jaw held open through it. Levels set
  by rendering offline (an `OfflineAudioContext` put in for `AudioContext`, `gl_mute` off): under an explosion's peak.
  **The dead** are FearCorps' fifth side, `'death'` (`enemies/FearCorps.js`): every
  blow says whose light it is (`lightHit`: Hal's by `halLight`, an ally's by its `bolt`); a second light within
  `DEAD.window` ends one (`finish`: the ring torn off, the body down, `downDeath`), one light alone takes it apart
  (`apart`, a blow while it's apart scatters it longer) and it rebuilds; its moves are the heart grab (the grab's code,
  health instead of charge) and black bolts; a `breaker` tears at a post (the seal). The crypt has green light only, so
  there it's the rebuild that's taught; the two lights were tested with an ally's bolts made violet. **The Black Lantern
  look** (`Characters.js`): `blackLantern(rig, k)` on any figure of Abin Sur's scan (the sweep of `yellowLantern`, the
  green to black and the rest to a charcoal by `uYRestK`, the skin a corpse's by `uDead`, the eyes white light, black at the
  mouth), `createBlackLantern`, the Black Lanterns' own symbol, `drawBlackLanternSymbol` (a hollow triangle pointing down,
  five bars above it, in a rim: the comics' and the Hand family's mark), `blackRing` (Exile.js). **The risings** (the user,
  2026-12-06: "more action like... it looks very robotic"; `story/Rising.js`): a black ring takes a body, it doesn't wake it:
  `seize` (arched off its rest, jerking), `throwTo` (a fast arc with an overshoot), `fall` under gravity, `landFx` (`POSES.land`,
  a ring of grit) and `riseFrom`; Hand's eyes white, their hollows lit as the black passes them (`HAND_DEAD.sockets`, `socketGlow`, as Nekron's; his
  face is 6.5 mm off the middle, `eyeC`); Torvin out of his vault, the dead out of theirs in the fight (`crRise`), Hand on his table,
  the park's out of the earth (`mpRise`: the grave heaving, its flowers thrown off, the arms up through it). Hand's call
  (`whCall`): off the table's edge onto his feet, his arms by IK at 92-95% of their length, the ring hand a fist (the gym's
  `grip` round an 8 mm bar), the knuckles turned forward (`showHand`), the black off the ring a plume (`w.plume`), the lamps
  going out. The city's people dead:
  `deadPerson(rig)` on a Rocketbox rig (skin and eyes found by bone weights, `aDead`, not a mask; the sockets sunk; the clothes
  black and charcoal; the symbol on the chest, its place measured off the body; full detail always), `deadPersonK`.
  **Models** (the user's, 2026-12-06, Tripo, 5 M triangles each; the originals git-ignored, the `-2m` copies committed): Indigo-1
  (`indigo_1`, 1.85 m), Nekron (`nekron`, 2.6 m; the file the user named `Arin-Sur.glb`, renamed), Arin Sur living and dead
  (`arin_sur`, `arin_sur_dead`, 1.8 m, one sheet), their arms given; the sheets' other pieces built as plain meshes by
  build-assets' `PIECES` (`indigo_staff`, `indigo_ring`, `nekron_scythe`: the sheet's scale, their maps cut to their part of the
  atlas). The Entity (`Life-Entity-2m.glb`: not Tripo, named parts: the chrysalis, a sleeper in a woven cage under a veil, and
  the winged form with its eyes, knee lights and wing overlays, facing +Z) is two models cut by `tools/build-entity.mjs`
  (`entity_chrysalis.glb` 2.6 m, `entity.glb` 3.3 m) with no rig: `characters/Entity.js` bends the wings in the vertex shader
  about a hinge at each shoulder blade (`spread`, `beat`), and both come apart into light (`dissolve`); `tools/entity-test.html`
  `shots(name, { spread, beat, diss, which })`.
- **Each Corps wears its own symbol, never the Green Lantern's recoloured** (the user, 2026-11-29). Abin Sur's scan has the
  Green Lantern emblem sculpted on its chest; a paint layer (`Characters.js` `paintEmblem`: a disc in the bind pose, the
  symbol's mask, the relief's light and occlusion taken off inside it) puts another over it. Every figure from his scan has
  one (`createSinestro`), set to the Sinestro Corps' symbol (`drawSinestroSymbol`: black on a pale disc, as on their
  chests) and painted in as `yellowLantern`'s sweep climbs past the chest (`uEmbLine`); a Red's is given the Red Lanterns'
  (`drawRedLanternSymbol`, `createRedLantern`). Their rings' faces are the same symbols (`symbolTexture(corps, 'face')`:
  `redRing`, `fearRing`, the Blue Lanterns' `blueRing`, `drawBlueLanternSymbol`, traced from Brother Warth's chest, and the
  Orange Lanterns' `orangeRing` (Exile.js), `drawOrangeLanternSymbol`: a pale disc, its ring, spokes and the V of its lantern). Laira's and Atrocitus's scans have a layer of their own. Arkillo's chest is the user's model's
  (a gold ring round a red disc): left as made.
- **Dex-Starr** (`characters/Cat.js`, `tools/build-cat.mjs`): guillaume bolis's model of his own cat (CC BY,
  `assets/props/cat.glb`, credited through `build-props.mjs`'s list with `built`). Its body was bound in another frame
  than its bones (skinned as given it flies off: three.js too), so the build fits each mesh back onto its bones (Umeyama,
  bone by bone; the fit is a mirror, so the winding's flipped), seats the eyes in the sockets the texture paints dark and
  puts the whiskers' roots on the muzzle, scales him to 46 cm nose to tail-root and
  re-skins him onto translation-only bones. `Cat` moves him procedurally: walk, trot and bound by speed, each paw planted
  and swung by IK, the standing paws stepping home one at a time, and poses blended over it (`want`: `sit`, `crouch`,
  `eat`, `arch`, `fly`), `rage(k)` his red (eyes and a rim glow). `tools/cat-test.html` steps him on a floor. He's drawn toward the comics' Dex-Starr, not the photographed
  cat (the user, 2026-11-29: "too realistic"): the coat blurred and mapped to cobalt with the tabby's stripes as navy
  strokes and the white gone light blue, the fur's bumps mostly flattened (`Cat.js`), the eyes amber, the sockets spread
  with the eyes in them (`EYE_SIZE`) and the upper lids pulled down toward the nose, a scowl (`SCOWL`). In the red ring's
  light he stays a blue cat in a red outline: keep its lamp off him (`Stray.js`), or the coat goes salmon.
- **Coast City's map** (the user's reference map, "not a hard goal"): a peninsula about 3 × 4 km with the sea west,
  Coast Bay south (the Bay Bridge on the road to the field), Coast River east, Port Haven north. `city/Layout.js` is
  the one description of it (coast, bay, river, basins, districts, parks, Highway 1, the hills and their ground,
  the bridge, names) and everything reads it: `Plan.js` (`cityCells()`: the grid's blocks where the layout has land
  for them, cut back from the water; `streetSegments()`: which stretches of street exist, read by the ground, the
  traffic, the people and the map), the terrain and water, the highway, the districts' builders, the map.
  `node tools/draw-layout.mjs out.png 3.4` draws it (`... 1.2 x z span` a close-up). What didn't move, so the story
  keeps its places: Hal's blocks and the grid round them, the pier (Part Seven is staged on it), the beach by it,
  the memorial park (now a block of its own on the bluff over the bay), the straight road to the field. Inside the
  districts the streets are the old grid (Hal's blocks stand on it); the curves are the coast, the river, the hill
  roads and the highway.
- **Story rules:** take beats from the comics (*Green Lantern: Secret Origin* first, modern
  continuity: no yellow weakness). When proposing beats, say which come from the comics and which
  are ours. Discuss a new part's beats with the user before building it.

Stack: `three` r0.187 (WebGLRenderer + EffectComposer), `@dimforge/rapier3d-compat`, Vite 8, Node
tools on `@gltf-transform`, `meshoptimizer` and `sharp`. Sounds are synthesised with WebAudio; spoken
lines are pre-rendered clips (`public/voices/`), with `speechSynthesis` only as an opt-in fallback.

## Working with this user

- **They supervise closely and are blunt about visual breakage.** Before handing anything over,
  look at faces, hands and deformation **in close-up** during the motion you changed, and from the
  camera angles the player actually sees. They catch contact errors: legs through a car floor, a
  phone through a hand, bent elbows and cocked wrists in a walk. They say "hands" for arms.
- **Quality bar:** nothing should look low effort or "done last minute". Prefer depth and polish to
  more features. Play it as a player would, in every place it appears, and fix what feels cheap even
  if it wasn't asked for; suggest the natural next touches and say which were your ideas.
- **Everything in a scene can be touched** ("GTA 5's level of interactability"): every prop goes
  through `props/Smash.js` as solid, loose, breakable or a car. Nothing without a collider. Check new
  scenes by walking into, flying into and hooking their props.
- **Props: find downloaded models, don't build them.** CC BY, CC0 or MIT only; check the licence and
  author on the source page, never from memory; look at each model in `tools/propview.html` first;
  credit it (`CREDITS.md` is generated by `npm run props`).
- **Characters:** the user makes key characters in Tripo and drops them in `assets/raw/`; integrate
  what they give you rather than repairing scans. Their Tripo credits are low, so for anything else
  look for open-source models (Rocketbox for people) or derive from existing scans, and tell them if
  nothing meets the bar. A woman can't be derived from the male scans: ask. When they say "I'm making
  X", leave X alone (no stand-ins).
- **Show each iteration of a new model and ask** (front, three-quarter, profile, eyes). Keep review
  sheets short: very tall images preview with banding.
- **NPCs need purpose:** jobs with visible steps, answers to Hal, talk he can overhear.
- **T changes him only out of sight** (the user, 2026-11-24, back to their 2026-11-18 rule after a day of
  "anywhere"): `Roam.watchers()` (`CityLife.seenBy`: near, looking his way, nothing between) refuses T, the
  car's change and travel off Earth, and the SEEN / OUT OF SIGHT badge shows it. Keep who counts fair: at 40 m
  and anyone facing his way, the street refused him for people a block off. In the air the ring sets him down first.
- **Movement and physics matter most.** Borrow established techniques (mocap, IK, motion matching,
  momentum steering) rather than inventing them. Lip movement yes; visemes and hair not needed.
- **Boss fights:** challenging like Resident Evil, not Souls. Spam gets very little; blocking and
  parrying open the opponent: "block, and then attack".
- **Efficiency matters:** small textures for distant props, instancing, lazy loading by part.
- **Their dev server runs on 5173: never kill it.** Run yours on 5180. After rebuilding models in
  `public/models`, tell them to hard refresh (Cmd+Shift+R).
- **File hand-off:** macOS blocks reading `~/Downloads`; ask them to copy files into the project
  (they sometimes land in `~/Documents`).
- They ask in plain language and expect the work done, then a clear summary: what changed, what you
  checked, what you didn't.
- **Controls they chose:** no jump, ever. `4` construct wheel (time stops), click to deploy; `3` the ring's second
  tier (level 10 on: the Energy Blast, armed at once while it's the tier's only construct); right
  click or `F` guard; double-tap Space flies (Space up, C down, Shift boost); `L` stores or summons
  the lantern; `H` lights the blue ring (Part Nine's second act, `story/Orange.js`); `E` interacts, and high in flight opens the star chart; `M` travel menu; `T` Hal or
  Green Lantern; `C` changes the view in the car and the jet (`V` toggles voices); `G` phone; `N` map;
  `K` ring stats; Esc or `P` pause; Space or Enter held (A) skips a cutscene seen before (`story/Skip.js`). (`` ` `` is mine: the performance counter.) A controller plays all of it (the user,
  2026-12-02: "Controller Support" in Settings), its layout in `engine/Gamepad.js` `LAYOUTS` and the README.

## Commands

```bash
npm install
npm run dev        # Vite on http://localhost:5173 (strictPort)
npm run build      # production build to dist/; must be clean
npm run assets     # tools/build-assets.mjs: assets/raw/*.glb → public/models/*.glb, rigged (ONLY=name, DEBUG_DIR=dir)
npm run props      # tools/build-props.mjs: assets/props/*.glb → public/models/props/, and CREDITS.md
npm run parallax   # tools/build-parallax.mjs: Parallax's hinged pieces → public/models/parallax.glb (DEBUG=1)
node tools/build-entity.mjs   # the Life Entity's two figures → public/models/entity.glb, entity_chrysalis.glb (DEBUG=1)
npm run people     # tools/build-people.mjs: Rocketbox avatars → public/models/people/ (FETCH=1 downloads)
                   # (both, and fetch-textures, write KTX2 textures with basisu: brew install basis_universal)
npm run voices     # tools/build-voices.mjs: lines.js → public/voices/*.mp3 + manifest.json (ONLY=keys, WHO=chars, FORCE=1)
npm run mocap      # tools/strip-mocap.mjs: assets/mocap → public/anims/
npm run posters    # tools/extract-posters.mjs
node tools/fetch-textures.mjs   # Poly Haven CC0 surfaces: assets/textures/pbr → public/textures/pbr/*.ktx2 (FORCE=1)
```

### Git and GitHub

- **The repo is public and open source by the user's choice**: https://github.com/abhiram1809/Lantern-Game,
  MIT (`LICENSE`), raw scans and videos included. Never commit secrets, tokens or personal data, and
  don't make it private. Commit and push only when asked.
- No `gh` CLI or stored login on this Mac. The user pastes a short-lived token for a push; use it for
  that one command only, then remind them to revoke it:

  ```bash
  T='<token>' git -c credential.helper= -c credential.helper='!f() { echo username=x-access-token; echo "password=$T"; }; f' push
  ```

- Keep every committed file under 25 MB (`assets/raw` and `assets/mocap` are committed).

## How the code works

### Map

```
src/main.js        boot, title / Continue / Parts / Chapters, loading plans, window.__game
src/engine/        Engine (renderer, post chain), Input, Gamepad (the controller), Physics (Rapier), CameraDirector,
                   Time (game-time waits and tweens), Audio (synth), Voice (clips, mouth curve), Save, Slice (building in
                   slices), Ktx2 (the compressed textures' loader)
src/characters/    Rig + Animator, IK, Mocap, Poses, Player (walk + flight), Characters (scans, shaders, JAW), Parallax, Cat (Dex-Starr), Entity (the Life Entity),
                   BodyLanguage, Guardian/Robe/HairCards, FlightSuit, People (Rocketbox)
src/powers/        RingPowers (charge, health, wheel, aim, guard, constructs), Constructs (list, shaders, geometry)
src/scenes/        Bedroom, Dream (+ Inside: Part Eight's), Hyperspace, CrashSite (the lake), Space, Oa + Hall + Battery + Crown, Ferris (the field, the
                   road, Coast City's host scene), Site, Ysmault, Korugar + KorugarSigns + Statue, Qward, Wake
                   (Part Seven's flight through space), Zamaron, Mortuary (Part Seven's sting), Lane (Part Nine's convoy:
                   open space by Korugar, Space's sky and planet built on its own), Varva (Part Nine's Ke'Haan's
                   homestead, the valley, the rocks), Odym (Part Nine's Blue Lanterns' plateau over the clouds), Bloodlake
                   (Part Nine's lake of blood on Ysmault, the Red Lanterns' battery), Vega (Part Nine's Vega system: open
                   space, Okaara, the pact's markers), Okaara (Larfleeze's world: the hoard, the great heap, the palace),
                   Ryut (Part Nine's sting: the ash plain, the black battery), HandHouse (Part Ten: the funeral home from the
                   street), Island (Part Ten: the street as an island, Coastville under it), Cosmos (Part Ten: the galaxies,
                   their stars reading the field), Primordial (Part Ten: the young Earth), Crypt (Part Ten: the crypt of the Corps
                   under Oa), DayCycle
src/city/          Coast City: Layout (the map), Plan (blocks, streets), Kit, Building, Signs (+ SignWorker, SignDraw,
                   SignDrawWorker), Ahead + OffThread + CityWorker (the build's work in workers), HalsBlock,
                   Interiors, Shops, Stock (the shops' products), HalsHome (Las Palmas), Homes (the residential streets),
                   Office, Lod, Lamps, Traffic, Tower, Stream, Ground + Terrain + Relief + Water (the
                   ground, the hills' ground, the water, the quay walls), Landmarks + Highway + Bridge (Highway 1, the Bay
                   Bridge), Parks (Coast Park, the plazas, the city's trees), Hills (houses, roads, the Observatory),
                   Port, Playland, Marina, Waterfront, Palms (every palm, near or as its picture), Homes (the houses' lots)
src/props/         Props (load, clone, helpers), Car (makeCar, planDrive), Smash (every prop touchable)
src/enemies/       Drones, Sinestro, Hammond, Atrocitus, Thunderers, StarSapphire (+ SapphireAlly), Predator, Hunter (the Faceless Hunter),
                   Arkillo, FearCorps (every air battle, both sides, who fights whom), Styles (each fighter's own way)
src/vehicles/      Drive (the car, raycast vehicle), Jet (flight model, mouse aim)
src/story/         one file per part (table above), Voyage, Roam (free roam), CityLife, DinerLife, KorugarLife,
                   Siege, Inside, Invasion, Rematch and Laws (Part Eight's siege of Oa, what's inside Hal, Coast City,
                   Sinestro, the new laws; mixed into Fear), Night + William + Crypt + Remembrance + Kept + Arin + Laira + Walker + Larfleeze + Nekron + Entity + Vessel + White + Past (Part Ten), Rising (how
                   Part Ten's dead come up), Rage + Stray + Remnants + Verdict + Convoy + Odym + Bloodlake + Redring + Hope + Interlude + Vega + Okaara + Avarice + Sting (Part Nine), Orange (the
                   blue ring's hope key against the orange light), Brawl (the fist fight: two boxers on the gym's Body),
                   Skip (which cutscenes have been seen, and skipping them),
                   Life, Work, Emergencies, Pressure, Trap, Album, Gym (the gym's workouts), Shopping (taking, carrying,
                   paying), Inventory (what Hal has on him), lines.js (all dialogue)
src/ui/            UI (HUD, subtitles, cards, pause, loading), PowerHud, TravelHud, VehicleHud, Phone, CityMap,
                   PerfHud (the ` performance counter), Inventory (the I screen), Settings (voices, the controller)
tools/             asset, prop, people and voice builders, autorig, debug renderers, propview.html,
                   voices.html, fight-bots.js, sapphire-bot.js, sapphire-end-bot.js, story-monitor.js, people-test.js,
                   perf-probe.js (what each draw costs), look-shots.js (the same views at the same hours, to compare),
                   bake-window.js + .mjs (the view from Hal's window, baked for Part Three),
                   hood-shots.js + hood-ab.js (the residential streets' views and their costs, build against build), flicker.js,
                   shop-test.js (into a shop, aim, take, pay), prep-products.mjs (the products' downloads cut down),
                   build-parallax.mjs, siege-bot.js, inside-bot.js, invasion-bot.js, rematch-bot.js, laws-bot.js, arkillo-bot.js,
                   window-shots.js (captures of a chapter between two lines: `run({ start, stop, every, prefix })`),
                   convoy-bot.js, stray-bot.js, crypt-bot.js, remembrance-bot.js, kept-bot.js, arin-bot.js, laira-bot.js, walker-bot.js, larfleeze-bot.js, nekron-bot.js, vessel-bot.js (the vessel's and the White Lanterns' fights and hold), entity-test.html, cosmos-test.html (the galaxies), primordial-test.html (the young Earth), build-entity.mjs, hope-bot.js, interlude-bot.js, vega-bot.js, okaara-bot.js, avarice-bot.js, remnants-bot.js (Varva and the verdict), odym-bot.js, bloodlake-bot.js, cat-test.html,
                   figure-test.html (a scan as the game makes it: `sheet(name)`, `close`, `ringShot`), build-cat.mjs, shrink-raw.mjs (a raw scan cut under 25 MB),
                   check-js.mjs (a module's early errors: `node --experimental-vm-modules tools/check-js.mjs <files>`),
                   head-shots.js (a figure's head from the review views: `heads(prefix, rig)`), blast-test.js (the
                   Energy Blast on Oa's range, `#range`: `run({ far, ground })`), load-probe.js (a chapter's load, stage
                   by stage, over several reloads), smoke-bot.js (`run()` at `/?r=N#id`: that a chapter still starts,
                   six seconds of it stepped, its scene, any card, the console's errors), battle-watch.js (a battle's
                   who-on-whom, moves and health), jaw-shots.js (`jaws(prefix, rig)`: a mouth shut and open, close)
```

### Boot and loading

- `entry.js` shows the loader while the game modules download. `main.js` starts Rapier and tracks
  the core scans, Xbot mocap and posters before showing the title. A selected chapter loads its part's
  code and scans with the overlay already shown.
- Continue is the checkpoint played last in any part (`latestCheckpoint()`). A part opens once the
  one before it is finished. A step that throws shows a "The story stopped" card offering a restart.
- **The loading screen** (`ui.loadStart(title, stages)`, `ui.loadStage(key, k)`, `LOAD_PLANS`) covers
  startup and the work between a chapter choice and its first frame. It ends when the scene fades in,
  control is given to the player, or a card takes over. Stalls keep the progress visible.
- Heavy scenes build in slices (`engine/Slice.js`: `sliced(steps, budget)`, generator steps that
  yield; `breath()` yields by message, since timers are throttled in hidden tabs).
  `Story.warmUp()` compiles shaders behind the loading screen in pieces. A step can `yield 'name'`: with
  `window.__sliceProfile = {}` set before a load, the time under each name is added up there (Ferris, the city, the
  landmarks are named). `tools/load-probe.js` (`start(label, '#world', n)`, `step()` on each load, `report()`) times
  loads stage by stage; run it in a visible pane. Free roam's load (2026-11-28, cached): 6.7 s, then 5.2 to 5.3 with
  the work moved off the main thread: the build 4.2 s to 2.6 (it's the CPU's building, not the files). KTX2's
  transcoder has the cores but two (4 to 8 workers).
- **Off the main thread** (the same day): every chapter that builds Coast City loads its props through
  `Ferris.js` `loadCity(names)` (not `loadProps(FERRIS_PROPS)`), which begins in workers what needs no prop
  (`city/Ahead.js` `beginCity`; `city/OffThread.js` runs each job in a worker of its own, `city/CityWorker.js`): the
  terrain's grids (`Terrain.js` `adoptTerrain`, awaited in `Ferris.buildAsync`) and Highway 1's geometry (`Highway.js`
  `generateHighway`, pure data, `packHighway` for the message; `buildHighway({ made })` makes the meshes, colliders
  and the gantries' sign faces, which need the main thread's sign pages). A build in slices waits for the highway
  (`highwayMade(f.sliced)`); one run straight through never does (the answer can't come in), and either works it
  out itself if it isn't there. The shops' signs are painted by a pool of workers (`Signs.js` `paint`,
  `city/SignDrawWorker.js`, drawSign on an OffscreenCanvas, `city/SignDraw.js`: no imports): their place on the page
  is found at once, their pixels come later (`signsPainted()`, awaited at the end of `buildAsync`; a page waits for
  its pending signs before it's compressed, `encodeWhenDrawn`). Painted there, a sign's pixels are identical to the
  main thread's. Left on the main thread: the buildings' geometry (~0.5 s), Hal's blocks (~0.55), the city ground,
  the hills, the shaders.
- `assetUrl()` (`engine/Assets.js`) resolves public files under the Vite build base: every path to `public/` goes
  through it (the signs' worker is sent the base: `SignWorker.js`). `public/sw.js` caches models,
  textures, voices, animations and the signs' encoder under its own scope and refreshes behind it: bump a rebuilt
  scan's number in `SCAN_VERSION` (`Characters.js`). There's none on a local dev host: `main.js` unregisters it (the
  app's browser pane can't fetch through one: files it hadn't cached failed, and the cat's chapter stopped). It keeps a file
  again only when it's changed (by ETag, or date and length): it wrote all 400 MB back on every load.
  JSON is never cached. Bump the cache version to replace the game's cache.

### Game time and the engine

- **Story timing uses game time** (`engine/Time.js`: `wait`, `tween`, `waitFor`, `onFrame`), not
  `setTimeout`. Game time pauses with the game and `engine.advance(seconds)` steps it.
- `engine.timeScale = 0` freezes the world while rendering goes on (the wheel, hit-stop). The frame
  callback gets `(dt, t, real)`; anything that moves while time is stopped uses `real`.
- Post chain: ScenePass → UnrealBloom → grade → Output. `ScenePass` (`Engine.js`, `engine.renderPass`) draws the
  scene into its own multisampled target (4×; the composer's own targets have no samples), and copies it out with
  the **NaN guard (keep it)** and the ambient occlusion (`fx/AO.js`, from its depth: `scene.userData.ao` the
  strength, 0.55 by default, 0 for none). `engine.gradeUniforms` drives the grade (dream sepia, flash, focus, hurt,
  choke, and a scene's own `uSat` / `uContrast` from `scene.userData.grade`, set by `setScene`). Resolution adapts
  to the frame rate, the samples going to 2× before any resolution; `localStorage.gl_res` and `gl_msaa` fix them,
  `gl_ao = '0'` turns the AO off.
- **Death and life** (Part Ten, `fx/Field.js`): a `LifeField` is a map over the ground (death in r, life past itself in g),
  painted each frame by its sources (`add({ at, r, death, life })`, ragged fronts) and kept. A scene with
  `userData.field` has every pixel's colour taken by where it is (ScenePass's copy, from the depth: drained and the ground
  cracked under death, flooded under life; light far brighter than white keeps its colour; `field.keep` a sphere left alone;
  `field.holds`, up to ten feet-and-reach, the Lanterns whose rings hold it off them: `Nekron.js` `nkHolds` each frame);
  `fx/Meadow.js`'s grass and flowers read it in their vertex shaders (dying, lying down, shut; growing, open, the dormant ones
  up out of the street as buds that then open; two kinds of flower, a draw each: daisies and five-petalled cups);
  `field.at(x, z)` is a coarse CPU copy (the street's lights going out, `HandHouse.lights`). The galaxies' stars
  (scenes/Cosmos.js) read a field of their own.
- Each frame's matrices are worked out only where something can be drawn (`Engine.js` `updateDrawn`: hidden
  subtrees are skipped, marked to update when next seen). Between frames, read a hidden object's place only after
  `updateWorldMatrix(true, false)` (as `getWorldPosition` does).
- **Image light:** a scene with `userData.skyEnv` (Ferris, Korugar) is lit and reflected by its own sky dome
  (`fx/SkyEnv.js`: drawn into a PMREM without the sun's disc, again when the sky has changed, ~1.4 ms, at most
  twice a second); the rest still use the studio room (`engine.envMap`). The sky's light is dimmer than the
  room's: such a scene's `environmentIntensity` is about twice what the room needed by day, more at night.

### The controller

- `engine/Gamepad.js`, polled every animation frame (`engine.onTick`, paused or not), plays a gamepad as the keyboard
  and mouse: it works out where he is (`where()` in `main.js`: a menu, the phone, the map, the star chart, the car,
  the jet, on foot) and presses that layout's keys (`LAYOUTS`) as `keydown`/`keyup` events (the mouse's buttons by
  `Input.press`), so nothing reading keys knows the difference. The sticks are `input.pad` (`mx`/`mz` the move, on
  foot only; `lx`, `lt`, `rt` the car's and jet's analog; `aim` the construct wheel's pointer); the right stick is
  mouse look: its tilt to a power (`LOOK.curve`), the turn sped up held at the edge (`TURN`), integrated over each frame's
  real time (a slow frame keeps its whole time; the old cap at 0.1 s slowed the look under 10 fps). The pad read is the one
  last touched whose data is still changing (`choose`: after a focus loss a controller can come back as a second entry
  while the first stays listed, frozen). A `{ tap, hold }` button has two jobs (View: map or travel; ▶: inventory or ring stats). The menus
  (`MENUS`: the pause menu, cards, the story's choices, the inventory, and the diner's `#pick`) get a highlight
  (`pad-focus`) moved by the stick and d-pad and clicked with A; B clicks the button whose words say back.
- Leaving the window (`blur`, or the mouse's lock lost without focus) pauses the game itself (`Story.pause({ auto })`):
  that pause card is `#pause.any`, where any button or a click off its buttons resumes (a direction makes it the plain
  menu). Resume clicked takes the mouse's lock back at once (`input.lock()`, the click's gesture); the controller never
  needs the lock. Settings' controller layout card has a live readout of the sticks and triggers (`readout`).
- `input.usingPad` is whichever was touched last; the hints follow it: `padText(html, ctx)` turns a hint's `<b>K</b>`
  keys into buttons (`GLYPHS` by context), `padKey` a prompt's. Settings (`ui/Settings.js`, Part One's store: `pad`,
  `padLook`, `padInvert`, `padRumble`); `input.rumble(strong, weak, ms)` on blows taken, blocked and parried.

### Story, checkpoints and saves

- `Story` is Part One **and** the shared plumbing: player, camera director, powers, HUD, dialogue,
  pause, the lantern, interactions, collapse. The parts extend it: `Story → Corps`, and
  `Story → Coast → Prisoner → Probation → Exile → Roam → Sapphire → Fear → Rage → Night` (`Prisoner` also copies Corps'
  Oa, travel and Guardian methods onto its prototype; the list is at the end of `Prisoner.js`).
- Each part overrides `get save()`, `steps()` (checkpoint id → async chapter method) and
  `prepare(id)` (the world state a step expects when the game *starts* there). `run(start)` walks the
  checkpoints, saving each before its step. Restarting a checkpoint reloads the page
  (`Save.resumeAfterReload`, `gl_resume` in sessionStorage).
- **Adding a checkpoint:** an entry in the part's list in `engine/Save.js` (unique id), a step in
  `steps()`, state in `prepare()`. Then test it from `#id` **and** played on from the step before.
- **Skipping cutscenes** (the user, 2026-12-11: once seen, everywhere; the jet mission's first one the first time): `story/Skip.js`
  `Cutscenes` (`story.cuts`). A cutscene is a stretch with the letterbox up (`ui.cinematicOn`) and no control, named
  `part:checkpoint:n` (the nth since the checkpoint); in free roam's stretches (`FREE`) by the interaction that began it
  (its action's source, `tagged`), a name given (`named`: travel's `to:earth>oa`), or its first line. Seen once it ends
  (`gl_seen_v1`), or if its chapter was finished before (the next checkpoint reached); `ALWAYS` is the first-time list
  (`probation:testflight:0`, the walk out to the jet). Held 0.8 s it fast-forwards: `engine.fastForward` (`fastFrames`, 30 ms
  of 1/30 s steps a frame, nothing drawn, under `#skipveil`), lines over at once with their cues fired (`ui.fastForward`),
  voices off (`voice.fast`), the mix hushed (`audio.hush`). It stops at `onAsk` (UI and PowerHud call it: the letterbox
  down, `objective(text)`, a `prompt` with a key, `choice`, `pick`, `screen`, `hud.tutorial`, a callout of kind `attack` or
  `fly`), at a checkpoint, or after `LONG` s of game time.
- **A chapter sets up what it needs itself** (suit, HUD, constructs: e.g. `Prisoner.lanternUp()`);
  `prepare()` never runs for a step that's played into.
- Saves (`createSave` in `Save.js`): one store per part in localStorage with a cookie mirror,
  `{ version: 1, checkpoint, reached, settings, stats, unlocks, worlds, savedAt, playedAt }`. Settings
  live in Part One's store; `allUnlocks()` / `allWorlds()` merge parts. **Bump the version for an
  incompatible change** (old saves then reset). Free roam's clock, money and XP are in `LifeSave`
  (`gl_life_v1`). Charge and health aren't saved: each checkpoint sets them.
- **His level is the ring's, in every part** (the user, 2026-11-27): `Life.js` `levelGrowth(level)` (each level better at
  everything: costs ×0.93 a level to 15 and at half the rate after, damage, health, healing, flight drain and speed,
  the parry's window, the aim assist, the ring topping itself up), `applyRing(story, level, stats)` with the spent
  points on top, called by `Story.applyLevel()` from the start (`ringProgress()` reads the store; before free roam
  has made it, the XP is the chapters played) and by free roam's `Life.apply()`. `Story.checkpoint` gives a
  chapter's XP (`CHAPTER_XP`) the first time it's reached (`chapterXp`); `announceLevel` says a level, and the
  second tier at `TIER2_LEVEL`.

### Scenes

- Every scene has `build()`, `update(dt, t, camera, renderer)`, `dispose()`, a `scene`, its own Rapier
  `physics` and `interactables`. Scenes are **built once and entered** (`show()`, `player.spawn()`,
  ground, sounds, `powers.attach()`, `lanternSpots(scene)`); travel goes back and forth, so they stay
  cached. Entering a place must spawn Hal in it and re-register any targets or markers
  (`powers.attach` clears them).
- Interactions: `scene.interact({ position, radius, look, label, action })`. The nearest one shows
  while the player has control; E runs it **with `story.busy` already set**.
- The **Ferris scene** hosts the airfield, the road and all of Coast City. `LOT` (6 km down the road)
  is the frame for Hal's building (Las Palmas, `city/HalsHome.js`: a Spanish Revival court of flats built from the
  kit with the block, two wings to the lot, the court and its gate between, the front range to the street; the
  doors `HOME_DOORS`, his window `WINDOW`), his two detailed blocks (`city/HalsBlock.js`) and the streamed
  city around them (`city/Plan.js` blocks from `city/Layout.js`, `city/Stream.js` builds blocks near the camera,
  boxes beyond; Hal's two outer halves are the cells with `half` / `halRow`). Traffic keeps right: southbound on the
  boulevard is its east half (x 6 to 10); its network is `streetSegments()`, the bridge's lanes and Highway 1's
  (`Highway.js` `highwayLanes()`).
- The shops' stock (`city/Stock.js`): the fit-outs place products (`PRODUCTS`, downloaded) with `stockRow` (facings
  along a shelf) and `stockHeap` (a crate's produce) into `ctx.stock`. Drawn as the goods atlas's boxes and cans (two
  instanced draws for the block) until the camera's within 4.5 m of a shop; then (the products fetched once the
  camera's within 80 m of any shop, `PRELOAD`: at the door, the shelves were the stand-ins the first time),
  each one within 7.5 m of the camera as itself (a `BatchSet` a material, no shadows), its stand-in beyond. `phys`
  items stand on shelf colliders (a gondola's boards, not one box round it) and are knocked off lazily: Hal running or
  leaning into the shelf, a moving body touching one, a construct's sphere, a blow or blast through Smash (`blow` and
  `blast` wrapped); then a Smash 'loose' body, back in the batch where it sleeps. `story/Shopping.js` takes them
  (`stock.aim` along the camera's line), carries them (on his upturned palm, the hand turned in `animator.post`
  after the IK; a big thing between both palms), rings them up at the counter (`checkout`), puts them back, and
  minds the door; what's bought goes into `story/Inventory.js` (`story.inventory`, saved in LifeSave `inventory`).
  The I screen (`ui/Inventory.js`, the user's sketch) shows it with his fixed keys, wallet and phone, the ring's
  pocket (the stowed lantern, keepsakes by the checkpoints reached), Life's grades (`Life.condition()`) and the stats
  (`Life.tally`: constructs, metres flown and driven, property in dollars). `tools/shop-test.js` drives a shop.
- The residential streets (Suburbia, Bayside, Coast Heights, the outer halves beside Hal's blocks: 2026-11-24) are
  lots, `city/Homes.js` (`planLots` from `Stream.replanCells`, `yard`, `garage`, `dingbat`, `homeExtras`, `alleyLine`):
  Spanish Revival, Craftsman, ranch, postwar boxes, dingbats over carports and bungalow courts, a style leading each
  face (`styleMix` by where the block is), garages beside the house, at the back of the drive, on the alley or (a
  corner's) on the side street; one tree kind down a street's parkways (`STREET_TREES`); parked cars in some drives
  (Smash's, through `Lod.addCar`, made after the block's colliders, asleep). Building.js has what they need, opt-in by
  spec: `roof: 'gable'` (`ridge` 'x' or 'z') and `'slab'`, `roofMat`/`roofColor`/`eave`, windows as `{ u, w, h, v,
  pic, lites }`, `flatColor`; `s.lot` makes the tile eaves lighter. A block of lots' trim is gathered by colour
  (`Kit.js` `Sink`) so each near material is one draw. Look at them with `tools/hood-shots.js` (`shots`, `lotShot`).
- Water: one surface at `Terrain.js` `WATER_Y` (-1.5, so the quay walls show), sea, bay, river and basins alike; the
  ground's height is `Ferris.groundAt(x, z)` (the water's surface over water) and `Ferris.waterAt(x, z)`, the
  terrain's baked from the layout (`Terrain.js`: a signed distance to the water). The ring takes the scene's water
  height (`powers.attach({ water })`). In deep water Hal can't swim: in the suit the ring lifts him out, in his
  clothes he's put back ashore (`Roam.updateWater`).
- Grounding: the sun's shadow box is 120 m across round the player (`shadowSpan(60)`), softened by `shadow.radius`;
  every Rig's root is in `contactBodies` and gets a footprint under it, as do the scene's cars
  (`fx/ContactShadows.js`: one instanced draw, a ray down for each). The roads' tyre tracks and ruts are
  `WEAR_GLSL` / `wearRoad()` in `city/Ground.js` (`cityU.uWear` turns them off). The far city's roofs are
  `Stream.buildRoofs` (hidden with their block's box in `farShow`).
- Coast City's haze takes the colour of the sky behind what the camera looks at (`Ferris.update`: `fogBase`
  turned toward `skyColor()` by `hazeSky`); its presets and `DayCycle` set `fogBase`, not `fog.color`. The
  palms' fronds glow by an emissive map in daylight only (`palms.daylight(k)`).
- Other worlds: `CrashSite` (the lake, `terrainHeight`), `Oa` + `Hall`, `Space` (planets from orbit,
  `Voyage.js` routes), `Site` (downtown at night), `Ysmault`, `Korugar` (built, not downloaded;
  `night(on)`: wet streets, the screens' and neon's light in them, `KorugarWet.js`), `Qward`, `Wake` (no ground: Hal can't land; `track(p)` is how far off the line he is),
  `Zamaron` (downloaded crystal re-skinned by `fx/Crystal.js`; the Kept are `kept[i].hold(rig)`), `Okaara` (Larfleeze's
  world: the ground and its heaps one heightfield in `dustMaterial` (the sand turned to a canvas of piled junk by a vertex
  weight, `aJunk`, by world x and z, or for the great heap by its own uvs in metres); the hoard (`HOARD`, 36 downloads
  from Poly Haven, museum scans and Sketchfab: coins to a space shuttle) merged by material and instanced, each role
  drawn within its distance (`DRAW`), whole within `NEAR` (cut to `CAP`), beyond it a copy simplified by `Lod.js` `sloppy`
  (`FAR` of its triangles), its shadow a shadow-only copy of that on layer 1 within `SHADE` (2026-11-30, the user's 19-20
  fps: the hoard was 24.6 M triangles and 11 M in the shadows, every copy whole to 1.6 km; now ~0.9-2.9 M and 0.1 M, 4-7 ms
  a frame at 1024 x 640 against ~30), every copy a box on one fixed body; the great heap a hollow shell (`greatShape`) with
  its mouth, a tunnel (`archTube`) and the palace inside (`palaceFloor`, its gold, the battery's mound); `topAt` the
  first collider down; `collapse` the mouth caving in).

### Dialogue and voices

- Every line is in `src/story/lines.js` (`LINES[key] = { who, text, alien?, style? }`). Play with
  `say(key)`, `lines(k1, k2)`, `bark(key)` (Hal while the player has control: not skippable by
  clicks), `ringSay(key)` (the ring's readout; don't `await` it in training flow), and
  `perform(body, key, cues)` (gestures and head beats cued to words). `ui.overhear()`, `ui.pick()`.
- **Add a line to `lines.js`, then run `npm run voices`.** Kokoro-82M renders each character's voice
  (pitch and effects per character in `CHARACTERS` in the script). Clips are keyed by `who|text`, so
  a changed text needs re-rendering; a line without a clip plays silent with its subtitle.
  `alien: true` lines use the synthetic buzz. Add misread names to the script's lexicon.
- The manifest (`public/voices/manifest.json`) holds each clip's duration, word timings and mouth
  curve; `Story.updateMouths` turns the speaker's jaw from it. `tools/voices.html` auditions lines.
- A line said without a body (`say`, not `perform`) moves its speaker's face if their figure's in the scene being drawn
  (`Characters.js` `speaker(rig, who)`, `faceOf`: each unique scan's figure is listed under its `who` by its mouth, derived
  figures name their own; the nearest the camera wins). Atrocitus's lines in Part Ten were all `say`, and his jaw never moved.
- People with lines of their own, as Ray has (voice `clerk`): Sami at the Blue Marlin's bar (voice `sami`; `lines` to
  Hal and `glLines` to Green Lantern on his SHOPS regular, his talk with Doris and Gus in CityLife's `TALKS`, his word
  on what Hal orders `CityLife.barChime`). A post's own `lines` / `glLines` beat the voice's generic `TALK`.

### Characters and animation

- **Pipeline** (`tools/build-assets.mjs`, `MODELS`): decode, orient to Y-up facing +Z with feet at 0,
  scale to height, weld, simplify, **auto-rig** (`tools/autorig.mjs`: 17 translation-only bones, joints
  from anatomical landmarks, a jaw-line override that puts the face on the head bone), WebP textures.
  Per-model `rig: {}` overrides merge over `RIG_DEFAULTS` (`arms` gives the arm joints outright, in
  metres); `keepSide` / `figure` pick figures from a sheet; `merge` handles models made of parts;
  `rigidPieces` gives each piece of hard armour one bone; `chin: [y, z]` gives the chin outright where an open mouth stops
  the face's search at the upper teeth (Arkillo's lower jaw went to the neck).
- **After any rig change, and before building a new model into a scene**, look at the rig previews
  (`DEBUG_DIR=dir ONLY=name npm run assets`: in `_bones.png` every joint sits inside its limb and each
  limb has its own colour; `_posed.png` bends it) and check the weights:
  `node tools/inspect-weights.mjs public/models/hal_casual.glb out.png` (face and jaw solid red).
- Derived characters are shader layers over scans (`Characters.js`): Sinestro and Korugar's people
  from Abin Sur's scan, the Guardians and Weaponers (`Guardian.js`); Ganthet, the Hall's fifth (`ganthet: true`, the user's
  ask 2026-11-27), has a smaller head and a full head of white hair swept back (`uCap`: the hairline and its volume in the
  shader, three layers of cards: the mass, a looser outer one, fine hairs along the line). `JAW` holds each scan's mouth
  seam, set by eye with the mouth held open.
- **Rings sit on a finger** (the user, 2026-12-04: "neither the green ring nor the blue are visible"; on the hand's line they
  were inside the palm): `attachRing(ring, rig, finger = 'middle', side = 'R')` seats it by `Rig.ringSeat` (the hand's mesh
  cut across every 2.5 mm, the four fingers' loops followed back to their webs, the ring a centimetre past, cut square to
  the finger for its size; per scan, ~25 ms the first time) and `fitRing` makes the band to the finger, its face on the
  back. Hal's green on his right middle finger, the blue beside it on the ring finger (`hpBlue`), Laira's red on his left
  middle. Abin Sur's own figure keeps his sculpted band (`scanRing`: ours inside his hand); everyone from his scan has it
  folded away (`withoutScanRing`). Katma's scan's lump of a ring (and so every Corpswoman's) is pressed into her finger
  (`pressScanRing`: onto the oval her finger is fitted to, smoothed, painted her skin in her shader by `uFoldAt`) and she
  wears ours over where it was (`ringAt`). Scans whose fingers don't come apart (Saint Walker, Star Sapphire, Kilowog) have
  it inside the hand; `fitRing(ring, 0)` makes it plain again. A ring shown in a cutscene needs the back of the hand
  toward the camera: `Story.showHand(anim, rig, side, back, along)` turns it after the IK, the forearm taking the roll
  (the interlude's morning, where a palm held up showed only the bands' undersides). `tools/figure-test.html` `closeAt`.
- `Rig.js`: parameter poses (`Poses.js`) and quaternion poses; the `Animator` crossfades generators
  and layers breathing, lean, gestures, look-at (keep it gentle), arm IK (`reach`, blended between
  targets) and foot IK; `animator.post` runs last.
- `Mocap.js` retargets Mixamo's Xbot clips onto every rig (`MAP`, world-delta retargeting);
  `Locomotion` blends idle, walk and run by speed with the gait advanced by distance;
  `relaxArms` and `smoothArms` fix the clips' bent arms and idle tremor.
- `People.js` / `build-people.mjs`: Rocketbox avatars re-skinned onto our skeleton at build time,
  keeping fingers, eyes and seven blendshapes.
- `Player.js`: momentum ground movement, flight, `strafe` while a held construct is up. **`walkTo`
  does nothing while `player.control` is true and only runs on the ground** (use `Story.touchDown()`
  after flights and fights; `standDown()` after seats). Mount rigs with `player.mount(rig)`.
  `player.ground` feeds the foot IK. Off the ground nothing walks: `fallGen` (Poses `falling`: let down upright by
  the ring in the suit, `canFly`, its speed held to what's under him, `groundBelow()`; arms out falling in his
  clothes) and `touchGen` (the knees taking the touch down, `softLand`); the hard landing's crouch past 9 m/s.

### Powers, props and fights

- `RingPowers`: charge, health, the wheel, aim (camera ray, aim assist), the guard and **parry**
  (`guardHit`: a shield raised within 0.5 s of a blow), and the constructs (`CONSTRUCTS` in
  `Constructs.js`, wheel order; `TIER2`, the second tier on 3, each opened at its `level`). Every cost goes through
  `mods.cost` (`need(id)`, the HUD's `costText`). The Energy Blast (`BlastConstruct`, `createBlastBeam`): held, a
  ribbon turned to the eye from the ring fist to the first thing in its way, `damage` a tick at `rate`, `drain` %/s,
  the ring's `heat` (burned out at 1, lit again once cooled to 0.3); its damage kind is `'energy'` (bosses turn it
  guarded and take it open, like the gatling), props take `'blast'` blows. Armed, the camera goes wide over his
  right shoulder and up (`player.aimShoulder`, `aimLift`). Targets are any object with `{ body, collider, position, radius,
  health, maxHealth, alive, hit() }`; `dealDamage(target, amount, point, dir, kind)`. Construct looks
  come from `constructMesh()` (depth pre-pass, translucent body, additive outline).
- `props/Props.js`: `loadProps(names)` once per set, `prop(name)` clones; roughness floored on load.
  `props/Smash.js`: solid, loose (real mass), breaks (`strong`), car (dents, glass, fire, explosion);
  blows arrive through the ring (`shove`) and collisions (contact-force events).
- `props/Car.js`: `makeCar` dresses a car with seat, pedal and wheel points; scripted driving is
  `planDrive` (the rear axle on arcs and straights, a stop between forward and reverse), checked
  against everything near the path.
- **Bosses read Hal** (Sinestro, Atrocitus, Star Sapphire, the Predator, Arkillo): `stance()` and `LANDS` scale each
  blow by how open they are; between attacks they turn blows and answer them; a parry exposes them; poise
  breaks an attack only with a real hit; a held shield gets flanked. Test balance with bots:
  `tools/fight-bots.js` (`setupDuel()`, `setupSite()`, `run(secs, 'hookSpam' | 'gunSpam' |
  'blocker' | 'turtle')`), `tools/sapphire-bot.js` and `tools/predator-bot.js` (`toFight()`, `fight()`,
  `sequence(kind)` to shoot one attack), `tools/arkillo-bot.js` (`toFight()`, `run(secs, mode)`); compare damage dealt and
  taken. The rematch's `tools/rematch-bot.js` (`run({ cheat, brawl: 'parry' | 'cover' | 'spam' })`; 2026-11-26: the
  fist fight parried 22 s and nothing taken, covered and spammed for four minutes and never won, 25 knockdowns spammed;
  the duel, hooked and guarded, about 80 s and 130 taken, 42 at the lowest, every one of his moves seen).
  The siege's `tools/siege-bot.js` (`toFight()`, `run(secs)`, `toEnd()`) flies by the keys to the worst-off tower
  (2026-11-25: all three held, about 45 / 60 / 45% left, 40 damage taken, the waves cleared at 20-45 s and 100-130 s). Arkillo (2026-11-25, 30 s runs): hooks spammed 69 dealt / 101 taken, the gun 0 / 88, blocking then striking
  ~340 / 0, parrying ~350 / 0, turtling 0 / 105 (his slam).
- **Who fights whom** (the user, 2026-12-11: "do not make it so that everyone follows Hal... not all of them should target
  Hal"): every FearCorps member has its own `foe`, Hal (`fc.hal`, a stand-in with `isHal`) or another member, and `add()`
  takes `target` ('player', an id, a name, a kind, a member or a function: Arin's 'sinestro', Abin Sur's mostly 'player',
  Amon's mostly 'sinestro', Laira's 'player' or 'kilowog') and `avoid`. Otherwise theirs share out (`foeFor`): more than
  `share` (0.66) on Hal, never all of them while ours fight, the rest each on one of ours; a blow may turn one on whoever
  dealt it (`turnOn`). Attack slots are per foe (`take`: two at Hal, one at each of ours, two at a big one). Every attack
  lands on its own foe (`chestOf`, `guard`, `hurt`, `knock`, `shielded`); theirs' bolts can hit ours (`segDist` to the
  chest). Ours fight on their own (`enemies/Styles.js`, by `style`, a kind's by default): `gunner` (rookies, Katma),
  `brawler` (Kilowog: a hammer of light), `duelist` (Sinestro: fan, lance, the one worth his time), `blinker` (Indigo-1: her
  flash in beside one, her staff, and away; `blinkFx` is the story's `mpBlink`), `lover` (Carol: shards, a crystal that
  holds one open, whatever's at Hal first), `healer` (Walker: his light into whoever's hurt worst, Hal too), `atrocitus`
  (his stream through whatever's before him, his claws), `red`, `larfleeze` (an orange claw snatches one and drinks it).
  On the dead, one of ours' light takes hold only once enough of it's on one in the window (`takesHold`, `holdFor`: a bolt
  with up to three of ours, more with more, up to four; Hal's at once; a leader's its own `hold`): six lights at a bolt each
  ended the street's sixteen in 19 s of its 60. Each picks its own foe (`foeForOurs`: spread out, one of the dead another
  light's on first, keener in a small fight), is warned at a
  tell (`warnWill`: shield up, dodge, flash away), guards (`guardWill`), has health and falls back when beaten
  (`hurtWill`, `reel`; ours aren't killed). Posted ones (a `tower`, no style of its own) keep the post's mind
  (`thinkAlly`) with the same guard and health (`tickWill`). Theirs' dead have kinds (`ENEMY`: dead, shooter, grabber) and
  the leaders their own (Abin Sur's black `chain` and `slam`, `fistFx`, the dark links; Arin, Amon's black lance, Laira's
  claws), picked by name. Story chapters loose companions with `kpLoose` (Kept.js; Atrocitus `kpLooseAtro`). Watch a
  battle with `tools/battle-watch.js` (`watch(fc)`, `report()`: the share on Hal, everyone's moves, ours' health, who
  ended each of the dead).
- The Red Lanterns (Part Nine) are FearCorps' third side, `'rage'` (`enemies/FearCorps.js`): a `red` circles close and
  either **spews** (head back, light in the mouth, 0.85 s; then a stream that follows him at 0.85 rad/s and burns through
  the shield: `SPEW`, the stream a ribbon, `spewStream`; one stream at Hal at a time) or **claws** (blocked, parried
  like a lance); a `burner` spews onto a post (the convoy's cage) and drains it, hit it and it turns on Hal a while.
  Beaten, a Red burns out of the green cage and flies off. Figures: `createRedLantern` (a Corpsman with `redLantern`:
  the Sinestro shader's sweep in the Reds' colours, its colours now uniforms `uYCol`, `uYGlow`, `uYRough`, …, and
  `uBlood` at the mouth), flown by `rageFlight` (hunched, arms out like claws). `tools/convoy-bot.js` (2026-11-28): the
  Sinestro Corps held with the cage at ~48%, ~20 taken; the Reds, dodging only the stream it's in, cleared in 45 s, 13
  burned, the cage at 64%; dodging every stream nearby (it never attacked) or standing in them, it lost.
- Larfleeze's Orange Lanterns (Part Nine's second act) are FearCorps' fourth side, `'avarice'`: figures of orange light
  (`createLightFigure(..., { light: 'orange' })`, `HEALTH.orange`), a construct's blow on one **eaten** (`eat`: no damage, a
  quarter of it healed, its light flaring, `C.onEaten`) unless the blue ring has **stilled** it or a parry has **exposed** it;
  their move is the **grab** (`GRAB`: a tell, a rush, then hung on Hal drinking `powers.charge`, `C.feedFx`; blocked it's
  shoved off, parried it's opened); beaten, it comes apart (`downAvarice`). The blue ring's side of it is `story/Orange.js`
  (`OrangeKit`, mixed into Rage): `orHope(fc)` on for a battle (the meter in `#ringhud .hope`, `powers.regen`), `H` or
  `orPulse()` lights it (`HOPE`: those within `radius` stilled for `time`, +`charge` to the green, `cool` to come back),
  constructs made while it's lit take its blue; with the ring under 10% or his health under 30 and the blue ready, a
  "Hope · H" callout (`o.nag`: drained, he has no shield to raise). `tools/vega-bot.js` (2026-11-29, the guard raised once as
  each rush comes and held): with H, two waves of four in 16 to 31 s, nothing taken; without it, 34 s, 8 of 27 rushes
  parried, nothing taken, the ring down to 16%. Before the parry opened them, a fight without H drained the ring to 0
  and stalled at the health floor.
- The Predator is a downloaded wyvern on its own skeleton (`createPredator`): in-place clips cut from its
  two, layers turned about the creature's own axes in the world (rear, lunge, neck aim, jaw, tail, wings),
  three hit parts (head, body, tail) on kinematic sensor capsules following its bones, one health.

### Performance rules

- Measure first (2026-11-23 round two: street 11 PM 14.1 → 11.1 ms, Korugar 7.1 → 4.9; 2026-11-24 the map put the
  street at 13.6 ms and 457 static draws, and its pass took it to 10.4 / 301, against the last commit before the map's
  11.6 / 376 timed the same session; serialised CPU + GPU):
  `` ` `` shows the counter (`ui/PerfHud.js`: frame, GPU time where the browser allows it, draw
  calls and triangles with the shadow pass's share, lights, buffer sizes); `tools/perf-probe.js` lists what each
  draw costs (`table()`, `table({ by: 'root' })`, `systems()`), times a frame (`time()`) and its CPU and GPU apart
  (`split()`, after `view(i)` stages a benchmark view). `bench(label)` runs the four
  standard views (downtown 6 PM, the street at 11 PM, a parked car by day, Korugar's plaza) and keeps the numbers
  in localStorage across reloads; `deltas([...labels])` compares runs. Set `localStorage.gl_seed` first; traffic and
  people still vary by ±20 draws, so judge by `staticCalls` / `staticShadow`, and time one change on and off in
  the same session (a uniform or `visible`) rather than across reloads. On Hal's street half the frame was
  the CPU issuing draw calls (about 6 µs each), so count calls, not only triangles. `time()` waits for the GPU
  each frame, so it's CPU plus GPU; in play they overlap. The GPU is shared with whatever else is running: for a
  GPU cost, time the pass alone in a loop inside one timer query, or alternate on and off and take the minimum.
  Two tabs of the game slow each other (22 → 27 ms, both): to compare against an older build, check it out in a
  worktree, serve it on 5181 and bench it in the same tab, one build after the other.
- Textures: the props', the people's and the surfaces' are KTX2, UASTC (`tools/texture-fit.mjs`, `basisu`): one
  byte a texel on the GPU (ASTC here, BC7 elsewhere), a quarter of RGBA8, and sharper than the WebP they replaced
  (a face's colour map: 51.7 dB against 40.3; Basis's smaller ETC1S mode, 37.8, is worse than the WebP). Each build
  caps a map at its `tex` and at one texel a pixel from the thing's closest view (`near`), halves it while it still
  rebuilds within a tolerance, and folds a one-colour map into the material's factors. Load them through
  `engine/Ktx2.js` (`setKTX2Loader(ktx2)`, `ktx2Texture(url)`). `tools/texture-probe.js` lists what's on the GPU by
  owner and file: Coast City 2026-11-23, 2,742 → 1,073 MB (props 720 → 153, people 678 → 113, cars 460 → 111,
  surfaces 235 → 47). The price is download: those files went from 168 to 472 MB.
- The shop signs (`city/Signs.js` `SignPages`) are 2048² pages on the GPU only, each sign drawn on its own canvas and
  copied into its place (`copyTextureToTexture`; `flush()` makes the mipmaps after), packed by max rects, lightboxes
  and boards on the same pages. The streamed city's are recycled: each block counts the signs it uses
  (`ctx.signUses`), and a page none of whose signs is in use is cleared and filled again. A full page is sealed (the
  streamed city's when the next is begun, Hal's blocks' and the office's once built: `sealAll()`) and compressed to
  UASTC in a worker (`city/SignWorker.js`, Basis Universal's WASM encoder in `public/basis/`, Apache-2.0: ~3 s a page,
  160 MB while a worker's up, put away after 30 s idle), 22.4 → 5.6 MB a page; only the page being filled stays RGBA.
  2026-11-24, arrival in Hal's street: 358 → 91 MB (before, the pages also grew without end: 43, 962 MB, over 80
  blocks). The weathering is seeded by the sign's words and size, so a sign is the same every time it's drawn;
  `localStorage.gl_signs_rgba = '1'` leaves the pages uncompressed, to compare.
- Point lights: four for a whole scene, handed to the nearest sources (`city/Lamps.js`, `LampPool`;
  `adopt(light)` takes over a light something else made and follows its intensity). Every point light
  costs every lit pixel, and changing the count recompiles every material.
- Distance culling, merged statics and car LOD tiers: `city/Lod.js` (a car: its parts within `near` 15 m, merged to
  `low` 28, merged and simplified to a third to `far` 45; a parked one's 6, 16, 32. The user, 2026-11-28: cars
  "load when I'm super close": the flat copy came at 24 m and 16. A textured car is about seven draws). Static
  repeated props are instanced; static matrices frozen; small things and room contents cast no shadows. What comes
  in by distance (the same day, all pushed out): the streamed blocks 300 m (the core 360, towers 950), their trim
  and street kit 120, small props 75 (`HalsBlock.js` `DRAW.small`, Smash's small items in `Ferris`), palms whole
  110. Those cost about 60 static draws in Hal's street (316 to ~375), most of it the cars.
  - The streamed city builds ahead of the camera: `plan` queues each block by its distance now or in 3 s at the
    camera's pace (`vx`, `vz`; `c.q`), so driving and flying the blocks ahead are there first.
- **Culling and batching** (the perf pass, 2026-11-23; the night street went 1,086 → ~400 static draws, 1.6 M → 0.4 M
  shadow triangles, 20 → 14 ms):
  - Occlusion (`engine/Occlusion.js`): a scene's `userData.occlusion` tests big pieces' boxes against the frame's
    depth with GPU queries, the boxes drawn in the scene's own render after the opaque things (`ask(camera)` before
    it, `after()` once it's answered); the streamed blocks are in it, the shore's parts (port, beach, Playland, the
    marina: `Waterfront.js`) and the memorial park.
  - Batches (`BatchedMesh`): Hal's block's props and doors one per material (`Lod.js` `BatchSet`; `move(e, M)` for
    a door swinging, per-copy colours), the streamed blocks' walls, glass, roofs, signs and night light one per
    material (`Stream.js` `CityBatches`: one is drawn only while a copy in it is shown, culled whole by a sphere round
    those; 46 of the street's 51 drew nothing). A batch keeps a copy of all it holds in memory: the trim (barrel
    tiles, sills) stays in per-block meshes that free theirs once uploaded (batched, the city held 553 MB of it).
  - Far cars (`Lod.js` `FarCars`): past `far` (45 m, parked 32) every car of a model is one instanced draw, paint per
    instance (`userData.paint`, `aPaint`), lamps lit from their materials; every car's shadow is its model's shape
    from a shadow-only copy, its own parts cast none.
  - Props (`HalsBlock`): what's touchable and not a car or glass is drawn instanced (`Lod.js` `InstanceSet`: each copy
    within its distance, a shadow-only copy within its shadow distance) until `smash.watch` sees its body move; then
    it's shown as itself. Hal's block merges by material in 600 m cells, their grid off the blocks (`at`).
  - Smash's fixed stand-ins with nothing to draw (a collider for an instanced copy) are kept in a hidden group
    (`smash.stands`, `stow()`), out of the renderer's walk of the scene; one that breaks goes back into the scene.
    The map's 7,800 of them, each visited in every pass, were 1.5 ms of the street's CPU.
  - Far copies in one draw: the memorial park beyond 280 m (`flatCopy`, its cypresses as spindles), the Bay Bridge
    beyond 600 m (`Landmarks.js` `farBridge`: its lit parts kept), Highway 1's piers in its far copy (its columns,
    masts and gantries instanced only for the near chunks). A far copy's colours are its textures' averages
    (`Lod.js` `average`; a compressed texture's on the GPU, `Ktx2.js` `averageColour`).
  - A room's small things are drawn only while the camera's near it (the diner's plates and mugs: `DinerLife`).
  - Shadow-only stand-ins live on layer 1, which every shadow camera sees (`Engine` patches `shadowMap.render`) and
    the camera never does: scans' simplified twins (`Rig.js` `shadowTwin`, a fifth of the triangles; set a twinned
    mesh's shadow with `(m.userData.twin ?? m).castShadow`), palms' cards, cars' models.
  - Characters are frustum-culled by a bind-pose sphere 1.6× wide (they were never culled). Idle particle systems
    aren't drawn. Coast City's desert shrubs hide from the streets.
  - Scans draw at their height on screen (`Rig.js` `detailLevels`): all of it over 260 px, then 30%, 10% and 3.5% of
    the triangles over the same vertices (Korugar's plaza 949 k → 190 k triangles). A figure whose depth is drawn
    first from its whole shape sets `userData.noLod`. A downloaded prop of many parts goes through `flatten` before
    it's placed (Zamaron's plants were 3,100 draws: 46 parts a flower).
  - Far shadows: with the camera high, Ferris widens the sun's box in steps to ±450 m ahead of it (`spanFor`, never
    under a chapter's `shadowSpan`) and the far boxes cast (`Stream.farCast`).
- What casts shadows in a city batch is decided in `Kit.js` (`NO_SHADOW`: glass, lamps, signs, glow, road paint,
  floor tiles, decals, painted trim). A batch piece in a material its block didn't draw before costs a draw in each pass: put
  small additions in the block's existing materials (`metal`, `roofing`).
- Palms go through the scene's palm field (`Ferris.palms`, `city/Palms.js`: `add(kind, matrix)`, `addPair`,
  `remove(id)`), never as meshes of their own: the model within 110 m, its impostor beyond. The collider is
  still made where the palm's placed.
- Per-material numbers go in uniforms, not into shader source (or each material gets a program).

## Testing in the browser

1. **Mute when testing** (and always if asked): `localStorage.gl_mute = '1'`; voices off in the save
   (`Save.setting('voice', false)` before Continue) so lines don't hold fixed-step tests.
   `localStorage.gl_res = '1.5'` for comparable captures.
2. Run your own server on 5180 in the background, then attach the pane with the url-only config
   `lantern-attach` from `.claude/launch.json` (starting a command through `preview_start` hangs):

   ```bash
   SHOT_DIR=<scratchpad>/shots node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5180 --strictPort
   ```

3. Size the viewport first (`resize_window` 1024×640; a hidden pane is 0×0 and throttled). Reset it
   to `desktop` when done.
4. Jump with a hash (`http://127.0.0.1:5180/#question`), click Continue.
5. Step and capture: `await __game.shot('name', seconds)` advances in fixed steps and saves
   `$SHOT_DIR/name.png` (1536×960, no HUD: use a pane screenshot for the HUD). Poke state through
   `window.__game` (`engine`, `story`, `ui`, `input`). Synthetic `KeyboardEvent`s and mouse events on
   the canvas work; two `Space` keydowns within 300 ms fly.
6. Helpers: `tools/texture-probe.js` (the textures on the GPU by owner and file; `ab()` draws one frame
   with the textures from before a rebuild and after), `tools/story-monitor.js` (`run()` steps a chapter (`cuts`: a capture after every camera cut)
   with the engine paused, logs lines and flags bones moving faster than a body can, whole-body flights
   included; `around(prefix, rig)` saves close-ups of a figure and its hands in whatever pose it's in), `tools/fight-bots.js`,
   `tools/sapphire-bot.js`, `tools/people-test.js`, `tools/propview.html?src=…`.
7. Check faces and contact in close-up for anything touching skinning, poses or look-at.
8. `npm run build` at the end; stop your server. If the user is playing on your server, open your own
   tab (`tabs_create`), drive it with `engine.advance()`, and leave the server up. Every source edit
   reloads all tabs.

## Gotchas

**Testing**
- Travel sets `roam.where` and leaves control on all through the voyage: wait for the place's own scene
  (`story.current`, not `Space` or `Hyperspace`) before placing him (`place` threw on a freed controller).
- Test each step from its hash and played on from the one before; `prepare()` can hide what a step
  forgot to build. Read what a step builds only after building it.
- Press E with `KeyE` events, not by calling the action: actions run with `story.busy` set, so a
  `if (this.busy) return` guard makes E silently dead.
- Test the end of every fight with Hal in the air, and every new interaction by walking up to it.
- The test tab pauses itself once the player has control (no pointer lock), so step
  `engine.advance()`; never `await` a story promise without stepping. A pane screenshot after stepping
  shows the last drawn frame: `engine.frame(0)` first. A hidden tab throttles
  `requestAnimationFrame` and timers to ~1 Hz: in-page loops yield by `MessageChannel`.
- A loop of `engine.advance()` never yields to the network: yield a macrotask per step when loading.
- A pending restart (`gl_resume`) beats the URL hash: `sessionStorage.clear()`. Going from `/` to
  `/#id` is a hash change, not a reload: use `/?r=1#id`.
- `#screen button` also finds the last card's buttons: click `#screen.show button`.
- Only POST to `/__shot`: a GET with no body crashes the dev server. It strips dots from a capture's name (`scar_j0.25` is
  saved as `scar_j025`).
- The loading screen's state is `ui.load` (null when it's gone); boot is a loading screen too (`LOAD_PLANS.boot`), ended by the title's card.
- A service worker left from earlier sessions on 127.0.0.1:5180 can break new model files: unregister
  it and delete its caches from the page.
- A model asked for before it's built gets the dev server's index page (200, HTML), and the service worker kept it as
  the model: `sw.js` now never stores an HTML answer for an asset and drops one it holds (`isPage`).
- `shot(name, 0)` renders the camera from before a `director.cut()`; step a few frames after a cut.
- Probe state in the same call that reaches the moment, with `engine.paused`; the tab runs on between
  calls. Measuring a frame counts the game's own frames too: pause and render one frame by hand.
- Flicker tests: render twice with the camera moved 0.5 mm (z-fighting flips whole areas) or 3 cm
  (crawling lines); move `director.pos` / `look`, not `camera.position`.
- Check rooms and spots with Hal's capsule (`world.intersectionsWithShape` on a grid), not by eye.
- Parse a changed file (`rolldown/parseAst`) before reloading: a comment pasted mid-line can swallow
  the rest of it. `tools/check-js.mjs` also catches what a parse doesn't (a `const` declared twice).

- A target beaten inside a blow (`tg.hit` from the hook's sweep) must not take its body out of the world there: the sweep
  shoves it next and Rapier panics (`unreachable`). Drop it at the next frame (`FearCorps` `dropBody`).
- A camera placed by an offset from Parallax's head lands inside it (it's a hundred metres across, and the coil wraps
  round): frame it from Hal's side of it (`pov`, behind his shoulder), and keep him well out from the lens it comes out of.
- The battery's crown has 230 m of nothing under its platforms: a Hal who walks off one falls for ever unless the ring
  catches him (`sg.catch`). Any new floating stage needs the same.
- A module a worker loads must not import the module that makes the worker (Vite bundles the worker into itself):
  `Terrain.js` takes its grids (`adoptTerrain`), and `city/Ahead.js`, on the main thread only, does the asking.
- Another session may be working in this checkout at the same time (2026-11-28: Part Nine's `main.js` imported a
  `story/Rage.js` that wasn't written yet, and nothing started on any server). Leave its files alone; to test, copy
  `src`, `tools` and `index.html` to the scratchpad, link `public` and `node_modules`, and serve the copy.
- `rolldown/parseAst` misses a module's early errors (a `const` declared twice in one scope): the module then fails to
  load in the page and the chapter stops. `node --experimental-vm-modules tools/check-js.mjs <files>` compiles them.
- `story/Gym.js` `fingerBones` writes into the mesh's skin weights, and a scan's geometry is every figure's made from
  it (SkeletonUtils.clone shares it): give the rig its own copy first (`Rematch.js` `ownSkin`, Sinestro's from Abin
  Sur's scan, which Amon and the Corpsmen share). Its skeleton's `boneInverses` array is shared the same way (three's
  `Skeleton.clone` passes it on): pushed onto, every figure made from the scan afterwards had more inverses than bones,
  which three swaps for identities, and came out stretched (everyone in `laws` played on from `rematch`). It copies it.
- Coast City's streets have no colliders until `Ferris.roadGround()` runs (free roam calls it): a story chapter that
  lets Hal land in the city needs it (he fell through the street over Civic Plaza).
- Two methods of one chapter object with one name: the later wins silently (`cvAtrocitus`, the builder of his figure,
  was the chapter's step: the build ran the step). Give builders their own names (`cvMakeAtrocitus`). The same across
  chapters mixed into one part: each has a prefix of its own (the sting's was Stray's `st`, and its `stWalk` replaced the
  cat's: it's `ry` now). Grep a new chapter's prefix first.
- Vite serves an edited module under a `?t=` URL: patching a class imported from the page doesn't reach the game's
  copy (nor reading its state: import the `?t=` URL from `performance.getEntriesByType('resource')`). And editing a tool the
  page has imported reloads the page too. To skip a chapter's steps in a test, patch `__game.story`'s own methods right after Continue (before
  `prepare` ends).
- Line keys are a chapter's prefix and a number, and prefixes run out: `halRm1` was the rematch's (Rm) before the memorial
  park's, whose block silently replaced it; `npm run voices` refused (it checks for keys defined twice). Grep a new suffix first.
- `waitFor(predicate)` has no timeout (a second argument is ignored): race it with `wait(s)`. A chapter waited at the grave for
  an answer only said while Hal had control, and it had none.
- `sgHold(pose)` wraps the pose in `still()` itself: pass `POSES.hover`, not `still(POSES.hover)` (copyPose threw).
- A cable-stayed bridge's stays are colliders: wreckers hung round a tower's head pulled the fight, the player and the
  camera into the fans of cables. A FearCorps post says where its wreckers hang (`slot`, `reach`).
- A `Fire`'s smoke is a linear grey that reads as smoke by day; against a night sky that grey is a pale column, a
  searchlight's beam over every fire on Korugar's plaza. At night give it `smokeColor` near black.
- A `Fire` makes its own `PointLight`: in a scene with a `LampPool` (Coast City), `lamps.adopt(fire.light)`, or each fire
  recompiles every material and lights every pixel.
- A light with no falloff (`decay` 0, Oa's battery's) over glossy black glass (Qward's) lays a sheet of its colour across
  the whole plain: Qward's copy of the battery has none. The glass at roughness 0.24 bloomed the low sun's glint into a
  white sun on the ground and mirrored the sky white behind close shots: 0.38.
- A boss held to a floor (`center`, `radius`) waits at its edge for a Hal knocked off it: give him a ranged answer when
  Hal's out of reach (`Arkillo.think`: the shards), or the fight stalls.
- An IK target worked out from a rig the player is about to leave goes stale when the suit forms (`player.setRig`): take
  the bone from `player.rig` inside the target function, not from a rig captured before (`Prisoner.recharge`).
- A download whose mesh was bound in another frame than its bones (the cat's: skinned as given, by three.js too, it flew
  thousands of units off) is fitted back, each bone's centroid of its vertices onto the bone, and re-skinned (`build-cat.mjs`).
- A scene's exposure is read when it's shown (`Story.show`): changed after, set `renderer.toneMappingExposure` too. And a
  chapter that ends on black hands the next one, played on, a black screen: the next fades its own picture up (the convoy
  relied on its loading screen ending, and played on from `stray` it ran in the dark).
- Agents in worktrees start from the GitHub commit (origin/main), not the local main: reset theirs to main first.
  With `node_modules` symlinked into a worktree, Vite won't serve the KTX2 transcoder (every texture missing): run
  it with a config adding the main checkout's `node_modules` to `server.fs.allow`.
- Start stepping a chapter only once `#loading` has `done`: the loading screen ends on a `requestAnimationFrame`,
  which a hidden pane doesn't run while a loop steps frames (the whole chapter played out behind it).
- A bot that holds Space (or Enter) 0.8 s of real time in a cutscene seen before starts a skip (`story/Skip.js`): the chapter
  then runs on fast until something asks for the player. Clear `localStorage.gl_seen_v1` to see everything as new (a
  chapter finished before still counts as seen).
- A `ui.choice` with a `delay` takes no click for its first moments: a bot clicks its answer each frame until the choice
  goes (`tools/remnants-bot.js`), or it waits there for ever.
- Lines held by voices wait for real time, and cutscene lines for a click: voices off (`Save.setting('voice',
  false)`, `import('/src/engine/Save.js')`) and click the canvas while stepping a chapter.

- A filler that skips what doesn't fit must stop when nothing in its mix fits: `stockRow` looped for ever on a top shelf
  too low for every bag in its mix, and the tab froze (close it and open another: a frozen tab won't navigate).
- Run the dev server on a port nobody's using (`lsof -iTCP:<port> -sTCP:LISTEN`): another agent's server answered on
  5184 and the test's localStorage went to it.
- Test the controller with a fake one (`navigator.getGamepads = () => [pad]`, its `buttons` and `axes` set by hand) and
  `__game.gamepad.poll()` between `engine.advance` steps (stepped frames don't run `onTick`). A held button's second
  job goes by real time: wait it out in real milliseconds.
- A new key the game reads, a new interface that takes keys or a new menu of buttons has no controller until it's in
  `Gamepad.js` (`LAYOUTS`, `where()`, `MENUS`), and a new hint's keys need `GLYPHS`.

**Story flow**
- Particles' `gravity` is up: a positive one rises (the island's falling soil and water went up into the sky). Falling
  things want a negative one.
- `powers.attach` makes the ring's aura again, green: a light that isn't green (the White Lantern's) sets it each frame
  (`vsWhite`), with the construct tethers' `uColor`, the shield and the grade's flash colour.
- The field's grade (fx/Field.js) takes a pixel by where it is in the world, whatever's drawn there: the tear's other place,
  drawn on a plane over dead ground, came out grey. What keeps its own colour sets `field.keep`.
- The street's sky dome (320 m) writes no depth: what's far past it draws over it (the giants, Coastville 300 m down). Its
  stars (300 m) draw in front of a giant 2 km off, which reads as out among them.
- A scan is one material over one texture: whitening a figure whitens its face too (`wtWhiten` keeps the colour to 38% and
  puts the rest in a glow, a halo and a light).
- Taken out of the player's hands in the air (a cut mid-flight), Hal is let down to the floor by the ring: hold him where he
  is through the cut (`player.place` each frame) and `player.airborne` after, or the next fight starts 36 m below it (the crypt).
- A FearCorps breaker hangs 1.3 m and its hips under its post's `anchor` (made for the crypt's seal, overhead), and tears at
  `DEAD.tear`, the seal's slow rate: a post beside them puts the anchor on its surface at hand height (the chrysalis's, a
  metre out, kept them off it for good behind its ball collider) and gives a `drain` (1.8 for the chrysalis) to matter. And
  a post in the battle's `towers` is a column to `keep`: every goal within `col.r + 3` of it is pushed out (the siege's
  towers), so a post the dead must touch sets `top` and `col.top` far below the floor (`Entity.js` `et.post`).
- A checkpoint's `prepare` build runs before the ring is made (`Night.prepare` makes it after): a chapter's build that calls
  `putOnSuit` throws there. Make the suit (`createHal`), don't put it on.
- A chapter's lights add up under the bloom: the Entity's lamp at 7 under the chrysalis, three light columns and a halo at
  0.45 turned every shot of it white. Keep a glowing figure's lamp before it and above, its glow under its own emissive, one
  thin column, a halo under 0.2 (`Entity.js` `LIGHT`).
- `beaten()` sets a member's `alive` false at once, before it falls: wait on `lying` to act on the body lying down.
- A FearCorps post's `wreckers` is counted up every frame by whoever's chaining it and zeroed only for the posts in the
  battle's `towers`: the crypt's seal wasn't in them (there they'd steer the dead off it), its count ran into the thousands
  and the leaves, rattled by it, spun by tens of radians every frame round Hal. A post kept out of `towers` is read and
  zeroed by the story each frame (`crSeal`).
- A touch down (`touchDownAt`, `glideTo`) holsters the ring: a fight that follows it re-arms (`powers.arm`), or his blows do
  nothing (Amon's fight ran out its time). And `powers.attach` clears the ring's targets: attach before the battle's members
  are made, or add their `tg`s again (`Kept.js` `kpTargets`).
- A paused battle (`fc.paused`) runs none of its members' animators, so a story's poses and reaches on them never take: the
  two holding Hal in the park stood frozen in their fight poses a step off him, an arm flung out. Hold the members instead
  (`mode 'hold'`, the battle running), and pick who stands where by who speaks (the front one says Reyes's line).
- A cutscene that takes over from a fight holds the battle: every member, ours too, to `mode 'hold'` (`endAction`,
  `point(null)`, stilled), its bolts cleared, the HUD, the tutorial and the towers' bars hidden (`Crypt.js` `crShut`). The
  seal's watch ran on into its shut, and Hal flew up through a fight still going on behind the cutscene.
- A story's decision is `ui.choice` (big, in the middle; `numbers` for 1, 2 keys, `kicker`, `scrim`, `delay` before it
  takes an answer), never `ui.pick`, the small menu at the side for ordering at a counter: the Hall's went unseen
  while the user pressed Enter through the lines before it. `#choice`'s buttons were left in after a choice and,
  styled to take clicks, sat invisible in the middle of the screen: they're cleared, and hidden ones take none.
- A new world goes in every planet table in `Voyage.js` (leaving Zamaron threw: it was missing from the departures,
  and Hal was left in space).
- The loading screen stays up until a fade up, `giveControl()` or a card: a chapter that opens on a cut with no fade
  (the way home's orbit) plays out behind it. End it (`ui.loadEnd()`) on the first picture.
- `enterCrash()` binds the powers to the lake but doesn't put Hal in it: a chapter there `player.spawn`s him (`place`
  left him in the last scene, and every camera at the lake looked at an empty shore).
- A chapter method can't share a name with a story field (`site`, `pilot`, `trail`): the field wins. The
  `site` step's method is `atrocitus()`; `trail`'s is `followWake()`; the flight-suit rig is `pilotRig`.
- A moment the player acts in without `giveControl` (a hold, a press, a pull) must say so through the UI (`hud.tutorial`, a
  `ui.prompt` with a key, `ui.objective`, `hud.callout(text, 'attack')`), or a skipped cutscene runs on through it with
  nobody at the keys (story/Skip.js stops at those).
- A part's end card that starts the next part must save this part's last checkpoint first.
- A scripted jet or NPC must wait for the player: slow its clock while it's off screen.
- Talk over a scripted flight goes at the talk's pace, not a tween's: Varva's flight in was 11 s, its lines 16, and the two
  hung upright in the air for the rest (`rnArrive` cruises while they talk, and goes down after). Shots of something in
  flight are taken in its frame: the convoy's were cut where it was and it flew out of them (`Convoy.cvShot`).
- `warmUp`'s far pieces compile after the chapter has begun, so its `prepare` must undo to the state
  as it is by then, not a fixed one (the pier's night ran with dusk's lamps: `Sapphire.pierLamps`).
- A goal zone must sit where the player sees the goal, and say on screen why a near miss doesn't count.
- An interaction placed inside a prop's colliders never shows; prefer a prompt that says why not.
- The close-ups (`halClose`, `blHungClose`) go by `player.yaw`, not the object's rotation: Hal hung on his post by
  `object.rotation` alone kept the yaw he had before, and every close-up of him was from behind the post.
- A FearCorps member held by the story mid-attack keeps its spew's stream on in the air: `m.endAction()` before
  `m.mode = 'hold'`.
- Look-at targets outlive cuts: aim heads at what the next shot holds before the fade (Hal turned back
  to a warden still standing at the court), and place walkers in the dark, not after the fade up.
- meshopt's `simplify` stops at seams and separate pieces (the Buddha's scan didn't lose a triangle at a tenth, a coin pile of
  686 coins hardly any): for what's only seen far off, `Lod.js` `sloppy` (its `simplifySloppy`) collapses regardless. And a
  build's `tris` can miss its cap the same way: count what a prop really has before placing hundreds.
- `paintEmblem` on a rig whose materials have already compiled (the suit, worn for chapters before) changes their program
  key but needs `material.needsUpdate = true` to take (`aoFor`). And `this.suit` exists only once `putOnSuit` has run.
- Nothing fades the grade's `uFlash`: whatever sets it fades it, including a chapter entered from one. A `voyage()` leaves
  its arrival's flash up for the place it lands in: a chapter that cuts somewhere else after it dips to black and zeroes it
  (`vgHallIn`), or Oa's Hall came up washed white.
- Camera helpers in absolute heights break on raised floors (the pier's deck is 4.2 m up); work
  relative to the player or a head bone. Cameras placed by offset can land inside crowds and buildings. The close-ups
  (`halClose`, `qwClose`) go by the figure's facing: Hal facing a house's door had his inside the house, its wall or the
  door's post filling the frame (Varva). Turn him to whoever he's talking to, and hand control over with his back to
  open ground.
- Spawn enemies relative to the player, not the arena, and above what's really there (`topAt`): Okaara's Orange Lanterns
  spawned at a heap's nominal height came up inside it and stayed there. A camera placed by offset in a scene of props
  (the hoard; the lake of blood's ring of posts and its trees: `blShot` tests a fat line to each subject and a metre round
  the camera against the fixed colliders, and takes the first clear of a few places) lands inside them: pull it in toward what it looks at (`okSafe`), and keep the spots a figure stands on in a
  cutscene clear of props (his perch over the mouth was among the great heap's).
- A hold-it-on-target test made against the camera lags a moving target (the follow camera eases round: up to 1.4 m off
  with the aim exact): test the way the player has turned it (`camYaw`, `camPitch`), as Walker's ring does (`hpForge`).
- The guard needs `powers.enabled.constructs`: turning constructs off takes the shield too. `player.knock` is the
  Predator's; the player's own push is `player.dash(dir, speed, dur)`.
- Whatever gives control back when an interface closes is set before anything it awaits: the phone's `onHide` came
  after its model loaded, and put away before that (G twice quickly) Hal was left without control.
- `powersFor()` turns flight and constructs back on for the suit: indoors (`Roam.indoors`, his flat) it has to keep
  them off, or a change in the hall let him take off, and flying, interactions and T are gone (the user: "once I
  enter the home, I cannot get out").
- A view turned by yaw and pitch: `(d.z, 0, -d.x)` is the *left* of `d`, so pitching about it turns the wrong way
  (Carol's hold had the mouse and W/S inverted).
- A body on a ball joint (the gym's bags and gloves, `Shops.js` `hang`) went over the top of its beam and through the
  ceiling from one construct's hook: past 70 degrees off the plumb it tears loose instead (`physics.beforeStep`).
- A deck over the water (the bridge, the highway's arches) is somewhere to land (`canLand`), never the flight's
  `ground`/`floor`: as ground it lifted him onto the deck whenever he flew under it.

**Physics**
- A sensor collider blocks the character controller unless its filter skips it (`Player.filter` does):
  the Predator's sensor capsules held Hal inside it.
- Walk on boxes, hull prisms or heightfields (`physics.fixedGround`): the character controller sinks
  into Rapier cylinders and into very large boxes.
- Fixed colliders through Smash pass `shrink: 1` (the default shrinks boxes 6% and leaves gaps).
- Never create a body where another already is; a kinematic body walking into a dynamic one shoves
  it (people's capsules are in no collision pairs).
- A body removed from the world but left in `physics.dynamics` panics Rapier (`Smash.remove`).
- The ring's impacts only damage bodies in `physics.dynamics`, and an impact skips what its sweep
  already touched.
- Locking a body's translation stops its friction; `setCanSleep(false)` for scripted falls (on the
  body's desc: a made body has no `setCanSleep`).
- Rapier's wheel brake is an impulse per step: pass force × dt. `Player.place` must clear fall speed
  and end a scripted walk (it does: a walk left running turned him back toward its old target).
- The controller sometimes returns no movement on a flat floor box (`floorOnly` retry in
  `updateGround`). A ray exactly on a heightfield's cell line can miss.
- Camera and aim rays must skip invisible walls and dynamic bodies.
- `removeFromPhysics` frees the controller with the body (`kcc` null): `place()` while he was out of the world (a
  rift, the car) reached into the freed one and threw (`enableAutostep` of undefined).
- Rapier's autostep climbs only from a stride of about 3 cm, and a small character's frame at 60 fps is less: the cat,
  slowed on each blocked frame, stood at an 11 cm kerb in the alley for good. `Stray.js` tries a blocked step again at
  4 cm; a ball as small as the kerb also meets its edge at 49 degrees, a wall at the default 45 (`setMaxSlopeClimbAngle`).
- Each scene steps its own physics in its `update` (`this.physics.step(dt)`): the Hand family's street had nothing moving
  and never did, and the battle's dead in it stood where they were made (only ours, who have no bodies, moved).
- A companion is a ghost to Hal unless it's `solid` (`Fear.companion`: a kinematic capsule, there only while he has
  control, in `camIgnore`): he walked through Laira.

**Rendering**
- One NaN pixel becomes black blocks under bloom (keep the guard; don't normalise zero vectors).
- A half-size pass reading a full-size depth texture at its own pixels' centres reads on the line between two texels:
  snap to a texel's centre before rebuilding the place (the AO banded flat ground). A depth-weighted blur needs its
  own texel among its samples, or every weight underflows and an edge comes out black.
- Multisample only the scene's target: the composer's full-screen passes drew four samples a pixel and resolved
  each (4.5 ms of 9.4).
- Bloom whites out bright things: keep constructs under ~1.5 and stars under ~1; dim coloured light
  columns; beware big sprites and close lenses.
- Huge ground planes z-fight: cut them into tiles (`flat()`), near plane 0.1 outdoors, nothing layered
  1 mm apart. Move a following shadow box in whole texels (`Ferris.focus`).
- Anti-alias procedural lines and windows with `fwidth` and fade sub-pixel patterns to their average, what's random per
  window too (which are lit: the far towers at night glittered with it, `Stream.js` `buildFar`);
  paint canvas glow maps on opaque black (transparent canvases upload un-premultiplied).
- `onBeforeCompile` reading `instanceMatrix` needs `#ifdef USE_INSTANCING`; `Material.clone()` drops
  `onBeforeCompile`. Adding or removing a light recompiles every material.
- Mirror-smooth downloaded materials catch the environment map as glowing blobs: floor roughness.
- Transparent things at zero opacity still draw; the shadow map is a second pass of every caster.
- `compileAsync` on a whole scene stalls: split it. A scene's first draw uploads all its geometry.
- `mergeGeometries` returns null on mismatched attributes. `Color.multiplyScalar` is linear.
- Geometry whose arrays were freed (`freeArray`) can't be measured: compute bounds first.
- `getImageData` / `putImageData` ignore a canvas's transform: drawn into a page, each sign's weathering read the
  page's corner (its first sign bleached, every other one never worn). `glowTexture()`'s default mid-tone is green.
- Whatever letters the streamed city's sign pages for good (the waterfront) passes a `signUses` it never releases, or
  its page looks unused and is cleared under it. A sign page lives on the GPU only: read it back through a framebuffer.
- A camera inside a translucent construct tints the frame. A glow tube the camera flies inside is seen
  edge-on and vanishes under a view-angle falloff: draw a thin core faded near the camera (`Wake`).
- A bright point light on glossy pale stone (or polished steel: the mortuary's drawers) blooms into a white sun:
  roughness 0.6 or more under it.
- A light on the camera's side of a shaft floods what's near the camera (the crypt's `wallLight` at the camera's height
  turned Hal's throat green on the climb): keep it across the shaft from the camera, 4.5 m off at least. A light at a hand
  burns a white spot into the hand's close-up: put it 25-30 cm over it (Hand's ring).
- A figure's light kept at its head or body lights it from inside: Laira's chin, throat and shoulders burned turning red,
  and the cat's coat went salmon. Keep it off them (in front and above).
- Two materials whose `onBeforeCompile` is one function's source get one program: a define it sets (Meadow's `FL_CUP`) was
  the first material's for both. Give each its own `customProgramCacheKey`.
- A cutscene camera inside a box house showed nothing wrong while the house was a box (its faces culled from inside); once
  it had eaves and a porch hood they filled the frame (Vessel's lash shot stood in a far-side house). Place cameras by the
  street's houses (`HandHouse.js` `streetHouses`), not by eye.
- three.js leaves out a shader define whose value is `false` (`#define X false` never appears, and `X ? a : b`
  doesn't compile): give defines 0 or 1. A shader that fails to compile draws nothing and logs little.
- An impostor painted into a texture: draw it premultiplied on clear black, and divide by alpha when sampling,
  or its thin parts fade to the clear colour in the small mips (the palms' cards went dark with distance). Paint
  the emissive map as well as the colour: two of the palms' frond materials glow by one.
- A sky-lit scene lights its interiors with the sky too (Korugar's tavern went orange by day, violet at night):
  damp the image light and turn the hemisphere fill to the room's own colour while the camera's inside
  (`Korugar.update`, `lightBase`). Code that saves a scene's light values must read the base, not the damped.
- GLSL in a JS template literal: a backtick in a shader comment ends the string; `half`, `out`, `in` and `sample` are reserved
  words (a palm's patch named a variable `out` and every palm on the island vanished).
- three r187 has no `PCFSoftShadowMap` (it warns and uses PCF): softness is `shadow.radius` on `PCFShadowMap`.
- r187's `vColor` is a vec4: a shader replacing `color_vertex` writes `vColor = vec4(1.0); vColor.rgb *= …`.
- WebGL answers occlusion (and timer) queries only after control returns to the browser: a test that renders frames
  back to back never sees them; yield a task between frames (`bench` does).
- The scans' vertex positions are interleaved (decoded meshopt): copy them out (`getX/Y/Z`) for anything that reads
  `.array` (meshopt's simplifier).
- Each car clones its materials and owns its geometry (to be dented), so nothing about two cars is shared by identity:
  key copies of them by model name and part names (`FarCars.model`).
- Hal's street's surface isn't the city's ground: the road in from the field (`Ferris.buildRoad`, x 2–10, 1.2 cm
  up) runs on up to his lot over it. A change to how the city's roads look needs both (`wearRoad`).
- Derivatives (`dFdx`) inside a branch that differs between neighbouring pixels are undefined: work out a bump's
  height outside the branch (the roads' ruts).
- A camera-facing card in the shadow pass faces the sun: its material needs `shadowSide = DoubleSide` (a
  front-faced material's shadow is drawn from its back) and a `customDepthMaterial` with the same vertex code.
- An `EffectComposer` given its own render target takes the target's size for the window's and multiplies by the
  pixel ratio again (the bloom ran at 2.25 times the pixels): `composer.setSize(innerWidth, innerHeight)` after.
- Two systems setting one object's `visible` fight: `Lod` acted only when its own answer changed, so a traffic
  car taken out of its pool 300 m away stayed drawn whole (69 draws each, five of them). What shows or hides a
  Lod-managed object calls `lod.recheck(object)`; `userData.away` keeps it hidden at any distance.
- A district's `Batch` built in small cells (`build(mats, { cell })`) is a draw a material for every cell in view:
  the marina's 120 m cells were 24 of Hal's street's draws from a kilometre off. Cells as big as the district.
- A set built for a chapter's close-ups is seen from all over town once it's in the city (the memorial park: 500
  draws, 790 k triangles of headstones, from Hal's street): merge it by material (`mergeByMaterial`) and swap a
  simplified copy in at a distance (`Ferris.cemLod`).
- A merge's cells cut where their grid's lines run: Hal's street had x = 0 down its middle, and every material of
  his blocks was two draws in each pass. Keep the grid off what's merged (`Batch.buildSteps({ at })`). The streamed
  blocks' 4 km grid split every block across z 0 (the ones round Hal's lot) the same way.
- A `BatchedMesh` takes its attributes from the first geometry added: giving `CityStream.pool` vertex colours left the
  Hills', the Bridge's and the Highway's pools (added first, without them) and then every street lamp's black.
- A Smash collider is shrunk about its centre, so a car's sits 2 cm above its wheels: made on a drive it dropped onto
  it when anything woke it, hard enough to count as a crash (alarms all down the street). Fit the box to the wheels,
  make it after the ground, and `item.settle` (Smash `bump`) skips the first seconds.
- A transparent two-sided material is drawn twice, its back faces then its front (the cypresses' leaf cards, 300 k
  triangles each time): leaves are cut-outs (`Props.js` `prepare`).
- Nothing is tone-mapped or converted to the output colour space when drawn into a render target: a cube of the city
  is linear and brighter than white (the window's bake stores it at a quarter, `BAKED_GAIN`). A cube target's faces
  read back (`readRenderTargetPixels`) and written into images first row first sample the same loaded as a CubeTexture.
- A camera inside an additive cone sees its walls all round and the whole frame washes pale (the news helicopter's
  beam, a "wedge" over the street at night): leave the walls out from inside and light the ground instead.
- The canvas can't read a compressed (KTX2) texture: its average comes from the GPU (`Ktx2.js` `averageColour`). A
  far copy that got none drew its textured parts in their materials' plain colours (the far cars, from the KTX2
  change until this was found).

**Models and props**
- A skinned mesh is drawn by its bones, not its own matrix: `mesh.localToWorld` of a bind-pose point is off by the mesh's
  scale (the Part Nine/Ten scans' are 0.49 in their files), and Nekron's eyes sat in his crotch. A point off the feet in the
  bind pose's metres goes through `rig.root.localToWorld` (a new rig is in its bind pose); its `position` attribute is metres.
- A loader reading the props or the people needs `setKTX2Loader(ktx2)` (`engine/Ktx2.js`), or their textures
  fail. Node tools can't read the built files' textures (sharp has no KTX2): read the sources in `assets/`.
- three flips a texture loaded outside glTF at upload (TextureLoader's `flipY`) and can't flip a compressed one:
  write its rows bottom first (`encodeKtx2(..., { flipY: true })`), or tiles turn upside down and a normal map's
  bumps light from below. A compressed texture without its mips throws when uploaded (`ktx2Texture` waits).
- Lossy WebP halves the colour channels (YUV 4:2:0): on a metal-roughness map it wiped the metal off a police car's
  chrome handles (they shine again in KTX2, as modelled). Build from the sources in `assets/`, not re-downloads:
  Poly Haven's asphalt normal map is a third stronger than the one the game had, and glittered in the sun.
- Tripo sheets can hold several figures (`keepSide`, `figure`); a scanned bow or weapon can be a sheet.
- Paint over a scan in bind-pose object space; push vertices along position-only directions (normals
  differ across UV seams and crack). A scan's sculpted ring can't be cut out: fold it into skin.
- Decimating hard-surface armour shatters it; blended weights bend it.
- A scan's jaw is a hinge in the shader (`JAW`): its `seam` must sit in the dip between the lips and its `width` be the
  mouth's, measured off the dense scan's profile (`TRIS=` on `npm run assets` keeps it dense). Scar's (Sayd's) was on the
  upper lip and half the mouth wide: the jaw looked long one moment and short the next. `soft` is the ramp under the seam
  (6 mm by default): Sayd's 6 mm stretched her lower lip into a pale band; under 3 mm the mouth's inside is darkened, the lit
  colour too (the lips' specular showed pale shapes in it). A seam that sharp run straight back across the cheek slid the lower
  face down under it in a step from the mouth's corner to under the ear (the user's shot of Scar): `corner: 1` curves the jaw's
  edge down from the corners toward the jaw's angle, softens it there and keeps the bridges' darkening off it. To see a jaw's
  weight, paint `vJw` over the colour for a frame (a wrapped `onBeforeCompile` and a cache key of its own).
- The autorig finds the neck as the narrowest slice between 0.8 and 0.93 of the height: Arin Sur's (dead) long locks and tall
  skull put it at 1.67 m, inside her hair, so her neck joint sat at her mouth and every turn of her head sheared her face
  there (the user's "plenty of visual bugs"). A head that big or a figure that short needs `neckMid` given (hers 0.758), and a
  jaw modelled dropped needs `chin` given (Indigo-1's chin was half the neck's and stretched when her neck bent back in
  flight). Look at `inspect-weights.mjs` for every new scan: the face down to the chin solid red.
- A bone-placed light (an eye's sprite) goes on the bone, its offset worked out in the bind pose (`worldToLocal` of the
  root's `localToWorld`): put each frame at a height off the feet, Nekron's rode up over his skull when his walk lowered him.
  Find a face's features on the model, not by eye off a render (a depth map rasterised from its triangles): his eyes went on
  his brow, 2.7 cm over the sockets, and sat there as two dots over dark holes.
- A `bind` box that stops at the autorig's neck blend leaves a band of the chest's weight across the face above it:
  Warth's boxes ended at 1.95 m, the blend's foot, and the trunk's root stretched into a sheet whenever he nodded talking.
  Run a face's boxes up into the head's own weights (`inspect-weights.mjs` shows the band green).
- A scan's normal map can be broken where the scan saw little (casual Hal's face: white rims on brows and lips;
  his throat, grey and facing up, mirrored the sky at a grazing angle). Test with `normalMap = null` and the
  reflections off before repainting a texture (`plainHead` in `Characters.js`).
- The fitted arm axis is pulled off the arm by forearm armour or long hair: Star Sapphire's shoulders
  landed 30 and 67 cm behind her, the upper arms went to the chest and the forearms swung about a
  point behind her back (her arms hung off her in every pose). Measure the limb and give `rig.arms`.
- A cluster scaled up into a spire is as wide as it's tall: one beside the citadel's stair swallowed the
  stair's head and the camera. Check what's within a spire's width of a path.
- Check a downloaded prop's size by a part you know (the hot dog cart's counter was 65 cm high: its umbrellas came
  at head height). A set of pieces (the autopsy lab) isn't centred on its main one: hide the rest by their bounds
  in the prop's own frame (`Mortuary.buildFixtures`).
- A downloaded prop may be two objects, turned, off its origin, or bounded far past its shape: look
  at its parts and ground contact (`piece(..., { root: true })`) and give non-boxes triangle colliders.
- Loaded vertex positions may be interleaved: use `getX/Y/Z` and a plain attribute before moving them.
- GLTFLoader renames nodes (spaces to underscores, `:` stripped) and mesh names include material
  names: anchor patterns on node names. A drop rule matches parents too.
- A Smash item's pose is its body's: change it where it's placed. A wheel modelled turned wobbles
  (`Car.js` `straighten`).
- Downloaded rigs aren't world-aligned: re-skin onto translation-only bones at build time.

**Animation**
- `AnimationUtils.subclip` drops a track with no key inside the cut (an exporter's constant tracks): put
  them back, or those bones keep whatever played before.
- The mixer writes a bone only when its clip's value changes: layers over a clip go back to the clip's
  pose before it runs again, not to the bind pose (a held pose dropped to bind under them).
- A point fixed in a bone's frame, measured while the model is scaled, is wrong at full size (the
  Predator's snout, first seen small inside the battery, ended up 7 m ahead of its head).
- IK target functions must not return a shared scratch vector; helpers taking temporaries need their
  own scratch objects.
- An arm held near full reach shakes, or its elbow swings out (Carol's at the pier's rail went out sideways):
  hold it short of straight, in the body's frame (`steadyHand`); a shorter body needs its own lean.
- A thing carried on Hal's palm (no finger bones) sits on the palm turned up after the IK (`Shopping.posts`); eating,
  bring it to his chin, not his eyes (at eye height a crisp bag hid his face).
- Two arm bones of a length leave the elbow bent by a third at 88% of their reach: an arm meant straight (raised, out)
  wants 92-95%. A lying pose (`lieBack`) holds the forearms up off the body (the heart in Hand's hands had hidden it): a body
  lying still needs its hands put down by IK. A figure that sits up by its holder's turn keeps `hy` out of its poses (the
  holder at its hips on the seat) and flexes its hips as fast as the holder turns, or its legs leave the table (`SIT_UP`).
- A ring seated a little short of the gym's knuckle joint stayed on the hand when the fingers closed, in the air over the
  fist: `attachRing` puts a seat up to 14 mm short of it past it, onto the finger.
- Arm IK set in one scene stays on into the next (Hal walked into the hangar the morning after with his arms still
  pulled to his lap from the Ferris wheel): take every `reach` off when its scene ends, and clear both arms at a
  chapter's start. A hand's IK target must sit within the arm's reach (`Sapphire.handsOnLap` slides it down the
  thigh only as far as 88% of the arm): out of reach the arm goes straight and the hand lands inside the body.
- `BodyLanguage`'s stances are Kilowog's, scaled by head height: its hands on the hips (an idle fidget swaps into it) held a
  slim figure's arms out from her sides like a scan's A-pose, and in the air too. Give a figure its own (`Fear.companion`
  `stances`: `Remnants.js` `LAIRA_STANCES`) and keep it to the ground (`groundStance`).
- A scripted move outside the player's update needs something to run the animator (`onFrame`).
  Seated poses need `player.autoAnim` off. A driver that reads tweened marks runs a frame behind them from
  `onFrame` (its task precedes the tweens made after it): run it from the scene's `updaters` (`Gym.js` `Body`).
- `story/Gym.js` `fingerBones(rig)` gives a scan two finger joints and a thumb (added to its skeleton, the vertices
  past the knuckles weighted over; uncurled they move as before); `grip(side, r)` solves the curls round a bar of
  radius `r` without going into it. `Body` drives a rig: hips placed, feet and hands on marks by IK after the pose.
- Turn a body about its hips, not the object's origin (which is at the feet). Point with the arm on
  the target's side.
- Foot IK only lowers the hips: a root must ride at or above the ground under its feet. `player.ground` is the floor
  under each foot: `player.floorAt` (a ray onto the fixed colliders) in Coast City and Korugar; a `() => 0` there
  had him walk the 14 cm pavements and the shops' floors on bent knees, the hips dropped to reach the street.
- A hand inside a glove: scale the hand bone down (it carries the thumb's weights) and the glove up by as much
  (`Gym.wearGloves`, `HAND_IN`); drawing the fingers in left the thumb through the glove's top in a hook. A stair's slope
  goes through the steps' noses, not the risers' feet, or a body standing on it squats.

**Code**
- `v.copy(p).y += 1.2` is a number, not a vector.
- `a.copy(b).addScaledVector(_t.subVectors(a, b).normalize(), d)`: the copy runs first, so the direction is zero and `a`
  lands on `b` (Hal, Walker and Sinestro all at one point in `redring`, every camera inside them). Work the direction out
  before moving the thing.
- Wrappers and hooks must forward every argument (`(...args) =>`); `tg.hit` takes `(a, p, d, kind)`.
- `f?.(x++)` skips its side effects when `f` is missing.
- A mesh's copy made to draw its depth first (`createLightFigure`'s) must take the mesh's own position, rotation and scale:
  Larfleeze's meshes are scaled 0.49 in his file, the copy drew at twice his size, and black holes came through his light.
- `this.headOf(rig)` returns a function: `anim.lookAt(this.headOf(rig))`, never `lookAt(() => this.headOf(rig))` (the target
  came out a function, the bones NaN, and Larfleeze vanished but for his battery).
- `onFrame` tasks are handed `dt` alone (a scene's `updaters` get `(dt, t)`): one that read `t` had `undefined`, and
  `Math.sin(undefined)` made a sprite's scale NaN (Ganthet's light never showed). Keep a clock in the task.
- A `ShaderMaterial` with `fog: true` needs `THREE.UniformsLib.fog` in its uniforms, or every frame throws in
  `refreshFogUniforms` (the Sciencells' walls of light).
- A figure's hands put somewhere by `anim.reach` are taken back by its BodyLanguage when it speaks or changes stance
  (`rest()`): a prisoner's palms came off his wall when he shouted. `body.hold(side, true)` keeps them.
- Catch fire-and-forget async (`.catch(console.warn)`); an uncaught throw freezes the actor.
- Disposing a scene disposes everything in it: take Hal out first. `input.consume()` a key that opens
  another interface, or it's read twice. Audio starts only after a user gesture.
- Spoken text written outside `lines.js` gets no clip.
- The voice builder's per-line hash includes `LEXICON` and `RESPELL`: one new entry re-renders every clip (and
  changes them). Render new lines with `ONLY=`; leave the tables alone, or restore `public/voices` from git.
- A key defined twice in `lines.js` silently replaces the earlier line, so an earlier part plays a later
  part's text (Part One's "Core breach." played the Qward breach). `npm run voices` refuses to run until
  one is renamed; grep the key's callers to see which moment each means.

## Known weak spots

- The ambient occlusion has only depth (no normals drawn): what's behind glass or a translucent construct is what
  darkens it, and it fades out by 120 m. Zamaron's crystals are still ~600 draw calls. A sign page some long-built
  block (a tower's, from 950 m) still uses can't be emptied, and the sign pages stay RGBA for the ~25 s the encoder
  takes to catch up after arriving in Coast City (13 pages).

- Unreviewed by the user: the flight suit (`FlightSuit.js`), the Weaponers, Part Six's later beats
  (built on my defaults while they slept).
- Star Sapphire's model: weak feet and tiara, a pale fin on each forearm; the night sea's moon glint
  shows as pixelated patches. No Zamaron models yet (the Guardian generator starts from a male scan).
- Part Ten's `william` and `crypt` (2026-12-06): run end to end by script (`tools/story-monitor.js` with `cuts` for the
  cutscenes, `tools/crypt-bot.js` for the crypt: the fight, the climb, the seal held at 18% and 74% in two runs) from their
  hashes and played on from `william` into `crypt`, checked in captures; not played by hand, voices rendered but timed off.
  Hand's hands hold the heart a little above his chest; Scar's ring comes out of her as a glow at her mouth (no gore). The
  crypt is all green light: the dead's silver symbol reads green in it. The seal's leaves are flat blades on pins, no
  mechanism; the dead tearing at it are FearCorps' breakers hung under it. The Guardian Scar kills lies where he falls; the
  other goes into a black shroud and is gone. The rings' fall is small glints and smoke, hard to see from the floor.
  Redone the same day for the user's list (Scar's jaw, the risings, the seal, Hand's call) and run again by script: Torvin's
  rising, the dead out of their vaults, the seal fight and its shut (nothing moving under it, its count and leaves sane,
  held at 23-31%), Hand's call with close-ups of the fist, the claw and the ring on the curled finger, the park's rising;
  checked in captures, not played by hand. Hand's basement is dark but for the ring's violet: the call reads as a
  silhouette until the black comes off the ring. The dead's arms through the earth are the claw pose with the seizure's
  jerks on it; the earth doesn't part round them (the hole is a dark disc).
- Part Ten's `kept` (2026-12-07): run end to end by script (`tools/kept-bot.js`: the climb flown, the fight 30-33 s with
  every one of the dead ended by green and a second light, Amon's 18 s, Hal's health never under 130) from `#kept` and played on
  from the park's end, checked in captures; not played by hand, voices rendered but timed off. Zamaron's other Sapphires are
  put away for it (only Carol is there); the Korugarians Sinestro freed stand behind him and are gone once the fight starts;
  the dead Kept are Rocketbox people; Amon and the Corpsmen have Abin Sur's face; the crystal over Sinestro is the Kept's
  shard grown round him, dropped with him in it; Sinestro's bands on Carol are torus constructs; the black rings' fall is the
  crypt's rain but for the one shown close. The fights are easy for a bot that hits as fast as it can.
- Part Ten's `arin` (2026-12-07): run end to end by script (`tools/arin-bot.js`: the fight 26-60 s by the bot's luck with the
  allies' bolts, all six of Korugar's dead ended and the leaders' pairs reached, Hal's health never under 118; the hold 6.1 s)
  from `#arin`, checked in captures; not played by hand, voices timed off, and not played on from `kept`. Korugar's crowds
  are put away (the plaza's empty but for the dead); the six dead are Korugarians of Abin Sur's scan; Abin and Arin are lit
  by lamps of their own, since black on that plaza showed nothing; the ball of four lights is a white construct sphere, and
  the wet plaza still mirrors its lamp as a spot under it; nobody's pushed back by the hold, only the ball moves; the rings
  flying off are glints with dotted trails. Arin's jaw (`JAW.arin_sur_dead`) doesn't visibly move in close-up, even with
  `uJaw` held at 5 (2026-12-11): her program has the hinge, the uniform reaches it, ~1,500 vertices are weighted by the CPU's
  copy of its formula; the cause isn't found (not her meshes' 0.49 in her file: skinning cancels that, and Sayd's and
  Nekron's, scaled the same, move).
- Part Ten's `nekron` (2026-12-07): run end to end by script (`tools/nekron-bot.js`: flown at Scar and thrown off, then the
  fight, all twelve of the dead ended in the 72 s the charge then took, Hal's health down to 70-79) from `#nekron`, checked in
  captures; not played by hand, voices timed off, and not played on from `larfleeze`. The charge climbs on a clock whatever
  he does (there's no stopping it: the story's); Scar can't be fought, only thrown off from; the house's rubble is the rock
  pack's stones as plaster and tile, with snapped rafters (a box collider each, merged by material); Nekron's walk is his loco at a walk, his hand on the scythe by IK with no
  fingers; the dead rising at "Rise" are the street's twelve again, up out of the ground where they fell; the black
  lightning is five straight shafts; no civilians in the street.
- Part Ten's rework of its ending (2026-12-11, the user's draft, built while they slept): `nekron`'s hundred percent, `entity`,
  `vessel` and `white`, and the flashback in `laira`, run end to end by script (`tools/nekron-bot.js`, `tools/vessel-bot.js`,
  `tools/laira-bot.js`) from their hashes and played on from `nekron` through `entity`, `vessel` and `white` to the end card;
  checked in captures; not played by hand, voices rendered but timed off. The island's underside is one noise-lumped cone; Coastville
  under it is instanced boxes, hip roofs and crowns, its lamps points, its streets drawn in the ground's shader (no
  colliders: off the island Hal flies or falls); the death's cracks and drained colour are a screen pass by world position,
  the grass and flowers are instanced cards, no other plant dies or grows (the palms only drain). Scar's blood is tubes along
  curves with lumps in them, no wound; the tear's pocket is its own little scene (fog, roots of light, sprites), the
  chrysalis in it a second copy; Nekron's chains are instanced links, taut and shivering, with no sag or collision. The growth is the rigs scaled (the Entity's wings bend in
  its shader at any size); the giants in the island's sky are the same rigs 1,250 and 960 times up, 2.3 km off, out of the
  fog. Sinestro's hand into Nekron's chest is an IK reach to his chest bone and a beating black shape there (his ribs don't
  open). The cosmic fights are a story's state machine (`vsBossStart`): the bot guarding every tell was never under 121
  health; how a player who doesn't guard fares is untested beyond the floor (20). The White Lanterns are their own colours
  pulled to white with a glow (their uniforms aren't repainted, no White Lantern symbol but Hal's); the banishment's dark is
  a disc with a violet rim, Nekron pulled into it under a white dissolve. The flashback's Guardians are six of Guardian.js's
  figures, their hands to the crack by IK; the Book is Laws.js's pages of light.
- The fighters' own ways (2026-12-11, the user's list: Styles.js, FearCorps' who-fights-whom): run by the bots in `nekron`
  (twice), `arin`, `kept`, `laira`, `remembrance` and `crypt` end to end, and `convoy` and `siege` 40 s each, with
  `tools/battle-watch.js` (on Hal 0.46-0.77 by chapter; in `nekron` all six of ours ended some of the dead; Indigo-1 fell back
  once in the park, the rookies in the crypt went to 22 of 105); a wide capture of the street fight; not played by hand. With
  the build-up the bots' fights came out: the street's sixteen ended from 4 to 50 s of its 60, Korugar's 38 s, the lake's
  25 s, Amon 45 s, the park's second 12 s. Whether ours end too many before Hal does is to be felt in play. Ours have no bodies: the
  dead's grabs on them hang there by the spring; their shields are dishes of light, their hammer a box, Larfleeze's claw a
  cone; Atrocitus's stream is the Reds' ribbon; the dead's chain is links with no physics on what it pulls. The screams were
  rendered offline and measured, not listened to.
- Part Ten's `walker` and `larfleeze` (2026-12-07): run end to end by script (`tools/walker-bot.js`: the walk 8 s, E at
  Walker; `tools/larfleeze-bot.js`) from their hashes, checked in captures; not played by hand, voices timed off, and not
  played on from the chapter before each. Both are short and mostly talk: Odym has a walk and one E, Okaara none. Walker's
  ring and Hal's are joined by a beam and a flare (no hands touching); the 200% is the charge set so; the Orange Lanterns
  only hover; Larfleeze's walk out of the tunnel is his loco at 2.2 m/s.
- Part Ten's `laira` (2026-12-07): run end to end by script (`tools/laira-bot.js`: the flight to the dome 4-5 s, the fight
  25-30 s with all eight of the lake's dead ended and her pairs reached, Hal's health never under 123, the hold 7 s with the
  camera put on her each frame) from `#laira`, checked in captures; not played by hand, voices rendered but timed off, and not
  played on from `arin`. The dead of the lake are Black Lanterns of Abin Sur's scan; the Reds are on our side by a swap, not a
  turn you see; Kilowog's two rookies hardly matter in the fight (their green is Hal's light, no second); Laira's sockets and
  lips are painted by guessed places on her face, not measured; in the catch his hands are under her by IK with no fingers,
  and she's placed off his chest, not held by physics; the lake's red grade tints every shot.
- Part Ten's `remembrance` (2026-12-06): run end to end by script (`tools/remembrance-bot.js`) from `#remembrance`, checked in
  captures, close-ups of Indigo-1's fist on the staff and her face; not played by hand, voices rendered but timed off, and not
  yet played on from `crypt`. The fights are the battle's, in the air over the lawn: the dead fly (their ash reads as grey
  puffs against the moonlit sky); the bot was hardly touched. The mourners stand (no walking crowd: the cut hides them going);
  Hal sits on the grass by the stone in a pose of ours; the rings' rain is small. Indigo-1's teleports are a dissolve and a
  flash; her staff isn't a construct of its own (her bolts are FearCorps' `indigo`). No funeral wreath (only a holiday one could
  be found) and no temporary grave marker could be downloaded: the markers are built. The Entity, Nekron and Arin Sur are built
  and sheeted but not in a chapter.
- Part Nine's `stray` (2026-11-29): run end to end by script (`tools/stray-bot.js`, the cat played by the keys, both sniffs
  and straight to the tin) from `#stray` and played on into `convoy`, checked in captures; not played by hand, voices
  off. The cat has no jaw (his hiss and the spew are his arch, sound and light); his ring is on his tail (as I remember
  the comics: check); the men walk only once (round the wagon), the rest is cuts; the bag is a trash bag that doesn't
  give in their hands; what he does to them is the dark. The alley's light is a pole lamp's glow with no lamp on the
  pole. Sayd's sleeves drag when her arm goes up far (her gestures must stay small).
- Part Nine's `convoy` (2026-11-28): run end to end by script (`tools/convoy-bot.js`) from `#convoy` and from free
  roam's offer on Oa, checked in captures, not played by hand; its voices rendered, timings with voices off. The Reds and
  the escort's Corpsmen have Abin Sur's face (the Reds' blood at the mouth is a shader line, not a decal); no Zilius
  Zox (its eating a Sinestro Corpsman is left out); Korugar is Space's planet pushed out, its night-side city grid
  reads as lines at that size; Atrocitus's armour catches the sun as a white bar; the flight in is ~35 s of the
  convoy at 7.5 m/s while they talk; the escort fly through each other in the fight; the rubble's rocks are the Wake's.
  Runs on into `odym`. Built before `remnants` and `verdict`: Laira isn't in it yet.
- Part Nine's `odym` (2026-11-29): run end to end by script (`tools/odym-bot.js`) from `#odym`, each answer to the choice,
  checked in captures; not played by hand, voices off, and not yet played on from `convoy`. Brother Warth has no model (an
  elephant-like Blue Lantern, the user's model since) isn't on Odym: Ganthet says he'll meet them on the way. Walker's light is a
  sprite and a lamp; the healing is sparks between the two rings; what Katma sees is said, not shown. The quiver trees are
  a grove of one kind (and its smaller twin) scaled up; the plateau's ground is one grass texture under vertex colours;
  the cloud sea is a shader plane; nothing grows on the far spires but more quiver trees. Odym isn't in free roam's
  places, nor in Voyage's tables. Runs on into `bloodlake`.
- Part Nine's `bloodlake` (2026-11-29): run end to end by script (`tools/bloodlake-bot.js`) from `#bloodlake` (up the
  canyon on the floor, and once flying over the rim to be seen; 2026-12-04 again for the user's list: Warth's face, Hal
  hung in the air through Atrocitus's talk, the posts, Laira's landing, the cameras), checked in captures; not played by
  hand, voices off, and not yet played on from `odym`. The Reds' sentries are a story's circle, not a search; the ambush
  is FearCorps' Reds with Hal's health floored, so it ends on a clock (36 s) or at 30 health; hung, the arms reach the
  fork straight out (a crucifixion more than a Y), the legs in `POSES.hang`. The glide in from far over the lake shows
  Hal small among the held Reds. The lake has no colliders of its own (it's ground a
  metre down: he can walk into the blood). The battery is built from primitives; the rifts read as flowers, as in the
  siege. Warth only talks in this chapter; Walker and Warth aren't seen in the fight (they come "when it begins": the
  next chapter). Runs on into `redring`.
- Part Nine's `redring` (2026-11-29): run end to end by script (`tools/bloodlake-bot.js` `start`, `toPost`, `rage`) from
  `#redring`, checked in captures; not played by hand, voices off, and not yet played on from `bloodlake`. The fight to
  the post isn't balanced (the bot ran it with about 100 of 132 health left, never hitting back); the chase is short (the
  bot caught him in 2 s: a player at boost, a little longer). Walker and Warth land in a shot of their own, upright, their
  hands down; Walker's light reaches the bands as two beams from his ring hand after his line; the talk on the shore is
  back along the spit from Sinestro's post (`SPIT_ROOT`), on dry ground. Laira's body stays on the spit (the comics' Lost Lanterns
  take it later); Hal's red is his suit's glow and seams, not a Red Lantern's uniform, and he has no spew; Walker's
  shield and Warth's wall are construct shapes; the blue wave is a sphere. The Sinestro Corps and the Reds leave by
  tweens, not their battle's minds. Runs on into `hope` (checked by script).
- Part Nine's `hope` (2026-11-29): run end to end by script (`tools/hope-bot.js`) from `#hope` and played on from `redring`,
  checked in captures; not played by hand, voices off. The beam on Walker's ring filled in ~8.5 s with the bot off it a fifth
  of the time (a player's mouse will be slower); the new ring is blue against the lantern's blue base and reads only by its
  rim and glow. Sayd's walk sinks her into the ground and her sleeve drags on a big reach, so Hal goes to her and her hand
  stays low; nobody touches the ring. Walker holds his hand up for his ring, which flies to his wrist and becomes the one
  his figure wears. The Guardians' attempt is beams from their sleeves; Kilowog waits at the Hall's edge, seen behind Hal
  in the Hall. The ring's question and its answers set up `avarice`'s "I hope you stop asking". Runs on into the interlude.
- Part Nine's `interlude` (2026-11-29): run end to end by script (`tools/interlude-bot.js`: the walk in, the card flown by the
  jet's aim, the landing put on the runway by the bot) from `#interlude`, checked in captures; not played by hand, voices
  off, the flight's landing not flown by the bot, and not yet played on from `hope`. The steady leg carries a player far out
  over the sea (west, off the end of runway 27); out there the sea shows a hard straight seam between two shades of water,
  the field's far water (not this chapter's: seen first here). The two rings "lit by each other" are their emissive turned
  up and a glow at his; in the morning they hold their hands out to each other backs up, 1.6 m apart. The blue ring isn't on Hal in free roam, nor on
  his clothes after the chapter.
- Part Nine's `ryut` (2026-11-29): a cutscene, run end to end from `#ryut` by stepping it (`tools/avarice-bot.js` `step`),
  checked in captures; not played by hand, voices off, not played on from `avarice`. Ash's tattoos aren't there (a purple
  Corpsman of Abin Sur's scan); Saarek's ears don't bleed. The hands rise and bend over them; nobody is seen caught (a
  cut to black on the close); they're CohiTrippy's skeletal arm (CC BY, `bone_arm`) scaled up, bending at the wrist, no
  finger joints. The battery is Oa's design in black, not the comics' own.
- Part Nine's `avarice` (2026-11-29): run end to end by script (`tools/avarice-bot.js`) from `#avarice` (wrong answer then
  right, parrying and blocking, with and without H), and played on from Okaara's end (its steps patched short) to the fight;
  checked in captures, not played by hand, voices off. The bot was never hurt (about 34-44 s; it guards everything that
  comes); a player who neither guards nor parries can't win (Hal's health floored at 16). Ophidian is a construct tube with
  a cone for a head, not a serpent model; Laira's vision is her scan in orange light (she says two lines, her hands don't
  reach for him). Hal holding the battery is his arms by IK to its globe (no fingers). The squad only comes in at the end
  (outside, their rings recharged, is said, not shown). The blue ring flies off as itself and a glow. Glomulus isn't in
  it; Larfleeze keeps his battery (in the comics too). The blue ring isn't on Hal in free roam either way.
- Part Nine's `okaara` (2026-11-29): run end to end by script (`tools/okaara-bot.js`) from `#okaara`, and its palace again
  and again from a patched start, checked in captures; not played by hand, voices off, and not played on from `vega`. The
  hoard is downloaded things scattered and stacked over procedural heaps (a canvas of piled shapes over dust): close to,
  the heaps read as crazy paving, the great heap as a lumped hill with things stuck in it. Larfleeze's encounter is a
  story's state machine, not a boss (no health: three lights of the blue near him, `LARF`); the bot parried and never
  took a blow (28 s); without H it can't be won (Hal's health floored). Gretti's death is a dissolve, his copy a light
  figure of Abin Sur's shape (not his seed's look). The origin's figures are stills in poses (the Guardians Sayd's shape,
  the Manhunters Stel's robot); Parallax is the real model made small, gold not orange. No Glomulus, no Blume. The squad
  shoot from where the formation puts them and fly through the heaps. Okaara isn't in free roam's places nor Voyage's.
  Runs on into `avarice`.
- Part Nine's `vega` (2026-11-29): run end to end by script (`tools/vega-bot.js`) from `#vega`, and played on from the
  interlude (its steps cut short by a patch, Hal in the air over Ferris), to the end card; checked in captures, not played
  by hand, voices off. Stel isn't Stel: no open model of him was found, so he's isramtz's "Robot" (CC BY) painted dark
  and green, lying on the dais, unrigged. Scar is Sayd's scan in a red robe with a thin scar, so she has Sayd's face. No
  Blume (the comics' beast that branded Stel) and no Controllers (their raid is Larfleeze's line). The Orange Lanterns are
  five scans in orange light, all with one way of flying; the bot guards every rush and was never hurt, so the fight for
  a player who neither parries nor uses H is untested (Hal's health is floored at 18: without either the fight can't be
  won, and the callout says H). The markers' crowns flicker by
  opacity; Okaara is Space's planet from far off. Runs on into `okaara`.
- Part Nine's `remnants` and `verdict` (2026-11-29): run end to end by script (`tools/remnants-bot.js`) from `#remnants`
  (the fight cheated to his yield), played on into `verdict`, and from `#verdict` with each of the three answers to the
  convoy; checked in captures, not played by hand, voices off. Amon's fight isn't balanced for Laira's bolts (they stop at
  36%, he yields at 30%). Laira's open mouth shows a small dark tab past one corner in close-up. Inside the house there's
  nothing to see (she goes in alone, Hal waits at the door through her lines); the homestead's domes are built, not
  downloaded. Hannu is Abin Sur's scan made stone-grey (Ovacron Six's are rock); his flight off at the end is a red streak
  in the dark. Laira's red is a shader over her scan (her uniform's green to the Reds' red and black, their symbol on her
  chest), not a Red Lantern's uniform.
- Part Eight's `laws` (2026-11-26): run end to end by script from `#laws` (`tools/laws-bot.js`, both answers to the
  Hall's choice) and played on from `rematch`, to the end card and into free roam; checked in captures (the prisoners'
  hands on their walls, the cell's talk, Ganthet, Atrocitus), not played by hand, voices off. The Book of Oa is two
  pages of light, not a book; the prophecy burns off its page as a sheet. Ganthet's hands stay in his robe's sleeves:
  his light is a star at their ends. The Sinestro Corps in the cells have Abin Sur's face; the far ones are figures, not
  scans. Sayd isn't there (in the comics she's banished with Ganthet). The Sciencells' shaft measured 56 draws and
  0.57 M triangles from the top, 3.6 ms a frame CPU and GPU together.
- Part Eight's `rematch` (2026-11-26): run end to end by script from `#rematch` and played on from `invasion` (to the
  end card), the fist fight balanced by the bot's three ways; the duel run once without the cheat; not played by hand,
  voices off. The fist fight is a line: the two of them squared up on it, no footwork round each other, no clinch;
  Hal's punches are a jab, a cross and a hook in turn; knocked down is a crouch. Both suits keep their shape with the
  rings dry (their light out); the Corps over the plaza are streaks. Kilowog and Katma land beside him at the end only.
- Part Eight's `invasion` (2026-11-26): run end to end by script from `#invasion` (`tools/invasion-bot.js`: `run({ floor
  })` counts each site's cost, `toSite(at)` starts one site alone), the bridge rebalanced by it; not played by hand, voices
  off, and not yet played on from `parallax` (the launch from Oa's crown). The rifts are violet (they came through from
  Qward's universe); the far fires are glows, drawn as fires within 650 m; the Corps in the sky are streaks, not figures.
  Kilowog and Katma fight out of sight at their sites; Carol's people only cower. Amon's fight is Sinestro's moves.
- Part Eight's `parallax` (2026-11-26): run end to end by script from `#parallax` and played on from `siege`
  (`tools/inside-bot.js`: the walk 61 s shielding every dive, 124 s and 17 hits walking through them; it doesn't kill
  him, it slows him); not played by hand, voices off. There's no boy: the memory is seen from his eyes, as in Part One.
  The wreck is the F-104 prop blackened, nose down; the fire's flames still bloom. Ganthet drags Parallax back alone and
  the Guardians aren't seen; Kilowog's net is a bowl of light.
- Part Eight's `siege` (2026-11-25): run end to end by script from `#siege` and played on from `capture` (to its loading
  screen and first shots), the fight balanced by the bot; not played by hand, voices off. The rifts are the small violet
  swirls of `Rift` made big, and read as flowers; the Sinestro Corps and the rookies have Abin Sur's face; ours fly through
  each other and Hal; the chains are rings of light with no colliders. Parallax doesn't fight (it can't be hurt: the
  story's choice) and its jaw is the model's own mouth closed by the hinge (the inside of the mouth is one surface split
  between the jaws by angle). A tower that falls goes dark and smokes; nothing breaks off it.
- Part Eight's `capture` (2026-11-25): run end to end by script from `#capture` and played on from `rings`, the fight
  balanced by bots and its end tried with Hal in the air; not played by hand. The Sinestro Corps' rank and file have Abin
  Sur's face too; Kilowog and Katma fly beside Hal by a spring (no collision with the plain's rocks); the cages are bars
  of light with no colliders. Looking south over Qward's glass, close shots still have a grey sheen behind them.
- Part Eight's `rings` (2026-11-25): run end to end by script from `#rings` and played on from `amon`, checked in
  captures; not played by hand, and its timings only with voices off. The Corps' rank and file all have Abin Sur's face
  (seen across the Hall, never close); 23 of them in the Hall are ~0.5 ms of animators a frame and 255 draws.
- Part Seven's last six chapters (`queen` to `hand`) have been run by `tools/sapphire-end-bot.js` and checked in
  captures, not played by hand or reviewed by the user. The hot dog man is a Rocketbox avatar; the pier's Ferris
  wheel cars are built (open bench cars); the funeral home's shelf is Coast Liquor's, its bottles and all.
- The Predator fight hasn't been played by hand: balanced by bots and staged tests (the scripted player
  manages the ground phase, not the air one). Carol held in its beam hangs stiffly.
- The derived Star Sapphires all have Carol's face (other skins, hair, markings); the Korugarians kept
  in crystal still wear the Corps emblem from Abin Sur's scan; the citadel's plaza has only its
  parapet (the `queen` and `predator` arena, not dressed yet). Zamaron isn't in free roam's places yet.
- The streamed city has no interiors or wall props; the houses (Homes.js) can't be entered; Hal's blocks' upper-floor
  flats can't be entered. Tom Kalmaku is a voice only. The hills' houses (Hills.js) and Old Town's courts still have the
  old stucco-and-hip styles; the trees are the field's lumpy shapes tinted (a jacaranda is a lavender oak).
- Hal's flat is still Part One's bedroom scene, not a room inside Las Palmas: its window shows the city drawn from his
  real window into a cube (`Roam.windowView`, `Bedroom.setView`, a face redrawn every half second for the light),
  so the traffic and people out there stand still while he's in. Part Three's morning shows a bake of it at 9:41
  (`tools/bake-window.js`, `public/textures/views/`): re-bake it after changing what's round the lot.
- The map (2026-11-24, built by six agents in parallel and merged): checked in captures, Part Three's `drive` and
  `grave` played through by script, Part Three's `drive` and Part Five's `commute` again on Las Palmas's lot; not played
  by hand. Not re-run: Part Seven's pier chapters (`pier`, `strike`, `return`, `wheel`) with the water 1.5 m lower. No
  traffic on the hill roads; the containers' colours read toy-like; the bay's sea wall and the bluff have no rocks; the
  spurs end in open desert; the in-game map draws Highway 1 from its own arcs (`Highway.js` exports
  `highwayCentrelines()`). A travel error (`null` reading `add`) was seen once in a bench run, not reproduced.
- Scans have no finger bones of their own (only the gym gives Hal's some: `fingerBones`) and lip sync is a jaw only.
- Part Eight's `monday`, `hunted` and `amon` are checked in captures and by script, not played by hand; the Faceless
  Hunter's fight is staged (his net, step and strike, a snare, his yield), not balanced by a bot: the parry paths are
  untested. Amon Sur's chest keeps the emblem's relief as a
  dark disc (its colour and light flattened), and Abin Sur's scan's dark marks on his cheeks; he aims with his open
  palm (no finger bones for a fist), its light in front of it.
- The shops' stock (2026-11-24): checked in captures and by script (`tools/shop-test.js`), not played by hand. What
  Hal carries sits on his open palm (a can on it reads a little like a waiter's); eating is the hand at his chin and a
  nod. A cooler's door doesn't open (his hand stops at the glass). The cases' pastries and the bar's bottles aren't
  taken (bought over the counter; Gus's); the produce heaps aren't physical. What he walked out with, or broke, is
  remembered for the session only.
- The gym's workouts (`Gym.js`) are checked in captures and by script, not played by hand; the jump
  rope's handles are built (cylinders), the rope a tube drawn each frame; a glove's wide cuff shows the wrist.
- Performance still to do (2026-11-25, with Las Palmas, the residential streets and the shops' stock: Hal's street at
  11 PM 336 static draws, 529 k shadow triangles, car by day 295, downtown 6 PM 164; their times not taken clean, the
  GPU shared): the new houses' shadows (+90 k triangles on the street) are the first thing to win back. Before them, Hal's street was ~300 static draws, of which Hal's block's prop batches are ~70 (one per
  material: fewer needs their textures in atlases), the streamed blocks' near meshes ~20, doors and neon ~16.
  Downtown from the air is 0.6 ms over the last commit before the map, at 11 PM (the new ground, the waterfront, the
  trees). Scans have no detail levels in the main pass (a Korugarian is 90 k triangles up
  close); Korugar's built props are ~370 draws of small boxes. The counter's GPU time
  hasn't been read in a visible window (a hidden pane's is meaningless).
- Light: the suit reads dark at night away from lamps: the characters' shader has a rim of the night's light (`u.uRim`,
  `uRimCol`, off by default), on for Hal's suit on Part Ten's island only; Coast City's shop and diner
  interiors are lit by the sky like the street (only Korugar's tavern damps it). Nothing past the sun's 120 m
  box casts a shadow (downtown from the air is unshadowed). The tyre tracks are faint, and downtown's towers at
  night glow into a haze under the bloom. The polish pass was checked in captures, not played.
