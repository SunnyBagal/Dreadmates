import type { Look } from './bones.ts';
import { Clay } from './clay.ts';
import { FIVE } from './five.ts';
import { OTHERS } from './others.ts';

/** Who has a body sculpted whole, by look. */
const MAKERS: Record<number, (c: Clay, K: Look) => void> = { ...FIVE, ...OTHERS };
export const sculpted = (who: number): boolean => who in MAKERS;
export function sculpt(who: number, K: Look): ReturnType<Clay['build']> { const c = new Clay(); MAKERS[who](c, K); return c.build(); }
