// The game's sound effects, pitched in E minor like the music. Rapid ones are rate-limited so a stream of fire
// stays a rhythm, not a buzz.
import { hz, type Synth } from './synth';

export type SfxName =
  | 'cannon' | 'rifle' | 'gun' | 'winch' | 'buy' | 'drop' | 'capture' | 'lose' | 'kill' | 'hit' | 'boom' | 'blast'
  | 'coin' | 'no' | 'warn' | 'open' | 'tick' | 'tank' | 'sam' | 'samWarn' | 'refuel' | 'low' | 'snatch' | 'pause'
  | 'resume' | 'step' | 'confirm' | 'ceasefire' | 'win' | 'defeat' | 'hiscore' | 'alarm';

/** Every sound, for the test that checks each one is played somewhere. */
export const SFX_NAMES: SfxName[] = [
  'cannon', 'rifle', 'gun', 'winch', 'buy', 'drop', 'capture', 'lose', 'kill', 'hit', 'boom', 'blast', 'coin', 'no', 'warn',
  'open', 'tick', 'tank', 'sam', 'samWarn', 'refuel', 'low', 'snatch', 'pause', 'resume', 'step', 'confirm', 'ceasefire', 'win',
  'defeat', 'hiscore', 'alarm',
];

export class Sfx {
  private last = new Map<SfxName, number>();

  constructor(private readonly synth: Synth) {}

