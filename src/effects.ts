// Particles and decals, drawn as whole-pixel shapes so they sit with the pixel art: dust, spray, smoke, fire, sparks,
// debris, shockwaves and scorch marks. Each particle has a height (z) above its ground point, so debris arcs and
// bounces and smoke rises. Three layers: low (dust, under the gunship), high (smoke and fire, over it) and glow
// (additive light: flashes, sparks, tracers).
import Phaser from 'phaser';
import { EFFECTS } from './config';

type Layer = 'low' | 'high' | 'glow';
type Shape = 'disc' | 'square' | 'streak' | 'ring';

interface Particle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** Gravity on z (px/s²), drag per second (0..1 kept), how much the wind pushes it (0..1). */
  grav: number; drag: number; wind: number;
  life: number; max: number;
  /** Radius (or length) at birth and at death. */
  size0: number; size1: number;
  alpha0: number; alpha1: number;
  /** One colour, or a ramp run through over the particle's life. */
  colors: number[];
  shape: Shape;
  layer: Layer;
  bounce: number;
}

const FIRE = [0xffffff, 0xfff1a8, 0xffcd4f, 0xff8f2e, 0xd94f22, 0x7a3b26, 0x3d3631];
const SMOKE = [0x5a5650, 0x4a4743, 0x3b3936];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Kicked-up soil: the ground's colour pulled toward pale sand, so it shows against grass. */
const dust = (ground: number) => mix(tone(ground, 0.2), 0xcdbb92, 0.6);

/** Blends two 0xRRGGBB colours, `t` of the way from a to b. */
function mix(a: number, b: number, t: number) {
  const ch = (s: number) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, t)) << s;
  return ch(16) | ch(8) | ch(0);
}

