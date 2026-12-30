import { BTN, FRAME, HAVEN, ISLANDS, LAIR, LOAD, LOST, BODIES, ROCKS, WORLD_RADIUS, isBucket, onFoe, onShip, type PlayerInput } from '@dreadmates/shared';
import type { PlayerSchema } from './schema.ts';

/** Room she needs round her, beyond the thing itself, and how far off a raider must be. */
const CLEAR = { rock: 35, isle: 25, lair: 90, edge: 140, foe: 180, swimmer: 40 } as const;
type Spot = { x: number; z: number };

/** How near the surface somebody floats rather than dives. */
const FLOATING = -2.6;
/** Metres to spare at a point, counting every rock, shore and raider. Below zero is too close to one. */
export function room(x: number, z: number, foes: readonly Spot[] = []): number {
  let n = WORLD_RADIUS - CLEAR.edge - Math.hypot(x, z);
  for (const r of ROCKS) n = Math.min(n, Math.hypot(r.x - x, r.z - z) - r.r - CLEAR.rock);
  for (const i of ISLANDS) n = Math.min(n, Math.hypot(i.x - x, i.z - z) - i.r * 1.2 - HAVEN - (i.id === LAIR.id ? CLEAR.lair : CLEAR.isle));
  for (const foe of foes) n = Math.min(n, Math.hypot(foe.x - x, foe.z - z) - CLEAR.foe);
  return n;
}
/** Where the next ship lies: open water some way off from where the last one went down, and no further than need be from anyone waiting. */
export function nextBerth(from: Spot, waiting: readonly Spot[], foes: readonly Spot[], random: () => number): { x: number; z: number; heading: number } {
  const far = waiting.length ? LOST.waiting : LOST.far, turn = random() * 6.283;
  let best = -Infinity, x = from.x, z = from.z;
  // Round the compass at a few distances. The first with room for her will do; failing that, whichever has the most.
  for (let i = 0; i < 48; i++) {
    const out = i < 32 ? LOST.near + 8 + random() * (far - LOST.near - 16) : LOST.near + 8 + random() * (LOST.far - LOST.near - 16);
    const g = turn + i * 2.4, tx = from.x + Math.sin(g) * out, tz = from.z + Math.cos(g) * out;
    let n = room(tx, tz, foes);
    for (const p of waiting) n = Math.min(n, Math.hypot(p.x - tx, p.z - tz) - CLEAR.swimmer);
    if (n > best) { best = n; x = tx; z = tz; }
    if (n >= 0) break;
  }
  // Pointed at whoever waits, or out to sea.
  const to = waiting[0] ?? { x: 0, z: 0 };
  return { x, z, heading: waiting.length || Math.hypot(x, z) > 500 ? Math.atan2(to.x - x, to.z - z) : Math.atan2(x, z) };
}

/** What everyone was doing when the ship was lost, as far as it decides who wakes on the next one. */
export class Castaways {
  /** Seconds since each slot last touched a key, and for how long each has held F to give up. */
  private quiet = new Float32Array(BODIES);
  private held = new Float32Array(BODIES);
  private armed: boolean[] = Array(BODIES).fill(false);

  fresh(slot: number): void { this.quiet[slot] = this.held[slot] = 0; this.armed[slot] = false; }
  /** Every step, whether or not anything has been heard from them. */
  wait(dt: number): void { for (let i = 0; i < BODIES; i++) this.quiet[i] += dt; }
  /** Every input. Looking round is not doing something. */
  hear(slot: number, i: PlayerInput, dt: number): void {
    if (i.mx || i.mz || i.buttons) this.quiet[slot] = 0;
    if (!(i.buttons & BTN.USE)) { this.armed[slot] = false; this.held[slot] = 0; }
    else if (this.armed[slot]) this.held[slot] += dt;
  }
  /** They have pressed F with nothing nearer to hand than the ship they were left behind by. */
  arm(slot: number): void { this.armed[slot] = true; this.held[slot] = 0; }
  giving(slot: number): boolean { return this.armed[slot]; }
  /** Held for long enough. It waits here for as long as there is no ship to wake on. */
  gaveUp(slot: number): boolean { return this.armed[slot] && this.held[slot] >= LOST.give; }

  /**
   * The next ship has come: does this one wake aboard her? Whoever went down with the last one does, and whoever is
   * knocked out, has given up, or floats with nothing in hand and no key touched. Everyone else stays just where they are.
   */
  wakes(p: PlayerSchema, hp: number): boolean {
    // Bo and his mates are the ship's own: without them there is nobody to bring her to anyone.
    if (p.bot || onShip(p.frame) || hp <= 0 || this.gaveUp(p.slot)) return true;
    if (onFoe(p.frame) || p.frame === FRAME.LAND) return false;
    return p.load === LOAD.NONE || isBucket(p.load) ? p.y > FLOATING && this.quiet[p.slot] >= LOST.idle : false;
  }
}
