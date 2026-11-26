// Things that make the valley feel alive without touching play: cloud shadows drifting over everything on the wind,
// glints twinkling on the ponds, and smoke rising from the wrecks. With reduced motion the clouds hold still and
// the water doesn't twinkle.
import Phaser from 'phaser';
import { EFFECTS } from './config';
import type { Effects } from './effects';
import { Ground } from './terrain';
import type { World } from './world';

const CLOUD = 512;

export class Atmosphere {
  private clouds: Phaser.GameObjects.TileSprite;
  private glints: Phaser.GameObjects.Graphics;
  private water: { x: number; y: number; phase: number }[] = [];
  private clock = 0;

  constructor(scene: Phaser.Scene, world: World, effects: Effects | null, private readonly still: boolean) {
    if (!scene.textures.exists('clouds')) scene.textures.addCanvas('clouds', cloudCanvas());
    const { width, height } = world.map;
    this.clouds = scene.add.tileSprite(0, 0, width, height, 'clouds').setOrigin(0, 0).setDepth(7000);
    this.glints = scene.add.graphics().setDepth(-8500);
    const { kind } = world.ground;
    for (let i = 0; i < kind.length; i += 7) {
      if (kind[i] === Ground.Water && Math.random() < 0.25) this.water.push({ x: i % width, y: Math.floor(i / width), phase: Math.random() * Math.PI * 2 });
    }
    if (effects) for (const w of world.map.wrecks) effects.plume(w.x, w.y - 4);
  }

  update(dt: number) {
    this.clock += dt;
    if (!this.still) {
      this.clouds.tilePositionX = -this.clock * EFFECTS.wind * 1.6;
      this.clouds.tilePositionY = -this.clock * 2;
    }
    const g = this.glints.clear();
    if (this.still) return;
    for (const w of this.water) {
      const s = Math.sin(this.clock * 2.2 + w.phase);
      if (s > 0.8) g.fillStyle(0xe8f4f0, (s - 0.8) * 4).fillRect(w.x, w.y, s > 0.95 ? 2 : 1, 1);
    }
  }
}

/** Soft cloud shadows that tile seamlessly: blobs drawn wrapped round the edges, in two dithered strengths. */
function cloudCanvas() {
  const c = document.createElement('canvas');
  c.width = CLOUD;
  c.height = CLOUD;
  const g = c.getContext('2d')!;
  const field = new Float32Array(CLOUD * CLOUD);
  for (let i = 0; i < 9; i++) {
    const cx = Math.random() * CLOUD, cy = Math.random() * CLOUD;
    for (let k = 0; k < 7; k++) {
      const bx = cx + (Math.random() - 0.5) * 120, by = cy + (Math.random() - 0.5) * 50, br = 24 + Math.random() * 36;
      for (let y = -br; y <= br; y++) {
        for (let x = -br * 1.6; x <= br * 1.6; x++) {
          const d = Math.hypot(x / 1.6, y) / br;
          if (d >= 1) continue;
          const X = (((Math.round(bx + x) % CLOUD) + CLOUD) % CLOUD), Y = (((Math.round(by + y) % CLOUD) + CLOUD) % CLOUD);
          field[Y * CLOUD + X] += (1 - d) * 0.6;
        }
      }
    }
  }
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < CLOUD; y++) {
    for (let x = 0; x < CLOUD; x++) {
      const v = field[y * CLOUD + x], t = (bayer[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
      if (v > 0.55 + t * 0.25) g.fillStyle = 'rgba(8,18,26,0.2)';
      else if (v > 0.25 + t * 0.25) g.fillStyle = 'rgba(8,18,26,0.11)';
      else continue;
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}
