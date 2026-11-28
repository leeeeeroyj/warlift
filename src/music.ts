// The band: FM slap bass, a rock kit, power-chord stabs and a driven FM lead, all in E minor. Each operation has its
// own riff and tempo (The Valley 144 BPM, up 4 each operation to Iron Gate at 156), and the title has a slower theme
// with the whole band playing. In battle the music follows the fight: drums and bass always, stabs when the enemy
// is near your gunship, the lead in a real firefight, and a two-note alarm on beats 1 and 3 while your HQ is under
// attack. Layers come and go on bar lines. Notes are scheduled a little ahead on the audio clock, so the beat stays
// steady whatever the frame rate.
import type { Synth } from './synth';
import { hz } from './synth';

export interface Song {
  bpm: number;
  /** Bass root per bar (MIDI, bass octave): an 8-bar loop. */
  roots: number[];
  /** The bass line over each bar's eight eighths, in semitones above the root. */
  bass: number[];
  /** The lead, one string of eight eighths per bar: a note name starts a note, '-' holds it, '.' rests. */
  lead: string[];
  /** Eighths in a bar with a kick, and with a snare. */
  kick: number[];
  snare: number[];
  /** Eighths in a bar that get a power-chord stab (the first rings longer). */
  stabs: number[];
}

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'F#5' → 78. */
export function midi(name: string) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) return NaN;
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

const ROCK = { kick: [0, 3, 4], snare: [2, 6], stabs: [0, 3] };

/** One per operation, in order, then the title's. */
export const SONGS: Song[] = [
  // The Valley: the concept sheet's theme.
  {
    bpm: 144, ...ROCK,
    roots: [40, 40, 36, 38, 40, 40, 36, 35],
    bass: [0, 0, 12, 0, 0, 12, 7, 12],
    lead: [
      'E5 - D5 B4 - G4 A4 B4', '. . G4 A4 B4 D5 E5 -', 'G5 - E5 - D5 C5 B4 -', 'A4 - B4 D5 - F#5 E5 D5',
      'E5 - D5 B4 - G4 A4 B4', '. . B4 D5 E5 G5 A5 -', 'G5 E5 - C5 D5 E5 - G5', 'F#5 - - D#5 - B4 - -',
    ],
  },
  // Dust Bowl: a Phrygian lean (the flat second, F), the bass bouncing on the off-beats.
  {
    bpm: 148, kick: [0, 3, 5], snare: [2, 6], stabs: [0, 5],
    roots: [40, 40, 41, 40, 40, 43, 41, 40],
    bass: [0, 12, 0, 0, 12, 0, 10, 7],
    lead: [
      'E5 F5 E5 - B4 - C5 B4', 'A4 - B4 - E4 - - .', 'F5 - E5 D5 E5 - C5 -', 'B4 C5 B4 A4 G4 - - .',
      'E5 F5 E5 - B4 - C5 B4', 'A4 - B4 - E5 - G5 -', 'F5 E5 D5 - C5 - B4 -', 'C5 - B4 - E4 - - -',
    ],
  },
  // Frostline: a galloping bass, a lead that climbs and holds.
  {
    bpm: 152, kick: [0, 2, 4, 6], snare: [2, 6], stabs: [0, 4],
    roots: [40, 36, 43, 38, 40, 36, 38, 35],
    bass: [0, 0, 12, 0, 0, 12, 0, 7],
    lead: [
      'B4 - - E5 - - G5 -', 'F#5 - E5 - - - . .', 'D5 - - G5 - - B5 -', 'A5 - G5 - F#5 - D5 -',
      'B4 - - E5 - - G5 -', 'A5 - G5 - E5 - - .', 'F#5 - G5 - A5 - D5 -', 'D#5 - - - F#5 - - -',
    ],
  },
  // Iron Gate: chugging eighths on the root, the flat fifth for menace.
  {
    bpm: 156, kick: [0, 1, 3, 4, 6], snare: [2, 6], stabs: [0, 3, 6],
    roots: [40, 40, 40, 43, 40, 40, 46, 45],
    bass: [0, 0, 0, 0, 0, 0, 12, 10],
    lead: [
      'E5 - - G5 - E5 F#5 -', 'G5 - A5 - Bb5 - A5 G5', 'E5 - - G5 - E5 D5 -', 'B4 - - - . . . .',
      'E5 - - G5 - E5 F#5 -', 'G5 - A5 - B5 - D6 -', 'Bb5 - A5 - G5 - E5 -', 'F#5 - - - D#5 - - -',
    ],
  },
  // The title: slower, the whole band, a theme that rises.
  {
    bpm: 120, kick: [0, 3, 4], snare: [4], stabs: [0, 3],
    roots: [40, 36, 38, 35, 40, 36, 43, 35],
    bass: [0, 12, 7, 12, 0, 12, 7, 12],
    lead: [
      'E5 - - - B4 - E5 -', 'G5 - - - E5 - C5 -', 'D5 - - - A4 - D5 -', 'F#5 - - - D#5 - B4 -',
      'E5 - - - B4 - E5 G5', 'A5 - - - G5 - E5 -', 'D5 - - - G5 - B5 -', 'A5 - G5 - F#5 - - -',
    ],
  },
];
export const TITLE_SONG = SONGS.length - 1;

