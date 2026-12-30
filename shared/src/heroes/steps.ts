import type { PlayerInput, PlayerState } from '../player.ts';
import { HERO } from '../heroes.ts';
import { nix } from './nix.ts';
import { rook } from './rook.ts';
import { silk } from './silk.ts';

/** What a hero's own ability does in the shared step, so that their hand answers at once. Everything in it must be there on `PlayerState`. All of it is optional. */
export interface HeroStep {
  /** The key has gone down with a charge ready. Call `spend` if it came to something here; otherwise the server says so. */
  begin?(p: PlayerState, i: PlayerInput): void;
  /** The key has gone down again with every charge spent. True if that means something to them now. */
  again?(p: PlayerState, i: PlayerInput): boolean;
  /** Every step in which `knack` is above 0, in place of counting it down. */
  during?(p: PlayerState, i: PlayerInput): void;
  /** Are they still going the way they were thrown, with little say in it? */
  flies?(p: PlayerState): boolean;
}
export const STEPS: Readonly<Partial<Record<number, HeroStep>>> = { [HERO.ROOK]: rook, [HERO.NIX]: nix, [HERO.SILK]: silk };
