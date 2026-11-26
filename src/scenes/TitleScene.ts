import Phaser from 'phaser';
import { COLORS, FACING, HEIGHT, RENDER_SCALE, SPRITES, TEXT, WIDTH } from '../config';
import { Controls } from '../controls';
import { VALLEY } from '../maps';
import { bakeTerrain } from '../terrain';
import { label } from '../text';
import { fitCamera, reducedMotion } from '../view';

/** The name over The Valley, with a gunship crossing it. */
export class TitleScene extends Phaser.Scene {
  private controls!: Controls;
  private ground!: Phaser.GameObjects.Image;
  private gunship!: Phaser.GameObjects.Image;
  private start!: Phaser.GameObjects.Text;
  private padStatus!: Phaser.GameObjects.Text;
  private clock = 0;
  private still = false;
  private leaving = false;

  constructor() {
    super('title');
  }

  preload() {
    for (const key of SPRITES) this.load.image(key, `sprites/${key}.png`);
  }

  create() {
    this.leaving = false;
    this.clock = 0;
    this.still = reducedMotion();
    fitCamera(this, RENDER_SCALE);
    this.controls = new Controls(this);
    const key = 'title-ground';
    if (!this.textures.exists(key)) this.textures.addCanvas(key, bakeTerrain(VALLEY));
    this.ground = this.add.image(0, 0, key).setOrigin(0, 0);
    this.gunship = this.add.image(0, 96, 'gunship').setFlipX(FACING.gunship !== 1);
    this.add.graphics().fillStyle(COLORS.night, 0.62).fillRect(0, 0, WIDTH, HEIGHT);
    this.cameras.main.fadeIn(250);

    const cx = WIDTH / 2;
    const text = (x: number, y: number, s: string, size: number, color: string, align: 'left' | 'center' | 'right' = 'center') =>
      label(this, x, y, s, size, color, { align });
    label(this, cx, 22, 'WARLIFT', 48, TEXT.brass, { title: true, align: 'center' });
    text(cx, 78, 'FLY IT IN.  DROP IT.  TAKE THE GROUND.', 8, TEXT.ink);
    this.start = text(cx, 112, '> START <', 14, TEXT.brass).setInteractive({ useHandCursor: true });
    this.start.on('pointerdown', () => this.begin());
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    text(cx, 132, touch ? 'TAP START' : 'PRESS ENTER OR A, OR CLICK START', 7, TEXT.dim);

    const column = (x: number, title: string, keys: string, actions: string) => {
      text(x, 152, title, 7, TEXT.brass);
      label(this, x - 3, 164, keys, 7, TEXT.ink, { align: 'right' });
      label(this, x + 3, 164, actions, 7, TEXT.dim);
    };
    column(120, 'KEYBOARD', 'ARROWS / WASD\nESC', 'FLY\nTITLE');
    column(300, 'CONTROLLER', 'L-STICK / D-PAD\nBACK', 'FLY\nTITLE');
    this.padStatus = text(cx, 206, '', 7, TEXT.dim);
  }

  update(_time: number, delta: number) {
    const dt = Math.min(0.05, delta / 1000);
    this.clock += dt;
    // The ground drifts by and a gunship crosses it, left to right, every 8 seconds.
    const drift = this.still ? 0 : this.clock * 6;
    this.ground.setPosition(-Math.round(drift % 600), -200);
    const t = (this.clock % 8) / 8;
    this.gunship.setPosition(Math.round(-20 + t * (WIDTH + 40)), 96 + (this.still ? 0 : Math.round(Math.sin(this.clock * 5))));
    const input = this.controls.read();
    if (input.confirm) this.begin();
    this.start.setAlpha(this.still || this.clock % 1 < 0.6 ? 1 : 0.55);
    const pad = this.controls.pad();
    this.padStatus.setText(pad ? 'CONTROLLER CONNECTED' : 'USING A CONTROLLER? PRESS ANY BUTTON ON IT').setColor(pad ? TEXT.brass : TEXT.dim);
  }

  private begin() {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(250);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('battle'));
  }
}