/** Lightens (k > 0) or darkens (k < 0) a 0xRRGGBB colour. */
export function tone(c: number, k: number) {
  const f = (v: number) => Math.round(Math.max(0, Math.min(255, k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return (f(c >> 16) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}

export class Effects {
  private parts: Particle[] = [];
  private layers: Record<Layer, Phaser.GameObjects.Graphics>;
  private decals: Phaser.GameObjects.Image[] = [];
  private fires: { x: number; y: number; t: number; rate: number; acc: number }[] = [];
  private plumes: { x: number; y: number; acc: number }[] = [];
  private shakeT = 0;
  private shakeAmp = 0;
  /** The camera's shake offset this frame, whole game px. */
  shake = { x: 0, y: 0 };

  constructor(private readonly scene: Phaser.Scene, private readonly still: boolean) {
    this.layers = {
      low: scene.add.graphics().setDepth(3000),
      high: scene.add.graphics().setDepth(9000),
      glow: scene.add.graphics().setDepth(9500).setBlendMode(Phaser.BlendModes.ADD),
    };
    if (!scene.textures.exists('scorch')) scene.textures.addCanvas('scorch', scorchCanvas());
  }

  get count() {
    return this.parts.length;
  }

  private add(p: Partial<Particle> & Pick<Particle, 'x' | 'y' | 'colors' | 'max'>) {
    if (this.parts.length >= EFFECTS.maxParticles) this.parts.shift();
    this.parts.push({
      z: 0, vx: 0, vy: 0, vz: 0, grav: 0, drag: 0, wind: 0, size0: 1, size1: 1, alpha0: 1, alpha1: 0,
      shape: 'disc', layer: 'low', bounce: 0, life: 0, ...p,
    });
  }

  /** Rotor wash: dust thrown out from under the gunship, tinted like the ground, or spray over water. */
  wash(x: number, y: number, vx: number, vy: number, ground: number, water: boolean, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(26, 52);
      const ox = Math.cos(a) * rand(4, 9), oy = Math.sin(a) * rand(2, 5);
      if (water) {
        this.add({ x: x + ox, y: y + oy, z: rand(0, 2), vx: Math.cos(a) * sp * 1.2 - vx * 0.2, vy: Math.sin(a) * sp * 0.6 - vy * 0.2, vz: rand(6, 20), grav: 60, drag: 0.6, max: rand(0.35, 0.6), size0: 1, size1: 0.5, alpha0: 0.9, colors: [0xdcebe6], shape: 'square' });
      } else {
        this.add({ x: x + ox, y: y + oy, z: rand(0, 3), vx: Math.cos(a) * sp - vx * 0.25, vy: Math.sin(a) * sp * 0.55 - vy * 0.25, vz: rand(2, 8), drag: 0.85, wind: 0.4, max: rand(0.6, 1.1), size0: rand(1.5, 2.5), size1: rand(4, 6), alpha0: 0.55, colors: [dust(ground)] });
      }
    }
    if (water && Math.random() < n * 0.15) this.ring(x, y, 0xcfe3de, 4, 18, 0.5, 'low', 0.6);
  }

  /** An expanding ring on the ground: ripples and shockwaves. */
  ring(x: number, y: number, color: number, r0: number, r1: number, secs: number, layer: Layer = 'low', alpha = 0.8) {
    this.add({ x, y, max: secs, size0: r0, size1: r1, alpha0: alpha, colors: [color], shape: 'ring', layer });
  }

  /** The flash at a gun's muzzle: a hot core and a short burst along the shot. A rifle's is a single spark. */
  muzzle(x: number, y: number, z: number, dx: number, dy: number, small = false) {
    if (small) {
      this.add({ x: x + dx * 3, y: y + dy * 3, z, max: 0.05, size0: 1, size1: 1, alpha0: 0.9, colors: [0xfff3c4], shape: 'square', layer: 'glow' });
      return;
    }
    this.add({ x, y, z, max: 0.06, size0: 3, size1: 1, alpha0: 1, colors: [0xfff3c4], layer: 'glow' });
    for (let i = 0; i < 3; i++) this.add({ x, y, z, vx: dx * rand(80, 140) + rand(-20, 20), vy: dy * rand(80, 140) + rand(-20, 20), max: 0.07, size0: 2, size1: 1, colors: [0xffc65a], shape: 'streak', layer: 'glow' });
  }

  /** A spent case, ejected from the gunship and tumbling to the ground. */
  casing(x: number, y: number, z: number, face: number) {
    this.add({ x, y, z, vx: -face * rand(10, 25), vy: rand(-6, 6), vz: rand(10, 30), grav: 160, max: 0.9, size0: 1, size1: 1, alpha0: 1, alpha1: 1, colors: [0xd9b45a], shape: 'square', bounce: 0.3 });
  }

  /** A round's impact. `surface` decides the look; `color` is what it hit. */
  impact(x: number, y: number, z: number, surface: 'ground' | 'water' | 'wood' | 'stone' | 'metal' | 'bags', color: number) {
    if (surface === 'water') {
      for (let i = 0; i < 7; i++) this.add({ x, y, vx: rand(-14, 14), vy: rand(-6, 6), vz: rand(30, 60), grav: 220, max: 0.5, size0: 1, size1: 1, alpha0: 0.95, colors: [0xe6f1ee], shape: 'square' });
      this.ring(x, y, 0xcfe3de, 1, 7, 0.45);
      return;
    }
    const sparks = surface === 'metal' || surface === 'stone' ? 5 : 1;
    for (let i = 0; i < sparks; i++) this.add({ x, y, z, vx: rand(-70, 70), vy: rand(-40, 40), vz: rand(10, 60), grav: 200, max: rand(0.1, 0.25), size0: 2, size1: 1, colors: [0xffe08a], shape: 'streak', layer: 'glow' });
    const bits = surface === 'wood' ? 6 : 4;
    for (let i = 0; i < bits; i++) this.add({ x, y, z, vx: rand(-30, 30), vy: rand(-15, 15), vz: rand(20, 55), grav: 200, max: 0.7, size0: 1, size1: 1, alpha0: 1, alpha1: 0.8, colors: [tone(color, rand(-0.3, 0.1))], shape: 'square', bounce: 0.25 });
    const puff = surface === 'bags' || surface === 'ground' ? tone(color, 0.3) : surface === 'wood' ? tone(color, 0.1) : 0x9c9a92;
    for (let i = 0; i < 3; i++) this.add({ x: x + rand(-1, 1), y, z, vx: rand(-8, 8), vy: rand(-4, 4), vz: rand(4, 12), drag: 0.8, wind: 0.5, max: rand(0.4, 0.7), size0: 1, size1: rand(2.5, 4), alpha0: 0.6, colors: [puff] });
  }

  /** A blast of `size` (1 for a drum): light, fireball, shockwave, sparks, debris, smoke, a scorch mark and fire. */
  explode(x: number, y: number, size = 1) {
    const s = size;
    if (!this.still) {
      this.add({ x, y, z: 4, max: 0.08, size0: 9 * s, size1: 13 * s, alpha0: 0.5, colors: [0xffe3a0], layer: 'glow' });
      this.kick(2.5 * s, 0.35);
    }
    this.add({ x, y, z: 4, max: 0.45, size0: 8 * s, size1: 14 * s, alpha0: 0.22, colors: [0xff9a3a], layer: 'glow' });
    this.ring(x, y, 0xfff0cf, 3, 26 * s, 0.32, 'glow', 0.7);
    for (let i = 0; i < 14 * s; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(10, 40) * s;
      this.add({ x: x + rand(-2, 2), y: y + rand(-2, 2), z: rand(2, 8), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: rand(14, 44), drag: 0.9, max: rand(0.45, 0.9), size0: rand(2.5, 4.5) * s, size1: rand(5, 8) * s, alpha0: 1, alpha1: 0.5, colors: FIRE, layer: 'high' });
    }
    // Sparks, thinned for reduced motion.
    for (let i = 0; i < (this.still ? 6 : 16) * s; i++) this.add({ x, y, z: 4, vx: rand(-120, 120), vy: rand(-70, 70), vz: rand(20, 120), grav: 260, max: rand(0.2, 0.45), size0: 3, size1: 1, colors: [0xffd27a], shape: 'streak', layer: 'glow' });
    for (let i = 0; i < 10 * s; i++) this.add({ x, y, z: 4, vx: rand(-50, 50), vy: rand(-30, 30), vz: rand(50, 110), grav: 240, max: rand(0.8, 1.3), size0: rand(1, 2), size1: 1, alpha0: 1, alpha1: 1, colors: [pickOne([0x2b2622, 0x4a3b2c, 0x6a5a45])], shape: 'square', bounce: 0.35 });
    for (let i = 0; i < 9 * s; i++) this.add({ x: x + rand(-4, 4), y: y + rand(-3, 3), z: rand(6, 14), vx: rand(-10, 10), vy: rand(-6, 6), vz: rand(10, 24), drag: 0.6, wind: 1, max: rand(1.6, 2.8), size0: rand(3, 5) * s, size1: rand(9, 14) * s, alpha0: 0.65, colors: SMOKE, layer: 'high' });
    this.decal(x, y, s);
    this.fires.push({ x, y, t: 3.5 * s, rate: 22 * s, acc: 0 });
  }

  /** A unit going down: a burst of dirt and bits, a puff of smoke and a small ring, but no fire. */
  casualty(x: number, y: number, ground: number) {
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(10, 30);
      this.add({ x, y, z: rand(1, 4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: rand(4, 12), drag: 0.85, wind: 0.5, max: rand(0.5, 0.9), size0: rand(1.5, 2.5), size1: rand(3, 5), alpha0: 0.6, colors: [dust(ground)] });
    }
    for (let i = 0; i < 6; i++) this.add({ x, y, z: 3, vx: rand(-30, 30), vy: rand(-18, 18), vz: rand(30, 70), grav: 220, max: rand(0.6, 1), size0: 1, size1: 1, alpha0: 1, alpha1: 1, colors: [pickOne([0x2b2622, 0x4a4a3a, 0x6a5a45])], shape: 'square', bounce: 0.3 });
    for (let i = 0; i < 3; i++) this.add({ x: x + rand(-2, 2), y, z: rand(3, 6), vz: rand(6, 12), drag: 0.6, wind: 1, max: rand(0.9, 1.4), size0: 2, size1: rand(5, 7), alpha0: 0.5, colors: SMOKE, layer: 'high' });
    this.add({ x, y, z: 3, max: 0.08, size0: 3, size1: 2, alpha0: 0.8, colors: [0xffe3a0], layer: 'glow' });
    this.ring(x, y, 0xeef0e6, 2, 12, 0.3, 'low', 0.6);
  }

  /** A column of smoke that never stops: burning wrecks. */
  plume(x: number, y: number) {
    this.plumes.push({ x, y, acc: Math.random() });
  }

  private decal(x: number, y: number, size: number) {
    const img = this.scene.add.image(Math.round(x), Math.round(y), 'scorch').setDepth(-9000).setScale(size >= 1.5 ? 2 : 1).setAlpha(0.85);
    this.decals.push(img);
    if (this.decals.length > EFFECTS.maxDecals) this.decals.shift()!.destroy();
  }

  /** Shakes the view by `amp` game px, easing out over `secs`. Never with reduced motion. */
  kick(amp: number, secs: number) {
    if (this.still) return;
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeT = Math.max(this.shakeT, secs);
  }

  update(dt: number) {
    // Continuous sources: flames on a fresh blast, smoke from wrecks.
    for (const f of this.fires) {
      f.t -= dt;
      f.acc += dt * f.rate * Math.min(1, f.t / 1.5);
      while (f.acc >= 1) {
        f.acc--;
        this.add({ x: f.x + rand(-4, 4), y: f.y + rand(-2, 2), z: rand(0, 2), vx: rand(-3, 3), vz: rand(16, 30), drag: 0.5, wind: 0.6, max: rand(0.4, 0.7), size0: rand(2, 3.5), size1: 0.5, colors: FIRE.slice(1, 6), layer: 'high' });
        if (Math.random() < 0.4) this.add({ x: f.x + rand(-2, 2), y: f.y, z: rand(8, 12), vz: rand(10, 18), drag: 0.5, wind: 1, max: rand(1.2, 2), size0: 2, size1: rand(6, 9), alpha0: 0.5, colors: SMOKE, layer: 'high' });
      }
    }
    this.fires = this.fires.filter((f) => f.t > 0);
    for (const p of this.plumes) {
      p.acc += dt * 5;
      while (p.acc >= 1) {
        p.acc--;
        this.add({ x: p.x + rand(-2, 2), y: p.y, z: rand(4, 7), vx: rand(-2, 2), vz: rand(9, 15), drag: 0.4, wind: 1, max: rand(2.6, 3.6), size0: rand(1.5, 2.5), size1: rand(7, 11), alpha0: 0.55, colors: SMOKE, layer: 'high' });
        if (Math.random() < 0.25) this.add({ x: p.x + rand(-2, 2), y: p.y, z: 3, vz: rand(8, 14), drag: 0.4, max: 0.4, size0: 1.5, size1: 0.5, colors: FIRE.slice(2, 5), layer: 'high' });
      }
    }

    const wind = EFFECTS.wind;
    for (const p of this.parts) {
      p.life += dt;
      const keep = Math.pow(1 - p.drag, dt);
      p.vx = p.vx * keep + wind * p.wind * dt;
      p.vy *= keep;
      p.vz = p.grav ? p.vz - p.grav * dt : p.vz * (p.drag ? keep : 1);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.z < 0 && p.grav) {
        p.z = 0;
        if (p.bounce && p.vz < -20) {
          p.vz = -p.vz * p.bounce;
          p.vx *= 0.5;
          p.vy *= 0.5;
        } else {
          p.vz = 0;
          p.vx *= 0.3;
          p.vy *= 0.3;
        }
      }
    }
    this.parts = this.parts.filter((p) => p.life < p.max);

    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * Math.max(0, Math.min(1, this.shakeT / 0.3));
      this.shake = { x: Math.round(rand(-a, a)), y: Math.round(rand(-a, a)) };
      if (this.shakeT <= 0) this.shakeAmp = 0;
    } else this.shake = { x: 0, y: 0 };
  }

  draw() {
    for (const g of Object.values(this.layers)) g.clear();
    for (const p of this.parts) {
      const t = p.life / p.max, g = this.layers[p.layer];
      const size = lerp(p.size0, p.size1, t), alpha = lerp(p.alpha0, p.alpha1, t);
      const color = p.colors.length === 1 ? p.colors[0] : p.colors[Math.min(p.colors.length - 1, Math.floor(t * p.colors.length))];
      const x = Math.round(p.x), y = Math.round(p.y - p.z);
      g.fillStyle(color, alpha);
      if (p.shape === 'square') g.fillRect(x, y, Math.max(1, Math.round(size)), Math.max(1, Math.round(size)));
      else if (p.shape === 'disc') disc(g, x, y, size);
      else if (p.shape === 'streak') {
        const sp = Math.hypot(p.vx, p.vy - p.vz) || 1, len = Math.max(1, Math.round(size + sp * 0.02));
        const dx = p.vx / sp, dy = (p.vy - p.vz) / sp;
        for (let i = 0; i < len; i++) g.fillRect(Math.round(x - dx * i), Math.round(y - dy * i), 1, 1);
      } else ring(g, x, y, size, color, alpha);
    }
  }

  /** A tracer round in flight: a hot core with a glowing tail, drawn in the glow layer. */
  tracer(x: number, y: number, dx: number, dy: number) {
    const g = this.layers.glow, m = Math.hypot(dx, dy) || 1;
    dx /= m;
    dy /= m;
    g.fillStyle(0xffb04a, 0.25).fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
    for (let i = 0; i < 11; i++) {
      g.fillStyle(i < 3 ? 0xfff6d0 : 0xffa53a, i < 3 ? 1 : 0.85 - (i - 3) * 0.1);
      const px = Math.round(x - dx * i), py = Math.round(y - dy * i);
      g.fillRect(px, py, 1, 1);
      if (i < 3) g.fillRect(px + (Math.abs(dy) > Math.abs(dx) ? 1 : 0), py + (Math.abs(dy) > Math.abs(dx) ? 0 : 1), 1, 1);
    }
  }
}

function pickOne<T>(list: T[]) {
  return list[Math.floor(Math.random() * list.length)];
}

/** A filled disc of whole pixels. */
function disc(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number) {
  if (r < 0.75) return void g.fillRect(x, y, 1, 1);
  const ry = Math.max(1, Math.round(r * 0.8)), rx = r;
  for (let dy = -ry; dy <= ry; dy++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)));
    g.fillRect(x - half, y + dy, half * 2 + 1, 1);
  }
}

/** A one-pixel ring, squashed like the ground. */
function ring(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, alpha: number) {
  g.fillStyle(color, alpha);
  const n = Math.max(12, Math.round(r * 5));
  let last = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r * 0.5);
    const k = `${px},${py}`;
    if (k !== last) g.fillRect(px, py, 1, 1);
    last = k;
  }
}

/** A blackened patch with a ragged, dithered edge: where something burned. */
function scorchCanvas() {
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 14;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 24; x++) {
      const d = Math.hypot((x - 11.5) / 11.5, (y - 6.5) / 6.5) + (Math.random() - 0.5) * 0.25;
      if (d > 1) continue;
      g.fillStyle = `rgba(16,13,10,${(d < 0.5 ? 0.75 : 0.75 * (1 - (d - 0.5) * 2) + 0.15).toFixed(2)})`;
      if (d < 0.55 || (x + y) % 2 === 0) g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}
