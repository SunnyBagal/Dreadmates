import { FRAME, HERO, STATION } from '@dreadmates/shared';
import { B, type Look } from './bones.ts';
import type { CrewView } from './crew.ts';

/** Gale, Silk, Saffron, Juno, Marlow and Smoke: their colours, how big they stand and how each carries themselves. */

/** Their looks come after the raiders, Bo and the trader in the crew's own list. */
export const NEWCOMERS = 8;
/** Which look a hero wears. */
export const lookOf = (hero: number): number => (hero < HERO.GALE ? Math.max(0, hero - 1) : hero - HERO.GALE + NEWCOMERS);

/** And which hero wears a look, or 0 for a raider, Bo and the trader. */
export const wearerOf = (look: number): number => (look < 4 ? look + 1 : look < NEWCOMERS ? 0 : look - NEWCOMERS + HERO.GALE);

export const LOOKS: readonly Look[] = [
  { skin: 0xa36c49, coat: 0x20385a, trim: 0xe0a63c, legs: 0x1a2136, hair: 0xe9eef2, belly: 0.88 }, // Gale: hair and cloak blown to one side, the star of a compass behind her, lightning
  { skin: 0xe3c7ab, coat: 0x47245f, trim: 0xd9b64a, legs: 0x18121e, hair: 0x18121b, belly: 0.84 }, // Silk: a collar like bat's wings, a stovepipe hat, half a cracked mask
  { skin: 0x8a5436, coat: 0xeaa92c, trim: 0xf6ecdb, legs: 0x8f2f2c, hair: 0x2a1512, belly: 1 }, // Saffron: a mane of dark waves under a scarf, a laced bodice, swinging skirts, a copper pot
  { skin: 0xdba27a, coat: 0xb0162c, trim: 0x1c171d, legs: 0x1f1a21, hair: 0x20151b, belly: 0.9 }, // Juno: black hair up through a golden clasp, a fringe, red and black, a heart at her throat
  { skin: 0xc48b68, coat: 0x2f4d52, trim: 0xe6dcc3, legs: 0x23282b, hair: 0x8e9092, belly: 1.16 }, // Marlow: the jaw of a whale over her shoulders, his ribs on her chest, irons on her back
  { skin: 0xc08a62, coat: 0x443f4c, trim: 0xff7a2a, legs: 0x131116, hair: 0x1a171c, belly: 0.86 }, // Smoke: a hood like a spearhead, a storm lantern for a face, a burnt coat with smoke climbing off it
];
/** How wide and how tall each stands. */
export const BUILDS: readonly (readonly [number, number])[] = [[0.98, 1.12], [0.93, 1.06], [1, 1.02], [0.95, 0.98], [1.12, 1.16], [0.96, 1.08]];

/**
 * How each stands and walks, laid over the common pose before the joints ease to it. Only in plain standing and walking with nothing
 * in hand, so it never fights with work or a weapon. `w` holds three angles a joint.
 */
