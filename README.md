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

![Warlift: the Kestrel gunship carries a rifle squad on its winch toward the sandbagged watchtower at the crossroads in the middle of The Valley, where one of your squads stands in its pale ring while a ring of pips fills as it takes the outpost. Three enemy squads, each on a dark plate under a black diamond, close in from the right. The top bar shows credits, score, both HQs and the gunship's armour, with the map of the whole valley in the corner](docs/screenshot.png)

</div>

## About

Warlift is an original arcade game inspired by the mechanics of Technosoft's 1989 game *Herzog Zwei*. The game is being built in the open; this is how it plays today.

- **Fly it in, drop it, take the ground.** Buy a rifle squad on your pad, carry it on the winch, and drop it near an outpost: it walks in and takes it. Every outpost you hold adds to your income, and the deeper into enemy ground, the more it scores. Lift a squad back up to put it somewhere better.
- **The enemy comes to you.** Enemy squads march out from their HQ to take outposts. Your cannon and your own squads stop them, and everything destroyed drops a supply crate worth credits to whoever flies over it first. Each HQ has a roof gun that shows a white light just before it fires.
- **One gunship over a whole valley.** The Valley is four screens wide and three tall: your HQ camp at the left end, the enemy's at the right, seven sandbagged outposts between them joined by dirt tracks, dense woods, rock fields, ponds and a no-man's-land of craters, tank traps and burning wrecks.
- **A cannon with some kick.** Tracer rounds arc down from the gunship and stop on whatever they hit: dust off the ground, splashes on water, splinters off trees, sparks off steel. Fuel drums go up in a fireball and set off the drums beside them, leaving a scorch mark and a fire.
- **A valley that's alive.** Rotor wash throws up dust (spray over water), cloud shadows drift across on the wind, ponds glint and wrecks smoke. Everything is drawn as whole pixels, so the effects sit with the pixel art.
- **A camera that looks ahead.** The view leads the gunship the way it's flying, so you see what you're heading into.
- **Read by shape, not colour.** Your squads stand in a hollow pale ring; the enemy's stand on a square dark plate under a black diamond and are drawn darker. Outposts fly a pale pennant (yours), a dark square flag with a cross (theirs) or a bare pole. On the map in the corner, yours are white crosses and dots, theirs black squares and dots.
- **A band in the machine.** The sound is synthesised live: FM drums and slap bass that bring in guitar stabs when the enemy is close, and a sound for every shot, buy, drop, capture and hit. M turns it off, and the game remembers.
- **Drawn in code.** The ground, its tracks, ponds and shell craters are pixel art generated when the game loads, and the scenery is placed from each map's seed.

## How to play

Press START on the title and you start over your helipad. Tap GRAB on your HQ's pad (or an outpost you hold) to buy a rifle squad for 10 credits, fly it out (a load slows you down), and tap GRAB again to drop it: it walks to the nearest outpost that isn't yours and takes it in 3 seconds, or 1.5 with two squads, as long as no enemy is within reach. An enemy outpost drains to neutral first. Tap GRAB over one of your squads to lift it.

Hold fire to shoot: the cannon fires the way you last flew, finding any enemy within 30° of that, or toward the mouse pointer, or wherever the right stick points. Fuel drums explode. Fly over a crate to take its credits.

Your gunship has five armour. The HQ guns can hit it; over your own pads it mends a hit every 1.5 seconds. If it goes down you lose what you were carrying and are back over the helipad three seconds later. Destroy the enemy HQ to win; lose yours and the battle's over. The top bar shows your credits and income, your score, both HQs and your armour; the map in the corner shows the whole valley. Esc (or Back on a controller) returns to the title.

If your system asks for reduced motion, the view never shakes, the gunship and crates don't bob, squads don't bounce as they walk, the clouds hold still, the water doesn't twinkle and the title's view stays put.

## Controls

| | Keyboard | Controller |
| --- | --- | --- |
| Fly | Arrows or W A S D | Left stick or D-pad |
| Fire | Z, Space or J, or hold the left mouse button to aim at the pointer | A or RT, or push the right stick to aim and fire |
| Grab: buy, drop, lift | X, K or Shift, or right-click | B, X or RB |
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
