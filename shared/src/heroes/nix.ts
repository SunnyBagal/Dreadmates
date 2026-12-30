import { SPOUT, STREAM, TAP, spend } from '../able.ts';
import { FRAME, onFoe } from '../constants.ts';
import { HERO } from '../heroes.ts';
import { MOVES } from '../moves.ts';
import { STATION } from '../ship.ts';
import type { HeroStep } from './steps.ts';

/** A burst of swimming, or a leap that ends in one. A second press in the water is a spout that throws them out of it, once in each burst: `hook` is 1 from then on. */
export const nix: HeroStep = {
  begin(p) {
    const wet = p.frame === FRAME.WATER;
    if (!wet && (p.station !== STATION.NONE || !p.grounded)) return;
    p.knack = STREAM.steps; p.hook = 0; spend(p);
    if (!wet) { p.vx = Math.sin(p.yaw) * STREAM.leap; p.vz = Math.cos(p.yaw) * STREAM.leap; p.vy = STREAM.up; p.grounded = false; }
  },
  again(p) {
    if (p.frame !== FRAME.WATER || !(p.knack! > 0) || p.hook || p.y > -0.5) return false;
    p.hook = 1; p.knack = Math.max(p.knack!, SPOUT.air);
    p.vx = Math.sin(p.yaw) * SPOUT.on; p.vz = Math.cos(p.yaw) * SPOUT.on; p.vy = SPOUT.up;
    return true;
  },
  during(p) {
    if (p.frame === FRAME.WATER) p.knack!--;
    // The leap never reached the water, so it cost nothing. Unless it was on to her deck, which is worth as much.
    else if (p.grounded) { if (!onFoe(p.frame) && p.knack === STREAM.steps) p.cool = Math.max(0, p.cool! - MOVES[HERO.NIX].q.wait); p.knack = 0; p.beat = TAP; }
    if (!(p.knack! > 0)) p.hook = 0;
  },
  flies: (p) => p.knack! > 0,
};
