import { HERO } from '@dreadmates/shared';
import type { HeroView } from './part.ts';
import { EmberView } from './ember.ts';
import { NixView } from './nix.ts';
import { RookView } from './rook.ts';
import { TullyView } from './tully.ts';

/** Every hero as they are seen, made once. */
export const HERO_VIEWS = (): Partial<Record<number, HeroView>> => ({ [HERO.ROOK]: new RookView(), [HERO.EMBER]: new EmberView(), [HERO.NIX]: new NixView(), [HERO.TULLY]: new TullyView() });
