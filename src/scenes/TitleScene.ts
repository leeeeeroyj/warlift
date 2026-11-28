import Phaser from 'phaser';
import { ATTRACT, attractSeed } from '../attract';
import { Atmosphere } from '../atmosphere';
import { COLORS, EFFECTS, HEIGHT, RENDER_SCALE, SPRITES, TEXT, WIDTH } from '../config';
import { Controls } from '../controls';
import { Effects } from '../effects';
import { GunshipView } from '../gunship';
import { VALLEY } from '../maps';
import { Ground } from '../terrain';
import { Music, TITLE_SONG } from '../music';
import { Sfx } from '../sfx';
import { isMuted, restoreMute, Synth, toggleMute } from '../synth';
import { label } from '../text';
import { loadHi } from '../hi';
import { fitCamera, reducedMotion } from '../view';
import { placeWorld, STRIPS, worldFor, type World } from '../world';

/** The name over The Valley: the camera drifts across the map while a gunship sweeps low over it. */
export class TitleScene extends Phaser.Scene {
  private controls!: Controls;
  private world!: World;
  private gunship!: GunshipView;
  private effects!: Effects;
  private atmosphere!: Atmosphere;
  private start!: Phaser.GameObjects.Text;
  private padStatus!: Phaser.GameObjects.Text;
  private music!: Music;
  private sfx!: Sfx;
  private speaker!: Phaser.GameObjects.Graphics;
  private clock = 0;
  private washAcc = 0;
  private still = false;
  private leaving = false;

  constructor() {
    super('title');
  }

  preload() {
    for (const key of SPRITES) this.load.image(key, `sprites/${key}.png`);
    for (const key of Object.keys(STRIPS)) this.load.spritesheet(key, `sprites/${key}.png`, { frameWidth: 16, frameHeight: 16 });
  }

  create() {
    // A demo goes straight into play, once the sprites are loaded.
    if (ATTRACT) return void this.scene.start('battle', { attract: attractSeed() });
    this.leaving = false;
    this.clock = 0;
    this.still = reducedMotion();
    restoreMute(this);
    fitCamera(this, RENDER_SCALE);
    this.controls = new Controls(this);
    this.world = worldFor(this, VALLEY);
    placeWorld(this, this.world);
    this.effects = new Effects(this, this.still);
    this.atmosphere = new Atmosphere(this, this.world, this.effects, this.still);
    this.gunship = new GunshipView(this);

    // Everything below is drawn by a second camera that stays put while the main one drifts over the map.
    const ui: Phaser.GameObjects.GameObject[] = [];
    const keep = <T extends Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Depth>(o: T) => {
      o.setDepth(20000);
      ui.push(o);
      return o;
    };
    keep(this.add.graphics().fillStyle(COLORS.night, 0.5).fillRect(0, 0, WIDTH, HEIGHT));
    const cx = WIDTH / 2;
    const text = (x: number, y: number, s: string, size: number, color: string, align: 'left' | 'center' | 'right' = 'center') =>
      keep(label(this, x, y, s, size, color, { align }));
    keep(label(this, cx + 2, 24, 'WARLIFT', 48, '#0b0d0b', { title: true, align: 'center' }).setAlpha(0.6));
    keep(label(this, cx, 22, 'WARLIFT', 48, TEXT.brass, { title: true, align: 'center' }));
    text(cx, 78, 'FLY IT IN.  DROP IT.  TAKE THE GROUND.', 8, TEXT.ink);
    const hi = loadHi();
    if (hi > 0) text(cx, 88, `HI ${`${hi}`.padStart(6, '0')}`, 7, TEXT.brass);
    this.start = text(cx, 100, '> START <', 14, TEXT.brass);
    // A tap target taller than the word: about 44 CSS px on a phone.
    keep(this.add.zone(cx, 108, 120, 26).setInteractive({ useHandCursor: true })).on('pointerdown', () => this.begin());
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    text(cx, 119, touch ? 'TAP START' : 'PRESS ENTER OR A, OR CLICK START', 7, TEXT.dim);

    const column = (x: number, title: string, keys: string, actions: string) => {
      text(x, 136, title, 7, TEXT.brass);
      keep(label(this, x - 3, 147, keys, 7, TEXT.ink, { align: 'right' }));
      keep(label(this, x + 3, 147, actions, 7, TEXT.dim));
    };
    if (touch) column(cx, 'TOUCH', 'LEFT THUMB\nRIGHT THUMB\nHOLD GRAB + SLIDE\nTHE CANNON\nSPEAKER  /  II', 'FLY\nGRAB: BUY, DROP, LIFT\nCHOOSE\nFIRES BY ITSELF\nSOUND  /  PAUSE');
    else column(120, 'KEYBOARD + MOUSE', 'ARROWS / WASD\nZ / SPACE / CLICK\nX / SHIFT / R-CLICK\nHOLD GRAB + ARROWS / DRAG\nM\nP / ESC', 'FLY\nFIRE\nGRAB\nCHOOSE\nSOUND\nPAUSE');
    if (!touch) column(300, 'CONTROLLER', 'L-STICK / D-PAD\nA / RT / R-STICK\nB / X / RB\nHOLD GRAB + STICK\nY\nSTART / BACK', 'FLY\nFIRE\nGRAB\nCHOOSE\nSOUND\nPAUSE');
    this.padStatus = text(cx, 212, '', 7, TEXT.dim).setVisible(!touch);
    // The speaker, top right: a cross over it when muted. Its tap target is bigger than it looks.
    this.speaker = keep(this.add.graphics());
    keep(this.add.zone(WIDTH - 14, 12, 26, 26).setInteractive({ useHandCursor: true })).on('pointerdown', () => this.mute());

    // The title theme, the whole band; it starts once the browser lets audio play.
    const synth = new Synth(this);
    this.sfx = new Sfx(synth);
    this.music = new Music(synth, TITLE_SONG);
    this.music.full = true;
    this.music.start();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.music.stop());

