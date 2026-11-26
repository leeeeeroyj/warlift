// How a gunship looks in flight: the sprite, bobbing on its rotor and mirrored to face its way; a soft shadow on the
// ground below it, cast toward the lower right like the scenery's; and a spinning rotor blur over the blades.
import Phaser from 'phaser';
import { FACING, GUNSHIP } from './config';

export class GunshipView {
  readonly sprite: Phaser.GameObjects.Image;
  /** A faint pale rim, one pixel each way, so the dark airframe reads by brightness over dark ground. */
  private rim: Phaser.GameObjects.Image[];
  private shadow: Phaser.GameObjects.Graphics;
  private rotor: Phaser.GameObjects.Graphics;
  private spin = 0;
  /** Where the nose is this frame, in screen-space game px (for the muzzle flash). */
  nose = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, key: 'gunship' | 'rival' = 'gunship', depth = 8000) {
    this.shadow = scene.add.graphics().setDepth(-8000);
    this.rim = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(() =>
      scene.add.image(0, 0, key).setDepth(depth - 1).setTint(0xeef0e6).setTintMode(Phaser.TintModes.FILL).setAlpha(0.4),
    );
    this.sprite = scene.add.image(0, 0, key).setDepth(depth);
    this.rotor = scene.add.graphics().setDepth(depth + 1);
  }

  /** Draws the gunship over ground point (x, y). */
  draw(x: number, y: number, face: 1 | -1, clock: number, dt: number, still: boolean) {
    x = Math.round(x);
    y = Math.round(y);
    const bob = still ? 0 : Math.round(Math.sin(clock * 5));
    const top = y - GUNSHIP.altitude + bob;
    this.sprite.setPosition(x, top).setFlipX(face !== FACING.gunship);
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy], i) => this.rim[i].setPosition(x + dx, top + dy).setFlipX(face !== FACING.gunship));
    this.nose = { x: x + face * 7, y: top + 2 };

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
  }
}
