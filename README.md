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

![Warlift: the Kestrel gunship fires tracer rounds at a fuel dump, which bursts into a fireball, while its rotor wash kicks up a trail of dust. Two dense pine woods, a smoking wreck and a sandbagged watchtower outpost surround it on The Valley's grassland, with the map of the whole valley in the top-right corner](docs/screenshot.png)

</div>

## About

Warlift is an original arcade game inspired by the mechanics of Technosoft's 1989 game *Herzog Zwei*. The game is being built in the open; this is how it plays today.

- **One gunship over a whole valley.** The Valley is four screens wide and three tall: your HQ camp at the left end, the enemy's at the right, seven sandbagged outposts between them joined by dirt tracks, dense woods, rock fields, ponds and a no-man's-land of craters, tank traps and burning wrecks.
- **A cannon with some kick.** Tracer rounds arc down from the gunship and stop on whatever they hit: dust off the ground, splashes on water, splinters off trees, sparks off steel. Fuel drums go up in a fireball and set off the drums beside them, leaving a scorch mark and a fire.
- **A valley that's alive.** Rotor wash throws up dust (spray over water), cloud shadows drift across on the wind, ponds glint and wrecks smoke. Everything is drawn as whole pixels, so the effects sit with the pixel art.
- **A camera that looks ahead.** The view leads the gunship the way it's flying, so you see what you're heading into.
- **Read by shape, not colour.** Your HQ stands on a round pale pad and the enemy's on a square dark one. On the map in the corner, yours is a white cross, theirs a black square and the outposts hollow squares.
- **Drawn in code.** The ground, its tracks, ponds and shell craters are pixel art generated when the game loads, and the scenery is placed from each map's seed.

## How to play

Press START on the title and you take off beside your HQ. Fly anywhere on the map; the edges stop you. Hold fire to shoot: the cannon fires the way you last flew, or toward the mouse pointer, or wherever the right stick points. There's nothing to fight yet, but the fuel dumps out in the open are worth a burst. The map in the top-right corner shows the whole valley, with a box round what's on screen and a blinking dot for your gunship. Esc (or Back on a controller) returns to the title.

If your system asks for reduced motion, the view never shakes, the gunship doesn't bob, the clouds hold still, the water doesn't twinkle and the title's view stays put.

## Controls

| | Keyboard | Controller |
| --- | --- | --- |
| Fly | Arrows or W A S D | Left stick or D-pad |
| Fire | Z, Space or J, or hold the left mouse button to aim at the pointer | A or RT, or push the right stick to aim and fire |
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
  config.ts          tunables: sizes, flight, camera, cannon, effects, colours, sprite facings
  maps.ts            each operation's map: HQs, outposts, tracks, woods, rocks, ponds and wrecks
  terrain.ts         bakes a map's ground once as pixel art
  world.ts           places the scenery and stands it up, sorted by depth
  effects.ts         particles, scorch marks and screen shake
  atmosphere.ts      cloud shadows, water glints and wreck smoke
  gunship.ts         the gunship's sprite, rim, shadow and rotor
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
