import { expect } from '@playwright/test';
import { ORDER } from '@dreadmates/shared';
import { open, outToSea, send, test } from './helpers.ts';

declare const window: any;

test('E held shows each mate and what they have ready, a number chooses one, and Q calls the ability', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2568&hero=4', faults);
  await outToSea(a);
  await send(a, { anchor: 1, sail: 0, speed: 0, holdFire: true, foe: { far: 45, bearing: 1.5, heading: 0 } });
  await a.evaluate(() => window.__dm.net().hire([2, 1]));
  const head = a.locator('#orders p b'), ready = a.locator('#orders .ready'), mates = a.locator('#orders li:visible');
  await expect.poll(() => a.evaluate(() => { const n = window.__dm.net(); return [0, 1, 2, 3, 4].filter((i) => n.isBot(i)).length; })).toBe(3);
  await a.keyboard.down('e');
  await expect(a.locator('#orders')).toBeVisible();
  await expect(a.locator('#orders > span')).toHaveCount(6); await expect(mates).toHaveCount(3);
  const ember = (await mates.allTextContents()).findIndex((t) => t.includes('Ember')) + 1;
  if ((await head.textContent()) !== 'Ember') await a.keyboard.press(String(ember));
  await expect(head).toHaveText('Ember');
  await expect(ready).toContainText('Sticky Keg'); await expect(ready).toContainText("Hell's Choir");
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT });
  await a.keyboard.press('q');
  await a.keyboard.up('e');
  await expect(a.locator('#orders')).toBeHidden();
  // The keg is in the air, or on her deck.
  await expect.poll(() => a.evaluate(() => { const n = window.__dm.net(); return [0, 1, 2, 3, 4].map((i) => n.mateAt(i)).find((p: any) => p?.hero === 2)?.cool ?? 0; }), { timeout: 9000 }).toBeGreaterThan(0);
  // Our own Q was not pressed by it.
  expect(await a.evaluate(() => { const n = window.__dm.net(); return n.mateAt(n.slot).cool; })).toBe(0);
  expect(faults).toEqual([]);
});

test('a tap on E gives the order that stands in small letters, a lean gives another, and G eats', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2569&mates=1', faults);
  await outToSea(a); await send(a, { anchor: 1, breach: 2, flood: 0.3, hurt: 50 });
  const told = () => a.evaluate(() => { const n = window.__dm.net(); return [...n.voyage.told][[0, 1, 2, 3, 4].find((i) => n.isBot(i))!]; });
  await expect(a.locator('#tap')).toContainText('Save the ship');
  await a.keyboard.press('e');
  await expect.poll(told).toBe(ORDER.SAVE); await expect(a.locator('#orders')).toBeHidden();
  await a.keyboard.down('e'); await expect(a.locator('#orders')).toBeVisible();
  await a.mouse.move(400, 300); await a.mouse.move(400, 200);
  await expect(a.locator('#orders .on b').first()).toBeVisible();
  await a.keyboard.up('e'); await expect.poll(told).toBe(ORDER.GUNS);
  const food = await a.evaluate(() => window.__dm.net().voyage.food);
  await a.keyboard.press('g');
  await expect.poll(() => a.evaluate(() => window.__dm.net().voyage.food)).toBe(food - 1);
  expect(faults).toEqual([]);
});
