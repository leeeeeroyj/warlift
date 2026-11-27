// The ground war, apart from any drawing: units and their orders, outposts changing hands, the HQs and their guns,
// ground fire, crates, credits, score and the enemy's waves. The battle scene flies the gunship, draws all this, and
// hears about what happens through `WarEvents`.
import { HQ, RULES, SCORE, UNITS, WAVES, type Kind, type Order } from './config';
import type { MapDef, Point } from './maps';

export const YOU = 0;
export const ENEMY = 1;
export type Side = 0 | 1;
const other = (s: Side): Side => (s === YOU ? ENEMY : YOU);

export interface Unit {
  id: number;
  side: Side;
  kind: Kind;
  x: number;
  y: number;
  hp: number;
  order: Order;
  /** Where HOLD keeps it. */
  ax: number;
  ay: number;
  cool: number;
  face: 1 | -1;
  /** Patrol angle. */
  ang: number;
  goal: Outpost | null;
  /** Seconds left of the white flash after a hit. */
  flash: number;
  moving: boolean;
  dead: boolean;
}

export interface Outpost {
  i: number;
  x: number;
  y: number;
  owner: Side | null;
  /** -1 (theirs) to 1 (yours); ownership changes at the ends, and an owned outpost drains through 0 to neutral. */
  prog: number;
}

export interface Hq {
  side: Side;
  /** The building, which takes the hits and carries the gun. */
  x: number;
  y: number;
  /** The concrete slab: its centre and half-size. */
  slab: Point;
  /** The helipad, where the gunship starts. */
  pad: Point;
  hp: number;
  cool: number;
  /** Seconds until the gun fires at `aim`. */
  warn: number;
  aim: Point | null;
  hit: number;
}

export interface Crate {
  x: number;
  y: number;
  value: number;
  t: number;
}

export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  damage: number;
  side: Side;
  kind: 'rifle' | 'gun';
}

/** A gunship as the ground sees it: where it is and whether it can be shot. */
export interface Flyer {
  side: Side;
  x: number;
  y: number;
  targetable: boolean;
}

export interface WarEvents {
  fired(s: Shot): void;
  gunWarn(hq: Hq): void;
  unitHit(u: Unit): void;
  unitDown(u: Unit, by: Side): void;
  hqHit(hq: Hq, damage: number): void;
  hqDown(hq: Hq): void;
  flyerHit(f: Flyer, damage: number, x: number, y: number): void;
  captured(o: Outpost, side: Side, deep: number): void;
  neutralised(o: Outpost, was: Side): void;
  crateTaken(c: Crate, f: Flyer): void;
  shotLanded(s: Shot): void;
}

interface Obstacle {
  x: number;
  y: number;
  r: number;
}

export class War {
  units: Unit[] = [];
  outposts: Outpost[];
  hqs: [Hq, Hq];
  shots: Shot[] = [];
  crates: Crate[] = [];
  credits: [number, number] = [RULES.startCredits, RULES.startCredits];
  score = 0;
  /** Seconds of play, for the waves. */
  clock = 0;
  nextWave: number = WAVES.first;
  private income = 0;
  private ids = 0;
  private obstacles: Obstacle[];

  constructor(readonly map: MapDef, private readonly on: WarEvents) {
    this.outposts = map.outposts.map((p, i) => ({ i, x: p.x, y: p.y, owner: null, prog: 0 }));
    this.hqs = map.hq.map((p, side) => {
      const dir = side === YOU ? 1 : -1;
      return {
        side: side as Side, x: p.x - 18 * dir, y: p.y - 10, slab: { x: p.x, y: p.y }, pad: { x: p.x + 20 * dir, y: p.y + 10 },
        hp: HQ.hp, cool: 0, warn: 0, aim: null, hit: 0,
      };
    }) as [Hq, Hq];
    // Units walk round the woods, the rock fields and the ponds; they step over anything smaller.
    this.obstacles = [
      ...map.cover.map((c) => ({ x: c.x, y: c.y, r: c.kind === 'woods' ? c.r * 1.05 : c.r })),
      ...map.ponds.map((p) => ({ x: p.x, y: p.y, r: p.r * 1.7 })),
    ];
  }

  /** Income this side earns a second. */
  incomeOf(side: Side) {
    return RULES.income.hq + this.outposts.filter((o) => o.owner === side).length * RULES.income.outpost;
  }

  /** A pad of this side's under (x, y): its HQ slab, or an outpost it holds. */
  padAt(side: Side, x: number, y: number): Hq | Outpost | null {
    const hq = this.hqs[side];
    if (Math.abs(x - hq.slab.x) <= 40 && Math.abs(y - hq.slab.y) <= 30) return hq;
    return this.outposts.find((o) => o.owner === side && Math.hypot(o.x - x, o.y - y) < RULES.padR) ?? null;
  }

