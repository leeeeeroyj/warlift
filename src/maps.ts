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

/** Sand and mesas: rock fields everywhere, one oasis, and a straight run through the middle. */
export const DUST_BOWL: MapDef = {
  name: 'DUST BOWL',
  terrain: 'desert',
  seed: 11,
  width: W,
  height: H,
  hq: [{ x: 104, y: 320 }, { x: W - 104, y: 320 }],
  outposts: [
    { x: 300, y: 130 }, { x: 300, y: 510 }, { x: 560, y: 250 },
    { x: 800, y: 320 },
    { x: 1300, y: 510 }, { x: 1300, y: 130 }, { x: 1040, y: 390 },
  ],
  tracks: [[-1, 0], [-1, 1], [0, 2], [1, 2], [2, 3], [7, 4], [7, 5], [4, 6], [5, 6], [6, 3]],
  cover: both<Cover>([
    { kind: 'rocks', x: 450, y: 170, r: 24 },
    { kind: 'rocks', x: 440, y: 420, r: 20 },
    { kind: 'rocks', x: 650, y: 120, r: 18 },
    { kind: 'rocks', x: 680, y: 470, r: 26 },
    { kind: 'rocks', x: 240, y: 240, r: 14 },
    { kind: 'rocks', x: 560, y: 580, r: 20 },
    { kind: 'rocks', x: 160, y: 560, r: 16 },
    { kind: 'woods', x: 610, y: 370, r: 16 },
  ]),
  ponds: both([{ x: 540, y: 330, r: 10 }, { x: 150, y: 440, r: 8 }]),
  wrecks: both([{ x: 720, y: 260 }, { x: 420, y: 300 }]),
};

/** Snow and pine woods round a frozen lake, with three outposts down the middle. */
export const FROSTLINE: MapDef = {
  name: 'FROSTLINE',
  terrain: 'snow',
  seed: 23,
  width: W,
  height: H,
  hq: [{ x: 104, y: 320 }, { x: W - 104, y: 320 }],
  outposts: [
    { x: 360, y: 230 }, { x: 420, y: 520 },
    { x: 800, y: 90 }, { x: 800, y: 320 }, { x: 800, y: 550 },
    { x: 1240, y: 410 }, { x: 1180, y: 120 },
  ],
  tracks: [[-1, 0], [-1, 1], [0, 2], [0, 3], [1, 4], [1, 3], [7, 5], [7, 6], [5, 4], [5, 3], [6, 2], [6, 3]],
  cover: both<Cover>([
    { kind: 'woods', x: 560, y: 200, r: 36 },
    { kind: 'woods', x: 260, y: 120, r: 28 },
    { kind: 'woods', x: 600, y: 470, r: 30 },
    { kind: 'woods', x: 180, y: 560, r: 26 },
    { kind: 'woods', x: 680, y: 604, r: 20 },
    { kind: 'rocks', x: 480, y: 360, r: 14 },
    { kind: 'rocks', x: 300, y: 400, r: 12 },
  ]),
  ponds: both([{ x: 680, y: 330, r: 18 }, { x: 240, y: 460, r: 9 }]),
  wrecks: both([{ x: 700, y: 140 }, { x: 420, y: 380 }]),
};

/** Scorched ground and dead woods, with a gate of rock in the middle between three outposts. */
export const IRON_GATE: MapDef = {
  name: 'IRON GATE',
  terrain: 'scorched',
  seed: 37,
  width: W,
  height: H,
  hq: [{ x: 104, y: 320 }, { x: W - 104, y: 320 }],
  outposts: [
    { x: 300, y: 200 }, { x: 470, y: 480 },
    { x: 800, y: 170 }, { x: 800, y: 320 }, { x: 800, y: 470 },
    { x: 1300, y: 440 }, { x: 1130, y: 160 },
  ],
  tracks: [[-1, 0], [-1, 1], [0, 2], [0, 3], [1, 3], [1, 4], [7, 5], [7, 6], [5, 4], [5, 3], [6, 3], [6, 2]],
  cover: both<Cover>([
    { kind: 'rocks', x: 800, y: 245, r: 14 },
    { kind: 'rocks', x: 620, y: 140, r: 22 },
    { kind: 'rocks', x: 640, y: 520, r: 20 },
    { kind: 'rocks', x: 200, y: 90, r: 18 },
    { kind: 'rocks', x: 520, y: 330, r: 16 },
    { kind: 'rocks', x: 240, y: 560, r: 20 },
    { kind: 'woods', x: 420, y: 300, r: 24 },
    { kind: 'woods', x: 560, y: 600, r: 18 },
  ]),
  ponds: both([{ x: 680, y: 380, r: 9 }]),
  wrecks: both([{ x: 600, y: 250 }, { x: 700, y: 600 }, { x: 380, y: 410 }]),
};

/** The four operations, in order. */
export const MAPS = [VALLEY, DUST_BOWL, FROSTLINE, IRON_GATE];
