export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
/** State goes out every other tick. */
export const PATCH_MS = 1000 / 30;
export const GRAVITY = 17;
export const PORT = 2567;
export const ROOM = 'voyage';
export const MAX_CREW = 4;
/** Bo has a body of his own, after the crew's four places, and never takes one of theirs. Anything kept by slot needs room for him too. */
export const BO = MAX_CREW, BODIES = MAX_CREW + 1;
export const WORLD_RADIUS = 1100;

/**
 * Which space a player's x/y/z are measured in. The gap between values is deliberate:
 * the reconciler sees a frame change as a 1000-unit jump and cuts instead of gliding.
 */
export const FRAME = { SHIP: 0, WATER: 1000, LAND: 2000, /** The decks of the two raiders there can be, each in her own space. */ FOE: 3000, FOE2: 4000 } as const;
/** How many raiders there can be at once, and how many men each has on deck. */
export const FOES = 2, FOE_MEN = 4;
/** The deck of raider `id`, and which raider's deck a frame is: -1 for none. */
export const foeFrame = (id: number): number => (id ? FRAME.FOE2 : FRAME.FOE);
export const foeOf = (frame: number): number => (frame === FRAME.FOE ? 0 : frame === FRAME.FOE2 ? 1 : -1);
/** Shots and blows by raiders come from slots below zero: -1 is the first man of the first raider. `foeMan` undoes it. */
export const manSlot = (id: number, man: number): number => -1 - id * FOE_MEN - man;
export const foeMan = (slot: number): { id: number; man: number } => ({ id: Math.floor((-1 - slot) / FOE_MEN), man: (-1 - slot) % FOE_MEN });
/** Aboard our own ship, aboard a raider, or on either deck. Ask these instead of `!== FRAME.SHIP`, which also means ashore, swimming and aboard her. */
export const onShip = (frame: number): boolean => frame === FRAME.SHIP;
export const onFoe = (frame: number): boolean => frame === FRAME.FOE || frame === FRAME.FOE2;
export const onDeck = (frame: number): boolean => frame === FRAME.SHIP || onFoe(frame);

export const BTN = { JUMP: 1, USE: 2, FIRE: 4, MEND: 8, EAT: 16, /** Reload the gun in hand. */ LOAD: 32, /** The hero's own ability. */ ABILITY: 64, /** Go under while swimming. */ DIVE: 128 } as const;

/** More buttons, sent as `hands`: `buttons` is full. */
export const HANDS = { /** The blade is up to turn a blow. */ GUARD: 1, /** The hero's ultimate, on X. */ ULT: 2, /** Every bit in use. The server ignores the rest. */ all: 3 } as const;

/** What a player has out. Number keys choose it, starting from 1 for empty hands. */
export const ITEM = { HANDS: 0, SWORD: 1, PISTOL: 2, RIFLE: 3, /** The spyglass. */ GLASS: 4 } as const;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const approach = (v: number, target: number, step: number): number =>
  v < target ? Math.min(v + step, target) : Math.max(v - step, target);
export const wrapAngle = (a: number): number => {
  const t = (a + Math.PI) % (Math.PI * 2);
  return (t < 0 ? t + Math.PI * 2 : t) - Math.PI;
};

/** Seeded generator, so a test world is the same every time. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
