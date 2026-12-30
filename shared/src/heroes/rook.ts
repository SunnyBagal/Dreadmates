import { GRAPPLE, HOOK } from '../able.ts';
import { FRAME } from '../constants.ts';
import { STATION } from '../ship.ts';
import type { HeroStep } from './steps.ts';

/** `knack` counts the hook's flight. Once it bites, Rook hangs from it. */
export const rook: HeroStep = {
  during(p) {
    if (--p.knack!) return;
    if (p.hook && p.hook !== HOOK.FLUNG && p.frame !== FRAME.WATER) p.station = STATION.ROPE;
    if (p.station === STATION.ROPE) p.rope = Math.hypot(p.x - p.ax!, p.y + GRAPPLE.hands - p.ay!, p.z - p.az!);
  },
  flies: (p) => p.hook === HOOK.FLUNG,
};
