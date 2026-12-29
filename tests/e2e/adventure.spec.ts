// Named to run first: it is the longest test, and the others then run beside it.
import { expect, test, type Page } from '@playwright/test';
import { ISLANDS, SHIPS, SHOP, TRADER_AT, berthOf, digSite } from '../../shared/src/index.ts';
import { open, self, send } from './helpers.ts';

declare const window: any;
const [, TREASURE, TRADER] = ISLANDS;
const voyage = (p: Page) => p.evaluate(() => { const v = window.__dm.net().voyage; return { gold: v.gold, food: v.food, trip: v.voyage, chest: { by: v.loot[0].by, frame: v.loot[0].frame, deep: v.loot[0].deep, x: v.loot[0].x, z: v.loot[0].z } }; });
/** Look along a world direction, whatever we are standing on. */
const look = (p: Page, yaw: number) => p.evaluate((y) => { const d = window.__dm; d.controls.yaw = y - (d.self().frame === 0 ? d.pose.heading : 0); }, yaw);
/** Walk or swim to a place with the real keys, turning to face it as a player would, until close or until `done`. */
async function walk(p: Page, x: number, z: number, near: number, done = ''): Promise<void> {
  await p.evaluate(([x, z]) => {
    const w = window as any;
    clearInterval(w.steering);
    w.steering = setInterval(() => { const d = w.__dm, s = d.memory[d.net().slot].feet; d.controls.yaw = Math.atan2(x - s.x, z - s.z) - (d.self().frame === 0 ? d.pose.heading : 0); }, 30);
  }, [x, z]);
  await p.keyboard.down('w');
  await p.waitForFunction(([x, z, near, done]) => { const d = window.__dm, s = d.memory[d.net().slot].feet; return done ? d.handy().act === done : Math.hypot(x - s.x, z - s.z) < near; }, [x, z, near, done] as const, { timeout: 25000 })
    .catch(async () => { await p.screenshot({ path: 'test-results/stuck.png' }); throw new Error(`stuck on the way to ${x} ${z}: ${await p.evaluate(() => { const d = window.__dm; return JSON.stringify({ ...d.self(), act: d.handy().act, feet: d.memory[d.net().slot].feet, pose: d.pose }); })}`); });
  await p.keyboard.up('w');
  await p.evaluate(() => clearInterval((window as any).steering));
}
/** What lies in the pit, or came out of it. */
const pit = (p: Page) => p.evaluate(() => [0, 1, 2].map((i) => { const a = window.__dm.net().voyage.loot[i]; return { kind: a.kind, x: a.x, z: a.z, deep: a.deep, by: a.by, frame: a.frame }; }));
/** Walk up to one of the finds, look at it and pick it up. */
async function lift(p: Page, i: number): Promise<void> {
  const a = (await pit(p))[i], at = await p.evaluate(() => { const f = window.__dm.memory[window.__dm.net().slot].feet; return { x: f.x, z: f.z }; });
  if (Math.hypot(a.x - at.x, a.z - at.z) > 1.3) await walk(p, a.x, a.z, 1.1);
  await p.evaluate(([x, z]) => { const d = window.__dm, f = d.memory[d.net().slot].feet; d.controls.yaw = Math.atan2(x - f.x, z - f.z); }, [a.x, a.z]);
  await p.waitForFunction((i) => window.__dm.handy().act === 'lift' && window.__dm.handy().item === i, i);
  await expect(p.locator('#prompt')).toContainText(i ? /Lift|Pick up/ : 'Lift the chest');
  await p.keyboard.press('f');
  await expect.poll(async () => (await pit(p))[i].by).toBe((await p.evaluate(() => window.__dm.net().slot)) + 1);
}
/** Carry it to the ship, up her side, and set it down on deck. */
async function stow(p: Page, x: number): Promise<void> {
  const at = await p.evaluate(() => ({ x: window.__dm.pose.x, z: window.__dm.pose.z }));
  await walk(p, at.x, at.z, 2, 'climb');
  await p.keyboard.press('f');
  await expect.poll(async () => { const s = await self(p); return s.frame === 0 && s.station === 0 && s.grounded; }, { timeout: 8000 }).toBe(true);
  // Clear of the ladder, behind the mast.
  await pace(p, x * Math.sign((await self(p)).x), -2.2);
  await p.keyboard.press('f');
  await expect.poll(async () => (await self(p)).load).toBe(0);
}
/** The same, to a spot on the deck, given in the ship's own terms. */
const pace = async (p: Page, x: number, z: number, near = 0.45): Promise<void> => {
  const to = await p.evaluate(([x, z]) => { const s = window.__dm.pose, c = Math.cos(s.heading), n = Math.sin(s.heading); return { x: s.x + x * c + z * n, z: s.z - x * n + z * c }; }, [x, z]);
  await walk(p, to.x, to.z, near);
};
const bo = (p: Page) => p.locator('#bo');

