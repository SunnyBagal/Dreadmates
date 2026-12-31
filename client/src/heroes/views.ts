import { HERO } from '@dreadmates/shared';
import type { Env } from '../scene/env.ts';
import type { HeroView } from './part.ts';
import { EmberView } from './ember.ts';
import { GaleView } from './gale.ts';
import { JunoView } from './juno.ts';
import { MarlowView } from './marlow.ts';
import { NixView } from './nix.ts';
import { RookView } from './rook.ts';
import { SaffronView } from './saffron.ts';
import { SilkView } from './silk.ts';
import { TullyView } from './tully.ts';
import { SmokeView } from './smoke.ts';

/** Every hero as they are seen, made once. */
export const HERO_VIEWS = (env: Env): Partial<Record<number, HeroView>> => ({ [HERO.ROOK]: new RookView(), [HERO.EMBER]: new EmberView(), [HERO.NIX]: new NixView(), [HERO.TULLY]: new TullyView(), [HERO.GALE]: new GaleView(env), [HERO.SILK]: new SilkView(env), [HERO.SAFFRON]: new SaffronView(env), [HERO.JUNO]: new JunoView(env), [HERO.MARLOW]: new MarlowView(), [HERO.SMOKE]: new SmokeView() });