    const uiCam = this.cameras.add(0, 0, WIDTH * RENDER_SCALE, HEIGHT * RENDER_SCALE).setZoom(RENDER_SCALE).centerOn(WIDTH / 2, HEIGHT / 2);
    this.cameras.main.ignore(ui);
    uiCam.ignore(this.children.list.filter((o) => !ui.includes(o)));
    for (const cam of [this.cameras.main, uiCam]) cam.fadeIn(250);
  }

  update(_time: number, delta: number) {
    const dt = Math.min(0.05, delta / 1000);
    this.clock += dt;
    // The camera drifts slowly along the valley; a gunship sweeps across it, low, every 8 seconds.
    const panX = this.still ? 300 : 200 + ((this.clock * 8) % 900), panY = 180;
    this.cameras.main.centerOn(Math.round(panX) + WIDTH / 2, panY + HEIGHT / 2);
    const t = (this.clock % 8) / 8, gx = panX - 30 + t * (WIDTH + 60), gy = panY + 104;
    this.gunship.draw(gx, gy, 1, this.clock, dt, this.still);
    this.washAcc += dt * (EFFECTS.wash + 112 * EFFECTS.washPerSpeed);
    const n = Math.floor(this.washAcc);
    if (n) {
      this.washAcc -= n;
      const g = this.world.ground;
      this.effects.wash(gx, gy + 2, 112, 0, g.colourAt(gx, gy + 2), g.kindAt(gx, gy + 2) === Ground.Water, n);
    }
    this.effects.update(dt);
    this.atmosphere.update(dt);
    this.effects.draw();

    const input = this.controls.read();
    if (input.mute) this.mute();
    if (input.confirm) this.begin();
    this.drawSpeaker();
    this.start.setAlpha(this.still || this.clock % 1 < 0.6 ? 1 : 0.55);
    const pad = this.controls.pad();
    this.padStatus.setText(pad ? 'CONTROLLER CONNECTED' : 'USING A CONTROLLER? PRESS ANY BUTTON ON IT').setColor(pad ? TEXT.brass : TEXT.dim);
  }

  private mute() {
    toggleMute(this);
  }

  /** The speaker in game px: waves when sound is on, a cross when it's off. */
  private drawSpeaker() {
    const g = this.speaker.clear(), x = WIDTH - 20, y = 6;
    g.fillStyle(COLORS.black, 0.7).fillRect(x - 2, y - 2, 16, 16);
    g.fillStyle(0xeef0e6).fillRect(x + 1, y + 4, 2, 4).fillTriangle(x + 2, y + 6, x + 6, y + 1, x + 6, y + 11);
    if (isMuted()) g.lineStyle(1.5, COLORS.signal).lineBetween(x + 8, y + 3, x + 13, y + 9).lineBetween(x + 13, y + 3, x + 8, y + 9);
    else g.fillStyle(0xeef0e6).fillRect(x + 8, y + 4, 1, 4).fillRect(x + 10, y + 2, 1, 8);
  }

  private begin() {
    if (this.leaving) return;
    this.leaving = true;
    this.music.stop();
    this.sfx.play('confirm');
    // On a phone, ask for the whole screen, sideways (Android allows both; iPhone ignores them).
    if (window.matchMedia?.('(pointer: coarse)').matches) {
      document.documentElement.requestFullscreen?.().then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {});
    }
    for (const cam of this.cameras.cameras) cam.fadeOut(250);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('battle'));
  }
}
