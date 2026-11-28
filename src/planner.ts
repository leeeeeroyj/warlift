// The enemy commander's head: what to buy, where to drop it and on what order, and how to fly the Viper while it
// does. The same planner can fly your gunship for the balance probe (and, in milestone 7, the attract mode). It sees
// only what a player could see and buys only with its side's credits.
import { GUNSHIP, UNITS, VIPER, type Kind, type Order } from './config';
import { targetable, type Craft } from './craft';
import type { Point } from './maps';
import { ENEMY, YOU, dist, nearest, type Side, type War } from './war';

export interface Plan extends Point {
  kind: Kind;
  order: Order;
}

/** How a commander plays: see `OPERATIONS` in config.ts. */
export interface Skill {
  think: number;
  spread: number;
  skill: number;
}

/** What a commander does this frame: fly, fire at a point (the cannon's landing point), and buy or drop. */
export interface Orders {
  move: Point;
  fire: boolean;
  aim: Point | null;
  buy: Kind | null;
  drop: Order | null;
}

const other = (s: Side): Side => (s === YOU ? ENEMY : YOU);

/** Weighted pick from `[item, weight]` pairs. */
function weighted<T>(rand: () => number, items: [T, number][]): T {
  let r = rand() * items.reduce((n, [, w]) => n + w, 0);
  for (const [item, w] of items) if ((r -= w) <= 0) return item;
  return items[items.length - 1][0];
}

/**
 * What `side` should buy next and where to put it, or where to put the `kind` it carries. Rifles go to take the
 * outpost nearest its front; tanks push on the nearest enemy outpost; scout cars patrol and SAM sites hold its front.
 * A skilled commander also answers threats to its ground, screens its front with a SAM site and sends its rifles
 * where they'll meet the least opposition.
 */
export function plan(war: War, side: Side, rand: () => number, skill: number, kind?: Kind): Plan {
  const foe = other(side), fwd = side === YOU ? 1 : -1, credits = war.credits[side];
  const pads = war.padsOf(side);
  const front = pads.reduce((a, b) => (b.x * fwd > a.x * fwd ? b : a));
  const open = war.outposts.filter((o) => o.owner !== side);
  const mine = war.units.filter((u) => u.side === side);
  const foes = war.units.filter((u) => u.side === foe);
  const near = (p: Point, list: typeof foes, r: number) => list.filter((u) => dist(u, p) < r).length;
  const at = (p: Point, kind: Kind, order: Order): Plan => {
    const q = war.nav.openPoint({ x: Math.max(16, Math.min(war.map.width - 16, p.x)), y: Math.max(22, Math.min(war.map.height - 10, p.y)) });
    return { kind, order, x: q.x, y: q.y };
  };

  if (!kind) {
    // A threat to its ground: enemy units at one of its outposts or its HQ, more than it has there.
    if (skill >= 0.35 && credits >= 20) {
      const ground = [war.hqs[side].slab, ...war.outposts.filter((o) => o.owner === side)];
      const threat = ground.find((p) => near(p, foes, 70) > near(p, mine, 70));
      if (threat) {
        const k: Kind = credits >= 40 && rand() < 0.6 ? 'tank' : 'scout';
        return at({ x: threat.x - fwd * 20, y: threat.y + 14 }, k, k === 'tank' ? 'hold' : 'patrol');
      }
    }
    const takers = mine.filter((u) => u.kind === 'infantry' && u.order === 'take').length;
    const screened = mine.some((u) => u.kind === 'sam' && dist(u, front) < 70);
    if (skill >= 0.7 && !screened && credits >= 25 && rand() < 0.5) kind = 'sam';
    else if (credits >= 90 && rand() < 0.7) kind = rand() < 0.6 ? 'tank' : 'scout';
    else if (open.length && takers < 1 + Math.round(skill)) kind = 'infantry';
    else kind = weighted<Kind>(rand, [['tank', 0.4], ['scout', 0.25], ['sam', 0.17], ['infantry', 0.18]]);
  }

  if (kind === 'infantry') {
    // The nearest open outpost to its front, or, played well, the one with the fewest enemies round it.
    const cost = (o: Point) => dist(o, front) + (skill >= 0.7 ? 80 * near(o, foes, 50) : 0);
    const target = open.reduce<Point | null>((a, o) => (!a || cost(o) < cost(a) ? o : a), null);
    if (target) return at({ x: target.x - fwd * 16, y: target.y + 2 }, kind, 'take');
    const hq = war.hqs[foe];
    return at({ x: hq.x - fwd * 60, y: hq.y + 12 }, kind, 'push');
  }
  if (kind === 'tank') {
    // Well ahead on outposts (two clear, or four for a beginner's opponent), tanks go for the HQ itself; otherwise for
    // the nearest enemy outpost.
    const lead = war.outposts.filter((o) => o.owner === side).length - war.outposts.filter((o) => o.owner === foe).length;
    const target = (lead >= (skill >= 0.35 ? 2 : 4) ? null : nearest(war.outposts, front, (o) => o.owner === foe)) ?? war.hqs[foe];
    return at({ x: target.x - fwd * 80, y: target.y + 10 }, kind, 'push');
  }
  return at({ x: front.x + fwd * 18, y: front.y + (kind === 'sam' ? -22 : 20) }, kind, kind === 'sam' ? 'hold' : 'patrol');
}

