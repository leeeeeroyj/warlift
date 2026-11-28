// A rough battle loop for milestone 2: drums and FM slap bass in E minor at 144 BPM, with power-chord stabs when
// the enemy is close. Notes are scheduled a little ahead on the audio clock, so the beat stays steady whatever the
// frame rate. The full band, the title theme and the stingers come in milestone 5.
import type { Synth } from './synth';
import { hz } from './synth';

const BPM = 144;
const EIGHTH = 60 / BPM / 2;
/** Bass roots per bar (E E C D E E C B), and the bass pattern over each bar's eighths, in semitones. */
const ROOTS = [40, 40, 36, 38, 40, 40, 36, 35];
const BASS = [0, 0, 12, 0, 0, 12, 7, 12];

export class Music {
  /** 0 (quiet) to 1 (a fight on screen); eased by the caller. */
  intensity = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private next = 0;
  private step = 0;

  constructor(private readonly synth: Synth) {}

  /** Starts the loop from its top, or from where `stop` left it with `resume`. */
  start(resume = false) {
    if (this.timer) return;
    if (!resume) this.step = 0;
    this.next = 0;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private schedule() {
    const s = this.synth;
    if (!s.live) {
      this.next = 0;
      return;
    }
    if (this.next < s.now) this.next = s.now + 0.06;
    while (this.next < s.now + 0.12) {
      this.play(this.step, this.next);
      this.next += EIGHTH;
      this.step++;
    }
  }

  private play(n: number, t: number) {
    const s = this.synth, bar = Math.floor(n / 8) % 8, e = n % 8, root = ROOTS[bar];
    // Kick, snare, hats.
    if (e === 0 || e === 3 || e === 4) s.fm(150, 0.14, 0.5, { ratio: 0.5, index: 0.6, glide: 0.3 }, t);
    if (e === 2 || e === 6) {
      s.noise(0.14, 0.2, 'bandpass', 1900, 0.6, t);
      s.fm(190, 0.08, 0.12, { index: 0.3 }, t);
    }
    s.noise(e % 2 ? 0.03 : 0.05, e % 2 ? 0.04 : 0.07, 'highpass', 7500, 0.8, t);
    s.fm(hz(root + BASS[e]), EIGHTH * 0.9, 0.2, { index: 2.2, decay: 0.09 }, t);
    if (this.intensity > 0.3 && (e === 0 || e === 3)) {
      for (const iv of [24, 31, 36]) s.fm(hz(root + iv), e === 0 ? EIGHTH * 2.4 : EIGHTH * 0.9, 0.035, { index: 3, decay: 0.25, type: 'sawtooth', driven: true }, t);
    }
  }
}