  play(name: SfxName) {
    const s = this.synth;
    if (!s.live) return;
    const t = s.now, gap = { cannon: 0.07, rifle: 0.09, gun: 0.1, coin: 0.05, hit: 0.08, warn: 0.15 }[name as string] ?? 0;
    if (gap && t - (this.last.get(name) ?? -1) < gap) return;
    this.last.set(name, t);
    switch (name) {
      case 'cannon':
        s.noise(0.06, 0.26, 'bandpass', 1400);
        s.fm(380, 0.08, 0.09, { glide: 0.4, index: 1.4 });
        break;
      case 'rifle':
        s.noise(0.03, 0.08, 'bandpass', 3000);
        break;
      case 'gun':
        s.noise(0.08, 0.16, 'bandpass', 900);
        s.fm(140, 0.1, 0.1, { glide: 0.5, index: 2 });
        break;
      case 'warn':
        s.fm(hz(88), 0.05, 0.06, { index: 0.5 });
        break;
      case 'winch':
        s.fm(196, 0.12, 0.2, { ratio: 1.5, index: 3, glide: 0.6 });
        s.noise(0.05, 0.12, 'lowpass', 900);
        break;
      case 'buy':
        for (let i = 0; i < 3; i++) s.noise(0.02, 0.18, 'bandpass', 3200, 0.8, t + i * 0.045);
        s.fm(hz(64), 0.16, 0.12, { ratio: 2, index: 1.5, glide: 2 }, t + 0.12);
        break;
      case 'drop':
        s.fm(170, 0.18, 0.32, { glide: 0.35, index: 1 });
        s.noise(0.1, 0.16, 'lowpass', 500);
        break;
      case 'capture':
        [76, 79, 83, 88].forEach((m, i) => s.fm(hz(m), 0.3, 0.11, { ratio: 2, index: 1.4 }, t + i * 0.075));
        break;
      case 'lose':
        [71, 67, 64].forEach((m, i) => s.fm(hz(m), 0.28, 0.1, { index: 2 }, t + i * 0.1));
        break;
      case 'kill':
        s.noise(0.12, 0.16, 'bandpass', 1200);
        s.fm(320, 0.18, 0.12, { glide: 0.25, index: 1.5 });
        break;
      case 'hit':
        s.fm(520, 0.2, 0.2, { ratio: 3.5, index: 6 });
        break;
      case 'blast':
        s.noise(0.45, 0.34, 'lowpass', 1100);
        s.fm(110, 0.4, 0.22, { glide: 0.3, index: 3 });
        break;
      case 'boom':
        s.noise(0.8, 0.5, 'lowpass', 900);
        s.fm(130, 0.7, 0.35, { glide: 0.2, index: 3 });
        break;
      case 'coin':
        s.fm(hz(83), 0.09, 0.1, { ratio: 2, index: 1 });
        s.fm(hz(88), 0.22, 0.1, { ratio: 2, index: 1 }, t + 0.07);
        break;
      case 'open':
        s.fm(hz(52), 0.12, 0.14, { ratio: 2, index: 2, glide: 1.5 });
        s.noise(0.04, 0.1, 'bandpass', 2400);
        break;
      case 'tick':
        s.noise(0.015, 0.14, 'highpass', 4000);
        s.fm(hz(83), 0.04, 0.06, { index: 0.5 });
        break;
      case 'tank':
        s.noise(0.3, 0.3, 'lowpass', 700);
        s.fm(90, 0.3, 0.26, { glide: 0.4, index: 2.5 });
        break;
      case 'sam':
        s.noise(0.5, 0.18, 'bandpass', 2200, 1.5);
        s.fm(hz(76), 0.45, 0.08, { glide: 2.2, index: 1 });
        break;
      case 'samWarn':
        // Two high beeps: a lock-on.
        s.fm(hz(91), 0.07, 0.12, { index: 0.3, type: 'square' });
        s.fm(hz(91), 0.07, 0.12, { index: 0.3, type: 'square' }, t + 0.12);
        break;
      case 'refuel':
        [64, 67, 71].forEach((m, i) => s.fm(hz(m), 0.12, 0.07, { ratio: 2, index: 0.8 }, t + i * 0.06));
        break;
      case 'low':
        s.fm(hz(76), 0.18, 0.1, { index: 1, type: 'triangle' });
        s.fm(hz(71), 0.28, 0.1, { index: 1, type: 'triangle' }, t + 0.2);
        break;
      case 'no':
        s.fm(140, 0.14, 0.14, { ratio: 1.01, index: 4, type: 'square' });
        break;
      case 'snatch':
        // The Viper took a crate: the coin's two notes, falling.
        s.fm(hz(76), 0.09, 0.08, { ratio: 2, index: 1 });
        s.fm(hz(71), 0.2, 0.08, { ratio: 2, index: 1 }, t + 0.07);
        break;
      case 'pause':
        s.fm(hz(76), 0.08, 0.1, { ratio: 2, index: 1 });
        s.fm(hz(64), 0.16, 0.1, { ratio: 2, index: 1 }, t + 0.08);
        break;
      case 'resume':
        s.fm(hz(64), 0.08, 0.1, { ratio: 2, index: 1 });
        s.fm(hz(76), 0.16, 0.1, { ratio: 2, index: 1 }, t + 0.08);
        break;
      case 'step':
        s.fm(hz(79), 0.05, 0.08, { index: 0.6 });
        break;
      case 'confirm':
        s.fm(hz(76), 0.06, 0.1, { ratio: 2, index: 1.2 });
        s.fm(hz(83), 0.14, 0.1, { ratio: 2, index: 1.2 }, t + 0.06);
        break;
      case 'ceasefire':
        // Thirty seconds left: three falling bugle-like calls.
        [83, 79, 76].forEach((m, i) => s.fm(hz(m), 0.22, 0.12, { ratio: 1, index: 2.5, type: 'triangle' }, t + i * 0.24));
        break;
      case 'win':
        [64, 71, 76, 79, 83, 88].forEach((m, i) => s.fm(hz(m), i === 5 ? 0.7 : 0.16, 0.12, { ratio: 2, index: 1.6 }, t + i * 0.1));
        break;
      case 'defeat':
        [76, 74, 71, 67, 64].forEach((m, i) => s.fm(hz(m), i === 4 ? 0.8 : 0.22, 0.12, { index: 2.2 }, t + i * 0.16));
        break;
      case 'alarm':
        // Your HQ is under attack: a siren that rises twice.
        for (let i = 0; i < 2; i++) s.fm(hz(76), 0.2, 0.1, { index: 0.8, glide: 1.33, type: 'square' }, t + i * 0.24);
        break;
      case 'hiscore':
        [76, 79, 83, 88, 91, 95].forEach((m, i) => s.fm(hz(m), 0.12, 0.1, { ratio: 2, index: 1 }, t + 0.9 + i * 0.07));
        break;
    }
  }
}
