import Phaser from 'phaser';
import { Atmosphere } from '../atmosphere';
import {
  ARMOUR, BUY, CAMERA, CANNON, COLORS, EFFECTS, FACING, FUEL, GUNSHIP, ORDERS, RENDER_SCALE, RULES, TEXT, TOP, UNITS, VIEW_H,
  WHEEL, WIDTH, type Kind, type Order,
} from '../config';
import { Controls, type ControlState } from '../controls';
import { Effects } from '../effects';
import { GunshipView } from '../gunship';
import { MAPS, type MapDef } from '../maps';
import { Music } from '../music';
import { Sfx, type SfxName } from '../sfx';
import { Synth, toggleMute } from '../synth';
import { Ground } from '../terrain';
import { label } from '../text';
import { reducedMotion } from '../view';
import { ENEMY, War, YOU, type Flyer, type Hq, type Outpost, type Shot, type Side, type Unit } from '../war';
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
  armour: number;
  /** What's on the winch. */
  carry: Kind | null;
  /** Seconds left down (0 when flying), then seconds it can't be hit. */
  down: number;
  safe: number;
  /** Time over a pad toward the next repair, and the white flash from a hit. */
  fix: number;
  flash: number;
  /** 0 (empty) to 1 (full). */
  fuel: number;
  /** Over one of your pads last frame. */
  onPad: boolean;
  /** What a tap on a pad buys: the last unit bought. */
  lastBuy: Kind;
}

/**
 * GRAB, held: what the press will do (`kind`), how long it's been held, and whether the wheel is open and which of its
 * four choices is picked (up, right, down, left; -1 for none).
 */
export interface Wheel {
  pressed: boolean;
  held: number;
  open: boolean;
  kind: 'buy' | 'order' | 'lift' | null;
  sel: number;
  lift: Unit | null;
  /** Where the mouse was when GRAB went down on the right button, in canvas px. */
  from: { x: number; y: number } | null;
  /** No direction was held when GRAB went down, so pointing can open the wheel at once. */
  neutral: boolean;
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
  building: { surface: 'metal', color: 0x6a6a64 },
  tent: { surface: 'bags', color: 0x7f8a5a },
};

const PALE = 0xeef0e6, SOOT = 0x24231f, BLACK = 0x0b0d0b, EDGE = 0xd8dccd;

/** The battlefield: the dressed map, the ground war, your gunship over it with its cannon and winch, and every effect. */
export class BattleScene extends Phaser.Scene {
  map!: MapDef;
  world!: World;
  war!: War;
  craft!: Craft;
  props: Prop[] = [];
  rounds: Round[] = [];
  effects!: Effects;
  /** Set when an HQ falls: who won, and seconds until the title. */
  over: { won: boolean; t: number } | null = null;
  /** The camera's eased top-left corner; the camera itself sits on the nearest whole pixel. */
  camF = { x: 0, y: 0 };
  wheel: Wheel = { pressed: false, held: 0, open: false, kind: null, sel: -1, lift: null, from: null, neutral: true };
  /** Seconds of play at full speed, whether or not the wheel slows the battle. */
  realClock = 0;
  private controls!: Controls;
  private gunship!: GunshipView;
  private atmosphere!: Atmosphere;
  private sfx!: Sfx;
  private music!: Music;
  private pending: { prop: Prop; t: number }[] = [];
  private sprites = new Map<Unit, Phaser.GameObjects.Image>();
  private crateImages = new Map<object, Phaser.GameObjects.Image>();
  private flags: Phaser.GameObjects.Graphics[] = [];
  private marks!: Phaser.GameObjects.Graphics;
  private overhead!: Phaser.GameObjects.Graphics;
  private popups: { text: Phaser.GameObjects.Text; t: number }[] = [];
  private hqImages: Phaser.GameObjects.Image[] = [];
  private washAcc = 0;
  private clock = 0;
  private still = false;

  constructor() {
    super('battle');
  }

