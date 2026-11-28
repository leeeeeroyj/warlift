<div align="center">

# Warlift

**Fly it in. Drop it. Take the ground.**

A top-down action-strategy game: fly a heavy-lift gunship over a contested valley. It runs in the browser with a keyboard, mouse or controller.

### [▶ Play it now](https://leeeeeroyj.github.io/warlift/)

[![Deploy](https://github.com/leeeeeroyj/warlift/actions/workflows/deploy.yml/badge.svg)](https://github.com/leeeeeroyj/warlift/actions/workflows/deploy.yml)
![Phaser 4](https://img.shields.io/badge/Phaser-4-8a5cf6)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

![Warlift: at the crossroads in the middle of The Valley, the Kestrel gunship hovers with a scout car on its winch while your rifle squads, each in a pale ring under a pennant, take the sandbagged outpost and a ring of pips fills round it. Your tank and a second scout car come up behind. On the right, enemy squads and a tank stand on dark plates under black diamonds, and an enemy SAM site shows a ! with a dotted ring round it: it's about to fire at the gunship. The top bar shows credits, score, both HQs, armour and fuel, with the map of the whole valley in the corner](docs/screenshot.png)

</div>

## About

Warlift is an original arcade game inspired by the mechanics of Technosoft's 1989 game *Herzog Zwei*. The game is being built in the open; this is how it plays today.

- **Fly it in, drop it, take the ground.** Buy a unit on your pad, carry it on the winch, and drop it where the fight is. Rifle squads take outposts; every outpost you hold adds to your income, and the deeper into enemy ground, the more it scores. Lift a unit back up to put it somewhere better.
- **Four units, four orders, one button.** Tap GRAB for the usual thing. Hold it and time slows to a third while a wheel opens round the gunship: point at a rifle squad, a scout car, a tank or a SAM site to buy, or at PUSH, PATROL, HOLD or TAKE to drop with that order.
- **Warned first.** Tanks flash white before they fire, and a SAM site shows a ! and a dotted ring of its reach before it launches at your gunship, so moving off makes it miss. Each HQ has a roof gun that shows a white light just before it fires.
- **The enemy comes to you.** The enemy spends its credits on rifle squads, scout cars, tanks and SAM sites and sends them out from its HQ. Your cannon and your own units stop them, and everything destroyed drops a supply crate worth credits to whoever flies over it first.
- **Cover matters.** Units walk round woods, rock fields and ponds, and woods and rocks stop rifle and tank fire.
- **One gunship over a whole valley.** The Valley is four screens wide and three tall: your HQ camp at the left end, the enemy's at the right, seven sandbagged outposts between them joined by dirt tracks, dense woods, rock fields, ponds and a no-man's-land of craters, tank traps and burning wrecks.
- **A cannon with some kick.** Tracer rounds arc down from the gunship and stop on whatever they hit: dust off the ground, splashes on water, splinters off trees, sparks off steel. Fuel drums go up in a fireball and set off the drums beside them, leaving a scorch mark and a fire.
- **A valley that's alive.** Rotor wash throws up dust (spray over water), cloud shadows drift across on the wind, ponds glint and wrecks smoke. Everything is drawn as whole pixels, so the effects sit with the pixel art.
- **A camera that looks ahead.** The view leads the gunship the way it's flying, so you see what you're heading into.
- **Read by shape, not colour.** Your units stand in a hollow pale ring and show their order when you fly near (an arrowhead for PUSH, a ring for PATROL, a square for HOLD, a pennant for TAKE); the enemy's stand on a square dark plate under a black diamond and are drawn darker. Outposts fly a pale pennant (yours), a dark square flag with a cross (theirs) or a bare pole. On the map in the corner, yours are white crosses and dots, theirs black squares and dots.
- **A band in the machine.** The sound is synthesised live: FM drums and slap bass that bring in guitar stabs when the enemy is close, and a sound for every shot, buy, drop, capture and hit. M turns it off, and the game remembers.
- **Drawn in code.** The ground, its tracks, ponds and shell craters are pixel art generated when the game loads, and the scenery is placed from each map's seed.

## How to play

Press START on the title and you start over your helipad. Tap GRAB on your HQ's pad (or an outpost you hold) to buy a rifle squad for 10 credits, fly it out (a load slows you down), and tap GRAB again to drop it: it walks to the nearest outpost that isn't yours and takes it in 3 seconds, or 1.5 with two squads, as long as no enemy is within reach. An enemy outpost drains to neutral first. Tap GRAB over one of your units to lift it.

Hold GRAB instead of tapping it and the battle slows to a third while a wheel opens. On a pad it offers four units: up a rifle squad (10 credits), right a scout car (20), down a tank (40), left a SAM site (25). With a load it offers four orders: up PUSH (march on the nearest enemy outpost, then their HQ), right PATROL (circle your nearest outpost and chase off anything that comes close), down HOLD (stay here), left TAKE (take the nearest outpost that isn't yours). Point with the arrows, the stick, or by dragging the mouse with the right button held, then let go; let go without pointing and nothing happens. A tap buys whatever you bought last, and drops a unit on its usual order: TAKE for rifle squads, PATROL for scout cars, PUSH for tanks and HOLD for SAM sites.

Rifle squads are the only units that take outposts. Scout cars are fast and fire on the move. Tanks are slow and tough, and their shells do double damage to an HQ. SAM sites are the only units that fire at the air.

Hold fire to shoot: the cannon fires the way you last flew, finding any enemy within 30° of that, or toward the mouse pointer, or wherever the right stick points. Fuel drums explode. Fly over a crate to take its credits.

Your gunship has five armour. SAM sites and the HQ guns can hit it; over your own pads it mends a hit every 1.5 seconds. It also has 75 seconds of fuel, which refills over your pads; run dry and it limps along at under half speed until you get back to one. If it goes down you lose what you were carrying and are back over the helipad three seconds later. Destroy the enemy HQ to win; lose yours and the battle's over. The top bar shows your credits and income, your score, both HQs, your armour and your fuel; the map in the corner shows the whole valley. Esc (or Back on a controller) returns to the title.

If your system asks for reduced motion, the view never shakes, the gunship and crates don't bob, units don't bounce as they walk, a tank about to fire turns steady white instead of flashing, SAM sites don't hop, the clouds hold still, the water doesn't twinkle and the title's view stays put.

## Controls

| | Keyboard | Controller |
| --- | --- | --- |
| Fly | Arrows or W A S D | Left stick or D-pad |
| Fire | Z, Space or J, or hold the left mouse button to aim at the pointer | A or RT, or push the right stick to aim and fire |
| Grab: buy, drop, lift | Tap X, K or Shift, or right-click | Tap B, X or RB |
| Choose a unit or an order | Hold GRAB and point with the arrows, or drag with the right button held | Hold GRAB and push the left stick |
| Sound on or off | M | Y |
| Start | Enter or Space, or click **START** | A or Start |
| Back to the title | Esc | Back |

Controllers show up once you press a button.

## Run it locally

You need [Node.js](https://nodejs.org/) 20.19+ or 22.12+.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check and build to dist/
```

Every push to `main` builds the game and deploys it to GitHub Pages.

## Project layout

```
src/
  main.ts            game setup and fonts
  config.ts          tunables: sizes, flight, camera, cannon, effects, units, rules, colours, sprite facings
  war.ts             the ground war: units, orders, outposts, HQs, shots, crates, credits, score, waves
  nav.ts             the flow field that walks units round woods, rocks and ponds
  maps.ts            each operation's map: HQs, outposts, tracks, woods, rocks, ponds and wrecks
  terrain.ts         bakes a map's ground once as pixel art
  world.ts           places the scenery and stands it up, sorted by depth
  effects.ts         particles, scorch marks and screen shake
  atmosphere.ts      cloud shadows, water glints and wreck smoke
  gunship.ts         the gunship's sprite, rim, shadow, rotor and winch
  synth.ts           FM voices and noise on Web Audio, and the mute setting
  sfx.ts, music.ts   the sound effects and the battle loop
  controls.ts        keyboard, mouse and gamepad input
  text.ts            crisp text in the game's fonts
  view.ts            camera fitting and the reduced-motion check
  scenes/            title screen, the battle and the HUD
assets/sprites/      the game's 16 × 16 sprites, and strips of scenery variants
assets/fonts/        Black Ops One and Pixelify Sans, with their licences
design/              concept sheet and build plan
tools/sprites.py     sprite search and export script
tools/cdp.mjs        shared headless Chrome harness for the tests
tools/*-test.mjs     headless Chrome checks
```

## Credits

- **Sprites:** from the CC0 [Angais/pixel-art-atlas-1.4m](https://huggingface.co/datasets/Angais/pixel-art-atlas-1.4m) collection of AI-generated pixel art, found with [Pixel Search](https://huggingface.co/spaces/cfahlgren1/pixel-search).
- **Fonts:** [Black Ops One](https://fonts.google.com/specimen/Black+Ops+One) by the Black-Ops Project Authors and [Pixelify Sans](https://fonts.google.com/specimen/Pixelify+Sans) by the Pixelify Sans Project Authors (both SIL Open Font License).
- **Engine:** [Phaser](https://phaser.io/).
- **Inspiration:** Technosoft's *Herzog Zwei*. Warlift is an original game and isn't affiliated with or endorsed by the original's rights holders.

## License

The code is released under the [MIT License](LICENSE). The sprites in `assets/sprites/` and `design/` are CC0 (public domain), and the fonts in `assets/fonts/` are under the SIL Open Font License.
