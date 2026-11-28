// How a gunship looks in flight: the sprite, bobbing on its rotor and mirrored to face its way; a soft shadow on the
// ground below it, cast toward the lower right like the scenery's; a spinning rotor blur over the blades; and
// whatever it carries, hanging on the winch line.
import Phaser from 'phaser';
import { FACING, GUNSHIP } from './config';

export interface GunshipLook {
  /** The sprite key of the unit on the winch, if any. */
  carry?: string;
  /** Flashing white from a hit. */
  white?: boolean;
  /** Down: nothing drawn. */
  hidden?: boolean;
  /** Blinking while it can't be hit. */
  blink?: boolean;
}

const RIM = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export class GunshipView {
  readonly sprite: Phaser.GameObjects.Image;
  /** A faint pale rim, one pixel each way, so the dark airframe reads by brightness over dark ground. */
  private rim: Phaser.GameObjects.Image[];
  private shadow: Phaser.GameObjects.Graphics;
  private rotor: Phaser.GameObjects.Graphics;
  private cargo: Phaser.GameObjects.Image;
  private spin = 0;

  /** `dark` draws it darker (the enemy's), by brightness rather than hue. */
  constructor(scene: Phaser.Scene, key: 'gunship' | 'rival' = 'gunship', depth = 8000, private readonly dark = false) {
    this.shadow = scene.add.graphics().setDepth(-8000);
    this.cargo = scene.add.image(0, 0, 'infantry').setDepth(depth - 2).setOrigin(0.5, 0).setVisible(false);
    this.rim = RIM.map(() => scene.add.image(0, 0, key).setDepth(depth - 1).setTint(0xeef0e6).setTintMode(Phaser.TintModes.FILL).setAlpha(0.4));
    this.sprite = scene.add.image(0, 0, key).setDepth(depth);
    this.rotor = scene.add.graphics().setDepth(depth + 1);
  }

  /** Draws the gunship over ground point (x, y). */
  draw(x: number, y: number, face: 1 | -1, clock: number, dt: number, still: boolean, look: GunshipLook = {}) {
    const shown = !look.hidden && !(look.blink && Math.floor(clock * 12) % 2 === 0);
    for (const o of [this.sprite, this.shadow, this.rotor, ...this.rim]) o.setVisible(shown);
    this.cargo.setVisible(shown && !!look.carry);
    if (!shown) return;
    x = Math.round(x);
    y = Math.round(y);
    const bob = still ? 0 : Math.round(Math.sin(clock * 5));
    const top = y - GUNSHIP.altitude + bob, flip = face !== FACING.gunship;
    this.sprite.setPosition(x, top).setFlipX(flip);
    if (look.white) this.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else if (this.dark) this.sprite.setTint(0x8c8c8c).setTintMode(Phaser.TintModes.MULTIPLY);
    else this.sprite.clearTint();
    RIM.forEach(([dx, dy], i) => this.rim[i].setPosition(x + dx, top + dy).setFlipX(flip));

    // The shadow shrinks a little as the gunship bobs up.
    const g = this.shadow.clear(), sx = x + 3, sy = y + 2, rx = 7 - (bob < 0 ? 1 : 0);
    for (let dy = -2; dy <= 2; dy++) {
      const half = Math.round(rx * Math.sqrt(1 - (dy / 2.6) ** 2));
      g.fillStyle(0x0a0e08, Math.abs(dy) === 2 ? 0.18 : 0.34).fillRect(sx - half, sy + dy, half * 2 + 1, 1);
    }

    // Rotor: a faint disc and two blades sweeping round it.
    this.spin += dt * (still ? 18 : 40);
    const r = this.rotor.clear(), hx = x, hy = top - 6;
    for (let dy = -2; dy <= 2; dy++) {
      const half = Math.round(10 * Math.sqrt(1 - (dy / 2.6) ** 2));
      r.fillStyle(0xe8ecdf, 0.08).fillRect(hx - half, hy + dy, half * 2 + 1, 1);
    }
    for (const a of [this.spin, this.spin + Math.PI]) {
      for (let i = 2; i <= 10; i++) r.fillStyle(0xeef0e6, 0.38 - i * 0.02).fillRect(Math.round(hx + Math.cos(a) * i), Math.round(hy + Math.sin(a) * i * 0.25), 1, 1);
    }

    // The winch line and the load on it.
    if (look.carry) {
      r.fillStyle(0x0b0d0b).fillRect(x, top + 4, 2, 5).fillStyle(0xe8e0d0).fillRect(x, top + 4, 1, 5);
      this.cargo.setTexture(look.carry).setPosition(x, top + 7).setFlipX(flip);
      if (this.dark) this.cargo.setTint(0x8c8c8c).setTintMode(Phaser.TintModes.MULTIPLY);
    }
  }
}
