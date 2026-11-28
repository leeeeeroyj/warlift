// Dresses a map: places the scenery from its seed, bakes the ground, flat details and shadows into one texture, and
// stands the tall scenery up as sprites sorted by their ground point. Title and battle share one bake per map.
import Phaser from 'phaser';
import type { MapDef, Point, Terrain } from './maps';
import { bakeTerrain, fbm, Ground, rng, type BakedGround } from './terrain';

/** Scenery sprite strips (tools/sprite_slots.json, "strip": true): 16 px frames, one per variant. */
export const STRIPS = {
  pines: 9, oaks: 6, shrubs: 7, tufts: 6, stones: 10, stumps: 5, drums: 6, boxes: 6, sandbags: 5, barriers: 5, gear: 7, debris: 8,
} as const;
export type StripKey = keyof typeof STRIPS;
type Key = StripKey | 'hq' | 'enemyHq' | 'outpost';

/** Frames within strips that are named in code. */
const F = {
  wire: [0, 1], hedgehog: [2, 3], fence: 4,
  dish: [0, 1], spotlight: 2, tents: [3, 5, 6],
  drums: [0, 1, 2, 3, 4], jerrycan: 5,
  walls: [0, 1, 2, 3], bagpile: 4,
};

export interface Placed {
  key: Key;
  frame: number;
  x: number;
  y: number;
}

export type PropKind = 'tree' | 'shrub' | 'stone' | 'drum' | 'box' | 'bags' | 'metal' | 'building' | 'tent';

/** A standing piece of scenery. Drums burst when shot; everything else stops shots. */
export interface Prop extends Placed {
  kind: PropKind;
  /** Hit radius on the ground, px, and how tall it stands, px. */
  r: number;
  tall: number;
  hp: number;
  image?: Phaser.GameObjects.Image;
}

export interface Dressing {
  props: Prop[];
  /** Flat details baked into the ground. */
  flats: Placed[];
}

/**
 * What grows on each terrain. Inside woods: the chance of an oak, a bush or a stump instead of a pine. Out in the
 * open: how many lone trees, bushes, stones and tufts, × the grassland's.
 */
const FLORA: Record<Terrain, { oak: number; bush: number; stump: number; trees: number; shrubs: number; stones: number; tufts: number }> = {
  grass: { oak: 0.22, bush: 0, stump: 0, trees: 1, shrubs: 1, stones: 1, tufts: 1 },
  desert: { oak: 0.4, bush: 0.6, stump: 0, trees: 0.05, shrubs: 0.45, stones: 2.2, tufts: 0.3 },
  snow: { oak: 0, bush: 0, stump: 0.05, trees: 0.8, shrubs: 0.3, stones: 1, tufts: 0.15 },
  scorched: { oak: 0, bush: 0.1, stump: 0.5, trees: 0.15, shrubs: 0.3, stones: 1.4, tufts: 0.3 },
};

const PROP_SIZE: Record<PropKind, { r: number; tall: number; hp: number }> = {
  tree: { r: 4, tall: 15, hp: Infinity },
  shrub: { r: 3, tall: 8, hp: Infinity },
  stone: { r: 4, tall: 8, hp: Infinity },
  drum: { r: 3, tall: 9, hp: 3 },
  box: { r: 4, tall: 9, hp: Infinity },
  bags: { r: 5, tall: 7, hp: Infinity },
  metal: { r: 4, tall: 9, hp: Infinity },
  building: { r: 7, tall: 15, hp: Infinity },
  tent: { r: 6, tall: 12, hp: Infinity },
};

