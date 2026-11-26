// The operations' maps. Each is authored, not generated: HQs at the left and right ends, seven outposts, woods,
// rock fields and ponds. Coordinates are game px, with y the ground point (where a unit stands or a shadow falls).
// The right half is the left half turned half a turn about the centre, so neither side has better ground.

export type Terrain = 'grass' | 'desert' | 'snow' | 'scorched';

export interface Point {
  x: number;
  y: number;
}

/** Woods or a rock field: ground units go round it, ground fire stops on it. */
export interface Cover extends Point {
  kind: 'woods' | 'rocks';
  /** Radius, px. */
  r: number;
}

export interface Pond extends Point {
  /** Radius, px (wider than tall). */
  r: number;
}

export interface MapDef {
  name: string;
  terrain: Terrain;
  /** Seed for the baked ground and the scattered scenery. */
  seed: number;
  width: number;
  height: number;
  /** Yours on the left, the enemy's on the right. */
  hq: [Point, Point];
  outposts: Point[];
  /** Which outposts (and HQs: index -1 yours, 7 theirs) the dirt tracks join. */
  tracks: [number, number][];
  cover: Cover[];
  ponds: Pond[];
  /** Burnt-out wrecks that smoke: scenery in no-man's land. */
  wrecks: Point[];
}

const W = 1600, H = 640;

/** Turns a point half a turn about the map's centre. */
const turn = <T extends Point>(p: T): T => ({ ...p, x: W - p.x, y: H - p.y });
const both = <T extends Point>(half: T[]) => [...half, ...half.map(turn)];

export const VALLEY: MapDef = {
  name: 'THE VALLEY',
  terrain: 'grass',
  seed: 5,
  width: W,
  height: H,
  hq: [{ x: 104, y: 320 }, { x: W - 104, y: 320 }],
  outposts: [
    { x: 380, y: 150 }, { x: 380, y: 490 },
    { x: 800, y: 104 }, { x: 800, y: 320 }, { x: 800, y: 536 },
    { x: 1220, y: 150 }, { x: 1220, y: 490 },
  ],
  tracks: [[-1, 0], [-1, 1], [0, 3], [1, 3], [2, 3], [3, 4], [2, 5], [4, 6], [3, 5], [3, 6], [5, 7], [6, 7]],
  cover: both<Cover>([
    { kind: 'woods', x: 620, y: 186, r: 30 },
    { kind: 'woods', x: 250, y: 586, r: 34 },
    { kind: 'woods', x: 640, y: 34, r: 26 },
    { kind: 'woods', x: 160, y: 70, r: 30 },
    { kind: 'woods', x: 560, y: 600, r: 22 },
    { kind: 'rocks', x: 566, y: 470, r: 16 },
    { kind: 'rocks', x: 700, y: 410, r: 12 },
    { kind: 'rocks', x: 270, y: 300, r: 12 },
  ]),
  ponds: both([{ x: 520, y: 362, r: 14 }, { x: 236, y: 452, r: 10 }]),
  wrecks: both([{ x: 690, y: 200 }]),
};

export const MAPS = [VALLEY];
