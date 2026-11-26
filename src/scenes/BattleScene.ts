import Phaser from 'phaser';
import { Atmosphere } from '../atmosphere';
import { CAMERA, CANNON, COLORS, EFFECTS, GUNSHIP, RENDER_SCALE, TOP, VIEW_H, WIDTH } from '../config';
import { Controls, type ControlState } from '../controls';
import { Effects } from '../effects';
import { GunshipView } from '../gunship';
import { MAPS, type MapDef } from '../maps';
import { Ground } from '../terrain';
import { reducedMotion } from '../view';
import { placeWorld, worldFor, type Prop, type World } from '../world';

export interface Craft {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 1 facing right, -1 left. */
  face: 1 | -1;
  /** The way the gun points when nothing else aims it: the last way flown. */
  aim: { x: number; y: number };
  /** Seconds until the cannon can fire again, and which barrel fires next. */
  cool: number;
  barrel: 1 | -1;
}

/** A cannon round: ground position, height, the way it's going, and how much further it flies before it lands. */
export interface Round {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  left: number;
  /** Height lost per px travelled, so it comes down where it was aimed. */
  drop: number;
}

const SURFACE: Record<Prop['kind'], { surface: 'wood' | 'stone' | 'metal' | 'bags'; color: number }> = {
  tree: { surface: 'wood', color: 0x4c6a2c },
  shrub: { surface: 'wood', color: 0x587534 },
  stone: { surface: 'stone', color: 0x8a8a80 },
  drum: { surface: 'metal', color: 0x5a5a52 },
  box: { surface: 'wood', color: 0x6d5a3a },
  bags: { surface: 'bags', color: 0xa8956a },
  metal: { surface: 'metal', color: 0x6a6a64 },
  building: { surface: 'wood', color: 0x6d5a3a },
  tent: { surface: 'bags', color: 0x7f8a5a },
};

/** The battlefield: the dressed map, your gunship over it, its cannon, and every effect. */
export class BattleScene extends Phaser.Scene {
  map!: MapDef;
  world!: World;
  craft!: Craft;
  props: Prop[] = [];
  rounds: Round[] = [];
  effects!: Effects;
  /** The camera's eased top-left corner; the camera itself sits on the nearest whole pixel. */
  camF = { x: 0, y: 0 };
  private controls!: Controls;
  private gunship!: GunshipView;
  private atmosphere!: Atmosphere;
  private pending: { prop: Prop; t: number }[] = [];
  private washAcc = 0;
  private clock = 0;
  private still = false;

  constructor() {
    super('battle');
  }

