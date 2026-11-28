export const WIDTH = 416;
export const HEIGHT = 228;
/** Top bar height: the battlefield view starts below it. */
export const TOP = 16;
/** Height of the battlefield view. */
export const VIEW_H = HEIGHT - TOP;

/**
 * The canvas renders at this multiple of the design size. The battle scene zooms its camera by it, and the HUD scene
 * zooms by half as much, so native 16 px sprites show at half size there without being shrunk.
 */
export const RENDER_SCALE = 4;
export const HUD_SCALE = RENDER_SCALE / 2;

/** Black Ops One for the name, Pixelify Sans for every word and number the game shows. Both are self-hosted in assets/fonts. */
export const FONT_TITLE = '"Black Ops One", Impact, sans-serif';
export const FONT = '"Pixelify Sans", monospace';

export const COLORS = {
  night: 0x161d1a,
  panel: 0x212b26,
  line: 0x38473f,
  ink: 0xeef0e6,
  dim: 0xa9b3a6,
  brass: 0xe8c35a,
  signal: 0xff7a3d,
  soot: 0x24231f,
  black: 0x0b0d0b,
  map: 0x6f7a6c,
};

export const TEXT = {
  ink: '#eef0e6',
  dim: '#a9b3a6',
  brass: '#e8c35a',
  signal: '#ff7a3d',
};

/** Sprite slots exported by tools/sprites.py to assets/sprites/<slot>.png. */
export const SPRITES = ['gunship', 'rival', 'infantry', 'recon', 'tank', 'aa', 'hq', 'enemyHq', 'outpost', 'crate'] as const;
export type SpriteKey = (typeof SPRITES)[number];

/** Which way each vehicle sprite faces as drawn (1 right, -1 left). It's mirrored to face the way it moves. */
export const FACING: Partial<Record<SpriteKey, 1 | -1>> = { gunship: -1, rival: -1, infantry: -1, recon: -1, tank: -1 };

/** Your gunship. Speed in game px per second; `accel` is how quickly it reaches the stick's speed (per second). */
export const GUNSHIP = {
  speed: 112,
  accel: 7,
  /** How far it may fly from the map's edges: left and right, top, bottom. */
  edge: { x: 8, top: 14, bottom: 4 },
  /** The sprite is drawn this far above the gunship's ground point, where its shadow sits. */
  altitude: 14,
  /** It turns to face the way it's flying once it's moving faster than this sideways, px/s. */
  turn: 6,
};

/**
 * The camera aims ahead of the gunship by its velocity × `lead` (seconds), eases toward that point at `ease` per second,
 * and snaps to whole pixels so the ground and the sprites move together. Easing trails a moving aim by 1/`ease` s, so
 * at a steady speed the view leads by velocity × (lead − 1/ease): 28 px sideways at full speed.
 */
export const CAMERA = { leadX: 0.45, leadY: 0.35, ease: 5, raise: 6 };

/**
 * The gunship's cannon. A round leaves the nose, flies `speed` px/s over the ground and comes down `range` px away
 * (or where the mouse points, if nearer), unless scenery stops it first. Two barrels fire in turn.
 */
export const CANNON = { interval: 0.16, speed: 340, range: 130, spread: 0.04, damage: 1 };

/**
 * Effects: the particle and scorch-mark caps, the wind that carries smoke and dust (px/s, to the right), and the rotor
 * wash: dust particles per second while hovering, plus more per px/s of speed.
 */
export const EFFECTS = { maxParticles: 1400, maxDecals: 60, wind: 7, wash: 22, washPerSpeed: 0.22 };

export type ShotKind = 'rifle' | 'gun' | 'shell' | 'missile';
export type Kind = 'infantry' | 'scout' | 'sam' | 'tank';
export type Order = 'push' | 'patrol' | 'hold' | 'take';

/**
 * The four units, the same for both sides. Speeds in px/s, ranges in px, `rate` seconds between shots, `crate` the
 * credits a destroyed one drops, `r` its footprint, `tall` how high a cannon round must be to pass over it, `carry`
 * the gunship's speed while carrying it. `shot` is what it fires at the ground. A unit with `warn` shows it's about
 * to fire for that many seconds first. The SAM site also fires `airShot` at a gunship within `airRange`, and the tank's
 * shells do `hq` times their damage to an HQ. Only scout cars fire on the move.
 */