  create(data: { operation?: number } = {}) {
    this.map = MAPS[data.operation ?? 0];
    this.clock = 0;
    this.realClock = 0;
    this.wheel = { pressed: false, held: 0, open: false, kind: null, sel: -1, lift: null, from: null, neutral: true };
    this.rounds = [];
    this.pending = [];
    this.popups = [];
    this.sprites = new Map();
    this.crateImages = new Map();
    this.over = null;
    this.still = reducedMotion();
    const cam = this.cameras.main;
    // The view sits under the top bar, at the battle's zoom.
    cam.setViewport(0, TOP * RENDER_SCALE, WIDTH * RENDER_SCALE, VIEW_H * RENDER_SCALE).setZoom(RENDER_SCALE);
    cam.setBackgroundColor(COLORS.night);

    this.world = worldFor(this, this.map);
    this.props = placeWorld(this, this.world);
    this.effects = new Effects(this, this.still);
    this.atmosphere = new Atmosphere(this, this.world, this.effects, this.still);
    const synth = new Synth(this);
    this.sfx = new Sfx(synth);
    this.music = new Music(synth);
    this.war = new War(this.map, this.warEvents());
    this.hqImages = this.war.hqs.map((hq) => this.props.find((p) => p.kind === 'building' && p.x === hq.x && p.y === hq.y)!.image!);
    this.marks = this.add.graphics().setDepth(-5000);
    this.overhead = this.add.graphics().setDepth(8600);
    this.flags = this.war.outposts.map((o) => this.add.graphics().setDepth(o.y - 1.5));

    const pad = this.war.hqs[YOU].pad;
    this.craft = {
      x: pad.x, y: pad.y, vx: 0, vy: 0, face: 1, aim: { x: 1, y: 0 }, cool: 0, barrel: 1,
      armour: ARMOUR.max, carry: null, down: 0, safe: 0, fix: 0, flash: 0, fuel: 1, onPad: true, lastBuy: 'infantry',
    };
    this.gunship = new GunshipView(this);
    this.controls = new Controls(this);
    this.placeCamera(true);
    this.gunship.draw(this.craft.x, this.craft.y, this.craft.face, 0, 0, this.still);

    this.scene.launch('hud');
    this.music.start();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.stop('hud');
      this.music.stop();
    });
    cam.fadeIn(250);
  }

  update(_time: number, delta: number) {
    const real = Math.min(0.05, delta / 1000);
    this.realClock += real;
    const input = this.controls.read();
    if (input.back) {
      this.scene.start('title');
      return;
    }
    if (input.mute) toggleMute(this);
    const c = this.craft;
    if (c.down <= 0) this.grabInput(input, real);
    // While the wheel is open, the battle runs at a third of its speed and the gunship hovers, holding its fire.
    const open = this.wheel.open, dt = real * (open ? WHEEL.slow : 1);
    this.clock += dt;
    if (c.down > 0) this.downTime(dt);
    else {
      this.fly(open ? { x: 0, y: 0 } : input.move, dt);
      if (open) c.cool -= dt;
      else this.shoot(input, dt);
      this.repair(dt);
      this.refuel(dt);
    }
    c.flash -= dt;
    c.safe -= dt;
    this.war.update(dt, [this.flyer()]);
    this.moveRounds(dt);
    this.burnPending(dt);
    if (c.down <= 0) this.wash(dt);
    this.effects.update(dt);
    this.atmosphere.update(dt);
    this.placeCamera(false, dt);
    this.gunship.draw(c.x, c.y, c.face, this.clock, dt, this.still, {
      carry: c.carry ? UNITS[c.carry].sprite : undefined, white: c.flash > 0, hidden: c.down > 0, blink: c.safe > 0,
    });
    this.drawWar(dt);
    this.effects.draw();
    for (const r of this.rounds) this.effects.tracer(r.x, r.y - r.z, r.dx, r.dy + r.drop);
    // A fight on screen brings in the guitars.
    const near = this.war.units.some((u) => u.side === ENEMY && Math.hypot(u.x - c.x, u.y - c.y) < 130);
    this.music.intensity += ((near ? 1 : 0) - this.music.intensity) * Math.min(1, dt * 1.5);
    if (this.over && (this.over.t -= dt) <= 0) this.scene.start('title');
  }

  /** Your gunship as the ground war sees it. */
  private flyer(): Flyer {
    const c = this.craft;
    return { side: YOU, x: c.x, y: c.y, targetable: c.down <= 0 && c.safe <= 0 };
  }

  private play(name: SfxName, at?: { x: number; y: number }) {
    if (at && !this.onScreen(at.x, at.y, 24)) return;
    this.sfx.play(name);
  }

  private onScreen(x: number, y: number, pad = 0) {
    const v = this.cameras.main.worldView;
    return x > v.x - pad && x < v.right + pad && y > v.y - pad && y < v.bottom + pad + 16;
  }

  /** What the scene does when something happens in the ground war. */
  private warEvents() {
    return {
      fired: (s: Shot) => {
        if (!this.onScreen(s.x, s.y, 16)) return;
        const sp = Math.hypot(s.vx, s.vy);
        this.effects.muzzle(s.x, s.y + 4, 4, s.vx / sp, s.vy / sp, s.kind === 'rifle');
        this.play(({ rifle: 'rifle', gun: 'gun', shell: 'tank', missile: 'sam' } as const)[s.kind]);
      },
      gunWarn: (hq: Hq) => this.play('warn', hq),
      // A SAM site locking on to your gunship always sounds; any other warning only on screen.
      unitWarn: (u: Unit, air: boolean) => (air && u.side === ENEMY ? this.sfx.play('samWarn') : this.play('warn', u)),
      unitHit: () => {},
      unitDown: (u: Unit) => {
        this.effects.casualty(u.x, u.y - 2, this.world.ground.colourAt(u.x, u.y));
        this.play('kill', u);
        if (u.side === ENEMY) this.popup(u.x, u.y - 22, `${UNITS[u.kind].points}`, TEXT.brass);
      },
      hqHit: (hq: Hq) => {
        if (this.onScreen(hq.x, hq.y)) this.effects.impact(hq.x + (Math.random() - 0.5) * 8, hq.y, 6 + Math.random() * 6, 'metal', 0x6a6a64);
      },
      hqDown: (hq: Hq) => {
        this.effects.explode(hq.x, hq.y, 2);
        this.effects.plume(hq.x, hq.y - 6);
        this.hqImages[hq.side].setTint(0x3a3a3a);
        this.sfx.play('boom');
        this.effects.kick(4, 0.6);
        this.over ??= { won: hq.side === ENEMY, t: 5 };
      },
      flyerHit: (_f: Flyer, damage: number, x: number, y: number) => this.hitCraft(damage, x, y),
      captured: (o: Outpost, side: Side, deep: number) => {
        this.effects.ring(o.x, o.y + 2, side === YOU ? PALE : SOOT, 4, 34, 0.6, 'low', 0.9);
        this.sfx.play(side === YOU ? 'capture' : 'lose');
        if (side === YOU) this.popup(o.x, o.y - 30, `OUTPOST${deep > 1 ? ` ×${deep}` : ''}  ${300 * deep}`, TEXT.brass);
        else this.popup(o.x, o.y - 30, 'OUTPOST TAKEN', TEXT.signal);
      },
      neutralised: (o: Outpost, was: Side) => {
        this.sfx.play(was === YOU ? 'lose' : 'warn');
        if (was === YOU) this.popup(o.x, o.y - 30, 'OUTPOST LOST', TEXT.signal);
      },
      crateTaken: (c: { x: number; y: number; value: number }) => {
        this.sfx.play('coin');
        this.popup(c.x, c.y - 14, `+${c.value}`, TEXT.brass);
      },
      shotLanded: (s: Shot) => {
        if (!this.onScreen(s.x, s.y)) return;
        if (s.kind === 'shell') this.effects.explode(s.x, s.y + 4, 0.5);
        else this.effects.impact(s.x, s.y + 4, s.kind === 'missile' ? 6 : 0, 'ground', this.world.ground.colourAt(s.x, s.y + 4));
      },
    };
  }

  /** Eases toward the stick's velocity and keeps the gunship inside the map. A load slows it. */
  private fly(move: { x: number; y: number }, dt: number) {
    const c = this.craft, { accel, edge, turn } = GUNSHIP;
    const speed = GUNSHIP.speed * (c.carry ? UNITS[c.carry].carry : 1) * (c.fuel <= 0 ? FUEL.empty : 1);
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

  /**
   * GRAB. A tap, on release, does the usual thing: drop what's on the winch on its usual order, lift your unit
   * underneath, or buy the last unit again on one of your pads. Held on a pad or with a load, it opens the wheel:
   * point at one of four units or orders and let go.
   */
  private grabInput(input: ControlState, real: number) {
    const w = this.wheel, c = this.craft;
    if (input.grabPressed && !w.pressed) {
      const lift = c.carry ? null : this.war.liftable(YOU, c.x, c.y + 2);
      Object.assign(w, {
        pressed: true, held: 0, open: false, sel: -1, lift,
        kind: c.carry ? 'order' : this.war.padAt(YOU, c.x, c.y) ? 'buy' : lift ? 'lift' : null,
        from: input.grabMouse ? { ...input.cursor } : null,
        // A direction already held as GRAB goes down is flying, not pointing: only holding GRAB opens the wheel then.
        neutral: Math.hypot(input.move.x, input.move.y) < 0.3 && !input.stick,
      });
    }
    if (!w.pressed) return;
    if (!input.grab) return this.grabRelease();
    w.held += real;
    const pick = this.pick(input), m = Math.hypot(pick.x, pick.y);
    if (!w.open && (w.kind === 'buy' || w.kind === 'order') && (w.held >= WHEEL.hold || (w.neutral && m > WHEEL.point))) {
      w.open = true;
      this.sfx.play('open');
    }
    if (w.open && m > WHEEL.pick) {
      const sel = Math.abs(pick.x) > Math.abs(pick.y) ? (pick.x > 0 ? 1 : 3) : pick.y > 0 ? 2 : 0;
      if (sel !== w.sel) {
        w.sel = sel;
        this.sfx.play('tick');
      }
    }
  }

  /** Where the wheel is pointed: a mouse drag from where GRAB went down, else the right stick, else the flight keys or stick. */
  private pick(input: ControlState) {
    const w = this.wheel;
    if (w.from && input.grabMouse) {
      const k = WHEEL.drag * RENDER_SCALE;
      return { x: (input.cursor.x - w.from.x) / k, y: (input.cursor.y - w.from.y) / k };
    }
    return input.stick ?? input.move;
  }

  private grabRelease() {
    const w = this.wheel, c = this.craft, { open, sel, kind, lift } = w;
    w.pressed = false;
    w.open = false;
    if (open) {
      // Let go without pointing: nothing happens.
      if (sel < 0) return;
      if (kind === 'buy') this.buy(BUY[sel]);
      else this.drop(ORDERS[sel]);
      return;
    }
    const liftable = lift && !lift.dead && this.war.units.includes(lift) ? lift : null;
    if (kind === 'order') this.drop();
    else if (liftable) this.lift(liftable);
    else if (kind === 'buy') this.buy(c.lastBuy);
    else this.refuse('NOTHING TO GRAB');
  }

  private buy(kind: Kind) {
    const c = this.craft, w = this.war, cost = UNITS[kind].cost;
    if (w.credits[YOU] < cost) return this.refuse(`NEED ${cost}`);
    w.credits[YOU] -= cost;
    c.carry = kind;
    c.lastBuy = kind;
    this.sfx.play('buy');
  }

  /** Puts down what's on the winch, on `order` or its usual one. */
  private drop(order?: Order) {
    const c = this.craft;
    if (!c.carry) return;
    if (this.world.ground.kindAt(c.x, c.y + 2) === Ground.Water) return this.refuse('NOT ON WATER');
    this.war.spawn(YOU, c.carry, c.x, c.y + 2, order);
    c.carry = null;
    this.effects.ring(c.x, c.y + 2, PALE, 2, 12, 0.3);
    this.effects.wash(c.x, c.y + 2, 0, 0, this.world.ground.colourAt(c.x, c.y + 2), false, 8);
    this.sfx.play('drop');
  }

  private lift(u: Unit) {
    this.war.remove(u);
    this.craft.carry = u.kind;
    this.sfx.play('winch');
  }

  /** Fuel burns away from your pads and refills over them. */
  private refuel(dt: number) {
    const c = this.craft, on = !!this.war.padAt(YOU, c.x, c.y);
    if (on) {
      if (!c.onPad && c.fuel < 0.98) this.sfx.play('refuel');
      c.fuel = Math.min(1, c.fuel + FUEL.refill * dt);
    } else {
      const was = c.fuel;
      c.fuel = Math.max(0, c.fuel - dt / FUEL.secs);
      if (was > FUEL.low && c.fuel <= FUEL.low) {
        this.sfx.play('low');
        this.popup(c.x, c.y - 30, 'FUEL LOW', TEXT.signal);
      }
      if (was > 0 && c.fuel <= 0) {
        this.sfx.play('low');
        this.popup(c.x, c.y - 30, 'NO FUEL: FIND A PAD', TEXT.signal);
      }
    }
    c.onPad = on;
  }

  private refuse(why: string) {
    this.sfx.play('no');
    this.popup(this.craft.x, this.craft.y - 30, why, TEXT.dim);
  }

  /** Over one of your pads, the gunship mends a hit every `ARMOUR.repair` seconds. */
  private repair(dt: number) {
    const c = this.craft;
    if (c.armour >= ARMOUR.max || !this.war.padAt(YOU, c.x, c.y)) {
      c.fix = 0;
      return;
    }
    c.fix += dt;
    if (c.fix >= ARMOUR.repair) {
      c.fix = 0;
      c.armour++;
      this.popup(c.x, c.y - 30, '+1', TEXT.ink);
    }
  }

  private hitCraft(damage: number, x: number, y: number) {
    const c = this.craft;
    if (c.down > 0 || c.safe > 0) return;
    c.armour -= damage;
    c.flash = 0.12;
    this.effects.impact(x, y, GUNSHIP.altitude, 'metal', 0x6a6a64);
    this.effects.kick(1.5, 0.15);
    this.sfx.play('hit');
    if (c.armour > 0) return;
    // Down: the load is lost, and the gunship is back over the helipad in a few seconds.
    c.down = ARMOUR.down;
    c.carry = null;
    this.wheel.pressed = this.wheel.open = false;
    this.rounds = [];
    this.effects.explode(c.x, c.y, 1.5);
    this.effects.kick(4, 0.5);
    this.sfx.play('boom');
    this.popup(c.x, c.y - 26, 'GUNSHIP DOWN', TEXT.signal);
  }

  private downTime(dt: number) {
    const c = this.craft;
    c.down -= dt;
    c.vx = c.vy = 0;
    if (c.down > 0) return;
    const pad = this.war.hqs[YOU].pad;
    Object.assign(c, { x: pad.x, y: pad.y, face: 1, aim: { x: 1, y: 0 }, armour: ARMOUR.max, down: 0, safe: ARMOUR.safe, fuel: 1, onPad: true });
  }

  /** The cannon: the right stick or the mouse aims it; otherwise it fires the way the gunship last flew. */
  private shoot(input: ControlState, dt: number) {
    const c = this.craft;
    c.cool -= dt;
    if (!input.fire || c.cool > 0) return;
    c.cool = CANNON.interval;
    let dir = c.aim, reach = CANNON.range;
    if (input.pointer) {
      const p = this.cameras.main.getWorldPoint(input.pointer.x, input.pointer.y);
      const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
      if (d > 4) {
        dir = { x: dx / d, y: dy / d };
        reach = Math.min(CANNON.range, Math.max(24, d));
      }
    } else {
      if (input.stick) {
        const m = Math.hypot(input.stick.x, input.stick.y);
        dir = { x: input.stick.x / m, y: input.stick.y / m };
      }
      // Within 30° of the way it points, the gun finds a target and lands its rounds on it.
      const t = this.targetAlong(dir);
      if (t) {
        const dx = t.x - c.x, dy = t.y - c.y, d = Math.hypot(dx, dy);
        dir = { x: dx / d, y: dy / d };
        reach = Math.max(16, d);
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
    this.sfx.play('cannon');
  }

  /** The nearest enemy within the cannon's range and 30° of `dir`. */
  private targetAlong(dir: { x: number; y: number }) {
    const c = this.craft;
    let best: { x: number; y: number } | null = null, bd = Infinity;
    const hq = this.war.hqs[ENEMY];
    for (const e of [...this.war.units.filter((u) => u.side === ENEMY), ...(hq.hp > 0 ? [hq] : [])]) {
      const dx = e.x - c.x, dy = e.y - c.y, d = Math.hypot(dx, dy);
      if (d > CANNON.range || d < 1 || (dx * dir.x + dy * dir.y) / d < 0.86) continue;
      if (d < bd) {
        bd = d;
        best = { x: e.x, y: e.y - 1 };
      }
    }
    return best;
  }

  /** Rounds fly until they hit an enemy or standing scenery low enough to meet them, or come down on the ground. */
  private moveRounds(dt: number) {
    const keep: Round[] = [];
    const enemies = this.war.units.filter((u) => u.side === ENEMY && !u.dead);
    for (const r of this.rounds) {
      const step = Math.min(r.left, CANNON.speed * dt);
      let hit: Prop | Unit | null = null;
      // Check along the step in 2 px increments so fast rounds can't skip past thin scenery.
      for (let s = 0; s <= step && !hit; s += 2) {
        const x = r.x + r.dx * s, y = r.y + r.dy * s, z = r.z - r.drop * s;
        hit = enemies.find((u) => {
          const st = UNITS[u.kind];
          return z < st.tall && Math.abs(u.x - x) < st.r + 1.5 && Math.abs(u.y - 1 - y) < st.r * 0.8 + 1.5;
        }) ?? this.props.find((p) => z < p.tall && Math.abs(p.x - x) < p.r + 1 && Math.abs(p.y - 2 - y) < p.r * 0.7 + 1) ?? null;
        if (hit) {
          r.x = x;
          r.y = y;
          r.z = Math.max(1, z);
        }
      }
      if (hit && 'kind' in hit && 'side' in hit) {
        const u = hit as Unit;
        this.effects.impact(r.x, r.y, r.z, 'metal', 0x5a5a52);
        this.war.damageUnit(u, CANNON.damage, YOU);
        continue;
      }
      if (hit) {
        this.hitProp(hit as Prop, r);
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
    // The enemy HQ's building takes the hits for the HQ.
    const hq = this.war.hqs[ENEMY];
    if (p.kind === 'building' && p.x === hq.x && p.y === hq.y) {
      this.war.damageHq(hq, CANNON.damage, YOU);
      return;
    }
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
    this.play('blast', p);
    for (const q of this.props) {
      if (q.kind === 'drum' && Math.hypot(q.x - p.x, q.y - p.y) < 18 && !this.pending.some((e) => e.prop === q)) {
        this.pending.push({ prop: q, t: 0.12 + Math.random() * 0.15 });
      }
    }
    // The blast hurts any unit standing close.
    for (const u of this.war.units) if (Math.hypot(u.x - p.x, u.y - p.y) < 14) this.war.damageUnit(u, 2, YOU);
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

  private popup(x: number, y: number, s: string, color: string) {
    const text = label(this, Math.round(x), Math.round(y), s, 6, color, { align: 'center' }).setDepth(9800);
    text.setStroke('#0b0d0b', 3);
    this.popups.push({ text, t: 1.1 });
  }

  /**
   * Units, crates, flags and team marks. Yours stand in a hollow pale ring; the enemy's stand on a square dark plate
   * under a black diamond and are drawn darker, so the sides differ in shape and brightness, never only in hue.
   */
  private drawWar(dt: number) {
    const w = this.war, m = this.marks.clear(), o = this.overhead.clear();
    const live = new Set(w.units);
    for (const [u, img] of this.sprites) if (!live.has(u)) {
      img.destroy();
      this.sprites.delete(u);
    }
    for (const u of w.units) {
      let img = this.sprites.get(u);
      if (!img) {
        img = this.add.image(0, 0, UNITS[u.kind].sprite).setOrigin(0.5, 1);
        this.sprites.set(u, img);
      }
      const step = u.moving && !this.still ? Math.floor(this.clock * 8 + u.id) % 2 : 0;
      // A SAM site hops as it locks on; a tank flashes white before it fires (steady white with reduced motion).
      const hop = u.kind === 'sam' && u.warn > 0 && !this.still ? 2 : 0;
      const charging = u.kind === 'tank' && u.warn > 0 && (this.still || Math.floor(this.clock * 16) % 2 === 0);
      img.setPosition(Math.round(u.x), Math.round(u.y) + 1 - step - hop).setDepth(u.y).setFlipX(u.face !== (FACING[UNITS[u.kind].sprite as keyof typeof FACING] ?? -1));
      if (u.flash > 0 || charging) img.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      else if (u.side === ENEMY) img.setTint(0x8c8c8c).setTintMode(Phaser.TintModes.MULTIPLY);
      else img.clearTint();
      if (!this.onScreen(u.x, u.y, 20)) continue;
      const r = UNITS[u.kind].r;
      if (u.side === YOU) ring(m, u.x, u.y, r + 3, 3);
      else plate(m, u.x, u.y, r, 1);
      if (u.side === ENEMY) diamond(o, u.x, u.y - 19);
      // Your units show their orders while the gunship is close.
      else if (this.craft.down <= 0 && Math.hypot(u.x - this.craft.x, u.y - this.craft.y) < 80) glyph(o, u.order, u.x, u.y - 19, 1);
      // A SAM site about to fire at a gunship: its reach as a dotted ring, and a ! over it.
      if (u.kind === 'sam' && u.warn > 0 && u.air) {
        const reach = UNITS.sam.airRange!;
        for (let k = 0; k < 64; k++) {
          if (k % 2) continue;
          const a = (k / 64) * Math.PI * 2, x = Math.round(u.x + Math.cos(a) * reach), y = Math.round(u.y + Math.sin(a) * reach);
          o.fillStyle(BLACK, 0.7).fillRect(x - 1, y - 1, 3, 3).fillStyle(PALE).fillRect(x, y, 1, 1);
        }
        bang(o, u.x, u.y - 27);
      }
    }

    // HQs: yours in a pale ring, theirs on a dark plate under a diamond; the gun shows a white light before it fires.
    const [ours, theirs] = w.hqs;
    ring(m, ours.x, ours.y, 13, 6);
    plate(m, theirs.x, theirs.y, 12, 5);
    if (theirs.hp > 0) diamond(o, theirs.x, theirs.y - 22);
    w.hqs.forEach((hq, i) => {
      const img = this.hqImages[i];
      if (hq.hp <= 0) return;
      if (hq.hit > 0) img.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      else img.clearTint();
      if (hq.warn > 0) o.fillStyle(BLACK).fillRect(hq.x - 2, hq.y - 19, 5, 5).fillStyle(0xffffff).fillRect(hq.x - 1, hq.y - 18, 3, 3);
    });

    // Outposts: who holds the ground (ring, plate, or a faint dashed ring) and the flag (pennant, square flag with a
    // cross, or a bare pole); while it changes hands, a ring of pips fills.
    w.outposts.forEach((p, i) => {
      if (p.owner === YOU) ring(m, p.x, p.y + 4, 22, 8);
      else if (p.owner === ENEMY) plate(m, p.x, p.y + 4, 21, 7);
      else dashed(m, p.x, p.y + 4, 22, 8);
      // The flag flies from the top of the watchtower, clear of the stores round its foot.
      flag(this.flags[i].clear(), p.owner, p.x + 2, p.y - 15);
      if (Math.abs(p.prog) > 0.01 && Math.abs(p.prog) < 0.999) {
        const n = Math.round(Math.abs(p.prog) * 12);
        for (let k = 0; k < 12; k++) {
          const a = -Math.PI / 2 + (k / 12) * Math.PI * 2, x = Math.round(p.x + Math.cos(a) * 26), y = Math.round(p.y - 2 + Math.sin(a) * 14);
          o.fillStyle(BLACK, 0.85).fillRect(x - 2, y - 2, 5, 5);
          if (k < n) {
            o.fillStyle(p.prog > 0 ? PALE : EDGE).fillRect(x - 1, y - 1, 3, 3);
            if (p.prog < 0) o.fillStyle(SOOT).fillRect(x, y, 1, 1);
          } else o.fillStyle(0x4a4f48).fillRect(x, y, 1, 1);
        }
      }
    });

    // Ground fire: yours pale with a dark edge, theirs dark with a pale edge; HQ guns and tanks fire bigger rounds, and
    // a missile is a streak with a white-hot head.
    for (const s of w.shots) {
      const x = Math.round(s.x), y = Math.round(s.y), big = s.kind === 'gun' || s.kind === 'shell';
      const [edge, core] = s.side === YOU ? [BLACK, 0xefe6c8] : [EDGE, SOOT];
      if (s.kind === 'missile') {
        const sp = Math.hypot(s.vx, s.vy), ux = s.vx / sp, uy = s.vy / sp;
        for (let k = 4; k >= 0; k--) o.fillStyle(BLACK, 0.8).fillRect(Math.round(x - ux * k) - 1, Math.round(y - uy * k) - 1, 3, 3);
        for (let k = 4; k >= 1; k--) o.fillStyle(0xb8bcb0, 0.9).fillRect(Math.round(x - ux * k), Math.round(y - uy * k), 1, 1);
        o.fillStyle(0xffffff).fillRect(x, y, 1, 1);
        continue;
      }
      o.fillStyle(edge).fillRect(x - 1, y - 1, big ? 5 : 4, big ? 5 : 4).fillStyle(core).fillRect(x, y, big ? 3 : 2, big ? 3 : 2);
    }

    // Crates bob, and blink for their last seconds.
    const crates = new Set<object>(w.crates);
    for (const [c, img] of this.crateImages) if (!crates.has(c)) {
      img.destroy();
      this.crateImages.delete(c);
    }
    for (const c of w.crates) {
      let img = this.crateImages.get(c);
      if (!img) {
        img = this.add.image(0, 0, 'crate').setOrigin(0.5, 1);
        this.crateImages.set(c, img);
      }
      const bob = this.still ? 0 : Math.round(Math.sin(this.clock * 6 + c.x));
      img.setPosition(Math.round(c.x), Math.round(c.y) - 1 + bob).setDepth(c.y).setVisible(c.t > RULES.crate.blink || Math.floor(c.t * 8) % 2 === 0);
    }

    for (const p of this.popups) {
      p.t -= dt;
      p.text.y -= 14 * dt;
      p.text.setAlpha(Math.min(1, p.t * 3));
      if (p.t <= 0) p.text.destroy();
    }
    this.popups = this.popups.filter((p) => p.t > 0);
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

/** A hollow ring on the ground: a dark edge round a pale band, the ground showing through the middle. */
function ring(g: Phaser.GameObjects.Graphics, cx: number, cy: number, rx: number, ry: number) {
  cx = Math.round(cx);
  cy = Math.round(cy);
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      const d = Math.hypot(dx / rx, dy / ry);
      if (d > 1) continue;
      if (d > 0.82) g.fillStyle(BLACK, 0.8).fillRect(cx + dx, cy + dy, 1, 1);
      else if (d > 0.55) g.fillStyle(PALE, 0.9).fillRect(cx + dx, cy + dy, 1, 1);
    }
  }
}

/** A square dark plate on the ground with a pale edge. */
function plate(g: Phaser.GameObjects.Graphics, cx: number, cy: number, hw: number, hh: number) {
  cx = Math.round(cx);
  cy = Math.round(cy);
  g.fillStyle(EDGE, 0.9).fillRect(cx - hw - 1, cy - hh - 1, hw * 2 + 3, hh * 2 + 3);
  g.fillStyle(SOOT, 0.95).fillRect(cx - hw, cy - hh, hw * 2 + 1, hh * 2 + 1);
}

/** A faint dashed ring: ground no one holds. */
function dashed(g: Phaser.GameObjects.Graphics, cx: number, cy: number, rx: number, ry: number) {
  g.fillStyle(PALE, 0.45);
  for (let k = 0; k < 40; k++) {
    if (k % 3 === 2) continue;
    const a = (k / 40) * Math.PI * 2;
    g.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
  }
}

/** The enemy's mark: a black diamond with a pale edge. */
function diamond(g: Phaser.GameObjects.Graphics, x: number, y: number) {
  x = Math.round(x);
  y = Math.round(y);
  g.fillStyle(0xe9ecdc);
  for (let i = 0; i < 4; i++) g.fillRect(x - i, y - 3 + i, i * 2 + 1, 1).fillRect(x - i, y + 3 - i, i * 2 + 1, 1);
  g.fillStyle(BLACK);
  for (let i = 0; i < 3; i++) g.fillRect(x - i, y - 2 + i, i * 2 + 1, 1).fillRect(x - i, y + 2 - i, i * 2 + 1, 1);
}

/**
 * An order's glyph, by shape: PUSH an up arrowhead, PATROL a ring, HOLD a square, TAKE a pennant (not a diamond,
 * which marks the enemy). Pale on a dark outline, `p` px to a glyph pixel.
 */
export function glyph(g: Phaser.GameObjects.Graphics, order: Order, x: number, y: number, p: number, color = PALE) {
  x = Math.round(x);
  y = Math.round(y);
  const rects: [number, number, number, number][] = [];
  if (order === 'push') for (let i = 0; i < 4; i++) rects.push([-i, -2 + i, i * 2 + 1, 1]);
  else if (order === 'hold') rects.push([-2, -2, 5, 5]);
  else if (order === 'patrol') rects.push([-1, -2, 3, 1], [-1, 2, 3, 1], [-2, -1, 1, 3], [2, -1, 1, 3]);
  else rects.push([-2, -2, 1, 5], [-1, -2, 4, 1], [-1, -1, 3, 1], [-1, 0, 1, 1]);
  g.fillStyle(BLACK, 0.9);
  for (const [rx, ry, w, h] of rects) g.fillRect(x + (rx - 1) * p, y + (ry - 1) * p, (w + 2) * p, (h + 2) * p);
  g.fillStyle(color);
  for (const [rx, ry, w, h] of rects) g.fillRect(x + rx * p, y + ry * p, w * p, h * p);
}

/** A warning mark: a pale ! on a dark outline. */
function bang(g: Phaser.GameObjects.Graphics, x: number, y: number) {
  x = Math.round(x);
  y = Math.round(y);
  g.fillStyle(BLACK).fillRect(x - 2, y - 4, 4, 9).fillStyle(0xffffff).fillRect(x - 1, y - 3, 2, 4).fillRect(x - 1, y + 2, 2, 2);
}

/** An outpost's flag: a pale pennant (yours), a dark square flag with a pale cross (theirs), or a bare pole. */
function flag(g: Phaser.GameObjects.Graphics, owner: Side | null, x: number, y: number) {
  g.fillStyle(BLACK).fillRect(x, y - 14, 2, 15).fillStyle(0xe8e0d0).fillRect(x, y - 14, 1, 14);
  if (owner === YOU) {
    g.fillStyle(BLACK);
    for (let i = 0; i < 6; i++) g.fillRect(x + 2, y - 14 + i, Math.round(9 - i * 1.5) + 1, 1);
    g.fillStyle(PALE);
    for (let i = 0; i < 5; i++) g.fillRect(x + 2, y - 13 + i, Math.max(1, Math.round(8 - i * 1.6)), 1);
  } else if (owner === ENEMY) {
    g.fillStyle(EDGE).fillRect(x + 2, y - 15, 10, 8).fillStyle(SOOT).fillRect(x + 3, y - 14, 8, 6).fillStyle(EDGE);
    for (let i = 0; i < 4; i++) g.fillRect(x + 5 + i, y - 13 + i, 1, 1).fillRect(x + 8 - i, y - 13 + i, 1, 1);
  }
}
