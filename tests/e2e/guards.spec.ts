import { expect, test, type Page } from '@playwright/test';
import { ACT, EYE, GUARDS, GUARD_POSTS, HOARD_AT, LAIR, LAIR_AT, LOOT, RIFLE, SHIPS, berthOf, groundHeight } from '../../shared/src/index.ts';
import { open, self, send } from './helpers.ts';

declare const window: any;
const hoard = (p: Page) => p.evaluate((kind) => { const a = [...window.__dm.net().voyage.loot].find((x: any) => x.kind === kind); return a && { by: a.by, frame: a.frame, x: a.x, z: a.z }; }, LOOT.HOARD);
/** They are only sent to those near enough to see them, so wait until they are. */
const acts = async (p: Page) => (await p.waitForFunction(() => window.__dm.net().room.state.guards?.length > 0)) && p.evaluate(() => [...window.__dm.net().room.state.guards].map((g: any) => g.act) as number[]);

test('whoever lifts the hoard wakes its guardians, falls, and wakes aboard with the hoard left ashore', async ({ browser }) => {
  test.setTimeout(100_000);
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568&storm=0', faults);
  const berth = berthOf(LAIR, SHIPS[0].beam);
  await send(p, { at: [berth.x, berth.z, 0], land: [HOARD_AT.x - 1.3, HOARD_AT.z] });
  // Asleep until something is done about it.
  expect((await acts(p)).every((a) => a === ACT.ASLEEP)).toBe(true);
  await p.evaluate(([x, z]) => { const d = window.__dm; setInterval(() => { const s = d.self(); if (s.frame === 2000 && !s.load) { d.controls.yaw = Math.atan2(x - s.x, z - s.z); d.controls.pitch = -0.4; } }, 50); }, [HOARD_AT.x, HOARD_AT.z]);
  await expect(p.locator('#prompt')).toContainText('Lift the hoard', { timeout: 10000 });
  await p.keyboard.press('f');
  await expect.poll(async () => (await self(p)).load).toBe(LOOT.HOARD);
  await expect.poll(async () => (await acts(p)).every((a) => a !== ACT.ASLEEP)).toBe(true);
  // Nobody fights back, so they win, and by their own blows.
  await expect.poll(() => p.evaluate(() => { const n = window.__dm.net(); return n.room.state.hp[n.slot]; }), { timeout: 25000 }).toBe(0);
  await expect.poll(async () => { const s = await self(p); return { frame: s.frame, load: s.load }; }, { timeout: 10000 }).toEqual({ frame: 0, load: 0 });
  const left = await hoard(p);
  expect(left).toMatchObject({ by: 0, frame: 2000 });
  expect(Math.hypot(left.x - LAIR_AT.x, left.z - LAIR_AT.z)).toBeLessThan(LAIR.r);
  await expect.poll(() => p.evaluate(() => { const n = window.__dm.net(); return n.room.state.hp[n.slot]; })).toBe(100);
  // They lose interest and go back to sleep beside it.
  await expect.poll(async () => (await acts(p)).every((a) => a === ACT.ASLEEP), { timeout: 45000 }).toBe(true);
  expect(faults).toEqual([]);
});

test('a rifle ball bites a sleeping guardian, and wakes it', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568&storm=0', faults);
  const berth = berthOf(LAIR, SHIPS[0].beam), g = GUARD_POSTS[1], x = g.x + Math.sin(g.yaw) * 9, z = g.z + Math.cos(g.yaw) * 9;
  await send(p, { at: [berth.x, berth.z, 0], land: [x, z] });
  await expect.poll(async () => (await self(p)).frame).toBe(2000);
  await p.keyboard.press('4');
  const rise = groundHeight(g.x, g.z) + 0.9 - groundHeight(x, z) - EYE;
  await p.evaluate(([yaw, pitch]) => { const d = window.__dm; setInterval(() => { d.controls.yaw = yaw; d.controls.pitch = pitch; }, 10); }, [g.yaw + Math.PI, Math.atan2(rise, 9)]);
  // A shot while the rifle still comes up does not count, so wait until it is in hand and the aim has settled.
  await expect.poll(async () => { const s: any = await self(p); return s.item === 3 && s.wait === 0; }).toBe(true);
  await p.waitForTimeout(600);
  expect((await acts(p))[1]).toBeLessThan(ACT.WAKING);
  await p.evaluate(() => { window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); });
  await expect.poll(async () => (await acts(p))[1]).toBeGreaterThanOrEqual(ACT.WAKING);
  expect(await p.evaluate(() => window.__dm.net().room.state.guards[1].hp)).toBeCloseTo(1 - RIFLE.damage / GUARDS[g.kind].health, 1);
  expect(faults).toEqual([]);
});
