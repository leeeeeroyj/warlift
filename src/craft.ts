// A gunship's state, the same for your Kestrel and the enemy's Viper: where it is and how it's moving, its cannon,
// armour, fuel and whatever hangs on its winch. The battle scene flies both by the same rules.
import { ARMOUR, VIPER, type Kind } from './config';
import type { Point } from './maps';
import { YOU, type Side } from './war';

export interface Craft {
  side: Side;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 1 facing right, -1 left. */
  face: 1 | -1;
  /** The way the gun points when nothing else aims it: the last way flown. */
  aim: Point;
  /** Seconds until the cannon can fire again, and which barrel fires next. */
  cool: number;
  barrel: 1 | -1;
  armour: number;
  max: number;
  /** What's on the winch. */
  carry: Kind | null;
  /** Seconds left down (0 when flying), then seconds it can't be hit. */
  down: number;
  safe: number;
  /** Time over a pad toward the next repair, and the white flash from a hit. */
  fix: number;
  flash: number;
  /** 0 (empty) to 1 (full). */
  fuel: number;
  /** Over one of its side's pads last frame. */
  onPad: boolean;
  /** What a tap on a pad buys: the last unit bought. */
  lastBuy: Kind;
  /** Its top speed, × the Kestrel's. */
  speed: number;
  /** Rotor wash owed but not yet thrown, in particles. */
  wash: number;
}

/** A gunship over its side's helipad, full of fuel and armour. */
export function makeCraft(side: Side, pad: Point, speed = 1): Craft {
  const face = side === YOU ? 1 : -1;
  return {
    side, x: pad.x, y: pad.y, vx: 0, vy: 0, face, aim: { x: face, y: 0 }, cool: 0, barrel: 1,
    armour: side === YOU ? ARMOUR.max : VIPER.armour, max: side === YOU ? ARMOUR.max : VIPER.armour, carry: null,
    down: 0, safe: 0, fix: 0, flash: 0, fuel: 1, onPad: true, lastBuy: 'infantry', speed, wash: 0,
  };
}

/** True if it can be shot: flying, and past its moments of grace after coming back. */
export const targetable = (c: Craft) => c.down <= 0 && c.safe <= 0;