/** Stick input that flies `c` toward a point, easing off as it arrives. */
function flyTo(c: Point, p: Point): Point {
  const dx = p.x - c.x, dy = p.y - c.y;
  if (Math.hypot(dx, dy) < 3) return { x: 0, y: 0 };
  return { x: Math.max(-1, Math.min(1, dx / 30)), y: Math.max(-1, Math.min(1, dy / 30)) };
}

/**
 * A commander flying one gunship. It fights what's close (the other gunship first, while its armour holds), goes home
 * to refuel and repair when it must, detours for crates, and otherwise ferries units: plan, fly to the pad nearest the
 * plan, buy, fly to the drop point, drop. After each buy or drop it waits `think` seconds.
 */
export class Commander {
  plan: Plan | null = null;
  private think = 0;
  private refuel = false;
  /** Seconds spent waiting on a pad for credits, or flying the current plan. */
  private waited = 0;

  constructor(readonly side: Side, readonly skill: Skill, private readonly rand: () => number = Math.random) {}

  decide(dt: number, me: Craft, foe: Craft | null, war: War): Orders {
    const out: Orders = { move: { x: 0, y: 0 }, fire: false, aim: null, buy: null, drop: null };
    if (me.down > 0) {
      this.plan = null;
      this.refuel = false;
      return out;
    }
    // Fire: at the other gunship (where it's drawn, so rounds meet it in the air), else the nearest enemy unit, else
    // the enemy HQ.
    if (foe && targetable(foe) && dist(foe, me) < VIPER.duel && me.armour >= 3) {
      out.fire = true;
      out.aim = { x: foe.x, y: foe.y - GUNSHIP.altitude };
    } else {
      const u = nearest(war.units, me, (u) => u.side !== this.side && dist(u, me) < VIPER.strafe);
      const hq = war.hqs[other(this.side)];
      if (u) out.aim = { x: u.x, y: u.y - 1 };
      else if (hq.hp > 0 && dist(hq, me) < VIPER.strafe) out.aim = { x: hq.x, y: hq.y - 1 };
      out.fire = !!out.aim;
    }
    if (this.think > 0) {
      this.think -= dt;
      return out;
    }
    const pads = war.padsOf(this.side);
    if (me.fuel < 0.2 || me.armour <= 2) this.refuel = true;
    if (this.refuel) {
      if (me.fuel > 0.95 && me.armour >= me.max) this.refuel = false;
      else {
        out.move = flyTo(me, nearest(pads, me)!);
        return out;
      }
    }
    const crate = nearest(war.crates, me, (c) => dist(c, me) < VIPER.crate);
    if (crate && me.carry !== 'tank') {
      out.move = flyTo(me, crate);
      return out;
    }
    this.waited += dt;
    if (!me.carry) {
      if (!this.plan || this.waited > 10) {
        this.plan = plan(war, this.side, this.rand, this.skill.skill);
        this.waited = 0;
      }
      const pad = nearest(pads, this.plan)!;
      if (dist(me, pad) < 10 && war.padAt(this.side, me.x, me.y)) {
        if (war.credits[this.side] >= UNITS[this.plan.kind].cost) {
          out.buy = this.plan.kind;
          this.think = this.skill.think;
          this.waited = 0;
        }
      } else out.move = flyTo(me, pad);
      return out;
    }
    if (!this.plan || this.plan.kind !== me.carry || this.waited > 25) {
      this.plan = plan(war, this.side, this.rand, this.skill.skill, me.carry);
      this.waited = 0;
    }
    if (dist(me, this.plan) < 6) {
      out.drop = this.plan.order;
      this.plan = null;
      this.think = this.skill.think;
      this.waited = 0;
    } else out.move = flyTo(me, this.plan);
    return out;
  }
}

/** The balance probe's stand-in for you: a fair player, not a perfect one. */
export const PILOT: Skill = { think: 0.5, spread: 0.06, skill: 0.7 };