  /** The nearest unit of this side within `RULES.liftR` of (x, y). */
  liftable(side: Side, x: number, y: number) {
    return nearest(this.units, { x, y }, (u) => u.side === side && Math.hypot(u.x - x, u.y - y) < RULES.liftR);
  }

  spawn(side: Side, kind: Kind, x: number, y: number, order: Order = UNITS[kind].order) {
    const st = UNITS[kind];
    const u: Unit = {
      id: ++this.ids, side, kind, x, y, hp: st.hp, order, ax: x, ay: y, cool: Math.random() * st.rate,
      face: side === YOU ? 1 : -1, ang: Math.random() * Math.PI * 2, goal: null, flash: 0, moving: false, dead: false,
    };
    this.pushOut(u);
    u.ax = u.x;
    u.ay = u.y;
    this.units.push(u);
    this.assignGoal(u);
    return u;
  }

  /** Takes a unit off the field (lifted, or cleared by a test). */
  remove(u: Unit) {
    this.units = this.units.filter((x) => x !== u);
  }

  /** Test hook: no units, shots or crates, and every outpost neutral. */
  clear() {
    this.units = [];
    this.shots = [];
    this.crates = [];
    for (const o of this.outposts) {
      o.owner = null;
      o.prog = 0;
    }
  }

  setOutpost(i: number, owner: Side | null) {
    const o = this.outposts[i];
    o.owner = owner;
    o.prog = owner === YOU ? 1 : owner === ENEMY ? -1 : 0;
  }

  damageUnit(u: Unit, damage: number, by: Side) {
    if (u.dead) return;
    u.hp -= damage;
    u.flash = 0.1;
    this.on.unitHit(u);
    if (u.hp > 0) return;
    u.dead = true;
    const st = UNITS[u.kind];
    if (u.side === ENEMY && by === YOU) this.score += st.points;
    // Every destroyed unit drops a crate, and the first gunship over it takes it.
    this.crates.push({ x: u.x, y: u.y, value: st.crate, t: RULES.crate.life });
    this.on.unitDown(u, by);
  }

  damageHq(hq: Hq, damage: number, by: Side) {
    if (hq.hp <= 0) return;
    const d = Math.min(hq.hp, damage);
    hq.hp -= d;
    hq.hit = 0.12;
    if (hq.side === ENEMY && by === YOU) this.score += d * SCORE.hqHit;
    this.on.hqHit(hq, d);
    if (hq.hp <= 0) this.on.hqDown(hq);
  }

  update(dt: number, flyers: Flyer[]) {
    this.clock += dt;
    this.waves();
    this.updateUnits(dt);
    this.updateHqs(dt, flyers);
    this.updateShots(dt, flyers);
    this.updateOutposts(dt);
    for (const c of this.crates) {
      c.t -= dt;
      const by = flyers.find((f) => f.targetable && Math.hypot(c.x - f.x, c.y - f.y) < RULES.crate.r);
      if (by) {
        c.t = 0;
        this.credits[by.side] += c.value;
        this.on.crateTaken(c, by);
      }
    }
    this.crates = this.crates.filter((c) => c.t > 0);
    this.income += dt;
    while (this.income >= 1) {
      this.income -= 1;
      for (const s of [YOU, ENEMY] as Side[]) this.credits[s] += this.incomeOf(s);
    }
  }

  /** The enemy's infantry, on foot from its HQ until the Viper can fly them in. */
  private waves() {
    if (this.clock < this.nextWave) return;
    this.nextWave += WAVES.every;
    const hq = this.hqs[ENEMY];
    const field = this.units.filter((u) => u.side === ENEMY).length;
    for (let i = 0; i < Math.min(WAVES.size, WAVES.cap - field); i++) this.spawn(ENEMY, 'infantry', hq.pad.x - 10, hq.pad.y - 8 + i * 10, 'take');
  }

  private assignGoal(u: Unit) {
    if (u.order === 'take') u.goal = nearest(this.outposts, u, (o) => o.owner !== u.side);
    else if (u.order === 'patrol') u.goal = nearest(this.outposts, u, (o) => o.owner === u.side);
    else u.goal = null;
  }

