import { describe, expect, test } from 'vitest';
import { SKULL_PATHS } from '../../client/src/skulls.ts';
import { DEFAULT_FLAG, FLAG_BADGES, FLAG_COLOURS, FLAG_NAME, FLAG_OFFERED, FLAG_SKULLS, FLAG_TEXT, RAIDER_FLAGS, flagContrast, flagName, randomFlag, readFlag, rng, writeFlag, type Flag } from '@dreadmates/shared';

const plain: Flag = { pattern: 0, ground: 0, second: 1, ink: 2, badge: 1, size: 1, place: 0, cut: 0, name: 'The Salted Crows' };

describe('a flag as text', () => {
  test('comes back as it went, however it was made', () => {
    const r = rng(4);
    for (let i = 0; i < 2000; i++) { const f = randomFlag(r); expect(readFlag(writeFlag(f))).toEqual(f); }
    for (const t of [DEFAULT_FLAG, ...RAIDER_FLAGS]) { expect(readFlag(t)).toBeDefined(); expect(t).not.toContain('--'); }
  });
  test('anything that is not exactly a flag is refused', () => {
    const good = writeFlag(plain);
    expect(good).toBe('1-0-0-1-2-1-1-0-0:The Salted Crows');
    for (const bad of [undefined, null, 7, {}, [good], '', ':', good.slice(1), `2${good.slice(1)}`, ` ${good}`, `${good} `, good.replace('1-0', '1-99'), good.replace('1-0', '1--1'), good.replace('1-0', '1-0.5'), good.replace('1-0', '1-00'), good.replace('1-0', '1-1e0'), good.replace('1-0', '1-0x1'), good.replace(':', '-0:'), good.replace('-0:', ':'),
      `${good}<b>`, good.replace('Salted', '<img src=x onerror=alert(1)>'), good.replace(' Salted', '\nSalted'), good.replace(' Salted', '\u202eSalted'), `${good}${'x'.repeat(FLAG_NAME)}`, 'x'.repeat(1e6), `1-0-0-1-2-1-1-0-0:${'x'.repeat(1e6)}`]) expect(readFlag(bad), String(bad).slice(0, 60)).toBeUndefined();
  });
  test('numbers that are no choice at all are written as ones that are', () => {
    expect(readFlag(writeFlag({ ...plain, pattern: NaN, ground: -4, second: 1e9, ink: 2.4, badge: Infinity }))).toMatchObject({ pattern: 0, ground: 0, second: FLAG_COLOURS.length - 1, ink: 2, badge: 0 });
  });
});

test('a name keeps its letters and loses what could harm or sprawl', () => {
  expect(flagName('  Anne’s   Folly ')).toBe("Anne's Folly");
  expect(flagName('Ωmega Ñandú 海賊')).toBe('Ωmega Ñandú 海賊');
  expect(flagName('a\u0301')).toBe('á');
  expect(flagName(`Z${'\u0321\u0322\u0334'.repeat(30)}algo`)).toBe('Zalgo');
  expect(flagName('🏴‍☠️ <i>&amp;')).toBe('i&amp');
  // Wide letters are two units each, and must never be cut in half.
  const wide = flagName('𝒜'.repeat(50));
  expect([...wide].length).toBe(FLAG_NAME);
  expect(writeFlag({ ...plain, pattern: 13, ground: 11, second: 11, ink: 11, badge: 16, name: wide }).length).toBeLessThanOrEqual(FLAG_TEXT);
  expect(readFlag(writeFlag({ ...plain, name: wide }))!.name).toBe(wide);
});

describe('the skulls', () => {
  test('come after every older badge, so old flags stay as they were', () => {
    expect(FLAG_BADGES.slice(0, FLAG_SKULLS)).toEqual(['None', 'Skull', 'Crossed blades', 'Kraken', 'Hourglass', 'Anchor', 'Ship', 'Hook', 'Wheel', 'Crown', 'Crab', 'Whale', 'Pierced heart', 'Key', 'Lantern', 'Moon and star', 'Bottle']);
    expect(new Set(FLAG_BADGES).size).toBe(FLAG_BADGES.length);
  });
  test('each can be sent as text, and one past the last cannot', () => {
    for (let badge = FLAG_SKULLS; badge < FLAG_BADGES.length; badge++) expect(readFlag(writeFlag({ ...plain, badge }))).toMatchObject({ badge });
    expect(readFlag(writeFlag(plain).replace('1-0-0-1-2-1-', `1-0-0-1-2-${FLAG_BADGES.length}-`))).toBeUndefined();
  });
  test('each has a drawing of its own that stays within its badge', () => {
    expect(SKULL_PATHS.length).toBe(FLAG_BADGES.length - FLAG_SKULLS);
    expect(new Set(SKULL_PATHS.map((s) => s.ink)).size).toBe(SKULL_PATHS.length);
    for (const [i, s] of SKULL_PATHS.entries()) for (const d of [s.ink, s.rim, s.bone]) if (d !== undefined) {
      expect(d, FLAG_BADGES[FLAG_SKULLS + i]).toMatch(/^(M[-\d ]+([lcL][-\d ]+)+z)+$/);
      for (const [, x, y] of d.matchAll(/M(-?\d+) ?(-?\d+)/g)) expect(Math.max(Math.abs(Number(x)), Math.abs(Number(y)))).toBeLessThanOrEqual(545);
    }
  });
});

test('a flag by chance can always be read, and they differ', () => {
  const r = rng(11), seen = new Set<string>(), badges = new Set<number>();
  for (let i = 0; i < 1500; i++) {
    const f = randomFlag(r);
    seen.add(writeFlag({ ...f, name: '' })); badges.add(f.badge);
    expect(flagContrast(f.ink, f.ground)).toBeGreaterThan(3.8);
    if (f.pattern) { expect(flagContrast(f.ink, f.second)).toBeGreaterThan(3.4); expect(f.second).not.toBe(f.ground); }
    expect(f.badge).toBeGreaterThan(0);
  }
  expect(seen.size).toBeGreaterThan(1200);
  // Every badge on offer turns up, and none of the retired ones.
  expect([...badges].sort((a, b) => a - b)).toEqual(FLAG_OFFERED.slice(1).sort((a, b) => a - b));
});

test('five badges are no longer offered, but a flag made with one still flies', () => {
  const gone = ['Crown', 'Key', 'Lantern', 'Moon and star', 'Bottle'];
  expect(FLAG_OFFERED.map((i) => FLAG_BADGES[i]).filter((n) => gone.includes(n))).toEqual([]);
  expect(FLAG_OFFERED.length).toBe(FLAG_BADGES.length - gone.length);
  expect(new Set(FLAG_OFFERED).size).toBe(FLAG_OFFERED.length);
  // Skulls come first.
  expect(FLAG_OFFERED.slice(0, 2 + FLAG_BADGES.length - FLAG_SKULLS).slice(1).every((i) => FLAG_BADGES[i] === 'Skull' || i >= FLAG_SKULLS)).toBe(true);
  for (const n of gone) { const badge = FLAG_BADGES.indexOf(n as typeof FLAG_BADGES[number]); expect(readFlag(writeFlag({ ...plain, badge }))).toMatchObject({ badge }); }
});
