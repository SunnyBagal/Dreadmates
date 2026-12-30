import { STREAM, TAP, spend } from '../able.ts';
import { FRAME, onFoe } from '../constants.ts';
import { HERO } from '../heroes.ts';
import { MOVES } from '../moves.ts';
import { STATION } from '../ship.ts';
import type { HeroStep } from './steps.ts';

/** A burst of swimming, or a leap that ends in one. */
export const nix: HeroStep = {
  begin(p) {
    const wet = p.frame === FRAME.WATER;
    if (!wet && (p.station !== STATION.NONE || !p.grounded)) return;
    p.knack = STREAM.steps; spend(p);
    if (!wet) { p.vx = Math.sin(p.yaw) * STREAM.leap; p.vz = Math.cos(p.yaw) * STREAM.leap; p.vy = STREAM.up; p.grounded = false; }
  },
  during(p) {
    if (p.frame === FRAME.WATER) p.knack!--;
    // The leap never reached the water, so it cost nothing. Unless it was on to her deck, which is worth as much.
    else if (p.grounded) { if (!onFoe(p.frame) && p.knack === STREAM.steps) p.cool = Math.max(0, p.cool! - MOVES[HERO.NIX].q.wait); p.knack = 0; p.beat = TAP; }
  },
  flies: (p) => p.knack! > 0,
};