test('two friends join by link, sail out, dig up all three finds together, and sell them at the stall', async ({ browser }) => {
  test.setTimeout(180_000);
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2568', faults);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2568`, faults);
  await expect.poll(() => a.evaluate(() => window.__dm.net().room.state.players.size)).toBe(2);
  await expect(a.locator('#task')).toContainText('Find the treasure');
  // The note says its piece for four seconds and goes. The gold mark on the compass stays.
  await expect(a.locator('#task')).toBeHidden({ timeout: 8000 });
  await expect(a.locator('#goal-line')).toBeVisible();
  await expect(b.locator('#task')).toContainText('Gullbone Isle');

  // Look at the island and press T: Bo casts off and leaves harbour by himself.
  await send(a, { site: 0 });
  const from = await a.evaluate(() => ({ x: window.__dm.pose.x, z: window.__dm.pose.z }));
  await look(a, Math.atan2(TREASURE.x - from.x, TREASURE.z - from.z));
  await a.keyboard.press('t');
  await expect(bo(a)).toContainText('Gullbone Isle');
  await expect.poll(() => a.evaluate((f) => Math.hypot(window.__dm.pose.x - f.x, window.__dm.pose.z - f.z), from), { timeout: 25000 }).toBeGreaterThan(20);

  // Skip the open water, which the unit tests sail in full, and let Bo bring her in.
  const berth = berthOf(TREASURE, SHIPS[0].beam), quay = berthOf(TRADER, SHIPS[0].beam);
  await send(a, { at: [berth.x + 4, berth.z + 42, Math.PI], speed: 5 });
  await a.waitForTimeout(400);
  await look(a, Math.atan2(TREASURE.x - berth.x - 4, TREASURE.z - berth.z - 42));
  await a.keyboard.press('t');
  await expect(bo(a)).toContainText('coming alongside', { timeout: 15000 });
  await expect(bo(a)).toContainText('waiting', { timeout: 40000 });
  await expect(a.locator('#task')).toContainText('The map marks an X beside the old wreck');

  // Over the side and up the beach, on foot.
  const x = digSite(0);
  await a.keyboard.down('Space'); await b.keyboard.down('Space');
  await Promise.all([walk(a, x.x, x.z, 1.5), walk(b, x.x, x.z + 1, 1.5)]);
  await a.keyboard.up('Space'); await b.keyboard.up('Space');
  expect((await self(a)).frame).toBe(2000);
  await expect(a.locator('#prompt')).toContainText('Hold to dig');
  await a.keyboard.down('f'); await b.keyboard.down('f');
  await expect.poll(async () => (await voyage(b)).chest.deep, { timeout: 9000 }).toBe(false);
  // Neither lets go. The next find comes up, and then the last.
  await expect(b.locator('#task')).toContainText('Keep digging');
  await expect.poll(async () => (await pit(b)).map((o) => o.deep), { timeout: 15000 }).toEqual([false, false, false]);
  await a.keyboard.up('f'); await b.keyboard.up('f');
  expect((await self(a)).load).toBe(0);

  // One carries the chest back to the ship and up the ladder, and the other brings something too.
  await a.waitForTimeout(150); // Hands off the shovel first.
  await lift(a, 0);
  await expect(b.locator('#task')).toContainText('A mate has the chest');
  await stow(a, 0.9);
  await expect.poll(async () => (await voyage(b)).chest).toMatchObject({ by: 0, frame: 0 });
  await expect(b.locator('#task')).toContainText('Bring the rest aboard');
  await lift(b, 1);
  await stow(b, 0);
  await expect.poll(async () => (await pit(a))[1]).toMatchObject({ by: 0, frame: 0 });

  // On to the trader, with it all riding on deck.
  await send(a, { at: [quay.x + 4, quay.z + 42, Math.PI], speed: 5 });
  await a.waitForTimeout(400);
  await look(a, Math.atan2(TRADER.x - quay.x - 4, TRADER.z - quay.z - 42));
  await a.keyboard.press('t');
  await expect(bo(a)).toContainText('coming alongside', { timeout: 15000 });
  await expect(bo(a)).toContainText('waiting', { timeout: 40000 });
  const lies = (await voyage(a)).chest;
  await a.evaluate((c) => { const d = window.__dm, s = d.self(); d.controls.yaw = Math.atan2(c.x - s.x, c.z - s.z); }, lies);
  await expect(a.locator('#prompt')).toContainText('Lift the chest');
  await a.keyboard.press('f');
  // Across to the rail on the pier side.
  const side = await a.evaluate(() => (Math.cos(window.__dm.pose.heading) > 0 ? -1 : 1));
  await pace(a, side * 1.3, -2.2);
  await walk(a, TRADER_AT.x, await a.evaluate(() => window.__dm.memory[window.__dm.net().slot].feet.z), 0, 'ashore');
  await a.keyboard.press('f');
  await expect.poll(async () => (await self(a)).frame).toBe(2000);
  await walk(a, TRADER_AT.x, TRADER_AT.z, 0, 'sell');
  await expect(a.locator('#prompt')).toContainText('Sell for 250 gold');
  await a.keyboard.press('f');
  await expect.poll(async () => (await voyage(b)).gold).toBe(250);
  await expect(b.locator('#news')).toContainText('250 gold');
  // Empty-handed now, still at the counter: one more press, and his lads fetch the rest from the ship.
  await expect(a.locator('#task')).toContainText('Sell the rest');
  await expect(a.locator('#prompt')).toContainText('Sell one more thing from the ship');
  await a.keyboard.press('f');
  await expect.poll(async () => (await voyage(b)).gold).toBeGreaterThan(300);
  await expect(b.locator('#news')).toContainText('His lads fetch it');
  // He stands behind his counter, and we stand out in front of the stall, between its walls.
  const here = await self(a);
  expect(here.x).toBeGreaterThan(TRADER.x + SHOP.counter.x1); expect(here.x).toBeLessThan(TRADER.x + SHOP.x1 + 3); expect(Math.abs(here.z - TRADER.z)).toBeLessThan(SHOP.z1);
  // And there is another map, so another round.
  expect((await voyage(b)).trip).toBe(1);
  await expect(b.locator('#task')).toContainText('Find the treasure');
  expect(faults).toEqual([]);
});
