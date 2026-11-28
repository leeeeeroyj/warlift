// How ground units find their way round woods, rock fields and ponds. A unit with a clear line walks straight at its
// goal; otherwise it follows a flow field: a grid over the map holding each cell's distance from the goal, built on
// demand and kept for reuse. Distances count 2 for a step across and 3 for a step on the diagonal, close to 1 : √2.
import { NAV } from './config';
import type { MapDef, Point } from './maps';

export interface Obstacle extends Point {
  r: number;
}

const FAR = 0xffff;
/** Neighbour steps: dx, dy, cost. */
const STEPS: [number, number, number][] = [[1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 3], [1, -1, 3], [-1, 1, 3], [-1, -1, 3]];
/** Fields kept: goals near each other share one, so this covers every outpost, both HQs and the patrols round them. */
const KEEP = 96;

export class Nav {
  readonly cols: number;
  readonly rows: number;
  /** 1 where a cell's centre is inside an obstacle (plus `NAV.margin`). */
  readonly blocked: Uint8Array;
  private fields = new Map<number, Uint16Array>();

  constructor(map: MapDef, readonly obstacles: Obstacle[]) {
    const c = NAV.cell;
    this.cols = Math.ceil(map.width / c);
    this.rows = Math.ceil(map.height / c);
    this.blocked = new Uint8Array(this.cols * this.rows);
    // Each obstacle marks only the cells under its own square, not the whole map.
    for (const o of obstacles) {
      const r = o.r + NAV.margin;
      const c0 = Math.max(0, Math.floor((o.x - r) / c)), c1 = Math.min(this.cols - 1, Math.floor((o.x + r) / c));
      const r0 = Math.max(0, Math.floor((o.y - r) / c)), r1 = Math.min(this.rows - 1, Math.floor((o.y + r) / c));
      for (let row = r0; row <= r1; row++) {
        for (let col = c0; col <= c1; col++) {
          const x = (col + 0.5) * c, y = (row + 0.5) * c;
          if (Math.hypot(x - o.x, y - o.y) < r) this.blocked[row * this.cols + col] = 1;
        }
      }
    }
  }

  /** True if a body of radius `r` can go straight from `a` to `b` without touching an obstacle. */
  clear(a: Point, b: Point, r: number) {
    return this.obstacles.every((o) => segmentDistance(o, a, b) >= o.r + r);
  }

  /** The point a unit at `from` (radius `r`) should head for on its way to `goal`. */
  next(from: Point, goal: Point, r: number): Point {
    if (this.clear(from, goal, r)) return goal;
    const f = this.field(goal), c = NAV.cell;
    let cell = this.cellAt(from), best: Point | null = null;
    // Walk downhill a few cells and head for the furthest one in a straight line, so paths hug corners, not the grid.
    for (let i = 0; i < 8; i++) {
      const down = this.downhill(f, cell);
      if (down < 0) break;
      cell = down;
      const p = { x: ((cell % this.cols) + 0.5) * c, y: (Math.floor(cell / this.cols) + 0.5) * c };
      if (best && !this.clear(from, p, r - 1)) break;
      best = p;
      if (f[cell] === 0) break;
    }
    return best ?? goal;
  }

  /** `p` if a unit can stand there, else the centre of the nearest cell it can. */
  openPoint(p: Point): Point {
    const cell = this.cellAt(p);
    if (!this.blocked[cell]) return p;
    const o = this.open(cell), c = NAV.cell;
    return { x: ((o % this.cols) + 0.5) * c, y: (Math.floor(o / this.cols) + 0.5) * c };
  }

  /** True if the field from `to` reaches `from`. */
  reachable(from: Point, to: Point) {
    return this.field(to)[this.open(this.cellAt(from))] < FAR;
  }

  /** The distance field toward `goal`, built if it isn't kept. */
  field(goal: Point): Uint16Array {
    // Goals within two cells of each other share a field.
    const key = this.open(this.cellAt({ x: Math.floor(goal.x / (NAV.cell * 2)) * NAV.cell * 2 + NAV.cell, y: Math.floor(goal.y / (NAV.cell * 2)) * NAV.cell * 2 + NAV.cell }));
    const kept = this.fields.get(key);
    if (kept) {
      this.fields.delete(key);
      this.fields.set(key, kept);
      return kept;
    }
    const f = this.build(key);
    this.fields.set(key, f);
    if (this.fields.size > KEEP) this.fields.delete(this.fields.keys().next().value!);
    return f;
  }

  private cellAt(p: Point) {
    const col = Math.max(0, Math.min(this.cols - 1, Math.floor(p.x / NAV.cell)));
    const row = Math.max(0, Math.min(this.rows - 1, Math.floor(p.y / NAV.cell)));
    return row * this.cols + col;
  }

  /** `cell`, or the nearest open cell to it if it's blocked. */
  private open(cell: number) {
    if (!this.blocked[cell]) return cell;
    const col = cell % this.cols, row = Math.floor(cell / this.cols);
    for (let ring = 1; ring < 24; ring++) {
      let best = -1, bd = Infinity;
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          const c = col + dx, r = row + dy;
          if (c < 0 || r < 0 || c >= this.cols || r >= this.rows || this.blocked[r * this.cols + c]) continue;
          const d = dx * dx + dy * dy;
          if (d < bd) {
            bd = d;
            best = r * this.cols + c;
          }
        }
      }
      if (best >= 0) return best;
    }
    return cell;
  }

  /** The neighbour of `cell` nearest the goal, or -1 if none is nearer. A blocked cell steps to any open neighbour. */
  private downhill(f: Uint16Array, cell: number) {
    const col = cell % this.cols, row = Math.floor(cell / this.cols);
    let best = -1, bd = this.blocked[cell] ? FAR : f[cell];
    for (const [dx, dy] of STEPS) {
      const c = col + dx, r = row + dy;
      if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
      const n = r * this.cols + c;
      if (f[n] < bd && this.passable(col, row, dx, dy)) {
        bd = f[n];
        best = n;
      }
    }
    return best;
  }

  /** A step is open if its cell is, and a diagonal doesn't cut a blocked corner. */
  private passable(col: number, row: number, dx: number, dy: number) {
    const b = this.blocked, w = this.cols;
    if (b[(row + dy) * w + col + dx]) return false;
    return !dx || !dy || (!b[row * w + col + dx] && !b[(row + dy) * w + col]);
  }

  /** Dial's algorithm: a shortest-path search with a bucket per distance, since every step costs 2 or 3. */
  private build(goal: number): Uint16Array {
    const f = new Uint16Array(this.cols * this.rows).fill(FAR);
    const buckets: number[][] = [[goal]];
    f[goal] = 0;
    for (let d = 0; d < buckets.length; d++) {
      const bucket = buckets[d];
      if (!bucket) continue;
      for (const cell of bucket) {
        if (f[cell] !== d) continue;
        const col = cell % this.cols, row = Math.floor(cell / this.cols);
        for (const [dx, dy, cost] of STEPS) {
          const c = col + dx, r = row + dy;
          if (c < 0 || r < 0 || c >= this.cols || r >= this.rows || !this.passable(col, row, dx, dy)) continue;
          const n = r * this.cols + c, nd = d + cost;
          if (nd < f[n]) {
            f[n] = nd;
            (buckets[nd] ??= []).push(n);
          }
        }
      }
    }
    return f;
  }
}

/** The distance from point `p` to the segment `a`–`b`. */
export function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
}
