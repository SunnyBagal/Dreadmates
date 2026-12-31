import { describe, expect, test } from 'vitest';
import { BO } from '@dreadmates/shared';
import { sideOf, stillNews, watcher, type Hand } from '../../client/src/lookout.ts';

describe('the lookout', () => {
  test('says left and right as the ship points', () => {
    // Heading 0 is up the z axis, and turning left turns towards x.
    const ship = { x: 10, z: -5, heading: 0 };
    expect(sideOf(ship, 10, 95)).toBe('ahead'); expect(sideOf(ship, 10, -105)).toBe('behind');
    expect(sideOf(ship, 110, -5)).toBe('left'); expect(sideOf(ship, -90, -5)).toBe('right');
    // Turned to face what was on her left, it is ahead.
    expect(sideOf({ ...ship, heading: Math.PI / 2 }, 110, -5)).toBe('ahead');
    expect(sideOf({ ...ship, heading: Math.PI / 2 }, 10, 95)).toBe('right');
    // All the way round there is an answer, and never more than the four.
    const seen = new Set<string>(); for (let a = 0; a < 6.28; a += 0.05) seen.add(sideOf(ship, 10 + Math.sin(a) * 80, -5 + Math.cos(a) * 80));
    expect(seen.size).toBe(4);
  });
  test('it is whoever stands on that side who calls', () => {
    const at = (slot: number, x: number, z: number, y = 1.5): Hand => ({ slot, hero: slot + 1, x, y, z });
    const crew = [at(1, 2, 0), at(2, -2, 1), at(BO, 0, -5)];
    expect(watcher(crew, 'left')!.slot).toBe(1); expect(watcher(crew, 'right')!.slot).toBe(2);
    expect(watcher([at(1, 2, 6), at(2, 2, -6)], 'behind')!.slot).toBe(2);
    // From the masthead she sees furthest.
    expect(watcher([at(1, 1, 0), at(2, 0, 0, 11)], 'left')!.slot).toBe(2);
    // Nobody on that side: whoever is nearest to it. Bo only when he is alone.
    expect(watcher([at(1, 2, 0), at(BO, -2, 0)], 'right')!.slot).toBe(1);
    expect(watcher([at(BO, 0, -5)], 'left')!.slot).toBe(BO);
    expect(watcher([], 'left')).toBeUndefined();
  });
});

describe('word of raiders from the server', () => {
  test('is called by a page that has not seen them, and not again by one that just has', () => {
    expect(stillNews([-99, -99], 50, 1)).toEqual({ first: true, two: false });
    expect(stillNews([49.8, -99], 50, 1)).toEqual({ first: false, two: false });
    // Told of the last one, who has long gone since, though we were ready to wait for her for a while.
    expect(stillNews([95, -99], 150, 1)).toEqual({ first: true, two: false });
  });
  test('says that there are two, unless both were seen, for then that was said too', () => {
    expect(stillNews([-99, -99], 50, 2)).toEqual({ first: true, two: true });
    expect(stillNews([49.8, -99], 50, 2)).toEqual({ first: false, two: true });
    expect(stillNews([49.8, 49.9], 50, 2)).toEqual({ first: false, two: false });
  });
});