export function manner(v: CrewView, w: Float32Array, stride: number): number {
  if (!v.hero || v.frame === FRAME.WATER || v.station !== STATION.NONE || !v.grounded || v.busy || v.load || v.item) return 0;
  const t = v.time, walk = Math.min(1, v.speed / 4.6), still = 1 - walk, s = Math.sin(stride), add = (bone: number, x: number, y = 0, z = 0): void => { w[bone * 3] += x; w[bone * 3 + 1] += y; w[bone * 3 + 2] += z; };
  // Now and then, for a couple of seconds, each does the thing they do. In from 0 and out again.
  const now = (every: number, long: number): number => { const u = (t % every) / long; return u < 1 ? Math.sin(u * Math.PI) ** 0.6 : 0; };
  if (v.hero === HERO.ROOK) {
    // On the balls of his feet, low and leaning, as if the rail were already under him. At rest he rolls a shoulder and looks up for something to hang from.
    const up = now(9, 2.4) * still;
    add(B.torso, 0.1 * still + 0.2 * walk - up * 0.12, 0.1 * still, 0.03 * Math.sin(t * 1.6) * still); add(B.head, -0.1 * still - 0.16 * walk - up * 0.28, -0.1 * still + up * 0.45);
    add(B.armL, 0.22 * still, 0, 0.2); add(B.handL, -0.6); add(B.armR, 0.22 * still - up * 0.2, 0, -0.2 - up * 0.25); add(B.handR, -0.6 - up * 0.5);
    add(B.legL, -0.2 * still + s * 0.12 * walk, 0, 0.07); add(B.legR, 0.06 * still - s * 0.12 * walk, 0, -0.07); add(B.footL, 0.3 * still); add(B.footR, 0.2 * still);
    return -0.02 * still - 0.02 * walk;
  }
  if (v.hero === HERO.EMBER) {
    // Planted wide, fists on the hips, rocking on the heels; now and then a glance over the shoulder at the gun on his back.
    const glance = now(8, 2) * still, rock = Math.sin(t * 1.8) * 0.03 * still;
    add(B.torso, -0.06 + rock, 0, s * 0.06 * walk); add(B.head, 0.03 - rock - glance * 0.3, glance * 0.35, -glance * 0.16 - s * 0.05 * walk);
    add(B.armL, 0.3 * still, 0, 0.6 * still + 0.16 * walk); add(B.handL, -1.05 * still - 0.3 * walk, 0, -0.75 * still); add(B.armR, 0.3 * still, 0, -0.6 * still - 0.16 * walk); add(B.handR, -1.05 * still - 0.3 * walk, 0, 0.75 * still);
    add(B.legL, 0, 0, 0.12); add(B.legR, 0, 0, -0.12);
    return -0.01;
  }
  if (v.hero === HERO.NIX) {
    // Swims even on dry land: the hips go one way, the shoulders the other, and that great head swings from side to side to see round itself.
    const swim = s * walk + Math.sin(t * 1.1) * 0.35 * still, sniff = now(8, 2.4) * still;
    add(B.hips, 0, swim * 0.13, 0); add(B.torso, 0.1 + 0.07 * walk - sniff * 0.05, -swim * 0.24, 0); add(B.head, -0.08 - 0.05 * walk - sniff * 0.16, swim * 0.12 + sniff * 0.45 * Math.sin(t * 2.1), 0.06 * Math.sin(t * 0.8) * still + s * 0.04 * walk);
    add(B.armL, 0.02, 0, 0.27); add(B.armR, 0.02, 0, -0.27); add(B.handL, -0.45); add(B.handR, -0.45);
    add(B.legL, 0, 0, 0.09); add(B.legR, 0, 0, -0.09);
    return -0.012 * walk * Math.abs(s);
  }
  if (v.hero === HERO.TULLY) {
    // Leans back from the barrel, and goes over on the wooden leg at every other step. At rest he strokes his beard and thinks what to build.
    const stroke = now(9, 3) * still, limp = Math.max(0, -s) * walk;
    add(B.torso, -0.09, 0, -limp * 0.13 + 0.015 * Math.sin(t * 1.1) * still); add(B.head, 0.04 + stroke * 0.12, stroke * 0.2, limp * 0.1);
    add(B.armL, 0.08, 0, 0.24); add(B.handL, -0.35); add(B.armR, 0.08 - stroke * 0.75, stroke * 0.75, -0.24); add(B.handR, -0.35 - stroke * (1.45 + 0.14 * Math.sin(t * 5)));
    add(B.legL, 0, 0, 0.06); add(B.legR, 0, 0, -0.06);
    return -limp * 0.035;
  }
  if (v.hero === HERO.GALE) {
    // Upright, long slow strides, arms wide of the cloak. A wet finger goes up to try the wind.
    const try_ = now(9, 3.2) * still;
    add(B.torso, -0.07 - walk * 0.05); add(B.armL, 0.1, 0, 0.16); add(B.armR, 0.1 - try_ * 2.75, 0, -0.16 + try_ * 0.3); add(B.handR, -try_ * 0.2); add(B.head, -try_ * 0.3, try_ * 0.45 * Math.sin(t * 1.3));
    add(B.legL, s * 0.1 * walk); add(B.legR, -s * 0.1 * walk);
    return 0;
  }
  if (v.hero === HERO.SILK) {
    // On the toes and bent low when moving, hands gathered; at rest one hip out, and a tip of the hat.
    const tip = now(11, 2.4) * still;
    add(B.torso, 0.3 * walk + tip * 0.32, 0, 0.05 * still); add(B.head, -0.28 * walk + tip * 0.15, 0.2 * still * Math.sin(t * 0.7));
    add(B.armL, -0.75 * walk + 0.25 * still, 0, 0.3 * still); add(B.handL, -1.15 * walk - 1.35 * still); add(B.armR, -0.75 * walk - tip * 2.15, 0, -0.1 * walk + tip * 0.35); add(B.handR, -1.15 * walk - tip * 1.25);
    add(B.legL, -0.1 * walk, 0, 0.08 * still); add(B.legR, -0.1 * walk - 0.14 * still); add(B.footR, 0.28 * still); add(B.footL, 0.22 * walk); add(B.footR, 0.22 * walk);
    return -0.05 * walk;
  }
  if (v.hero === HERO.SAFFRON) {
    // Rolls from side to side under the pot, hands on hips at rest, and tastes what is on her thumb.
    const taste = now(8, 2.6) * still, sway = Math.sin(t * 1.5) * 0.04 * still + s * 0.11 * walk;
    add(B.torso, -0.08, 0, sway); add(B.head, taste * 0.1, 0, -sway * 0.8 - taste * 0.14);
    add(B.armL, 0.42 * still, 0, 0.62 * still + 0.2 * walk); add(B.handL, -1.2 * still, 0, -0.75 * still);
    add(B.armR, 0.42 * still * (1 - taste) - taste * 1.15, taste * 0.5, -0.62 * still * (1 - taste) - 0.2 * walk); add(B.handR, -1.2 * still - taste * 0.55, 0, 0.75 * still * (1 - taste));
    add(B.legL, 0, 0, 0.09); add(B.legR, 0, 0, -0.09);
    return 0;
  }
  if (v.hero === HERO.MARLOW) {
    // Heavy, wide and slow. At rest she looks out from under her hand for a blow on the water.
    const look = now(10, 3.4) * still, roll = s * 0.07 * walk;
    add(B.torso, 0.05 + 0.06 * walk, 0, roll); add(B.head, -0.05 - look * 0.06, look * 0.7 * Math.sin(t * 0.9), -roll);
    add(B.armL, 0.05, 0, 0.26); add(B.handL, -0.35); add(B.armR, 0.05 - look * 1.5, look * 0.7, -0.26 - look * 0.5); add(B.handR, -0.35 - look * 1.55);
    add(B.legL, 0, 0, 0.11); add(B.legR, 0, 0, -0.11);
    return -0.015 * walk * Math.abs(s);
  }
  if (v.hero === HERO.SMOKE) {
    // He does not fidget, and that is the trouble with him. He stands bowed with his arms hanging, and only the head turns, slowly, to somebody. Walking he glides: nothing of the step gets as far as his shoulders.
    const u = t * 0.16, turn = Math.sin(Math.floor(u) * 2.4) * 0.7, before = Math.sin((Math.floor(u) - 1) * 2.4) * 0.7, k = Math.min(1, (u % 1) / 0.22), e = k * k * (3 - 2 * k), at = before + (turn - before) * e;
    add(B.torso, 0.09 + 0.1 * walk); add(B.head, 0.1 * still - 0.08 * walk, at * still, at * still * 0.18);
    add(B.armL, -0.1 - s * 0.3 * walk, 0, 0.1); add(B.armR, -0.1 + s * 0.3 * walk, 0, -0.1); add(B.handL, -0.22); add(B.handR, -0.22);
    return 0.02 * walk * (1 - Math.abs(s));
  }
  // Juno: one hand on the hip, her weight on one leg and her chin up. Walking, the hips swing. Now and then she turns to whoever sits on the shoulder.
  const look = now(8, 2.4) * still, breath = Math.sin(t * 1.7) * 0.02 * still, sway = Math.sin(t * 0.8) * 0.02 * still;
  add(B.hips, 0, 0.1 * still + s * 0.1 * walk, 0.06 * still + sway + s * 0.05 * walk); add(B.torso, -0.07 * still + breath, -0.12 * still - s * 0.14 * walk, -0.1 * still - sway * 1.6 - s * 0.07 * walk); add(B.head, 0.02 * still - breath, 0.1 * still + look * 0.6, 0.07 * still + look * 0.1);
  add(B.armR, 0.3 * still + s * 0.3 * walk, 0, -0.62 * still - 0.14 * walk); add(B.handR, -1.05 * still - 0.3 * walk, 0, 0.8 * still); add(B.armL, 0.06 * still - s * 0.3 * walk - look * 0.3, 0, 0.16); add(B.handL, -0.3 - look * 0.4);
  add(B.legR, 0.02 * still, 0, -0.07 * still); add(B.legL, -0.16 * still, 0.12 * still, 0.05 * still); add(B.footL, 0.24 * still); add(B.footR, 0.03 * still);
  return -0.012 * still + Math.abs(s) * 0.02 * walk;
}

