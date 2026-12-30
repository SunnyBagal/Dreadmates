import { expect, test } from '@playwright/test';
import { open, outToSea, send } from './helpers.ts';

declare const window: any;

test('G shows what a mate has ready, Tab goes to the next, and Q calls the ability', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2568&hero=4', faults);
  await outToSea(a);
  await send(a, { anchor: 1, sail: 0, speed: 0, holdFire: true, foe: { far: 45, bearing: 1.5, heading: 0 } });
  await a.evaluate(() => window.__dm.net().hire([2, 1]));
  const head = a.locator('#orders p b'), ready = a.locator('#orders .ready');
  await expect.poll(() => a.evaluate(() => { const n = window.__dm.net(); return [0, 1, 2, 3, 4].filter((i) => n.isBot(i)).length; })).toBeGreaterThan(1);
  await a.keyboard.down('g');
  await expect(a.locator('#orders')).toBeVisible();
  // Those just hired are a moment in coming into the picture, so go round until she is there.
  await expect.poll(async () => { if ((await head.textContent()) !== 'Ember') await a.keyboard.press('Tab'); return head.textContent(); }).toBe('Ember');
  await expect(ready).toContainText('Sticky Keg'); await expect(ready).toContainText("Hell's Choir");
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT });
  await a.keyboard.press('q');
  await a.keyboard.up('g');
  await expect(a.locator('#orders')).toBeHidden();
  // The keg is in the air, or on her deck.
  await expect.poll(() => a.evaluate(() => { const n = window.__dm.net(); return [0, 1, 2, 3, 4].map((i) => n.mateAt(i)).find((p: any) => p?.hero === 2)?.cool ?? 0; }), { timeout: 9000 }).toBeGreaterThan(0);
  // Our own Q was not pressed by it.
  expect(await a.evaluate(() => { const n = window.__dm.net(); return n.mateAt(n.slot).cool; })).toBe(0);
  expect(faults).toEqual([]);
});
