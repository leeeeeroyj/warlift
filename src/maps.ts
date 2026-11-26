// The operations' maps. Each is authored, not generated: HQs at the left and right ends, seven outposts, and cover.
// Coordinates are game px, with y the ground point (where a unit stands or a shadow falls).

export type Terrain = 'grass' | 'desert' | 'snow' | 'scorched';

export interface Point {
  x: number;
  y: number;
}

export interface Cover extends Point {
  kind: 'trees' | 'rocks';
  /** Collision radius, px. */
  r: number;
}

export interface MapDef {
  name: string;
  terrain: Terrain;
  /** Seed for the baked ground. */
  seed: number;
  width: number;
  height: number;
  /** Yours on the left, the enemy's on the right. */
  hq: [Point, Point];
  outposts: Point[];
  /** Which outposts (and HQs: index -1 yours, 7 theirs) the dirt tracks join. */
  tracks: [number, number][];
  cover: Cover[];
}

const W = 1600, H = 640;

/** Turns a point half a turn about the map's centre, so both sides get the same ground. */
const turn = (p: Point): Point => ({ x: W - p.x, y: H - p.y });

const VALLEY_COVER: Cover[] = [
  { kind: 'trees', x: 610, y: 226, r: 11 },
  { kind: 'trees', x: 632, y: 248, r: 11 },
  { kind: 'rocks', x: 560, y: 470, r: 11 },
  { kind: 'rocks', x: 690, y: 600, r: 11 },
  { kind: 'trees', x: 240, y: 560, r: 11 },
  { kind: 'trees', x: 700, y: 34, r: 11 },
];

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
  cover: [...VALLEY_COVER, ...VALLEY_COVER.map((c) => ({ ...c, ...turn(c) }))],
};

export const MAPS = [VALLEY];