/** Places every piece of scenery for a map, from its seed. Pure apart from reading the baked ground's kinds. */
export function dress(map: MapDef, ground: BakedGround): Dressing {
  const r = rng(map.seed * 7 + 1);
  const flora = FLORA[map.terrain];
  const props: Prop[] = [];
  const flats: Placed[] = [];
  const pick = (n: number) => Math.floor(r() * n);
  const sites: { p: Point; r: number }[] = [
    ...map.hq.map((p) => ({ p, r: 64 })),
    ...map.outposts.map((p) => ({ p, r: 34 })),
  ];
  const nearSite = (x: number, y: number, pad = 0) => sites.some((s) => Math.hypot(x - s.p.x, y - s.p.y) < s.r + pad);
  /** Open field: not on a track, water, shore or pad, nor within `gap` px of one, nor near another standing prop. */
  const clear = (x: number, y: number, gap = 2, spacing = 6) => {
    if (x < 6 || y < 10 || x > map.width - 6 || y > map.height - 2) return false;
    for (let dy = -gap; dy <= gap; dy += Math.max(1, gap)) for (let dx = -gap; dx <= gap; dx += Math.max(1, gap)) if (ground.kindAt(x + dx, y + dy) !== Ground.Field) return false;
    return !props.some((p) => Math.abs(p.x - x) < spacing && Math.abs(p.y - y) < spacing * 0.7);
  };
  const stand = (key: Key, frame: number, kind: PropKind, x: number, y: number) => {
    const p: Prop = { key, frame, kind, x: Math.round(x), y: Math.round(y), ...PROP_SIZE[kind] };
    props.push(p);
    return p;
  };
  const lay = (key: Key, frame: number, x: number, y: number) => flats.push({ key, frame, x: Math.round(x), y: Math.round(y) });
  const inDisc = (cx: number, cy: number, rad: number, squash = 0.75) => {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad;
    return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * squash };
  };

  // Woods: dense trees, mostly pines, with bushes and stumps round the edge and tufts in the gaps.
  for (const c of map.cover.filter((c) => c.kind === 'woods')) {
    for (let i = 0, placed = 0; i < 400 && placed < (c.r * c.r) / 26; i++) {
      const { x, y } = inDisc(c.x, c.y, c.r);
      if (!clear(x, y, 3, 7)) continue;
      const roll = r();
      if (roll < flora.bush) stand('shrubs', pick(STRIPS.shrubs), 'shrub', x, y);
      else if (roll < flora.bush + flora.stump) stand('stumps', pick(4), 'shrub', x, y);
      else if (roll < flora.bush + flora.stump + flora.oak) stand('oaks', pick(STRIPS.oaks), 'tree', x, y);
      else stand('pines', pick(STRIPS.pines), 'tree', x, y);
      placed++;
    }
    for (let i = 0; i < c.r * 0.8; i++) {
      const a = r() * Math.PI * 2, d = c.r * (0.85 + r() * 0.45), x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d * 0.75;
      if (!clear(x, y, 2, 6)) continue;
      if (r() < 0.75) stand('shrubs', pick(STRIPS.shrubs), 'shrub', x, y);
      else stand('stumps', pick(4), 'shrub', x, y);
    }
    for (let i = 0; i < c.r; i++) {
      const { x, y } = inDisc(c.x, c.y, c.r * 1.2);
      if (ground.kindAt(x, y) === Ground.Field) lay('tufts', pick(STRIPS.tufts), x, y);
    }
  }
  // Rock fields: boulders and stones, with tufts between.
  for (const c of map.cover.filter((c) => c.kind === 'rocks')) {
    for (let i = 0, placed = 0; i < 200 && placed < (c.r * c.r) / 22; i++) {
      const { x, y } = inDisc(c.x, c.y, c.r);
      if (!clear(x, y, 2, 7)) continue;
      stand('stones', pick(STRIPS.stones), 'stone', x, y);
      placed++;
    }
    for (let i = 0; i < c.r; i++) {
      const { x, y } = inDisc(c.x, c.y, c.r * 1.4);
      if (ground.kindAt(x, y) === Ground.Field) lay('tufts', pick(STRIPS.tufts), x, y);
    }
  }
  // Ponds: reeds and bushes round the shore.
  for (const pond of map.ponds) {
    for (let i = 0; i < pond.r * 2.2; i++) {
      const a = r() * Math.PI * 2, d = pond.r * (1.45 + r() * 0.5), x = pond.x + Math.cos(a) * d * 1.35, y = pond.y + Math.sin(a) * d;
      if (ground.kindAt(x, y) !== Ground.Field) continue;
      if (r() < 0.7) lay('tufts', pick(STRIPS.tufts), x, y);
      else if (clear(x, y, 1, 6)) stand('shrubs', pick(STRIPS.shrubs), 'shrub', x, y);
    }
  }

  // HQ compounds. Each faces the enemy (dir 1 for yours, -1 for theirs); the layout is the same for both.
  map.hq.forEach((hq, side) => {
    const dir = side === 0 ? 1 : -1, at = (dx: number, dy: number) => ({ x: hq.x + dx * dir, y: hq.y + dy });
    const put = (key: Key, frame: number, kind: PropKind, dx: number, dy: number) => {
      const p = at(dx, dy);
      return stand(key, frame, kind, p.x, p.y);
    };
    put(side === 0 ? 'hq' : 'enemyHq', 0, 'building', -18, -10);
    put('gear', F.tents[0], 'tent', -32, 16);
    put('gear', F.tents[1], 'tent', -14, 22);
    put('gear', F.tents[2], 'tent', -34, -4);
    // Stores along the back and top of the pad; the front, where the gunship starts, and the helipad stay clear.
    put('gear', F.dish[0], 'metal', -2, -24);
    put('gear', F.spotlight, 'metal', 28, -30);
    put('boxes', 4, 'box', -32, -22);
    put('boxes', 5, 'box', -22, -26);
    put('boxes', 0, 'box', -2, 26);
    for (const [dx, dy] of [[12, -26], [17, -22], [10, -20]]) put('drums', F.drums[pick(4)], 'drum', dx, dy);
    put('drums', F.jerrycan, 'box', 21, -27);
    // A sandbag wall on the side facing the enemy, open at the corners where the tracks leave.
    for (let dy = -12; dy <= 12; dy += 8) put('sandbags', F.walls[pick(4)], 'bags', 64, dy + 4);
    for (const [dx, dy] of [[78, -36], [82, 46], [90, 8], [86, -14]]) {
      const p = at(dx, dy);
      if (clear(p.x, p.y, 2, 6)) stand('barriers', F.wire[pick(2)], 'metal', p.x, p.y);
    }
    for (const [dx, dy] of [[106, -50], [110, 58], [116, -4], [110, 22]]) {
      const p = at(dx, dy);
      if (clear(p.x, p.y, 2, 6)) stand('barriers', F.hedgehog[pick(2)], 'metal', p.x, p.y);
    }
    // A fence along the back.
    for (let dy = -28; dy <= 28; dy += 8) {
      const p = at(-46, dy);
      if (clear(p.x, p.y, 0, 4)) stand('barriers', F.fence, 'metal', p.x, p.y);
    }
  });

  // Outposts: a watchtower, a ring of sandbags broken where tracks cross it, and a couple of supplies.
  for (const o of map.outposts) {
    stand('outpost', 0, 'building', o.x, o.y - 2);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + 0.3, x = o.x + Math.cos(a) * 30, y = o.y + Math.sin(a) * 19 + 4;
      if (ground.kindAt(x, y) === Ground.Track || ground.kindAt(x, y - 4) === Ground.Track) continue;
      stand('sandbags', F.walls[pick(4)], 'bags', x, y);
    }
    stand('drums', F.drums[pick(5)], 'drum', o.x + 12, o.y + 2);
    stand('boxes', pick(4), 'box', o.x - 12, o.y + 3);
  }

  // No-man's land: tank traps and wire in loose lines, and debris round the craters.
  for (let i = 0, placed = 0; i < 400 && placed < 18; i++) {
    const x = 560 + r() * (map.width - 1120), y = 30 + r() * (map.height - 60);
    if (nearSite(x, y, 10) || !clear(x, y, 4, 10)) continue;
    stand('barriers', r() < 0.6 ? F.hedgehog[pick(2)] : F.wire[pick(2)], 'metal', x, y);
    placed++;
  }
  for (const w of map.wrecks) {
    stand('debris', 1, 'metal', w.x, w.y);
    for (let k = 0; k < 6; k++) {
      const { x, y } = inDisc(w.x, w.y, 14);
      if (ground.kindAt(x, y) === Ground.Field) lay('debris', pick(STRIPS.debris), x, y);
    }
  }
  // Fuel dumps out in the open: a few drums together, worth shooting.
  for (let i = 0, placed = 0; i < 300 && placed < 6; i++) {
    const x = 300 + r() * (map.width - 600), y = 40 + r() * (map.height - 80);
    if (nearSite(x, y, 20) || !clear(x, y, 6, 14)) continue;
    for (const [dx, dy] of [[0, 0], [5, 1], [2, 4]]) stand('drums', F.drums[pick(5)], 'drum', x + dx, y + dy);
    placed++;
  }

  // Scatter across open ground, thickest where a noise field says so: single trees, bushes, stumps, stones, tufts.
  const field = (x: number, y: number) => fbm(x, y, 120, map.seed + 31);
  for (let i = 0; i < 9000; i++) {
    const x = r() * map.width, y = r() * map.height, f = field(x, y), roll = r();
    if (nearSite(x, y)) continue;
    // Cumulative bands: a roll that lands in one band but has no room falls through to the next.
    const tree = (0.004 + f * 0.012) * flora.trees, shrub = tree + (0.008 + f * 0.018) * flora.shrubs;
    const stone = shrub + (0.004 + f * 0.004) * flora.stones, tuft = stone + (0.014 + f * 0.006) * flora.tufts;
    if (roll < tree && clear(x, y, 3, 8)) stand(r() < 0.6 || !flora.oak ? 'pines' : 'oaks', pick(6), 'tree', x, y);
    else if (roll < shrub && clear(x, y, 2, 6)) {
      // The frame count follows the strip (stumps has fewer frames than bushes). The second roll is spent anyway, so
      // The Valley's scenery stays where it was.
      const bush = r() < 0.85 - flora.stump;
      r();
      stand(bush ? 'shrubs' : 'stumps', pick(bush ? STRIPS.shrubs : 4), 'shrub', x, y);
    }
    else if (roll < stone && clear(x, y, 2, 6)) stand('stones', pick(STRIPS.stones), 'stone', x, y);
    else if (roll < tuft && ground.kindAt(x, y) === Ground.Field) lay('tufts', pick(STRIPS.tufts), x, y);
  }

  props.sort((a, b) => a.y - b.y || a.x - b.x);
  return { props, flats };
}

