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
