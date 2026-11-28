// Attract mode: `?attract` in the URL runs a silent, self-playing demo for Arcadia's cabinet screens. No title, no
// sound, no input, nothing saved. `?attract&seed=<n>` picks the same operation and starting point again.
const params = new URLSearchParams(location.search);

export const ATTRACT = params.has('attract');

/** The seed for the first demo: `?seed=<n>` if given, otherwise random. */
export function attractSeed(): number {
  const n = Number(params.get('seed'));
  return params.has('seed') && Number.isFinite(n) ? Math.floor(Math.abs(n)) : Math.floor(Math.random() * 2 ** 31);
}

/** A demo ends after this long on the wall clock, if the operation hasn't ended first, s. */
export const DEMO_SECS = 40;

/**
 * How a seed sets up a demo: which operation (later ones more often, since they show more of the game) and how many
 * seconds of the battle to play unseen first, so it opens mid-fight with units on the field.
 */
export function demoFor(seed: number) {
  const operation = [2, 3, 1, 0, 3, 2][seed % 6];
  const preroll = 30 + ((seed * 37) % 20);
  return { operation, preroll };
}

/** A small seeded random generator (mulberry32), for the demo's pilots. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
