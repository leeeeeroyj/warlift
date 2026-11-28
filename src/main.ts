import Phaser from 'phaser';
import { ATTRACT } from './attract';
import { COLORS, HEIGHT, RENDER_SCALE, WIDTH } from './config';
import { BattleScene } from './scenes/BattleScene';
import { HudScene } from './scenes/HudScene';
import { TitleScene } from './scenes/TitleScene';

/** Loads the self-hosted fonts (relative URLs, so they work under any base path). */
function loadFonts() {
  const faces = [
    new FontFace('Black Ops One', 'url(fonts/black-ops-one.woff2)'),
    new FontFace('Pixelify Sans', 'url(fonts/pixelify-sans.woff2)', { weight: '400 700' }),
  ];
  return Promise.all(faces.map((f) => f.load().then((loaded) => document.fonts.add(loaded))));
}

async function start() {
  // Phaser bakes text into textures when it's created, so the fonts must be ready first.
  // A demo on Arcadia's cabinet must show play within 2 s, so it waits less.
  await Promise.race([loadFonts(), new Promise((resolve) => setTimeout(resolve, ATTRACT ? 400 : 2000))]).catch(() => {});

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: WIDTH * RENDER_SCALE,
    height: HEIGHT * RENDER_SCALE,
    backgroundColor: COLORS.night,
    pixelArt: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    // Two touch pointers: one per thumb. A demo has no input plugins and no audio context at all.
    input: ATTRACT ? { keyboard: false, mouse: false, touch: false, gamepad: false } : { gamepad: true, activePointers: 2 },
    audio: ATTRACT ? { noAudio: true } : {},
    scene: [TitleScene, BattleScene, HudScene],
  });
  // Dev-only handle for poking at the running game from the console or a test script.
  if (import.meta.env.DEV) Object.assign(window, { __warlift: game });
}

void start();
