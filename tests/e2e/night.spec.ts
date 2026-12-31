import { expect, type Page } from '@playwright/test';
import { LOOT, hourAt } from '@dreadmates/shared';
import { open, outToSea, send, test } from './helpers.ts';

declare const window: any;
/** What is really drawn: hidden parents count. */
const drawn = (p: Page, part: string) => p.evaluate((k) => { const o = window.__dm.parts()[k]; let n = 0; const walk = (x: any) => { if (!x.visible) return; if (x.isMesh) n++; x.children.forEach(walk); }; walk(o); return n; }, part);
const dark = (p: Page) => p.evaluate(() => window.__dm.env.dark);
const clock = (p: Page) => p.evaluate(() => window.__dm.net().timeline.now[0]);

test('night falls for everyone at once, hides what is far, and shows it again by day', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2568&hour=12', faults);
  await outToSea(a);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2568`, faults);
  expect(await dark(a)).toBe(0);
  await send(a, { holdFire: true, foe: { far: 300, bearing: 0, heading: 0 } });
  await expect.poll(() => drawn(a, 'enemy')).toBeGreaterThan(5);
  expect(await drawn(a, 'islands')).toBeGreaterThan(0);
  const sea = await drawn(a, 'ocean');
  // A barrel adrift, well inside what the day shows and well outside what the night does.
  const gulls = await drawn(a, 'loot'), ship = await a.evaluate(() => ({ x: window.__dm.pose.x, z: window.__dm.pose.z }));
  await send(a, { afloat: [LOOT.BARREL, ship.x + 180, ship.z] });
  await expect.poll(() => drawn(a, 'loot')).toBe(gulls + 1);

  await send(a, { hour: 23, foe: { far: 300, bearing: 0, heading: 0 } });
  for (const p of [a, b]) await expect.poll(() => dark(p)).toBe(1);
  const [ta, tb] = await Promise.all([clock(a), clock(b)]);
  expect(Math.abs(ta - tb)).toBeLessThan(0.5);
  expect(hourAt(ta)).toBeGreaterThan(22.9);
  // She is out there, but nobody can see her, and nothing of her is drawn.
  await expect.poll(() => drawn(a, 'enemy')).toBe(0);
  // Of all the islands only the burning mountain's smoke, lit from below: it is steered by at night.
  expect(await drawn(a, 'islands')).toBe(1);
  await expect.poll(() => drawn(a, 'loot')).toBe(0);
  // Only the two inner rings of sea: the rest lies beyond the dark.
  expect(sea).toBe(4);
  expect(await drawn(a, 'ocean')).toBe(2);
  await send(a, { foe: { far: 60, bearing: 0, heading: 0 } });
  await expect.poll(() => drawn(a, 'enemy')).toBeGreaterThan(5);

  await send(a, { hour: 9 });
  await expect.poll(() => dark(b)).toBe(0);
  await expect.poll(() => drawn(b, 'islands')).toBeGreaterThan(0);
  expect(faults).toEqual([]);
});