  create(data: { operation?: number } = {}) {
    this.map = MAPS[data.operation ?? 0];
    this.clock = 0;
    this.rounds = [];
    this.pending = [];
    this.still = reducedMotion();
    const cam = this.cameras.main;
    // The view sits under the top bar, at the battle's zoom.
    cam.setViewport(0, TOP * RENDER_SCALE, WIDTH * RENDER_SCALE, VIEW_H * RENDER_SCALE).setZoom(RENDER_SCALE);
    cam.setBackgroundColor(COLORS.night);

    this.world = worldFor(this, this.map);
    this.props = placeWorld(this, this.world);
    this.effects = new Effects(this, this.still);
    this.atmosphere = new Atmosphere(this, this.world, this.effects, this.still);

    const [home] = this.map.hq;
    this.craft = { x: home.x + 40, y: home.y, vx: 0, vy: 0, face: 1, aim: { x: 1, y: 0 }, cool: 0, barrel: 1 };
    this.gunship = new GunshipView(this);
    this.controls = new Controls(this);
    this.placeCamera(true);
    this.gunship.draw(this.craft.x, this.craft.y, this.craft.face, 0, 0, this.still);

    this.scene.launch('hud');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scene.stop('hud'));
    cam.fadeIn(250);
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
    this.shoot(input, dt);
    this.moveRounds(dt);
    this.burnPending(dt);
    this.wash(dt);
    this.effects.update(dt);
    this.atmosphere.update(dt);
    this.placeCamera(false, dt);
    this.gunship.draw(this.craft.x, this.craft.y, this.craft.face, this.clock, dt, this.still);
    this.effects.draw();
    for (const r of this.rounds) this.effects.tracer(r.x, r.y - r.z, r.dx, r.dy + r.drop);
  }

  /** Eases toward the stick's velocity and keeps the gunship inside the map. */
  private fly(move: { x: number; y: number }, dt: number) {
    const c = this.craft, { speed, accel, edge, turn } = GUNSHIP;
    // Frame-rate independent easing: the same feel at 20 fps or 144.
    const a = 1 - Math.exp(-accel * dt);
    c.vx += (move.x * speed - c.vx) * a;
    c.vy += (move.y * speed - c.vy) * a;
    const minX = edge.x, maxX = this.map.width - edge.x, minY = edge.top, maxY = this.map.height - edge.bottom;
    c.x = Phaser.Math.Clamp(c.x + c.vx * dt, minX, maxX);
    c.y = Phaser.Math.Clamp(c.y + c.vy * dt, minY, maxY);
    // Stopped by an edge: no speed left pushing into it.
    if ((c.x === minX && c.vx < 0) || (c.x === maxX && c.vx > 0)) c.vx = 0;
    if ((c.y === minY && c.vy < 0) || (c.y === maxY && c.vy > 0)) c.vy = 0;
    if (Math.abs(c.vx) > turn) c.face = c.vx > 0 ? 1 : -1;
    const m = Math.hypot(move.x, move.y);
    if (m > 0.3) c.aim = { x: move.x / m, y: move.y / m };
  }

  /** The cannon: the right stick or the mouse aims it; otherwise it fires the way the gunship last flew. */
  private shoot(input: ControlState, dt: number) {
    const c = this.craft;
    c.cool -= dt;
    if (!input.fire || c.cool > 0) return;
    c.cool = CANNON.interval;
    let dir = c.aim, reach = CANNON.range;
    if (input.stick) {
      const m = Math.hypot(input.stick.x, input.stick.y);
      dir = { x: input.stick.x / m, y: input.stick.y / m };
    } else if (input.pointer) {
      const p = this.cameras.main.getWorldPoint(input.pointer.x, input.pointer.y);
      const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
      if (d > 4) {
        dir = { x: dx / d, y: dy / d };
        reach = Math.min(CANNON.range, Math.max(24, d));
      }
    }
    if (Math.abs(dir.x) > 0.2) c.face = dir.x > 0 ? 1 : -1;
    const a = Math.atan2(dir.y, dir.x) + (Math.random() - 0.5) * CANNON.spread * 2;
    const dx = Math.cos(a), dy = Math.sin(a), side = c.barrel * 1.5;
    c.barrel = c.barrel === 1 ? -1 : 1;
    const z = GUNSHIP.altitude - 2;
    const x = c.x + dx * 6 - dy * side, y = c.y + dy * 4 + dx * side * 0.5;
    this.rounds.push({ x, y, z, dx, dy, left: reach, drop: z / reach });
    this.effects.muzzle(x, y, z, dx, dy);
    this.effects.casing(c.x - c.face * 2, c.y, z - 2, c.face);
  }

  /** Rounds fly until they hit standing scenery low enough to meet them, or come down on the ground. */
  private moveRounds(dt: number) {
    const keep: Round[] = [];
    for (const r of this.rounds) {
      const step = Math.min(r.left, CANNON.speed * dt);
      let hit: Prop | null = null;
      // Check along the step in 2 px increments so fast rounds can't skip past thin scenery.
      for (let s = 0; s <= step && !hit; s += 2) {
        const x = r.x + r.dx * s, y = r.y + r.dy * s, z = r.z - r.drop * s;
        hit = this.props.find((p) => z < p.tall && Math.abs(p.x - x) < p.r + 1 && Math.abs(p.y - 2 - y) < p.r * 0.7 + 1) ?? null;
        if (hit) {
          r.x = x;
          r.y = y;
          r.z = Math.max(1, z);
        }
      }
      if (hit) {
        this.hitProp(hit, r);
        continue;
      }
      r.x += r.dx * step;
      r.y += r.dy * step;
      r.z -= r.drop * step;
      r.left -= step;
      if (r.left <= 0.01) this.landRound(r);
      else keep.push(r);
    }
    this.rounds = keep;
  }

  private landRound(r: Round) {
    const g = this.world.ground, kind = g.kindAt(r.x, r.y);
    this.effects.impact(r.x, r.y, 0, kind === Ground.Water ? 'water' : 'ground', g.colourAt(r.x, r.y));
  }

  private hitProp(p: Prop, r: Round) {
    const s = SURFACE[p.kind];
    this.effects.impact(r.x, r.y, r.z, s.surface, s.color);
    if (!Number.isFinite(p.hp)) {
      // A shudder, so you can see what you hit.
      if (p.image && !this.still) this.tweens.add({ targets: p.image, x: p.x + r.dx, duration: 40, yoyo: true });
      return;
    }
    p.hp -= CANNON.damage;
    p.image?.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.time.delayedCall(50, () => p.image?.clearTint());
    if (p.hp <= 0) this.burst(p);
  }

  /** A drum goes up, and sets off any other drum close by a moment later. */
  private burst(p: Prop) {
    this.props = this.props.filter((q) => q !== p);
    p.image?.destroy();
    p.image = undefined;
    this.effects.explode(p.x, p.y - 2, 1);
    for (const q of this.props) {
      if (q.kind === 'drum' && Math.hypot(q.x - p.x, q.y - p.y) < 18 && !this.pending.some((e) => e.prop === q)) {
        this.pending.push({ prop: q, t: 0.12 + Math.random() * 0.15 });
      }
    }
  }

  private burnPending(dt: number) {
    for (const e of this.pending) e.t -= dt;
    const due = this.pending.filter((e) => e.t <= 0);
    this.pending = this.pending.filter((e) => e.t > 0);
    for (const e of due) if (this.props.includes(e.prop)) this.burst(e.prop);
  }

  /** Rotor wash: dust (or spray, over water) thrown out under the gunship, more the faster it goes. */
  private wash(dt: number) {
    const c = this.craft, speed = Math.hypot(c.vx, c.vy);
    this.washAcc += dt * (EFFECTS.wash + speed * EFFECTS.washPerSpeed);
    const n = Math.floor(this.washAcc);
    if (!n) return;
    this.washAcc -= n;
    const g = this.world.ground, water = g.kindAt(c.x, c.y + 2) === Ground.Water;
    this.effects.wash(c.x, c.y + 2, c.vx, c.vy, g.colourAt(c.x, c.y + 2), water, n);
  }

  /** Leads the gunship the way it's flying, inside the map, on whole pixels, plus any shake. */
  private placeCamera(snap: boolean, dt = 0) {
    const c = this.craft;
    const tx = Phaser.Math.Clamp(c.x + c.vx * CAMERA.leadX - WIDTH / 2, 0, this.map.width - WIDTH);
    const ty = Phaser.Math.Clamp(c.y + c.vy * CAMERA.leadY - VIEW_H / 2 - CAMERA.raise, 0, this.map.height - VIEW_H);
    const k = snap ? 1 : 1 - Math.exp(-CAMERA.ease * dt);
    this.camF.x += (tx - this.camF.x) * k;
    this.camF.y += (ty - this.camF.y) * k;
    const s = this.effects.shake;
    this.cameras.main.centerOn(Math.round(this.camF.x) + WIDTH / 2 + s.x, Math.round(this.camF.y) + VIEW_H / 2 + s.y);
  }

  /** The camera's top-left corner in game px, as drawn. */
  view() {
    const v = this.cameras.main.worldView;
    return { x: v.x, y: v.y, w: v.width, h: v.height };
  }
}
