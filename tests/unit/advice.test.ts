import { describe, expect, it } from 'vitest';
import { HERO, HEROES, MOVES, PAIRS } from '../../shared/src/index.ts';
import { Once, keyWords, pairWords, type Piece } from '../../client/src/advice.ts';

const DT = 1 / 60;
/** A place for news like the game's, and somebody who reads it. */
function reader(pieces: () => (Piece | undefined)[], known = new Set<string>()) {
  const once = new Once((id) => known.has(id), (id) => known.add(id)), o = { shown: '', left: 0, said: [] as string[], quiet: true, known, run };
  function run(seconds: number) { for (let i = 0; i < seconds * 60; i++) { if ((o.left -= DT) <= 0) o.shown = ''; const p = once.step(o.quiet, o.shown, pieces, DT); if (p) { o.said.push(p.id); o.shown = p.text; o.left = 7; } } }
  return o;
}
const a = { id: 'a', text: 'First.' }, b = { id: 'b', text: 'Second.' };

describe('things said once', () => {
  it('are said one after another, and never again', () => {
    const o = reader(() => [a, b]); o.run(60); expect(o.said).toEqual(['a', 'b']); expect([...o.known]).toEqual(['a', 'b']);
    const later = reader(() => [a, b], o.known); later.run(30); expect(later.said).toEqual([]);
  });
  it('wait until it has been calm for a while, and until other news has gone', () => {
    const o = reader(() => [a]); o.quiet = false; o.run(20); expect(o.said).toEqual([]);
    o.quiet = true; o.run(1); expect(o.said).toEqual([]); o.run(3); expect(o.said).toEqual(['a']);
    const p = reader(() => [a]); p.shown = 'We are holed!'; p.left = 5; p.run(5); expect(p.said).toEqual([]); p.run(4); expect(p.said).toEqual(['a']);
  });
  it('are said again if other news swept them away before they could be read, but not after', () => {
    for (const [read, times] of [[1, 2], [5, 1]]) {
      const o = reader(() => [a]); while (!o.said.length) o.run(DT); o.run(read);
      o.shown = 'Raiders to the left!'; o.left = 4; o.run(30); expect(o.said).toHaveLength(times);
    }
  });
});
describe('what is said of a key', () => {
  it('names the key and the move of every hero, each remembered apart, and is short enough to read', () => {
    const all = HEROES.flatMap((h) => [keyWords(h.id, 'Q'), keyWords(h.id, 'X')]).filter((p) => p) as Piece[];
    expect(all).toHaveLength(20); expect(new Set(all.map((p) => p.id)).size).toBe(20);
    for (const p of all) expect(p.text.length).toBeLessThan(140);
    expect(keyWords(HERO.GALE, 'X')!.text).toMatch(new RegExp(`^X  ${MOVES[HERO.GALE].ult.name}`)); expect(keyWords(0, 'Q')).toBeUndefined();
  });
});
describe('what is said of a pair', () => {
  it('is said to both of them, whichever is which, and to nobody else', () => {
    const ours = pairWords(HERO.GALE, [HERO.EMBER]); expect(ours.map((p) => p.id)).toEqual(['+fanned']); expect(pairWords(HERO.EMBER, [HERO.GALE])).toEqual(ours);
    expect(ours[0].text).toContain('Tempest and Ember'); expect(ours[0].text).toContain(PAIRS.find((p) => p.id === 'fanned')!.line);
    expect(pairWords(HERO.JUNO, [HERO.GALE, HERO.EMBER])).toEqual([]); expect(pairWords(HERO.GALE, [])).toEqual([]);
    for (const p of PAIRS) expect(pairWords(p.heroes[0], [p.heroes[1]])[0].text.length).toBeLessThan(150);
  });
});