/** Which layers play over the drums and bass. */
export interface Layers {
  stabs: boolean;
  lead: boolean;
  alarm: boolean;
}

export class Music {
  /** 0 (quiet) to 1 (a firefight); eased by the caller. Over 0.3 brings in the stabs, over 0.6 the lead. */
  intensity = 0;
  /** Your HQ is under attack. */
  alarm = false;
  /** The title theme plays every layer except the alarm. */
  full = false;
  /** The layers playing this bar; they change only at the top of a bar. */
  layers: Layers = { stabs: false, lead: false, alarm: false };
  /** Every layer change, with the eighth it happened on (always the first of a bar). For tests. */
  readonly changes: { step: number; layer: keyof Layers; on: boolean }[] = [];
  private timer: ReturnType<typeof setInterval> | undefined;
  private next = 0;
  private step = 0;
  private song: Song;
  private lead: ({ m: number; len: number } | null)[][];

  constructor(private readonly synth: Synth, song = 0) {
    this.song = SONGS[song];
    // Parse each lead bar into eighths: a note and its length in eighths where one starts, else null.
    this.lead = this.song.lead.map((bar) => {
      const toks = bar.split(' ');
      return toks.map((t, i) => {
        if (t === '-' || t === '.') return null;
        let len = 1;
        while (toks[i + len] === '-') len++;
        return { m: midi(t), len };
      });
    });
  }

  get playing() {
    return !!this.timer;
  }

  /** Eighths played since the start. */
  get position() {
    return this.step;
  }

  /** Starts the loop from its top, or from where `stop` left it with `resume`. */
  start(resume = false) {
    if (this.timer) return;
    if (!resume) {
      this.step = 0;
      this.layers = { stabs: false, lead: false, alarm: false };
    }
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
    const eighth = 60 / this.song.bpm / 2;
    if (this.next < s.now) this.next = s.now + 0.06;
    while (this.next < s.now + 0.12) {
      this.play(this.step, this.next, eighth);
      this.next += eighth;
      this.step++;
    }
  }

  /** At the top of each bar, the layers catch up with the fight. */
  private barLine(n: number) {
    const want: Layers = this.full
      ? { stabs: true, lead: true, alarm: false }
      : { stabs: this.intensity > 0.3, lead: this.intensity > 0.6, alarm: this.alarm };
    for (const k of Object.keys(want) as (keyof Layers)[]) {
      if (want[k] === this.layers[k]) continue;
      this.changes.push({ step: n, layer: k, on: want[k] });
      if (this.changes.length > 64) this.changes.shift();
    }
    this.layers = want;
  }

  private play(n: number, t: number, eighth: number) {
    const s = this.synth, song = this.song, bar = Math.floor(n / 8) % 8, e = n % 8, root = song.roots[bar];
    if (e === 0) this.barLine(n);
    // Kit: kick, snare, hats.
    if (song.kick.includes(e)) s.fm(150, 0.14, 0.5, { ratio: 0.5, index: 0.6, glide: 0.3 }, t);
    if (song.snare.includes(e)) {
      s.noise(0.14, 0.2, 'bandpass', 1900, 0.6, t);
      s.fm(190, 0.08, 0.12, { index: 0.3 }, t);
    }
    s.noise(e % 2 ? 0.03 : 0.05, e % 2 ? 0.04 : 0.07, 'highpass', 7500, 0.8, t);
    // FM slap bass.
    s.fm(hz(root + song.bass[e]), eighth * 0.9, 0.2, { index: 2.2, decay: 0.09 }, t);
    // Power-chord stabs.
    if (this.layers.stabs && song.stabs.includes(e)) {
      const long = e === song.stabs[0];
      for (const iv of [24, 31, 36]) s.fm(hz(root + iv), long ? eighth * 2.4 : eighth * 0.9, 0.035, { index: 3, decay: 0.25, type: 'sawtooth', driven: true }, t);
    }
    // The lead guitar.
    const note = this.lead[bar][e];
    if (this.layers.lead && note !== null) {
      s.fm(hz(note.m), eighth * note.len * 0.95, 0.05, { ratio: 2, index: 2.5, decay: 0.3, driven: true }, t);
    }
    // The alarm: two bell notes on beats 1 and 3, over everything.
    if (this.layers.alarm && (e === 0 || e === 4)) {
      s.fm(hz(83), 0.22, 0.07, { ratio: 3.5, index: 2 }, t);
      s.fm(hz(79), 0.22, 0.06, { ratio: 3.5, index: 2 }, t + eighth);
    }
  }
}
