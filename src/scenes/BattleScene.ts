import Phaser from 'phaser';
import { DEMO_SECS, demoFor, seeded } from '../attract';
import { Atmosphere } from '../atmosphere';
import {
  ARMOUR, BUY, CAMERA, CANNON, CEASEFIRE, COLORS, EFFECTS, FACING, FUEL, GUNSHIP, OPERATIONS, ORDERS, RENDER_SCALE, RULES,
  SCORE, TEXT, TOP, UNITS, VIEW_H, VIPER, WHEEL, WIDTH, type Kind, type Order,
} from '../config';
import { Controls, type ControlState } from '../controls';
import { makeCraft, targetable, type Craft } from '../craft';
import { Effects } from '../effects';
import { GunshipView } from '../gunship';
import { loadHi, saveHi } from '../hi';
import { MAPS, type MapDef, type Point } from '../maps';
import { Music } from '../music';
import { Commander, PILOT, type Orders } from '../planner';
import { Sfx, type SfxName } from '../sfx';
import { Synth, toggleMute } from '../synth';
import { Ground } from '../terrain';
import { touchControls } from '../touch';
import { label } from '../text';
import { reducedMotion } from '../view';
import { ENEMY, War, YOU, nearest, type Flyer, type Hq, type Outpost, type Shot, type Side, type Unit } from '../war';
import { placeWorld, worldFor, type Prop, type World } from '../world';

export type { Craft } from '../craft';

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

/** A cannon round: whose it is, ground position, height, the way it's going, and how much further it flies. */
export interface Round {
  side: Side;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  left: number;
  /** Height lost per px travelled, so it comes down where it was aimed. */
  drop: number;
}

/** What a panel offers. */
export type Choice = 'resume' | 'next' | 'continue' | 'retry' | 'title';

const CHOICES: Record<Choice, string> = {
  resume: 'RESUME', next: 'NEXT OPERATION', continue: 'CONTINUE', retry: 'RETRY FROM OPERATION 1', title: 'TITLE',
};

/** How an operation ended, and the panel that follows. */
export interface Over {
  won: boolean;
  why: 'hq' | 'ceasefire';
  /** Seconds since it ended; the panel shows after `PANEL_AFTER`. */
  t: number;
  /** A won operation's bonuses. */
  tally: [string, number][];
  /** A new high score was saved. */
  hi: boolean;
  options: Choice[];
  sel: number;
}

/** What the HUD draws for the pause panel or the end of an operation. */
export interface Panel {
  title: string;
  good: boolean;
  lines: [string, string][];
  note: string;
  options: string[];
  sel: number;
}

export interface BattleStart {
  operation?: number;
  /** The run's score so far. */
  score?: number;
  /** Continued after a lost operation: the run can't set a high score. */
  continued?: boolean;
  /** A demo's seed: attract mode. */
  attract?: number;
}

/** Seconds from the end of an operation to its panel, and then before the panel takes input. */
const PANEL_AFTER = 2.5, PANEL_INPUT = 0.5;

const IDLE: ControlState = {
  move: { x: 0, y: 0 }, fire: false, grab: false, grabPressed: false, grabMouse: false, cursor: { x: 0, y: 0 }, pointer: null,
  stick: null, confirm: false, back: false, mute: false, pause: false, nav: 0, device: 'kbm',
};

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

/**
 * One operation: the dressed map, the ground war, your gunship and the enemy's Viper over it with their cannons and
 * winches, every effect, the ceasefire, pause, and the panel when it ends.
 */
export class BattleScene extends Phaser.Scene {
  /** Demos started since the page loaded (the attract test counts them). */
  static demos = 0;
  /** A demo's seed in attract mode; undefined in a real game. */
  attract: number | undefined;
  /** A demo has played its unseen preroll and is showing. */
  demoReady = false;
  /** Wall-clock seconds a demo has shown. */
  private demoTime = 0;
  /** In a demo, a buy or a drop the pilot makes through the real wheel: hold GRAB, point, let go. */
  private gesture: { kind: 'buy' | 'order'; sel: number; t: number } | null = null;
  map!: MapDef;
  world!: World;
  war!: War;
  craft!: Craft;
  viper!: Craft;
  commander!: Commander;
  /** Flies your gunship instead of the controls: the balance probe's stand-in player. */
  pilot: Commander | null = null;
  /** Dev and earlier tests: the Viper stays out of the battle. */
  viperBenched = false;
  operation = 0;
  continued = false;
  /** The run's score when this operation began, for CONTINUE. */
  score0 = 0;
  props: Prop[] = [];
  rounds: Round[] = [];
  effects!: Effects;
  over: Over | null = null;
  paused = false;
  pauseSel = 0;
  /** Past the ceasefire with outposts and HQs level: the next change decides it. */
  overtime = false;
  /** Crates taken by each side, and how often each gunship went down. */
  stats = { crates: [0, 0], downs: [0, 0] };
  /** The camera's eased top-left corner; the camera itself sits on the nearest whole pixel. */
  camF = { x: 0, y: 0 };
  wheel: Wheel = { pressed: false, held: 0, open: false, kind: null, sel: -1, lift: null, from: null, neutral: true };
  /** Seconds of play at full speed, whether or not the wheel slows the battle. */
  realClock = 0;
  private controls!: Controls;
  private gunship!: GunshipView;
  private viperView!: GunshipView;
  private atmosphere!: Atmosphere;
  private sfx!: Sfx;
  private music!: Music;
  private pending: { prop: Prop; t: number; by: Side }[] = [];
  private sprites = new Map<Unit, Phaser.GameObjects.Image>();
  private crateImages = new Map<object, Phaser.GameObjects.Image>();
  private flags: Phaser.GameObjects.Graphics[] = [];
  private marks!: Phaser.GameObjects.Graphics;
  private overhead!: Phaser.GameObjects.Graphics;
  private popups: { text: Phaser.GameObjects.Text; t: number }[] = [];
  private hqImages: Phaser.GameObjects.Image[] = [];
  private clock = 0;
  private still = false;
  private warned = false;
  /** Seconds left on your HQ's alarm: 2.5 after a hit, kept up while an enemy is within 90 px of it. */
  alarm = 0;
  /** The battle time you last fired or were hit, for the music's firefight. */
  private fightAt = -99;
  /** A white flash over the view, seconds left (never with reduced motion). */
  flashT = 0;
  /** The direction a menu was last pushed, so holding it steps once. */
  private menuWas = 0;
  /** Running `simulate`: no sounds, popups or drawing. */
  private simulating = false;

