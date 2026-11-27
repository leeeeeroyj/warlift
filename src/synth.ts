// FM voices and filtered noise on Phaser's own audio context, through one limiter into its mute node, so M silences
// everything. Nothing plays until the browser lets audio start (the first click or key press), or while muted.
import Phaser from 'phaser';

const MUTE_STORAGE = 'warlift-muted';
/**
 * Kept here rather than read back from Phaser: its `mute` getter reads the mute node's gain, which doesn't change
 * until the audio clock runs, so before audio is unlocked it reports the old value.
 */
let muted = false;
export const isMuted = () => muted;
let noiseBuffer: AudioBuffer | undefined;
/** One limiter and one overdrive per audio context, shared by every scene, so a busy moment can't clip. */
const buses = new WeakMap<BaseAudioContext, { out: AudioNode; drive: AudioNode }>();

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export interface FmOptions {
  /** Modulator frequency as a multiple of the carrier's. */
  ratio?: number;
  /** Modulation depth as a multiple of the carrier's frequency; it decays to 4% over `decay` s. */
  index?: number;
  decay?: number;
  /** Bends the pitch to this multiple of the start over the note. */
  glide?: number;
  type?: OscillatorType;
  /** Through the overdrive (the band's guitars). */
  driven?: boolean;
}

export class Synth {
  readonly ctx: AudioContext | undefined;
  private readonly out: AudioNode | undefined;
  private readonly drive: AudioNode | undefined;

  constructor(scene: Phaser.Scene) {
    const sound = scene.sound;
    if (!(sound instanceof Phaser.Sound.WebAudioSoundManager)) return;
    const ctx = (this.ctx = sound.context);
    let bus = buses.get(ctx);
    if (!bus) {
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -10;
      limit.knee.value = 6;
      limit.ratio.value = 8;
      limit.attack.value = 0.003;
      limit.release.value = 0.15;
      const gain = ctx.createGain();
      gain.gain.value = 0.8;
      limit.connect(gain).connect(sound.destination);
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * 3.2);
      shaper.curve = curve;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 3600;
      shaper.connect(tone).connect(limit);
      buses.set(ctx, (bus = { out: limit, drive: shaper }));
    }
    this.out = bus.out;
    this.drive = bus.drive;
  }

  /** Running and not muted: sounds will be heard. */
  get live() {
    return !!this.ctx && this.ctx.state === 'running' && !muted;
  }

  /** The audio clock, s. */
  get now() {
    return this.ctx?.currentTime ?? 0;
  }

  /** A two-operator FM note at audio time `t` (now if left out). */
  fm(f0: number, dur: number, vol: number, o: FmOptions = {}, t?: number) {
    if (!this.live) return;
    const ctx = this.ctx!, at = Math.max(ctx.currentTime, t ?? 0);
    const { ratio = 1, index = 2, decay = dur, glide = 0, type = 'sine' } = o;
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain();
    car.type = type;
    car.frequency.setValueAtTime(f0, at);
    mod.frequency.setValueAtTime(f0 * ratio, at);
    if (glide) {
      car.frequency.exponentialRampToValueAtTime(Math.max(20, f0 * glide), at + dur);
      mod.frequency.exponentialRampToValueAtTime(Math.max(20, f0 * ratio * glide), at + dur);
    }
    depth.gain.setValueAtTime(f0 * index, at);
    depth.gain.exponentialRampToValueAtTime(Math.max(0.01, f0 * index * 0.04), at + decay);
    mod.connect(depth).connect(car.frequency);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    car.connect(g).connect(o.driven ? this.drive! : this.out!);
    car.start(at);
    mod.start(at);
    car.stop(at + dur + 0.05);
    mod.stop(at + dur + 0.05);
  }

  /** A burst of filtered noise: drums, gunfire, blasts. */
  noise(dur: number, vol: number, filter: BiquadFilterType, freq: number, q = 0.8, t?: number) {
    if (!this.live) return;
    const ctx = this.ctx!, at = Math.max(ctx.currentTime, t ?? 0);
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuffer.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuffer;
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g).connect(this.out!);
    s.start(at, Math.random() * 0.5);
    s.stop(at + dur + 0.02);
  }
}

/** Sound starts on unless it was switched off last visit. */
export function restoreMute(scene: Phaser.Scene) {
  try {
    muted = localStorage.getItem(MUTE_STORAGE) === '1';
    scene.sound.mute = muted;
  } catch {
    // Storage blocked: sound stays on.
  }
}

export function toggleMute(scene: Phaser.Scene) {
  muted = !muted;
  scene.sound.mute = muted;
  try {
    localStorage.setItem(MUTE_STORAGE, muted ? '1' : '0');
  } catch {
    // Storage blocked: the setting lasts for this visit only.
  }
}