/** Draws a sprite frame into a 2D context with its bottom centre at (x, y). */
function blit(g: CanvasRenderingContext2D, scene: Phaser.Scene, key: string, frame: number, x: number, y: number) {
  const src = scene.textures.get(key).getSourceImage() as CanvasImageSource;
  g.drawImage(src, frame * 16, 0, 16, 16, Math.round(x) - 8, Math.round(y) - 15, 16, 16);
}

/** A soft shadow cast toward the lower right, as by a sun at the upper left. */
function castShadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, tall: number) {
  const ox = Math.round(tall * 0.25), ry = Math.max(2, Math.round(rx * 0.4));
  for (let dy = -ry; dy <= ry; dy++) {
    const half = Math.round(rx * Math.sqrt(1 - (dy / ry) ** 2));
    g.fillStyle = Math.abs(dy) === ry ? 'rgba(12,18,8,0.16)' : 'rgba(12,18,8,0.3)';
    g.fillRect(x + ox - half, y + dy, half * 2 + 1, 1);
  }
}

export interface World {
  map: MapDef;
  ground: BakedGround;
  dressing: Dressing;
  /** The texture key of the dressed ground. */
  key: string;
}

const built = new Map<string, World>();

/** Bakes a map once per page load: ground, flats and shadows in one texture. Needs the sprites loaded. */
export function worldFor(scene: Phaser.Scene, map: MapDef, only = false): World {
  const cached = built.get(map.name);
  if (cached) return cached;
  // `only` (attract mode, which runs for hours): let go of every other map's baked ground, so memory stays flat.
  if (only) {
    for (const [name, w] of built) {
      built.delete(name);
      if (scene.textures.exists(w.key)) scene.textures.remove(w.key);
    }
  }
  const ground = bakeTerrain(map);
  const dressing = dress(map, ground);
  const g = ground.canvas.getContext('2d')!;
  for (const f of dressing.flats) blit(g, scene, f.key, f.frame, f.x, f.y);
  for (const p of dressing.props) castShadow(g, p.x, p.y, p.kind === 'tree' ? 6 : p.kind === 'building' || p.kind === 'tent' ? 8 : 4, p.tall);
  const key = `ground-${map.name}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, ground.canvas);
  const world = { map, ground, dressing, key };
  built.set(map.name, world);
  return world;
}

/**
 * Stands the scenery up in a scene: the ground image, then every prop as a sprite whose depth is its ground y, so
 * things further down the screen draw in front. Props get fresh images and full health in each scene.
 */
export function placeWorld(scene: Phaser.Scene, world: World) {
  scene.add.image(0, 0, world.key).setOrigin(0, 0).setDepth(-10000);
  const props = world.dressing.props.map((p) => ({ ...p, hp: PROP_SIZE[p.kind].hp }));
  for (const p of props) {
    p.image = scene.add.image(p.x, p.y + 1, p.key, p.key in STRIPS ? p.frame : undefined).setOrigin(0.5, 1).setDepth(p.y);
  }
  return props;
}