  constructor() {
    super('battle');
  }

  create(data: BattleStart = {}) {
    this.attract = data.attract;
    const demo = this.attract !== undefined ? demoFor(this.attract) : null;
    this.demoReady = !demo;
    this.demoTime = 0;
    this.gesture = null;
    // A page of demos stays on its first operation (each demo varies the start and the pilots), so nothing builds up.
    this.operation = Phaser.Math.Clamp(demo ? (data.operation ?? demo.operation) : (data.operation ?? 0), 0, MAPS.length - 1);
    this.continued = data.continued ?? false;
    this.map = MAPS[this.operation];
    this.clock = 0;
    this.realClock = 0;
    this.wheel = { pressed: false, held: 0, open: false, kind: null, sel: -1, lift: null, from: null, neutral: true };
    this.rounds = [];
    this.pending = [];
    this.popups = [];
    this.sprites = new Map();
    this.crateImages = new Map();
    this.over = null;
    this.overtime = false;
    this.warned = false;
    this.alarm = 0;
    this.fightAt = -99;
    this.flashT = 0;
    this.pilot = null;
    this.stats = { crates: [0, 0], downs: [0, 0] };
    this.still = reducedMotion();
    // A restart from a panel must never leave the clocks stopped.
    this.paused = false;
    this.time.paused = false;
    this.tweens.resumeAll();
    const cam = this.cameras.main;
    // The view sits under the top bar, at the battle's zoom.
    cam.setViewport(0, TOP * RENDER_SCALE, WIDTH * RENDER_SCALE, VIEW_H * RENDER_SCALE).setZoom(RENDER_SCALE);
    cam.setBackgroundColor(COLORS.night);

    this.world = worldFor(this, this.map, !!demo);
    this.props = placeWorld(this, this.world);
    this.effects = new Effects(this, this.still);
    this.atmosphere = new Atmosphere(this, this.world, this.effects, this.still);
    const synth = new Synth(this);
    this.sfx = new Sfx(synth);
    this.music = new Music(synth, this.operation);
    this.war = new War(this.map, this.warEvents());
    this.war.score = this.score0 = data.score ?? 0;
    const op = OPERATIONS[this.operation];
    this.war.bonus[ENEMY] = op.bonus;
    this.hqImages = this.war.hqs.map((hq) => this.props.find((p) => p.kind === 'building' && p.x === hq.x && p.y === hq.y)!.image!);
    this.marks = this.add.graphics().setDepth(-5000);
    this.overhead = this.add.graphics().setDepth(8600);
    this.flags = this.war.outposts.map((o) => this.add.graphics().setDepth(o.y - 1.5));

    this.craft = makeCraft(YOU, this.war.hqs[YOU].pad);
    this.viper = makeCraft(ENEMY, this.war.hqs[ENEMY].pad, op.speed);
    this.commander = new Commander(ENEMY, op, demo ? seeded(this.attract! + 1) : Math.random);
    this.gunship = new GunshipView(this);
    this.viperView = new GunshipView(this, 'rival', 7990, true);
    // A demo has no input plugins: the pilot flies your gunship instead.
    if (!demo) this.controls = new Controls(this);
    else {
      BattleScene.demos++;
      this.pilot = new Commander(YOU, PILOT, seeded(this.attract!));
      // The demo pilot gets the commander's income too, so it never sits on a pad waiting for credits.
      this.war.bonus[YOU] = 1;
    }
    this.placeCamera(true);
    this.gunship.draw(this.craft.x, this.craft.y, this.craft.face, 0, 0, this.still);

    // A demo opens mid-fight: the first part of the battle plays unseen.
    if (demo) {
      this.simulate(demo.preroll);
      // Then on until your gunship is near the enemy (up to 30 s more), so the demo opens on a fight.
      for (let t = 0; t < 30 && !this.over && !this.nearFight(); t += 1 / 30) this.simulate(1 / 30);
      this.demoReady = true;
      this.placeCamera(true);
    }
    this.scene.launch('hud');
    if (!demo) this.music.start();
    // Hiding the tab pauses the battle, and so does turning a phone upright.
    const hidden = () => {
      if (document.hidden && !this.paused && !this.over && !this.simulating && this.attract === undefined) this.setPaused(true);
    };
    document.addEventListener('visibilitychange', hidden);
    const portrait = window.matchMedia?.('(orientation: portrait) and (pointer: coarse)');
    const turned = () => {
      if (portrait?.matches && !this.paused && !this.over && !this.simulating && this.attract === undefined) this.setPaused(true);
    };
    portrait?.addEventListener('change', turned);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', hidden);
      portrait?.removeEventListener('change', turned);
      touchControls.show(false);
      this.scene.stop('hud');
      this.music.stop();
    });
    cam.fadeIn(250);
  }

  update(_time: number, delta: number) {
    const real = Math.min(0.05, delta / 1000);
    // The touch stick and GRAB show only while flying, and never in a demo.
    touchControls.show(!this.paused && !this.over && !this.simulating && this.attract === undefined);
    touchControls.render();
    // A demo's length is on the wall clock, which headless runs (slower than real time) don't stretch.
    if (this.attract !== undefined) return this.demoUpdate(real, delta / 1000);
    const input = this.controls.read();
    if (input.mute) toggleMute(this);
    if (this.paused) {
      this.pauseInput(input);
      return;
    }
    if (this.over) {
      if (this.over.t >= PANEL_AFTER + PANEL_INPUT) this.panelInput(input);
    } else if (input.pause || input.back) {
      this.setPaused(true);
      return;
    }
    const dt = this.step(real, this.over ? IDLE : input);
    this.render(dt);
  }

  /** One frame of the battle, apart from drawing. Returns the battle time it covered (a third of `real` on the wheel). */
  private step(real: number, input: ControlState) {
    this.realClock += real;
    if (this.over) {
      // The battle is decided: the field stands still while the smoke clears.
      this.over.t += real;
      this.effects.update(real);
      this.atmosphere.update(real);
      return real;
    }
    const c = this.craft, v = this.viper;
    if (c.down <= 0 && !this.pilot) this.grabInput(input, real);
    // While the wheel is open, the battle runs at a third of its speed and the gunship hovers, holding its fire.
    const open = this.wheel.open, dt = real * (open ? WHEEL.slow : 1);
    this.clock += dt;
    c.cool -= dt;
    v.cool -= dt;
    if (c.down > 0) {
      this.gesture = null;
      this.downTime(c, dt);
    } else if (this.pilot) this.pilotStep(c, dt, real);
    else {
      this.fly(c, open ? { x: 0, y: 0 } : input.move, dt);
      if (!open) {
        if (input.device === 'touch' && touchControls.visible) this.autoShot();
        else this.playerShot(input);
      }
      this.repair(c, dt);
      this.refuel(c, dt);
    }
    if (!this.viperBenched) {
      if (v.down > 0) this.downTime(v, dt);
      else this.command(v, this.commander.decide(dt, v, c, this.war), dt);
    }
    for (const g of [c, v]) {
      g.flash -= dt;
      g.safe -= dt;
    }
    this.flashT -= real;
    this.war.update(dt, this.flyers());
    this.watchHq(dt);
    this.moveRounds(dt);
    this.burnPending(dt);
    if (!this.simulating) {
      this.wash(c, dt);
      if (!this.viperBenched) this.wash(v, dt);
      this.effects.update(dt);
      this.atmosphere.update(dt);
    }
    this.ceasefire();
    return dt;
  }

  /** Draws the frame: camera, gunships, units, effects, and the music's reading of the fight. */
  private render(dt: number) {
    const c = this.craft, v = this.viper;
    this.placeCamera(false, dt);
    this.gunship.draw(c.x, c.y, c.face, this.clock, dt, this.still, {
      carry: c.carry ? UNITS[c.carry].sprite : undefined, white: c.flash > 0, hidden: c.down > 0, blink: c.safe > 0,
    });
    this.viperView.draw(v.x, v.y, v.face, this.clock + 1.3, dt, this.still, {
      carry: v.carry ? UNITS[v.carry].sprite : undefined, white: v.flash > 0, hidden: v.down > 0 || this.viperBenched, blink: v.safe > 0,
    });
    this.drawWar(dt);
    this.effects.draw();
    for (const r of this.rounds) this.effects.tracer(r.x, r.y - r.z, r.dx, r.dy + r.drop);
    // The enemy near your gunship brings in the stabs; trading fire with it brings in the lead.
    const near = this.war.units.some((u) => u.side === ENEMY && Math.hypot(u.x - c.x, u.y - c.y) < 130)
      || (!this.viperBenched && v.down <= 0 && Math.hypot(v.x - c.x, v.y - c.y) < 130);
    const want = near ? (this.clock - this.fightAt < 2.5 ? 1 : 0.5) : 0;
    this.music.intensity += (want - this.music.intensity) * Math.min(1, dt * 1.5);
    this.music.alarm = this.alarm > 0;
  }

  /**
   * Your HQ's alarm: a hit sets it for 2.5 s, and any enemy (a unit or the Viper) within 90 px keeps it on. It sounds
   * as it starts, wherever you are.
   */
  private watchHq(dt: number) {
    const hq = this.war.hqs[YOU], was = this.alarm > 0, v = this.viper;
    this.alarm = Math.max(0, this.alarm - dt);
    const close = this.war.units.some((u) => u.side === ENEMY && Math.hypot(u.x - hq.x, u.y - hq.y) < 90)
      || (!this.viperBenched && targetable(v) && Math.hypot(v.x - hq.x, v.y - hq.y) < 90);
    if (close && hq.hp > 0) this.alarm = Math.max(this.alarm, 0.5);
    if (!was && this.alarm > 0) this.play('alarm');
  }

  /**
   * The pilot flying your gunship. In a demo (not while simulating) its buys and drops go through the real wheel,
   * so the demo shows it: GRAB held, the wheel open and slowed, the choice pointed at, then let go.
   */
  private pilotStep(c: Craft, dt: number, real: number) {
    const o = this.gesture ? null : this.pilot!.decide(dt, c, this.viperBenched ? null : this.viper, this.war);
    if (o && this.attract !== undefined && !this.simulating && (o.buy || o.drop)) {
      this.gesture = o.buy ? { kind: 'buy', sel: BUY.indexOf(o.buy), t: 0 } : { kind: 'order', sel: ORDERS.indexOf(o.drop!), t: 0 };
      o.buy = o.drop = null;
    }
    // A demo pilot waiting on a pad (to refuel, mend or buy) circles it gently rather than sitting dead still.
    if (o && this.attract !== undefined && Math.hypot(o.move.x, o.move.y) < 0.05) o.move = { x: Math.cos(this.clock * 3) * 0.15, y: Math.sin(this.clock * 3) * 0.15 };
    if (o) this.command(c, o, dt);
    else {
      this.repair(c, dt);
      this.refuel(c, dt);
    }
    const g = this.gesture;
    if (!g) return;
    g.t += real;
    const d = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }][g.sel];
    const held = g.t < 0.55;
    this.grabInput({ ...IDLE, grabPressed: g.t <= real, grab: held, move: g.t > 0.25 && held ? d : { x: 0, y: 0 } }, real);
    if (!held) this.gesture = null;
  }

  /** A demo's frame: play on, and start a fresh demo when the operation ends or its time is up. */
  private demoUpdate(real: number, wall: number) {
    this.demoTime += wall;
    if ((this.over && this.over.t > 1.5) || this.demoTime > DEMO_SECS) {
      // Once only: a restart takes effect at the end of the frame.
      if (this.demoTime >= 0) this.scene.restart({ attract: (this.attract! + 1) % 2 ** 31, operation: this.operation });
      this.demoTime = -1e9;
      return;
    }
    const dt = this.step(real, IDLE);
    this.render(dt);
  }

  /** An enemy unit or the Viper close enough that the pilot opens fire on it. */
  private nearFight() {
    // The same tests the pilot fires on (planner.ts): a unit within strafing range, or the Viper within dueling range
    // while it has the armour to duel.
    const c = this.craft, v = this.viper;
    if (c.down > 0) return false;
    return this.war.units.some((u) => u.side === ENEMY && Math.hypot(u.x - c.x, u.y - c.y) < VIPER.strafe)
      || (targetable(v) && c.armour >= 3 && Math.hypot(v.x - c.x, v.y - c.y) < VIPER.duel);
  }

  /** Both gunships as the ground war sees them. */
  private flyers(): Flyer[] {
    const list = [this.craft, ...(this.viperBenched ? [] : [this.viper])];
    return list.map((c) => ({ side: c.side, x: c.x, y: c.y, targetable: targetable(c) }));
  }

  private crafts(side: Side) {
    return side === YOU ? this.craft : this.viper;
  }

  /** Seconds left to the ceasefire (0 past it). */
  ceasefireLeft() {
    return Math.max(0, CEASEFIRE.secs - this.war.clock);
  }

  /** The warning 30 s out; at the ceasefire, more outposts win, then the stronger HQ, else the next change decides. */
  private ceasefire() {
    const left = CEASEFIRE.secs - this.war.clock;
    if (!this.warned && left <= CEASEFIRE.warn) {
      this.warned = true;
      this.sfx.play('ceasefire');
      this.popup(this.craft.x, this.craft.y - 30, `${CEASEFIRE.warn} SECONDS TO CEASEFIRE`, TEXT.brass);
    }
    if (left > 0) return;
    const held = this.held(), hp = this.war.hqs.map((h) => h.hp);
    if (held[YOU] !== held[ENEMY]) this.end(held[YOU] > held[ENEMY], 'ceasefire');
    else if (hp[YOU] !== hp[ENEMY]) this.end(hp[YOU] > hp[ENEMY], 'ceasefire');
    else if (!this.overtime) {
      this.overtime = true;
      this.popup(this.craft.x, this.craft.y - 30, 'OVERTIME: NEXT GAIN WINS', TEXT.brass);
    }
  }

  /** Outposts held by each side. */
  held(): [number, number] {
    const o = this.war.outposts;
    return [o.filter((p) => p.owner === YOU).length, o.filter((p) => p.owner === ENEMY).length];
  }

  /** The operation is decided: score a win, save a high score, stop the music and play the stinger. */
  private end(won: boolean, why: Over['why']) {
    if (this.over) return;
    const tally: [string, number][] = [];
    if (won) {
      const held = this.held()[YOU], secs = Math.ceil(this.ceasefireLeft());
      tally.push(['OPERATION WON', SCORE.win], [`OUTPOSTS HELD  ${held} × ${SCORE.perOutpost}`, held * SCORE.perOutpost]);
      tally.push([`SECONDS LEFT  ${secs} × ${SCORE.perSecond}`, secs * SCORE.perSecond]);
      for (const [, n] of tally) this.war.score += n;
    }
    // A demo never saves anything.
    const hi = !this.continued && this.attract === undefined && saveHi(this.war.score);
    const last = this.operation === MAPS.length - 1;
    const options: Choice[] = won ? (last ? ['retry', 'title'] : ['next', 'title']) : ['continue', 'retry', 'title'];
    this.over = { won, why, t: 0, tally, hi, options, sel: 0 };
    this.wheel.pressed = this.wheel.open = false;
    this.music.stop();
    this.sfx.play(won ? 'win' : 'defeat');
    if (hi) this.sfx.play('hiscore');
  }

  /** What the HUD shows over the battle: the pause panel, or the end of the operation once the smoke has cleared. */
  panel(): Panel | null {
    if (this.attract !== undefined) return null;
    if (this.paused) {
      return { title: 'PAUSED', good: true, lines: [], note: '', options: ['resume', 'title'].map((c) => CHOICES[c as Choice]), sel: this.pauseSel };
    }
    const o = this.over;
    if (!o || o.t < PANEL_AFTER) return null;
    const last = this.operation === MAPS.length - 1, n = this.operation + 1;
    const title = o.won ? (last ? 'CAMPAIGN COMPLETE' : `OPERATION ${n} WON`) : `OPERATION ${n} LOST`;
    const held = this.held();
    const cause = o.why === 'hq'
      ? (o.won ? 'ENEMY HQ DESTROYED' : 'YOUR HQ HAS FALLEN')
      : `CEASEFIRE: ${held[YOU]} OUTPOSTS TO ${held[ENEMY]}${held[YOU] === held[ENEMY] ? ', DECIDED ON HQ STRENGTH' : ''}`;
    const lines: [string, string][] = [[cause, ''], ...o.tally.map(([k, v]) => [k, `+${v}`] as [string, string]), ['SCORE', `${this.war.score}`]];
    if (!o.hi) lines.push(['HI', `${Math.max(loadHi(), this.war.score)}`]);
    let note = o.hi ? 'NEW HIGH SCORE!' : '';
    if (!o.won) note ||= this.continued ? 'CONTINUED RUNS CAN\'T SET A HIGH SCORE' : 'CONTINUE PLAYS THIS OPERATION AGAIN, FROM ITS STARTING SCORE, WITH NO HIGH SCORE';
    else if (!last) note ||= `NEXT: ${MAPS[this.operation + 1].name}`;
    return { title, good: o.won, lines, note, options: o.options.map((c) => CHOICES[c]), sel: o.sel };
  }

  /** A choice from a panel: `i` is the option's place in the panel. The HUD calls this for a click. */
  choose(i: number) {
    if (this.paused) return this.act((['resume', 'title'] as Choice[])[i]);
    if (this.over && this.over.t >= PANEL_AFTER + PANEL_INPUT) this.act(this.over.options[i]);
  }

  private act(choice: Choice | undefined) {
    if (!choice) return;
    this.sfx.play('confirm');
    if (choice === 'resume') return this.setPaused(false);
    if (choice === 'title') {
      // Leaving a run keeps its score, if it's eligible.
      if (!this.continued) saveHi(this.war.score);
      this.scene.start('title');
      return;
    }
    const next: BattleStart = choice === 'next' ? { operation: this.operation + 1, score: this.war.score, continued: this.continued }
      : choice === 'continue' ? { operation: this.operation, score: this.score0, continued: true }
      : { operation: 0, score: 0, continued: false };
    this.scene.restart(next);
  }

  /** Up and down (or left and right) step through a panel's options: once per key or D-pad press, or per push of the stick. */
  private menuStep(input: ControlState) {
    const m = input.stick ? { x: 0, y: 0 } : input.move, dir = Math.abs(m.y) > 0.5 ? Math.sign(m.y) : Math.abs(m.x) > 0.5 ? Math.sign(m.x) : 0;
    // Keys and the D-pad arrive as latched presses; a held direction (the stick, or a held key) steps once.
    const step = input.nav || (dir !== this.menuWas ? dir : 0);
    this.menuWas = dir;
    if (step) this.sfx.play('step');
    return step;
  }

  private pauseInput(input: ControlState) {
    if (input.pause) return this.setPaused(false);
    if (input.back) return this.act('title');
    this.pauseSel = (this.pauseSel + this.menuStep(input) + 2) % 2;
    if (input.confirm) this.act((['resume', 'title'] as Choice[])[this.pauseSel]);
  }

  private panelInput(input: ControlState) {
    const o = this.over!, n = o.options.length;
    o.sel = (o.sel + this.menuStep(input) + n) % n;
    if (input.confirm) this.act(o.options[o.sel]);
    else if (input.back) this.act('title');
  }

  /** Pause holds every clock, the tweens and the music; resume picks them all up where they were. */
  setPaused(on: boolean) {
    if (this.paused === on) return;
    this.paused = on;
    this.pauseSel = 0;
    this.time.paused = on;
    if (on) this.tweens.pauseAll();
    else this.tweens.resumeAll();
    // A held wheel is let go: GRAB may not be down when play resumes.
    this.wheel.pressed = this.wheel.open = false;
    if (on) {
      this.music.stop();
      this.sfx.play('pause');
    } else {
      this.music.start(true);
      this.sfx.play('resume');
    }
  }

  /** The HUD's II: pauses, or resumes a paused battle. Not once the operation is decided. */
  togglePause() {
    if (this.over || this.attract !== undefined) return;
    this.setPaused(!this.paused);
  }

  /** Threats the HUD points at from the edge: the Viper, and the nearest enemy to your HQ while its alarm sounds. */
  threats(): { kind: 'viper' | 'hq'; x: number; y: number }[] {
    const out: { kind: 'viper' | 'hq'; x: number; y: number }[] = [];
    const v = this.viper;
    if (!this.viperBenched && v.down <= 0) out.push({ kind: 'viper', x: v.x, y: v.y - GUNSHIP.altitude });
    if (this.alarm > 0) {
      const hq = this.war.hqs[YOU];
      // The attacker nearest your HQ; if it's the Viper, its own chevron already points there.
      const u = nearest(this.war.units, hq, (u) => u.side === ENEMY && Math.hypot(u.x - hq.x, u.y - hq.y) < 120);
      const viperThere = !this.viperBenched && targetable(v) && Math.hypot(v.x - hq.x, v.y - hq.y) < 120;
      if (u) out.push({ kind: 'hq', x: u.x, y: u.y });
      else if (!viperThere) out.push({ kind: 'hq', x: hq.x, y: hq.y });
    }
    return out;
  }

  /** The device last used, for the HUD's hints. */
  inputDevice() {
    return this.controls?.device ?? 'kbm';
  }

  /** Dev hook: the next (or `n`th) operation, keeping the run's score. */
  skipOperation(n = this.operation + 1) {
    this.scene.restart({ operation: n, score: this.war.score, continued: this.continued });
  }

  /** Dev hook: `secs` left on the ceasefire clock. */
  setCeasefire(secs: number) {
    this.war.clock = CEASEFIRE.secs - secs;
    this.warned = secs < CEASEFIRE.warn;
  }

  /** Dev hook. */
  grantScore(n: number) {
    this.war.score += n;
  }

  /** Dev hook: the planner flies your gunship in real time, sounds and all. */
  autopilot(on = true) {
    this.pilot = on ? new Commander(YOU, PILOT) : null;
  }

  /** For the HUD and tests: the music's state. */
  musicState() {
    return { playing: this.music.playing, position: this.music.position, layers: { ...this.music.layers }, changes: this.music.changes, intensity: this.music.intensity };
  }

  /**
   * Dev hook for the balance probe: the planner flies your gunship against the Viper, with no drawing, until the
   * operation is decided or `limit` seconds pass. Returns how it went.
   */
  simulate(limit = CEASEFIRE.secs + 60, step = 1 / 30) {
    this.simulating = true;
    this.pilot ??= new Commander(YOU, PILOT);
    for (let t = 0; !this.over && t < limit; t += step) this.step(step, IDLE);
    this.simulating = false;
    return {
      operation: this.operation, won: this.over ? this.over.won : null, why: this.over?.why ?? null, secs: this.war.clock,
      held: this.held(), hq: this.war.hqs.map((h) => h.hp), crates: this.stats.crates, downs: this.stats.downs,
      score: this.war.score, units: [YOU, ENEMY].map((s) => this.war.units.filter((u) => u.side === s).length),
    };
  }

  private play(name: SfxName, at?: { x: number; y: number }) {
    if (this.simulating || (at && !this.onScreen(at.x, at.y, 24))) return;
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
        if (this.simulating || !this.onScreen(s.x, s.y, 16)) return;
        const sp = Math.hypot(s.vx, s.vy);
        this.effects.muzzle(s.x, s.y + 4, 4, s.vx / sp, s.vy / sp, s.kind === 'rifle');
        this.play(({ rifle: 'rifle', gun: 'gun', shell: 'tank', missile: 'sam' } as const)[s.kind]);
      },
      gunWarn: (hq: Hq) => this.play('warn', hq),
      // A SAM site locking on to your gunship always sounds; any other warning only on screen.
      unitWarn: (u: Unit, air: boolean) => (air && u.side === ENEMY ? this.play('samWarn') : this.play('warn', u)),
      unitHit: () => {},
      unitDown: (u: Unit) => {
        if (this.simulating) return;
        // Rifles fall in a puff of dirt; vehicles and SAM sites blow up, a tank the hardest.
        if (u.kind === 'infantry') this.effects.casualty(u.x, u.y - 2, this.world.ground.colourAt(u.x, u.y));
        else if (this.onScreen(u.x, u.y, 16)) this.effects.explode(u.x, u.y - 1, u.kind === 'tank' ? 0.8 : 0.5);
        this.play(u.kind === 'infantry' ? 'kill' : 'blast', u);
        if (u.side === ENEMY) this.popup(u.x, u.y - 22, `${UNITS[u.kind].points}`, TEXT.brass);
      },
      hqHit: (hq: Hq) => {
        if (hq.side === YOU) {
          if (this.alarm <= 0) this.play('alarm');
          this.alarm = 2.5;
        }
        if (!this.simulating && this.onScreen(hq.x, hq.y)) this.effects.impact(hq.x + (Math.random() - 0.5) * 8, hq.y, 6 + Math.random() * 6, 'metal', 0x6a6a64);
      },
      hqDown: (hq: Hq) => {
        this.effects.explode(hq.x, hq.y, 2);
        this.effects.plume(hq.x, hq.y - 6);
        this.hqImages[hq.side].setTint(0x3a3a3a);
        this.play('boom');
        this.effects.kick(4, 0.6);
        this.end(hq.side === ENEMY, 'hq');
      },
      flyerHit: (f: Flyer, damage: number, x: number, y: number) => this.hitCraft(this.crafts(f.side), damage, x, y),
      captured: (o: Outpost, side: Side, deep: number) => {
        if (this.simulating) return;
        this.effects.ring(o.x, o.y + 2, side === YOU ? PALE : SOOT, 4, 34, 0.6, 'low', 0.9);
        this.play(side === YOU ? 'capture' : 'lose');
        if (side === YOU) this.popup(o.x, o.y - 30, `OUTPOST${deep > 1 ? ` ×${deep}` : ''}  ${SCORE.outpost * deep}`, TEXT.brass);
        else this.popup(o.x, o.y - 30, 'OUTPOST TAKEN', TEXT.signal);
      },
      neutralised: (o: Outpost, was: Side) => {
        this.play(was === YOU ? 'lose' : 'warn');
        if (was === YOU) this.popup(o.x, o.y - 30, 'OUTPOST LOST', TEXT.signal);
      },
      crateTaken: (c: { x: number; y: number; value: number }, f: Flyer) => {
        this.stats.crates[f.side]++;
        if (f.side === YOU) {
          this.play('coin');
          this.popup(c.x, c.y - 14, `+${c.value}`, TEXT.brass);
        } else {
          this.play('snatch', c);
          this.popup(c.x, c.y - 14, `VIPER +${c.value}`, TEXT.dim);
        }
      },
      shotLanded: (s: Shot) => {
        if (this.simulating || !this.onScreen(s.x, s.y)) return;
        if (s.kind === 'shell') this.effects.explode(s.x, s.y + 4, 0.5);
        else this.effects.impact(s.x, s.y + 4, s.kind === 'missile' ? 6 : 0, 'ground', this.world.ground.colourAt(s.x, s.y + 4));
      },
    };
  }

  /** A commander's orders for its gunship this frame: fly, fire, buy, drop, and refuel and repair over its pads. */
  private command(c: Craft, o: Orders, dt: number) {
    this.fly(c, o.move, dt);
    if (o.fire && o.aim) this.fireAt(c, o.aim);
    if (o.buy) this.buy(c, o.buy);
    if (o.drop) this.drop(c, o.drop);
    this.repair(c, dt);
    this.refuel(c, dt);
  }

  /** Eases toward the stick's velocity and keeps the gunship inside the map. A load or an empty tank slows it. */
  private fly(c: Craft, move: { x: number; y: number }, dt: number) {
    const { accel, edge, turn } = GUNSHIP;
    const speed = GUNSHIP.speed * c.speed * (c.carry ? UNITS[c.carry].carry : 1) * (c.fuel <= 0 ? FUEL.empty : 1);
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
      if (kind === 'buy') this.buy(c, BUY[sel]);
      else this.drop(c, ORDERS[sel]);
      return;
    }
    const liftable = lift && !lift.dead && this.war.units.includes(lift) ? lift : null;
    if (kind === 'order') this.drop(c);
    else if (liftable) this.lift(liftable);
    else if (kind === 'buy') this.buy(c, c.lastBuy);
    else this.refuse('NOTHING TO GRAB');
  }

  /** Buys a unit onto the winch with its side's credits. */
  private buy(c: Craft, kind: Kind) {
    const w = this.war, cost = UNITS[kind].cost;
    if (c.carry) return;
    if (w.credits[c.side] < cost) {
      if (c === this.craft && !this.pilot) this.refuse(`NEED ${cost}`);
      return;
    }
    w.credits[c.side] -= cost;
    c.carry = kind;
    c.lastBuy = kind;
    this.play('buy', c.side === YOU ? undefined : c);
  }

  /** Puts down what's on the winch, on `order` or its usual one. */
  private drop(c: Craft, order?: Order) {
    if (!c.carry) return;
    if (this.world.ground.kindAt(c.x, c.y + 2) === Ground.Water) {
      if (c === this.craft && !this.pilot) this.refuse('NOT ON WATER');
      return;
    }
    this.war.spawn(c.side, c.carry, c.x, c.y + 2, order);
    c.carry = null;
    if (this.simulating) return;
    this.effects.ring(c.x, c.y + 2, c.side === YOU ? PALE : SOOT, 2, 12, 0.3);
    this.effects.wash(c.x, c.y + 2, 0, 0, this.world.ground.colourAt(c.x, c.y + 2), false, 8);
    this.play('drop', c.side === YOU ? undefined : c);
  }

  private lift(u: Unit) {
    this.war.remove(u);
    this.craft.carry = u.kind;
    this.sfx.play('winch');
  }

  /** Fuel burns away from its side's pads and refills over them. */
  private refuel(c: Craft, dt: number) {
    const on = !!this.war.padAt(c.side, c.x, c.y), you = c === this.craft && !this.pilot;
    if (on) {
      if (you && !c.onPad && c.fuel < 0.98) this.sfx.play('refuel');
      c.fuel = Math.min(1, c.fuel + FUEL.refill * dt);
    } else {
      const was = c.fuel;
      c.fuel = Math.max(0, c.fuel - dt / FUEL.secs);
      if (you && was > FUEL.low && c.fuel <= FUEL.low) {
        this.sfx.play('low');
        this.popup(c.x, c.y - 30, 'FUEL LOW', TEXT.signal);
      }
      if (you && was > 0 && c.fuel <= 0) {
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

  /** Over one of its side's pads, a gunship mends a hit every `ARMOUR.repair` seconds. */
  private repair(c: Craft, dt: number) {
    if (c.armour >= c.max || !this.war.padAt(c.side, c.x, c.y)) {
      c.fix = 0;
      return;
    }
    c.fix += dt;
    if (c.fix >= ARMOUR.repair) {
      c.fix = 0;
      c.armour++;
      if (c === this.craft) this.popup(c.x, c.y - 30, '+1', TEXT.ink);
    }
  }

  private hitCraft(c: Craft, damage: number, x: number, y: number) {
    if (!targetable(c)) return;
    c.armour -= damage;
    c.flash = 0.12;
    this.fightAt = this.clock;
    if (!this.simulating) this.effects.impact(x, y, GUNSHIP.altitude, 'metal', 0x6a6a64);
    if (c.side === YOU) {
      this.effects.kick(1.5, 0.15);
      this.play('hit');
    }
    if (c.armour > 0) return;
    // Down: the load is lost, and the gunship is back over its helipad in a few seconds.
    const carried = c.carry;
    this.stats.downs[c.side]++;
    c.down = c.side === YOU ? ARMOUR.down : VIPER.down;
    c.carry = null;
    this.rounds = this.rounds.filter((r) => r.side !== c.side);
    this.effects.explode(c.x, c.y, 1.5);
    if (!this.simulating) this.effects.ring(c.x, c.y - GUNSHIP.altitude, c.side === YOU ? PALE : SOOT, 4, 60, 0.6, 'glow', 0.7);
    this.play('boom', c.side === YOU ? undefined : c);
    if (c.side === YOU) {
      this.wheel.pressed = this.wheel.open = false;
      this.effects.kick(4, 0.5);
      if (!this.still && !this.simulating) this.flashT = 0.15;
      this.popup(c.x, c.y - 26, 'GUNSHIP DOWN', TEXT.signal);
      return;
    }
    // Shooting the Viper down while it carries is worth double.
    const points = SCORE.viper * (carried ? 2 : 1);
    this.war.score += points;
    this.commander.plan = null;
    this.popup(c.x, c.y - 26, `VIPER DOWN${carried ? ' ×2' : ''}  ${points}`, TEXT.brass);
  }

  private downTime(c: Craft, dt: number) {
    c.down -= dt;
    c.vx = c.vy = 0;
    if (c.down > 0) return;
    const pad = this.war.hqs[c.side].pad, face = c.side === YOU ? 1 : -1;
    Object.assign(c, { x: pad.x, y: pad.y, face, aim: { x: face, y: 0 }, armour: c.max, down: 0, safe: ARMOUR.safe, fuel: 1, onPad: true });
  }

  /** Your cannon: the mouse or the right stick aims it; otherwise it fires the way the gunship last flew, nudged onto a target. */
  private playerShot(input: ControlState) {
    const c = this.craft;
    if (!input.fire || c.cool > 0) return;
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
    this.shoot(c, dir, reach);
  }

  /** On touch the cannon fires by itself at the nearest enemy in range: a unit, the Viper or the HQ. */
  private autoShot() {
    const c = this.craft, v = this.viper, hq = this.war.hqs[ENEMY];
    const aims: Point[] = this.war.units.filter((u) => u.side === ENEMY).map((u) => ({ x: u.x, y: u.y - 1 }));
    if (hq.hp > 0) aims.push({ x: hq.x, y: hq.y - 1 });
    if (!this.viperBenched && targetable(v)) aims.push({ x: v.x, y: v.y - GUNSHIP.altitude });
    const best = nearest(aims, c, (p) => Math.hypot(p.x - c.x, p.y - c.y) <= CANNON.range);
    if (best) this.fireAt(c, best);
  }

  /** A commander's cannon: rounds that come down on `p` (or as far as they reach toward it). */
  private fireAt(c: Craft, p: Point) {
    if (c.cool > 0) return;
    const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
    if (d < 4) return;
    this.shoot(c, { x: dx / d, y: dy / d }, Math.min(CANNON.range, Math.max(16, d)));
  }

  /** One round from the next barrel. The Viper's cannon is slower and, early on, less accurate. */
  private shoot(c: Craft, dir: Point, reach: number) {
    const viper = c.side === ENEMY;
    c.cool = viper ? VIPER.rate : CANNON.interval;
    if (Math.abs(dir.x) > 0.2) c.face = dir.x > 0 ? 1 : -1;
    const spread = viper ? OPERATIONS[this.operation].spread : CANNON.spread;
    const a = Math.atan2(dir.y, dir.x) + (Math.random() - 0.5) * spread * 2;
    const dx = Math.cos(a), dy = Math.sin(a), side = c.barrel * 1.5;
    c.barrel = c.barrel === 1 ? -1 : 1;
    const z = GUNSHIP.altitude - 2;
    const x = c.x + dx * 6 - dy * side, y = c.y + dy * 4 + dx * side * 0.5;
    this.rounds.push({ side: c.side, x, y, z, dx, dy, left: reach, drop: z / reach });
    if (!viper) this.fightAt = this.clock;
    if (this.simulating || (viper && !this.onScreen(c.x, c.y, 24))) return;
    this.effects.muzzle(x, y, z, dx, dy);
    this.effects.casing(c.x - c.face * 2, c.y, z - 2, c.face);
    this.play('cannon');
  }

  /** The nearest enemy (unit, the Viper or the HQ) within the cannon's range and 30° of `dir`: where to land rounds on it. */
  private targetAlong(dir: { x: number; y: number }) {
    const c = this.craft, v = this.viper, hq = this.war.hqs[ENEMY];
    let best: Point | null = null, bd = Infinity;
    const aims: Point[] = this.war.units.filter((u) => u.side === ENEMY).map((u) => ({ x: u.x, y: u.y - 1 }));
    if (hq.hp > 0) aims.push({ x: hq.x, y: hq.y - 1 });
    // The Viper flies above its shadow: aim where it's drawn.
    if (!this.viperBenched && targetable(v)) aims.push({ x: v.x, y: v.y - GUNSHIP.altitude });
    for (const e of aims) {
      const dx = e.x - c.x, dy = e.y - c.y, d = Math.hypot(dx, dy);
      if (d > CANNON.range || d < 1 || (dx * dir.x + dy * dir.y) / d < 0.86) continue;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  /**
   * Rounds fly until they hit the other side's gunship (where it's drawn, in the air), one of its units, or standing
   * scenery low enough to meet them, or come down on the ground.
   */
  private moveRounds(dt: number) {
    const keep: Round[] = [];
    for (const r of this.rounds) {
      const foes = this.war.units.filter((u) => u.side !== r.side && !u.dead);
      const air = this.crafts(r.side === YOU ? ENEMY : YOU);
      const flying = targetable(air) && !(air === this.viper && this.viperBenched);
      const step = Math.min(r.left, CANNON.speed * dt);
      let hit: Prop | Unit | Craft | null = null;
      // Check along the step in 2 px increments so fast rounds can't skip past thin scenery.
      for (let s = 0; s <= step && !hit; s += 2) {
        const x = r.x + r.dx * s, y = r.y + r.dy * s, z = r.z - r.drop * s;
        if (flying && Math.abs(air.x - x) < 6 && Math.abs(air.y - GUNSHIP.altitude - (y - z)) < 5) hit = air;
        hit ??= foes.find((u) => {
          const st = UNITS[u.kind];
          return z < st.tall && Math.abs(u.x - x) < st.r + 1.5 && Math.abs(u.y - 1 - y) < st.r * 0.8 + 1.5;
        }) ?? this.props.find((p) => z < p.tall && Math.abs(p.x - x) < p.r + 1 && Math.abs(p.y - 2 - y) < p.r * 0.7 + 1) ?? null;
        if (hit) {
          r.x = x;
          r.y = y;
          r.z = Math.max(1, z);
        }
      }
      if (hit === air) {
        this.hitCraft(air, CANNON.damage, r.x, r.y - r.z + GUNSHIP.altitude);
        continue;
      }
      if (hit && 'side' in hit) {
        if (!this.simulating) this.effects.impact(r.x, r.y, r.z, 'metal', 0x5a5a52);
        this.war.damageUnit(hit as Unit, CANNON.damage, r.side);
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
    if (this.simulating) return;
    const g = this.world.ground, kind = g.kindAt(r.x, r.y);
    this.effects.impact(r.x, r.y, 0, kind === Ground.Water ? 'water' : 'ground', g.colourAt(r.x, r.y));
  }

  private hitProp(p: Prop, r: Round) {
    const s = SURFACE[p.kind];
    if (!this.simulating) this.effects.impact(r.x, r.y, r.z, s.surface, s.color);
    // The other side's HQ building takes the hits for its HQ.
    const hq = this.war.hqs[r.side === YOU ? ENEMY : YOU];
    if (p.kind === 'building' && p.x === hq.x && p.y === hq.y) {
      this.war.damageHq(hq, CANNON.damage, r.side);
      return;
    }
    if (!Number.isFinite(p.hp)) {
      // A shudder, so you can see what you hit.
      if (p.image && !this.still && !this.simulating) this.tweens.add({ targets: p.image, x: p.x + r.dx, duration: 40, yoyo: true });
      return;
    }
    p.hp -= CANNON.damage;
    if (!this.simulating) {
      p.image?.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      this.time.delayedCall(50, () => p.image?.clearTint());
    }
    if (p.hp <= 0) this.burst(p, r.side);
  }

  /** A drum goes up, and sets off any other drum close by a moment later. */
  private burst(p: Prop, by: Side) {
    this.props = this.props.filter((q) => q !== p);
    p.image?.destroy();
    p.image = undefined;
    this.effects.explode(p.x, p.y - 2, 1);
    this.play('blast', p);
    for (const q of this.props) {
      if (q.kind === 'drum' && Math.hypot(q.x - p.x, q.y - p.y) < 18 && !this.pending.some((e) => e.prop === q)) {
        this.pending.push({ prop: q, t: 0.12 + Math.random() * 0.15, by });
      }
    }
    // The blast hurts any unit standing close.
    for (const u of this.war.units) if (Math.hypot(u.x - p.x, u.y - p.y) < 14) this.war.damageUnit(u, 2, by);
  }

  private burnPending(dt: number) {
    for (const e of this.pending) e.t -= dt;
    const due = this.pending.filter((e) => e.t <= 0);
    this.pending = this.pending.filter((e) => e.t > 0);
    for (const e of due) if (this.props.includes(e.prop)) this.burst(e.prop, e.by);
  }

  /** Rotor wash: dust (or spray, over water) thrown out under a gunship, more the faster it goes. */
  private wash(c: Craft, dt: number) {
    if (c.down > 0 || (c !== this.craft && !this.onScreen(c.x, c.y, 30))) return;
    const speed = Math.hypot(c.vx, c.vy);
    c.wash += dt * (EFFECTS.wash + speed * EFFECTS.washPerSpeed);
    const n = Math.floor(c.wash);
    if (!n) return;
    c.wash -= n;
    const g = this.world.ground, water = g.kindAt(c.x, c.y + 2) === Ground.Water;
    this.effects.wash(c.x, c.y + 2, c.vx, c.vy, g.colourAt(c.x, c.y + 2), water, n);
  }

  private popup(x: number, y: number, s: string, color: string) {
    if (this.simulating) return;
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
      const step = u.moving && !this.still && !this.over ? Math.floor(this.clock * 8 + u.id) % 2 : 0;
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
    // The Viper carries the enemy's diamond over its rotor.
    const v = this.viper;
    if (!this.viperBenched && v.down <= 0 && this.onScreen(v.x, v.y, 30)) diamond(o, v.x, v.y - GUNSHIP.altitude - 14);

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
