// Bakes a map's ground once, at 1 px per game px. Layered noise picks the ground's tone and an ordered dither
// blends the bands, so it reads as pixel art but never as tiles. On top: grass blades, meadow flowers, dirt tracks
// with tyre ruts and puddles, ponds with muddy shores, scorched shell craters, and the concrete pads under the bases.
// The light comes from the top left. Every colour step is a step in brightness too, so nothing depends on hue.
import type { MapDef, Terrain } from './maps';

/** mulberry32: a small seeded random number generator, 0..1. */
export function rng(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A repeatable 0..1 value for an integer lattice point. */
function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise, 0..1. */
function noise(x: number, y: number, seed: number) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, seed), b = hash(x0 + 1, y0, seed), c = hash(x0, y0 + 1, seed), d = hash(x0 + 1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Four octaves of value noise at `scale` px per lattice cell, 0..1. */
export function fbm(x: number, y: number, scale: number, seed: number) {
  let v = 0, amp = 0.5, f = 1 / scale, total = 0;
  for (let o = 0; o < 4; o++) {
    v += noise(x * f, y * f, seed + o * 17) * amp;
    total += amp;
    amp *= 0.5;
    f *= 2;
  }
  return v / total;
}

// 4×4 Bayer matrix, 0..1: the ordered dither between neighbouring tones.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

interface Palette {
  /** Ground tones, dark to light. */
  ground: string[];
  /** Dry or bare patches, dark to light. */
  dry: string[];
  /** Blade shadow and blade tip. */
  blade: [string, string];
  flowers: string[];
  /** Track: rut, body, light, verge. */
  track: [string, string, string, string];
  /** Water: deep, mid, shallow, glint; and the muddy shore. */
  water: [string, string, string, string];
  shore: string;
  /** Crater: pit, inner wall, lit rim, scorch. */
  crater: [string, string, string, string];
}

const PALETTES: Record<Terrain, Palette> = {
  grass: {
    ground: ['#4c5c2e', '#5b6c34', '#6a7c3b', '#7a8b43', '#8b9a4c'],
    dry: ['#7e7a48', '#928c55', '#a59c62'],
    blade: ['#435327', '#a2ae5c'],
    flowers: ['#f1efe0', '#f0d264', '#c8b6e6'],
    track: ['#6c5a3d', '#8f7a55', '#a8916a', '#7d7a48'],
    water: ['#23434d', '#2f5a63', '#46777a', '#c9e0da'],
    shore: '#5e5137',
    crater: ['#2b2a1f', '#4a4430', '#a1916a', '#3d3d28'],
  },
  desert: {
    ground: ['#a58753', '#b2945e', '#bfa169', '#cbad75', '#d6ba83'],
    dry: ['#9c7f4d', '#b39563', '#c9ad7a'],
    blade: ['#8b7a45', '#d8c48a'],
    flowers: ['#e9dcb8'],
    track: ['#8a6f48', '#a0845a', '#b49a6d', '#b0935f'],
    water: ['#2c4b52', '#3a6268', '#56807f', '#d4e4dc'],
    shore: '#7a6240',
    crater: ['#4a3a26', '#7a603c', '#dcc490', '#6d5636'],
  },
  snow: {
    ground: ['#b9c2cc', '#c8d0d8', '#d4dbe2', '#dfe4ea', '#eaeef2'],
    dry: ['#a9b1b9', '#b9c0c8', '#c9cfd6'],
    blade: ['#9aa39c', '#f4f6f8'],
    flowers: ['#ffffff'],
    track: ['#8e969e', '#a3abb3', '#b6bdc4', '#c3cad1'],
    water: ['#3b5866', '#4d6f7c', '#7899a3', '#f2f6f8'],
    shore: '#8b939c',
    crater: ['#5e646a', '#848b92', '#f2f5f7', '#9aa1a8'],
  },
  scorched: {
    ground: ['#3d372f', '#48413a', '#544c43', '#61584d', '#6e6457'],
    dry: ['#4a423a', '#5a5046', '#6a5f53'],
    blade: ['#2e2a24', '#7b705f'],
    flowers: ['#d08a4a'],
    track: ['#4f4538', '#62574a', '#75695a', '#5a5046'],
    water: ['#1f2b2c', '#2b3a3b', '#3e5050', '#a9b8b4'],
    shore: '#3a332b',
    crater: ['#1a1714', '#2e2924', '#7b705f', '#26221d'],
  },
};

/** What lies under each ground pixel, for placing scenery and colouring dust. */
export const enum Ground {
  Field = 0,
  Track = 1,
  Water = 2,
  Shore = 3,
  Pad = 4,
}

export interface BakedGround {
  canvas: HTMLCanvasElement;
  /** One `Ground` value per pixel, row by row. */
  kind: Uint8Array;
  /** The colour drawn at a pixel, as 0xRRGGBB. */
  colourAt(x: number, y: number): number;
  kindAt(x: number, y: number): Ground;
}

/** Paints the map's ground into a new canvas, `width` × `height`. */
export function bakeTerrain(map: MapDef): BakedGround {
  const { width: w, height: h, seed } = map;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  const img = g.createImageData(w, h);
  const px = img.data;
  const kind = new Uint8Array(w * h);
  const cache = new Map<string, [number, number, number]>();
  const rgb = (c: string) => {
    let v = cache.get(c);
    if (!v) cache.set(c, (v = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]));
    return v;
  };
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  const put = (x: number, y: number, c: string) => {
    x |= 0;
    y |= 0;
    if (!inside(x, y)) return;
    const [r, gg, b] = rgb(c), o = (y * w + x) * 4;
    px[o] = r;
    px[o + 1] = gg;
    px[o + 2] = b;
    px[o + 3] = 255;
  };
  /** Darkens a pixel toward black by `k` (0..1): shadows and scorch. */
  const shade = (x: number, y: number, k: number) => {
    x |= 0;
    y |= 0;
    if (!inside(x, y)) return;
    const o = (y * w + x) * 4;
    px[o] *= 1 - k;
    px[o + 1] *= 1 - k;
    px[o + 2] *= 1 - k;
  };
  const p = PALETTES[map.terrain];
  const r = rng(seed);

  // 1. Field: a tone from broad noise, nudged by finer noise, dithered between five bands; drier ground in patches.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const broad = fbm(x, y, 110, seed), fine = fbm(x, y, 14, seed + 5), dry = fbm(x, y, 170, seed + 9);
      const t = Math.min(0.999, Math.max(0, broad * 0.75 + fine * 0.45 - 0.12));
      if (dry > 0.62) {
        const band = Math.min(p.dry.length - 1, Math.floor((t * 0.6 + (dry - 0.62) * 2) * p.dry.length + dither(x, y) - 0.5));
        put(x, y, p.dry[Math.max(0, band)]);
      } else {
        const band = Math.floor(t * p.ground.length + dither(x, y) - 0.5);
        put(x, y, p.ground[Math.max(0, Math.min(p.ground.length - 1, band))]);
      }
    }
  }
  // Blades: a lit tip over a dark root, thickest where the grass is lush.
  for (let i = 0; i < w * h * 0.05; i++) {
    const x = Math.floor(r() * w), y = Math.floor(r() * h);
    if (fbm(x, y, 170, seed + 9) > 0.62 && r() < 0.6) continue;
    put(x, y + 1, p.blade[0]);
    put(x, y, p.blade[1]);
    if (r() < 0.4) put(x + (r() < 0.5 ? -1 : 1), y, p.blade[1]);
  }
  // Meadow flowers, in loose clusters where a noise field says so.
  for (let i = 0; i < 520; i++) {
    const cx = r() * w, cy = r() * h;
    if (fbm(cx, cy, 80, seed + 13) < 0.55) continue;
    const c = p.flowers[Math.floor(r() * p.flowers.length)];
    for (let k = 0; k < 4 + r() * 6; k++) put(cx + (r() - 0.5) * 10, cy + (r() - 0.5) * 7, c);
  }

  // 2. Ponds: a wobbly blob, deeper toward the middle, with a muddy rim and glints.
  for (const pond of map.ponds) {
    const R = pond.r + 4;
    for (let y = -R - 3; y <= R + 3; y++) {
      for (let x = -R - 6; x <= R + 6; x++) {
        const a = Math.atan2(y, x), wob = 1 + 0.22 * Math.sin(a * 3 + pond.x) + 0.12 * Math.sin(a * 5 + pond.y);
        const d = Math.hypot(x / 1.35, y) / (pond.r * wob);
        const X = pond.x + x, Y = pond.y + y;
        if (!inside(X, Y)) continue;
        if (d < 1) {
          const depth = 1 - d, band = depth > 0.55 ? 0 : depth > 0.25 ? 1 : 2;
          put(X, Y, p.water[depth > 0.25 && depth < 0.55 && dither(X, Y) > 0.6 ? 0 : band]);
          kind[Y * w + X] = Ground.Water;
        } else if (d < 1.18) {
          put(X, Y, d < 1.08 || dither(X, Y) > 0.5 ? p.shore : p.track[0]);
          kind[Y * w + X] = Ground.Shore;
        }
      }
    }
    // Glints: short bright dashes on the water.
    for (let k = 0; k < pond.r / 2; k++) {
      const gx = pond.x + (r() - 0.5) * pond.r * 1.6, gy = pond.y + (r() - 0.5) * pond.r * 0.9;
      if (kind[Math.floor(gy) * w + Math.floor(gx)] !== Ground.Water) continue;
      for (let j = 0; j < 2 + r() * 3; j++) put(gx + j, gy, p.water[3]);
    }
  }

  // 3. Tracks: a wobbly band between joined sites, with two tyre ruts, a ragged verge and the odd puddle.
  const site = (i: number) => (i === -1 ? map.hq[0] : i === map.outposts.length ? map.hq[1] : map.outposts[i]);
  for (const [i, j] of map.tracks) {
    const a = site(i), b = site(j), n = Math.hypot(b.x - a.x, b.y - a.y);
    const nx = -(b.y - a.y) / n, ny = (b.x - a.x) / n;
    for (let k = 0; k <= n; k++) {
      const t = k / n, wob = Math.sin(t * 9 + i) * 6 * Math.sin(t * Math.PI);
      const cx = a.x + (b.x - a.x) * t + nx * wob, cy = a.y + (b.y - a.y) * t + ny * wob;
      for (let o = -7; o <= 7; o += 0.5) {
        const X = Math.round(cx + nx * o), Y = Math.round(cy + ny * o);
        if (!inside(X, Y)) continue;
        const at = Y * w + X, e = Math.abs(o);
        if (kind[at] === Ground.Water) continue;
        if (e > 5) {
          if (dither(X, Y) > (e - 5) / 2.2) put(X, Y, p.track[3]);
          continue;
        }
        const rut = Math.abs(e - 2.5) < 0.75;
        put(X, Y, rut ? p.track[0] : e < 1 && dither(X, Y) > 0.7 ? p.track[2] : o < -3.5 ? p.track[2] : p.track[1]);
        kind[at] = Ground.Track;
      }
    }
    // Puddles in the ruts, now and then.
    for (let q = 0; q < n / 140; q++) {
      const t = 0.15 + r() * 0.7, side = r() < 0.5 ? -2.5 : 2.5;
      const cx = a.x + (b.x - a.x) * t + nx * side, cy = a.y + (b.y - a.y) * t + ny * side;
      for (let y = -1; y <= 1; y++) for (let x = -3; x <= 3; x++) if (Math.abs(x) + Math.abs(y) * 2 < 4) put(cx + x, cy + y, y < 0 ? p.water[2] : p.water[1]);
      put(cx - 1, cy - 1, p.water[3]);
    }
  }

  // 4. Craters: thickest in no-man's land. A scorched halo, a dark pit, a lit rim on the far (lower right) wall.
  for (let i = 0; i < 90; i++) {
    const mid = r() < 0.75;
    const cx = mid ? w * 0.3 + r() * w * 0.4 : 40 + r() * (w - 80), cy = 24 + r() * (h - 48);
    if (kind[Math.floor(cy) * w + Math.floor(cx)] === Ground.Water) continue;
    const rad = 3 + Math.floor(r() * (mid ? 7 : 4));
    for (let y = -rad * 2; y <= rad * 2; y++) {
      for (let x = -rad * 2; x <= rad * 2; x++) {
        const d = Math.hypot(x, y * 1.4) / rad, X = cx + x, Y = cy + y;
        if (d > 2) continue;
        if (d < 0.75) put(X, Y, d < 0.45 ? p.crater[0] : p.crater[1]);
        else if (d < 1.05) put(X, Y, x + y > 0 ? p.crater[2] : p.crater[1]);
        else if (dither(X, Y) < (2 - d) * 0.55) put(X, Y, p.crater[3]);
      }
    }
    // Thrown soil.
    for (let k = 0; k < rad * 3; k++) {
      const a = r() * Math.PI * 2, d = rad * (1.3 + r() * 1.2);
      put(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.7, p.crater[r() < 0.5 ? 1 : 2]);
    }
  }

  // 5. Pads under the bases: concrete slabs with seams, stains and a painted helipad; packed earth under outposts.
  const slab = (cx: number, cy: number, hw: number, hh: number) => {
    for (let y = -hh; y <= hh; y++) {
      for (let x = -hw; x <= hw; x++) {
        const X = cx + x, Y = cy + y, edge = Math.abs(x) === hw || Math.abs(y) === hh;
        if (!inside(X, Y)) continue;
        const seam = x % 12 === 0 || y % 10 === 0;
        const n = fbm(X, Y, 6, seed + 21);
        put(X, Y, edge ? '#5b5d55' : seam ? '#86887e' : n > 0.62 ? '#8f9186' : n < 0.3 ? '#a4a69a' : '#9a9c90');
        kind[Y * w + X] = Ground.Pad;
      }
    }
    // Oil stains and cracks.
    for (let k = 0; k < 6; k++) {
      const sx = cx + (r() - 0.5) * hw * 1.6, sy = cy + (r() - 0.5) * hh * 1.6;
      for (let y = -2; y <= 2; y++) for (let x = -3; x <= 3; x++) if (Math.hypot(x, y * 1.5) < 3 && r() < 0.8) shade(sx + x, sy + y, 0.18);
    }
    for (let k = 0; k < 4; k++) {
      let x = cx + (r() - 0.5) * hw * 1.6, y = cy + (r() - 0.5) * hh * 1.6;
      for (let s = 0; s < 8; s++) {
        put(x, y, '#76786e');
        x += r() < 0.5 ? 1 : -1;
        y += r() < 0.6 ? 1 : 0;
      }
    }
  };
  const helipad = (cx: number, cy: number) => {
    for (let y = -9; y <= 9; y++) {
      for (let x = -12; x <= 12; x++) {
        const d = Math.hypot(x / 1.3, y);
        if (d > 8.2 && d < 9.4) put(cx + x, cy + y, '#e7e9dd');
      }
    }
    for (let y = -4; y <= 4; y++) {
      put(cx - 3, cy + y, '#e7e9dd');
      put(cx + 3, cy + y, '#e7e9dd');
    }
    for (let x = -3; x <= 3; x++) put(cx + x, cy, '#e7e9dd');
  };
  for (const [i, hq] of map.hq.entries()) {
    const dir = i === 0 ? 1 : -1;
    slab(hq.x, hq.y, 40, 30);
    helipad(hq.x + dir * 20, hq.y + 10);
  }
  for (const o of map.outposts) {
    for (let y = -14; y <= 14; y++) {
      for (let x = -20; x <= 20; x++) {
        const d = Math.hypot(x / 1.4, y) / 14, X = o.x + x, Y = o.y + y;
        if (d > 1 || !inside(X, Y)) continue;
        put(X, Y, d > 0.92 ? p.track[0] : dither(X, Y) > 0.75 ? p.track[2] : p.track[1]);
        kind[Y * w + X] = Ground.Pad;
      }
    }
  }

  g.putImageData(img, 0, 0);
  const kindAt = (x: number, y: number) => (inside(x | 0, y | 0) ? (kind[(y | 0) * w + (x | 0)] as Ground) : Ground.Field);
  const colourAt = (x: number, y: number) => {
    x = Math.max(0, Math.min(w - 1, x | 0));
    y = Math.max(0, Math.min(h - 1, y | 0));
    const o = (y * w + x) * 4;
    return (px[o] << 16) | (px[o + 1] << 8) | px[o + 2];
  };
  return { canvas, kind, colourAt, kindAt };
}