export const UNITS: Record<Kind, {
  sprite: string; cost: number; hp: number; speed: number; range: number; rate: number; damage: number;
  points: number; crate: number; order: Order; r: number; tall: number; carry: number;
  shot: ShotKind; warn?: number; airRange?: number; airShot?: ShotKind; hq?: number;
}> = {
  infantry: { sprite: 'infantry', cost: 10, hp: 2, speed: 16, range: 40, rate: 1.0, damage: 1, points: 50, crate: 5, order: 'take', r: 4, tall: 9, carry: 0.85, shot: 'rifle' },
  scout: { sprite: 'recon', cost: 20, hp: 3, speed: 42, range: 38, rate: 0.55, damage: 1, points: 100, crate: 10, order: 'patrol', r: 5, tall: 9, carry: 0.75, shot: 'rifle' },
  sam: { sprite: 'aa', cost: 25, hp: 4, speed: 8, range: 24, rate: 1.5, damage: 2, points: 150, crate: 12, order: 'hold', r: 5, tall: 10, carry: 0.7, shot: 'rifle', warn: 0.5, airRange: 62, airShot: 'missile' },
  tank: { sprite: 'tank', cost: 40, hp: 8, speed: 12, range: 62, rate: 1.7, damage: 3, points: 250, crate: 20, order: 'push', r: 6, tall: 10, carry: 0.55, shot: 'shell', warn: 0.35, hq: 2 },
};

/** The buy wheel and the order wheel: up, right, down, left. */
export const BUY: Kind[] = ['infantry', 'scout', 'tank', 'sam'];
export const ORDERS: Order[] = ['push', 'patrol', 'hold', 'take'];

/**
 * Holding GRAB opens the wheel after `hold` seconds, or at once if you point past `point` (of a full stick push).
 * While it's open, time runs at `slow`. With the mouse, dragging `drag` game px is a full push.
 */
export const WHEEL = { hold: 0.18, point: 0.6, pick: 0.5, slow: 1 / 3, drag: 10 };

/**
 * The gunship's fuel lasts `secs` seconds away from your pads and refills over them at `refill` of a tank a second.
 * Empty, it flies at `empty` of its speed; below `low` the HUD warns.
 */
export const FUEL = { secs: 75, refill: 0.4, empty: 0.45, low: 0.2 };

/**
 * The rules of the ground war. Credits: each side starts with `startCredits` and earns `income.hq` a second plus
 * `income.outpost` per outpost held. Outposts: infantry within `capture.r` fill the flag over `capture.secs` (two
 * squads twice as fast, no more), unless an enemy is within `capture.guard`. Pads: your HQ's slab, or within `padR`
 * of an outpost you hold; GRAB lifts your own unit within `liftR`. Crates last `crate.life` seconds (blinking for
 * the last `crate.blink`) and are taken by a gunship within `crate.r`.
 */
export const RULES = {
  startCredits: 70,
  income: { hq: 2, outpost: 1 },
  capture: { r: 16, guard: 30, secs: 3, max: 2 },
  padR: 20,
  liftR: 12,
  crate: { life: 12, blink: 3, r: 12 },
};

/**
 * Shots: speed px/s and life s (so range = speed × life). Rifles and shells hit the ground and are stopped by cover;
 * missiles hit only the air; the HQ guns fire from the roof at either.
 */
export const SHOTS: Record<ShotKind, { speed: number; life: number; ground: boolean; air: boolean; cover: boolean }> = {
  rifle: { speed: 120, life: 0.5, ground: true, air: false, cover: true },
  shell: { speed: 95, life: 0.8, ground: true, air: false, cover: true },
  missile: { speed: 170, life: 0.5, ground: false, air: true, cover: false },
  gun: { speed: 150, life: 0.6, ground: true, air: true, cover: false },
};

/** The flow field's cell size, px, and how far past an obstacle's edge a cell counts as blocked. */
export const NAV = { cell: 8, margin: 5 };

/** Each HQ: hit points, and a roof gun that flashes `warn` seconds before each shot at anything within `range`. */
export const HQ = { hp: 100, range: 74, rate: 0.9, warn: 0.3, damage: 1 };

/** Your gunship's armour, the seconds it's down before it's back over the helipad, then the seconds it can't be hit. Over your pads it repairs a hit every `repair` seconds. */
export const ARMOUR = { max: 5, down: 3, safe: 2, repair: 1.5 };

/** Score: an outpost is worth `outpost` times 1, 2 past `deep[0]` px or 3 past `deep[1]` px; each hit on the enemy HQ `hqHit`. */
export const SCORE = { outpost: 300, deep: [700, 1000], hqHit: 10 };

/**
 * Until the Viper arrives (milestone 4), the enemy sends units on foot from its HQ, paid for from its own credits:
 * `size` rifle squads, the first after `first` seconds and then every `every`, plus the next of `extra` in turn when it
 * can afford it, with no more than `cap` of its units in the field.
 */
export const WAVES = { first: 25, every: 30, size: 2, cap: 12, extra: ['scout', 'tank', 'sam'] as Kind[] };