  /** Where a unit's order wants it now. */
  private goalPoint(u: Unit, dt: number): Point {
    const st = UNITS[u.kind];
    if (u.order === 'hold') return { x: u.ax, y: u.ay };
    if (u.order === 'take') {
      if (!u.goal || (u.goal.owner === u.side && dist(u, u.goal) >= 18)) this.assignGoal(u);
      if (!u.goal) {
        u.order = 'push';
        return this.goalPoint(u, dt);
      }
      if (u.goal.owner === u.side && dist(u, u.goal) < 18) {
        u.order = 'hold';
        u.ax = u.x;
        u.ay = u.y;
        return u;
      }
      // Infantry gather round the tower; anything else waits outside.
      const a = u.id * 2.4;
      if (u.kind === 'infantry') return { x: u.goal.x + Math.cos(a) * 9, y: u.goal.y + 5 + Math.sin(a) * 4 };
      return { x: u.goal.x + (u.side === YOU ? -16 : 16), y: u.goal.y + 4 };
    }
    if (u.order === 'patrol') {
      if (!u.goal || u.goal.owner !== u.side) this.assignGoal(u);
      const at: Point = u.goal ?? this.hqs[u.side].slab;
      const intruder = nearest(this.units, at, (e) => e.side !== u.side && dist(e, at) < 80);
      if (intruder) return intruder;
      u.ang += dt * (st.speed / 40);
      return { x: at.x + Math.cos(u.ang) * 38, y: at.y + Math.sin(u.ang) * 30 };
    }
    // PUSH: the nearest enemy outpost, then the enemy HQ.
    const o = nearest(this.outposts, u, (o) => o.owner === other(u.side));
    if (o) return { x: o.x + (u.side === YOU ? -14 : 14), y: o.y + 6 };
    const hq = this.hqs[other(u.side)];
    return { x: hq.x + (u.side === YOU ? -st.range + 8 : st.range - 8), y: hq.y + 10 };
  }

  private target(u: Unit): Unit | Hq | null {
    const st = UNITS[u.kind];
    const t = nearest(this.units, u, (e) => e.side !== u.side && !e.dead && dist(e, u) < st.range);
    if (t) return t;
    const hq = this.hqs[other(u.side)];
    return hq.hp > 0 && dist(hq, u) < st.range + 10 ? hq : null;
  }

  private fire(from: Point, side: Side, to: Point, kind: Shot['kind'], damage: number) {
    const spec = RULES[kind], dx = to.x - from.x, dy = to.y - from.y, d = Math.hypot(dx, dy) || 1;
    const s: Shot = { x: from.x, y: from.y, vx: (dx / d) * spec.speed, vy: (dy / d) * spec.speed, life: spec.life, damage, side, kind };
    this.shots.push(s);
    this.on.fired(s);
  }

  private updateUnits(dt: number) {
    for (const u of this.units) {
      if (u.dead) continue;
      const st = UNITS[u.kind];
      u.cool -= dt;
      u.flash -= dt;
      const t = this.target(u);
      if (t && u.cool <= 0) {
        u.cool = st.rate;
        this.fire({ x: u.x, y: u.y - 4 }, u.side, { x: t.x, y: t.y - 4 }, 'rifle', st.damage);
        if (Math.abs(t.x - u.x) > 1) u.face = t.x > u.x ? 1 : -1;
      }
      // Infantry stop to fight; anything faster fights on the move.
      const g = this.goalPoint(u, dt);
      u.moving = !(t && u.kind === 'infantry') && this.steer(u, g, st.speed, dt);
      this.pushOut(u);
    }
    // Keep units from standing on one spot.
    for (let i = 0; i < this.units.length; i++) {
      for (let j = i + 1; j < this.units.length; j++) {
        const a = this.units[i], b = this.units[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d < 7 && d > 0.01) {
          const k = (7 - d) / 2 / d;
          a.x -= dx * k;
          a.y -= dy * k;
          b.x += dx * k;
          b.y += dy * k;
        }
      }
    }
    this.units = this.units.filter((u) => !u.dead);
  }

  /** Walks toward `to`, turning along anything in the way. True if it moved. */
  private steer(u: Unit, to: Point, speed: number, dt: number) {
    const dx = to.x - u.x, dy = to.y - u.y, d = Math.hypot(dx, dy);
    if (d < 1.5) return false;
    let vx = dx / d, vy = dy / d;
    const r = UNITS[u.kind].r;
    for (const p of this.obstacles) {
      const ox = u.x + vx * 14 - p.x, oy = u.y + vy * 14 - p.y;
      if (Math.hypot(ox, oy) < p.r + r + 3) {
        // Slide round the side it's already on.
        const s = ox * vy - oy * vx > 0 ? 1 : -1;
        const nx = vx * 0.25 - vy * s, ny = vy * 0.25 + vx * s, n = Math.hypot(nx, ny);
        vx = nx / n;
        vy = ny / n;
      }
    }
    const step = Math.min(speed * dt, d);
    u.x += vx * step;
    u.y += vy * step;
    if (Math.abs(vx) > 0.25) u.face = vx > 0 ? 1 : -1;
    return true;
  }

