import Phaser from 'phaser';
import { CAMERA, COLORS, FACING, GUNSHIP, RENDER_SCALE, TOP, VIEW_H, WIDTH, type SpriteKey } from '../config';
import { Controls } from '../controls';
import { MAPS, type MapDef } from '../maps';
import { bakeTerrain } from '../terrain';
import { reducedMotion } from '../view';

export interface Craft {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 1 facing right, -1 left. */
  face: 1 | -1;
}

/** The battlefield: the baked ground, the map's landmarks, and your gunship flying over them. */
export class BattleScene extends Phaser.Scene {
  map!: MapDef;
  craft!: Craft;
  /** The camera's eased top-left corner; the camera itself sits on the nearest whole pixel. */
  camF = { x: 0, y: 0 };
  private controls!: Controls;
  private gunship!: Phaser.GameObjects.Image;
  private shadow!: Phaser.GameObjects.Ellipse;
  private clock = 0;
  private still = false;

  constructor() {
    super('battle');
  }

  create(data: { operation?: number } = {}) {
    this.map = MAPS[data.operation ?? 0];
    this.clock = 0;
    this.still = reducedMotion();
    const cam = this.cameras.main;
    // The view sits under the top bar, at the battle's zoom.
    cam.setViewport(0, TOP * RENDER_SCALE, WIDTH * RENDER_SCALE, VIEW_H * RENDER_SCALE).setZoom(RENDER_SCALE);
    cam.setBackgroundColor(COLORS.night);

    const key = `ground-${this.map.name}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, bakeTerrain(this.map));
    this.add.image(0, 0, key).setOrigin(0, 0).setDepth(-10000);

    this.drawLandmarks();

    const [home] = this.map.hq;
    this.craft = { x: home.x + 40, y: home.y, vx: 0, vy: 0, face: 1 };
    this.shadow = this.add.ellipse(0, 0, 14, 5, COLORS.black, 0.45);
    this.gunship = this.add.image(0, 0, 'gunship');
    this.controls = new Controls(this);
    this.placeCamera(true);
    this.drawCraft();

    this.scene.launch('hud');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scene.stop('hud'));
    cam.fadeIn(250);
  }

  /** HQs, outposts and cover, drawn at twice size so they read as landmarks, each above a soft shadow. */
  private drawLandmarks() {
    const g = this.add.graphics().setDepth(-9000);
    const [ours, theirs] = this.map.hq;
    // Your HQ stands on a round pale pad, theirs on a square dark one: told apart by shape, not colour.
    g.fillStyle(COLORS.black).fillEllipse(ours.x, ours.y + 6, 44, 18);
    g.fillStyle(COLORS.ink).fillEllipse(ours.x, ours.y + 6, 40, 14);
    g.fillStyle(0xd8dccd).fillRect(theirs.x - 21, theirs.y - 2, 43, 15);
    g.fillStyle(COLORS.soot).fillRect(theirs.x - 20, theirs.y - 1, 41, 13);
    this.sprite('hq', ours.x, ours.y - 10, 2);
    this.sprite('enemyHq', theirs.x, theirs.y - 10, 2);
    // Outposts start neutral: a broken ring on the ground.
    for (const o of this.map.outposts) {
      for (let i = 0; i < 24; i += 2) {
        const a = (i / 24) * Math.PI * 2, b = ((i + 1) / 24) * Math.PI * 2;
        g.lineStyle(1, COLORS.ink, 0.45).lineBetween(o.x + Math.cos(a) * 19, o.y + 5 + Math.sin(a) * 7, o.x + Math.cos(b) * 19, o.y + 5 + Math.sin(b) * 7);
      }
      this.sprite('outpost', o.x, o.y - 10, 2);
    }
    for (const c of this.map.cover) {
      g.fillStyle(COLORS.black, 0.35).fillEllipse(c.x, c.y + 4, (c.r + 2) * 2, 8);
      this.sprite(c.kind, c.x, c.y - 8, 2);
    }
  }

  private sprite(key: SpriteKey, x: number, y: number, scale = 1) {
    return this.add.image(x, y, key).setScale(scale).setDepth(y);
  }

  update(_time: number, delta: number) {
    const dt = Math.min(0.05, delta / 1000);
    this.clock += dt;
    const input = this.controls.read();
    if (input.back) {
      this.scene.start('title');
      return;
    }
    this.fly(input.move, dt);
    this.placeCamera(false, dt);
    this.drawCraft();
  }

  /** Eases toward the stick's velocity and keeps the gunship inside the map. */
  private fly(move: { x: number; y: number }, dt: number) {
    const c = this.craft, { speed, accel, edge, turn } = GUNSHIP;
    const a = Math.min(1, dt * accel);
    c.vx += (move.x * speed - c.vx) * a;
    c.vy += (move.y * speed - c.vy) * a;
    const minX = edge.x, maxX = this.map.width - edge.x, minY = edge.top, maxY = this.map.height - edge.bottom;
    c.x = Phaser.Math.Clamp(c.x + c.vx * dt, minX, maxX);
    c.y = Phaser.Math.Clamp(c.y + c.vy * dt, minY, maxY);
    // Stopped by an edge: no speed left pushing into it.
    if ((c.x === minX && c.vx < 0) || (c.x === maxX && c.vx > 0)) c.vx = 0;
    if ((c.y === minY && c.vy < 0) || (c.y === maxY && c.vy > 0)) c.vy = 0;
    if (Math.abs(c.vx) > turn) c.face = c.vx > 0 ? 1 : -1;
  }

  /** Leads the gunship the way it's flying, inside the map, on whole pixels. */
  private placeCamera(snap: boolean, dt = 0) {
    const c = this.craft;
    const tx = Phaser.Math.Clamp(c.x + c.vx * CAMERA.leadX - WIDTH / 2, 0, this.map.width - WIDTH);
    const ty = Phaser.Math.Clamp(c.y + c.vy * CAMERA.leadY - VIEW_H / 2 - CAMERA.raise, 0, this.map.height - VIEW_H);
    const k = snap ? 1 : Math.min(1, dt * CAMERA.ease);
    this.camF.x += (tx - this.camF.x) * k;
    this.camF.y += (ty - this.camF.y) * k;
    this.cameras.main.centerOn(Math.round(this.camF.x) + WIDTH / 2, Math.round(this.camF.y) + VIEW_H / 2);
  }

  private drawCraft() {
    const c = this.craft;
    const bob = this.still ? 0 : Math.round(Math.sin(this.clock * 5));
    const x = Math.round(c.x), y = Math.round(c.y);
    this.shadow.setPosition(x, y + 3).setDepth(y - 1);
    this.gunship.setPosition(x, y - GUNSHIP.altitude + bob).setFlipX(c.face !== FACING.gunship).setDepth(y + 1000);
  }

  /** The camera's top-left corner in game px, as drawn. */
  view() {
    const v = this.cameras.main.worldView;
    return { x: v.x, y: v.y, w: v.width, h: v.height };
  }
}
