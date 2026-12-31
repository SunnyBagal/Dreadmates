import { describe, expect, it } from 'vitest';
import { GOOD, brawl, type Result } from './brawl.ts';
import { lair, type Lair } from './lair.ts';

/** Each fight is a test of its own, for thirty in one test ran past three minutes on a busy Mac. The last test judges them all. */
describe('mates take a good player clearly further on the black island than they get alone, and seldom win it', () => {
  const crew: Lair[] = [], alone: Result[] = [];
  it.each(Array.from({ length: 20 }, (_, i) => i + 1))('fight %i with three mates', (seed) => { crew.push(lair(seed, 3, GOOD)); });
  it.each(Array.from({ length: 10 }, (_, i) => i + 1))('fight %i alone', (seed) => { alone.push(brawl(1, seed, GOOD)); });
  it('judged over all of them', () => {
    expect(crew).toHaveLength(20); expect(alone).toHaveLength(10);
    const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length, wins = crew.filter((o) => o.won).length;
    expect(alone.some((o) => o.won)).toBe(false);
    // Over 60 fights a crew brings the guardian 0.42 further down. Twenty with and ten without wander by 0.08 of that, so
    // this allows two such steps. It was 0.35 while the slower rifle left somebody alone with next to nothing done.
    expect(mean(crew.map((o) => o.least))).toBeLessThan(mean(alone.map((o) => o.health)) - 0.25);
    // About one in four, over many more fights than these. One fight says little, and ten not much more.
    expect(wins).toBeLessThan(9);
  });
});
