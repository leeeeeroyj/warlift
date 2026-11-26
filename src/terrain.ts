// Bakes a map's ground once, at 1 px per game px: a speckled base, scrub, dirt tracks between the HQs and outposts,
// and shell craters. Kept low in contrast so units read on top of it.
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

interface Palette {
  base: [string, string];
  speck: [string, string];
  /** Track centre, loose edge, wheel ruts. */
  track: [string, string, string];
  rim: string;
  pit: string;
  extra?: (put: Put, r: () => number, w: number, h: number) => void;
}
type Put = (x: number, y: number, color: string | null) => void;

const PALETTES: Record<Terrain, Palette> = {
  grass: {
    base: ['#7d7b4d', '#787649'], speck: ['#6e6c42', '#8a8757'], track: ['#8b7451', '#7a6646', '#816b4b'], rim: '#9a8a62', pit: '#4e4630',
    extra: (put, r, w, h) => {
      for (let i = 0; i < 900; i++) {
        const x = r() * w, y = r() * h;
        put(x, y, '#5f6a3a');
        put(x + 1, y - 1, '#5f6a3a');
        put(x - 1, y - 1, '#68733f');
      }
    },
  },
  desert: {
    base: ['#c2a46c', '#bd9f67'], speck: ['#b09160', '#cdb07a'], track: ['#a98b5c', '#9c7f52', '#a38657'], rim: '#d2b882', pit: '#7a603c',
    extra: (put, _r, w, h) => {
      for (let y = 0; y < h; y += 7) for (let x = 0; x < w; x++) if (Math.sin(x * 0.05 + y * 0.31) > 0.82) put(x, y + Math.round(Math.sin(x * 0.03) * 2), '#ab8e5c');
    },
  },
  snow: {
    base: ['#d9dee4', '#d3d9e0'], speck: ['#c4ccd6', '#e4e8ed'], track: ['#a9b1b9', '#b9c0c8', '#b1b9c1'], rim: '#eef1f4', pit: '#8b939c',
    extra: (put, r, w, h) => {
      for (let i = 0; i < 500; i++) put(r() * w, r() * h, '#bcc5cf');
    },
  },
  scorched: {
    base: ['#5a5146', '#554c42'], speck: ['#4a423a', '#665c50'], track: ['#6e6252', '#5e5446', '#665a4b'], rim: '#7a6e5e', pit: '#2e2924',
  },
};

/** Paints the map's ground into a new canvas, `width` × `height`. */
export function bakeTerrain(map: MapDef): HTMLCanvasElement {
  const { width: w, height: h } = map;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  const img = g.createImageData(w, h);
  const cache = new Map<string, [number, number, number]>();
  const put: Put = (x, y, color) => {
    if (!color) return;
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    let c = cache.get(color);
    if (!c) cache.set(color, (c = [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)]));
    const o = (y * w + x) * 4;
    img.data[o] = c[0];
    img.data[o + 1] = c[1];
    img.data[o + 2] = c[2];
    img.data[o + 3] = 255;
  };

  const p = PALETTES[map.terrain];
  const r = rng(map.seed);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = r();
      put(x, y, v < 0.08 ? p.speck[0] : v < 0.16 ? p.speck[1] : p.base[((x >> 3) + (y >> 3)) & 1 ? 0 : v < 0.5 ? 0 : 1]);
    }
  }
  p.extra?.(put, r, w, h);

  // Tracks: a wobbly band between each pair of joined sites, with ruts and a ragged edge.
  const site = (i: number) => (i === -1 ? map.hq[0] : i === map.outposts.length ? map.hq[1] : map.outposts[i]);
  for (const [i, j] of map.tracks) {
    const a = site(i), b = site(j), n = Math.hypot(b.x - a.x, b.y - a.y);
    for (let k = 0; k <= n; k++) {
      const t = k / n, wob = Math.sin(t * 9 + i) * 6;
      const x = a.x + (b.x - a.x) * t + wob * 0.3, y = a.y + (b.y - a.y) * t + wob;
      for (let dy = -6; dy <= 6; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const e = Math.abs(dy);
          put(x + dx, y + dy, e > 4 ? (r() < 0.5 ? p.track[1] : null) : e === 2 || e === 3 ? p.track[2] : p.track[0]);
        }
      }
    }
  }

  // Craters: a dark pit with a lit rim on its upper half.
  for (let i = 0; i < 70; i++) {
    const cx = 60 + r() * (w - 120), cy = 30 + r() * (h - 60), rad = 4 + Math.floor(r() * 6);
    for (let y = -rad - 1; y <= rad + 1; y++) {
      for (let x = -rad - 1; x <= rad + 1; x++) {
        const d = Math.hypot(x, y * 1.4);
        if (d <= rad - 1) put(cx + x, cy + y, p.pit);
        else if (d <= rad + 1 && y < 1) put(cx + x, cy + y, p.rim);
      }
    }
  }

  g.putImageData(img, 0, 0);
  return canvas;
}