  private pushOut(u: Unit) {
    const r = UNITS[u.kind].r;
    for (const p of this.obstacles) {
      const dx = u.x - p.x, dy = u.y - p.y, d = Math.hypot(dx, dy), m = p.r + r;
      if (d < m && d > 0.01) {
        u.x = p.x + (dx / d) * m;
        u.y = p.y + (dy / d) * m;
      }
    }
    u.x = Math.max(8, Math.min(this.map.width - 8, u.x));
    u.y = Math.max(12, Math.min(this.map.height - 4, u.y));
  }

  private updateHqs(dt: number, flyers: Flyer[]) {
    for (const hq of this.hqs) {
      hq.cool -= dt;
      hq.hit -= dt;
      if (hq.hp <= 0) continue;
      if (hq.warn > 0) {
        hq.warn -= dt;
        if (hq.warn <= 0 && hq.aim) {
          this.fire({ x: hq.x, y: hq.y - 12 }, hq.side, hq.aim, 'gun', HQ.damage);
          hq.aim = null;
        }
        continue;
      }
      if (hq.cool > 0) continue;
      let t: Point | null = nearest(this.units, hq, (u) => u.side !== hq.side && dist(u, hq) < HQ.range);
      t ??= flyers.find((f) => f.side !== hq.side && f.targetable && dist(f, hq) < HQ.range) ?? null;
      if (t) {
        hq.cool = HQ.rate;
        hq.warn = HQ.warn;
        hq.aim = { x: t.x, y: t.y };
        this.on.gunWarn(hq);
      }
    }
  }

  private updateShots(dt: number, flyers: Flyer[]) {
    for (const s of this.shots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) {
        this.on.shotLanded(s);
        continue;
      }
      const u = this.units.find((e) => !e.dead && e.side !== s.side && Math.hypot(s.x - e.x, s.y - (e.y - 4)) < UNITS[e.kind].r + 2);
      if (u) {
        this.damageUnit(u, s.damage, s.side);
        s.life = 0;
        continue;
      }
      const hq = this.hqs[other(s.side)];
      if (hq.hp > 0 && Math.hypot(s.x - hq.x, s.y - (hq.y - 6)) < 9) {
        this.damageHq(hq, s.damage, s.side);
        s.life = 0;
        continue;
      }
      // Only the HQ guns reach the air.
      if (s.kind === 'gun') {
        const f = flyers.find((f) => f.side !== s.side && f.targetable && Math.hypot(s.x - f.x, s.y - f.y) < 8);
        if (f) {
          this.on.flyerHit(f, s.damage, s.x, s.y);
          s.life = 0;
        }
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }

  private updateOutposts(dt: number) {
    const { capture } = RULES;
    for (const o of this.outposts) {
      const near = [0, 0], guard = [0, 0];
      for (const u of this.units) {
        const d = dist(u, o);
        if (u.kind === 'infantry' && d < capture.r) near[u.side]++;
        if (d < capture.guard) guard[u.side]++;
      }
      let dir = 0;
      if (near[YOU] && !guard[ENEMY]) dir = Math.min(capture.max, near[YOU]);
      else if (near[ENEMY] && !guard[YOU]) dir = -Math.min(capture.max, near[ENEMY]);
      if (!dir) continue;
      const before = o.prog, was = o.owner;
      o.prog = Math.max(-1, Math.min(1, o.prog + (dir / capture.secs) * dt));
      if (was !== null && ((before > 0 && o.prog <= 0) || (before < 0 && o.prog >= 0))) {
        o.owner = null;
        this.on.neutralised(o, was);
      }
      for (const side of [YOU, ENEMY] as Side[]) {
        const full = side === YOU ? o.prog >= 1 : o.prog <= -1;
        if (full && o.owner !== side) {
          o.owner = side;
          // How deep into enemy ground: past the middle ×2, near their HQ ×3.
          const x = side === YOU ? o.x : this.map.width - o.x;
          const deep = x > SCORE.deep[1] ? 3 : x > SCORE.deep[0] ? 2 : 1;
          if (side === YOU) this.score += SCORE.outpost * deep;
          this.on.captured(o, side, deep);
        }
      }
    }
  }
}

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function nearest<T extends Point>(list: readonly T[], p: Point, test: (e: T) => boolean = () => true): T | null {
  let best: T | null = null, bd = Infinity;
  for (const e of list) {
    if (!test(e)) continue;
    const d = dist(e, p);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}
