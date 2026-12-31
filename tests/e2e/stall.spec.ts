import { expect, type Page } from '@playwright/test';
import { COUNTER_AT, CUTTER, FRAME, PLANKS, TRADER, TRADER_AT, WARE, WARES, berthOf } from '../../shared/src/index.ts';
import { open, self, send, test } from './helpers.ts';

declare const window: any;
const books = (p: Page) => p.evaluate(() => { const v = window.__dm.net().voyage; return { gold: v.gold, food: v.food, planks: v.planks, stock: [...v.stock] }; });
/** Put someone at the counter, facing the trader. The ship stays where she is. */
async function toCounter(p: Page, z: number): Promise<void> {
  await send(p, { land: [COUNTER_AT.x, COUNTER_AT.z + z] });
  await p.evaluate((yaw) => { window.__dm.controls.yaw = yaw; }, TRADER_AT.yaw + Math.PI);
  await p.waitForFunction((land) => window.__dm.self().frame === land && window.__dm.handy().act === 'trade', FRAME.LAND);
}

test('two friends buy at the counter with keys alone, over a slow line, and only one gets the last of the fruit', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2569', faults);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2569`, faults);
  await toCounter(a, -0.6); await toCounter(b, 0.6);
  await send(a, { gold: 500, stock: [1, 3, 2, 1] });
  await expect.poll(async () => (await books(b)).gold).toBe(500);
  const was = await books(a), fruit = WARES[WARE.FRUIT].gold, item = await a.evaluate(() => window.__dm.controls.item);

  // Nothing is up until it is asked for. F opens it with empty hands, and Tab at any time.
  await expect(a.locator('#stall')).toBeHidden();
  await a.keyboard.press('f'); await b.keyboard.press('Tab');
  await expect(a.locator('#stall')).toBeVisible(); await expect(b.locator('#stall')).toBeVisible();
  await expect(a.locator('#stall li').nth(WARE.SHIP)).toContainText('not enough gold');

  // Both ask for the last one at once.
  await Promise.all([a.keyboard.press('1'), b.keyboard.press('1')]);
  await expect.poll(async () => (await books(a)).stock[WARE.FRUIT]).toBe(0);
  await a.waitForTimeout(600);
  expect(await books(a)).toEqual({ ...was, gold: 500 - fruit, food: was.food + 1, stock: [0, 3, 2, 1] });
  await expect(b.locator('#stall li').nth(WARE.FRUIT)).toContainText('sold out');

  // The ship is not at his pier, so planks come into the arms. The number keys choose no weapon meanwhile.
  await a.keyboard.press('2');
  await expect.poll(async () => (await self(a)).load).toBe(WARES[WARE.PLANKS].kind);
  expect((await books(a)).gold).toBe(500 - fruit - WARES[WARE.PLANKS].gold);
  expect((await books(a)).planks).toBe(PLANKS.start);
  expect(await a.evaluate(() => window.__dm.controls.item)).toBe(item);

  // Walking off closes it, and the number keys choose weapons again.
  await b.keyboard.down('s');
  await expect(b.locator('#stall')).toBeHidden(); await b.keyboard.up('s');
  await b.keyboard.press('2');
  expect(await b.evaluate(() => window.__dm.controls.item)).toBe(1);
  expect(faults).toEqual([]);
});

test('the Galleon is bought with one key, comes round to the pier, and is remembered for the next voyage', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults), berth = berthOf(TRADER, CUTTER.beam);
  await send(p, { at: [berth.x, berth.z, 0], anchor: 1, speed: 0, gold: WARES[WARE.SHIP].gold + 5 });
  await toCounter(p, 0);
  const now = () => p.evaluate(() => { const n = window.__dm.net(); return { gold: n.voyage.gold, fleet: n.voyage.fleet >> 3 & 1, level: n.voyage.level, ship: n.ship.level }; });
  expect(await now()).toMatchObject({ fleet: 0, level: 1 });
  await p.keyboard.press('f');
  await expect(p.locator('#stall li').nth(WARE.SHIP)).toContainText('eight guns');
  await p.keyboard.press('4');
  await expect.poll(now).toEqual({ gold: 5, fleet: 1, level: 3, ship: 3 });
  await expect(p.locator('#news')).toContainText('The Galleon is yours');
  await expect(p.locator('#stall li').nth(WARE.SHIP)).toBeHidden();
  expect(await p.evaluate(() => localStorage.getItem('dm-fleet'))).toBe('8');
  expect(faults).toEqual([]);
});
