import { expect } from '@playwright/test';
import { CHART, ORDER, RING, TRADER } from '@dreadmates/shared';
import { open, outToSea, send, test } from './helpers.ts';

declare const window: any;

test('E held shows each mate and what they have ready, a number chooses one, and Q calls the ability', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2568&hero=4', faults);
  await outToSea(a);
  await send(a, { anchor: 1, sail: 0, speed: 0, holdFire: true, foe: { far: 45, bearing: 1.5, heading: 0 } });
  await a.evaluate(() => window.__dm.net().hire([2, 1]));
  const head = a.locator('#orders p b'), mates = a.locator('#orders li:visible');
  await expect.poll(() => a.evaluate(() => { const n = window.__dm.net(); return [0, 1, 2, 3, 4].filter((i) => n.isBot(i)).length; })).toBe(3);
  await a.keyboard.down('e');
  await expect(a.locator('#orders')).toBeVisible();
  await expect(a.locator('#orders > span')).toHaveCount(RING.length); await expect(mates).toHaveCount(3);
  const ember = (await mates.allTextContents()).findIndex((t) => t.includes('Ember')) + 1;
  if ((await head.textContent()) !== 'Ember') await a.keyboard.press(String(ember));
  await expect(head).toHaveText('Ember');
  const card = mates.nth(ember - 1), ring = a.locator('#orders .power');
  await expect(card).toContainText('Sticky Keg'); await expect(card).toContainText("Hell's Choir"); await expect(ring).toHaveText([/Sticky Keg/, /Hell's Choir/]);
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

test('a lean on the ring calls a mate\'s ability, and with Bo alone the ring says he has none', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568&hero=4&mates=1', faults), on = a.locator('#orders .on b').first();
  await outToSea(a); await send(a, { anchor: 1, sail: 0, speed: 0, holdFire: true, foe: { far: 45, bearing: 1.5, heading: 0 } });
  await a.keyboard.down('e'); await expect(a.locator('#orders .ready')).toContainText('No powers here');
  await expect(a.locator('#orders .spent')).toHaveCount(2); await a.keyboard.up('e'); await expect(a.locator('#orders')).toBeHidden();
  await a.evaluate(() => window.__dm.net().hire([2]));
  await expect.poll(() => a.evaluate(() => { const n = window.__dm.net(); return [0, 1, 2, 3, 4].filter((i) => n.isBot(i)).length; })).toBe(2);
  await a.keyboard.down('e'); const mates = a.locator('#orders li:visible'), head = a.locator('#orders p b'); await expect(mates).toHaveCount(2);
  const ember = (await mates.allTextContents()).findIndex((t) => t.includes('Ember')) + 1;
  await expect(mates.nth(ember - 1)).toContainText('Sticky Keg: ready');
  if ((await head.textContent()) !== 'Ember') await a.keyboard.press(String(ember));
  await expect(head).toHaveText('Ember');
  // Her keg is ready and lit, and her ultimate is not. The mouse goes right, to the ability.
  await expect(a.locator('#orders .spent')).toHaveText(/Hell's Choir/);
  await a.mouse.move(400, 300); await a.mouse.move(500, 300); await expect(on).toHaveText('Sticky Keg'); await expect(a.locator('#orders .ready')).toHaveText('Sticky Keg: ready');
  await a.keyboard.up('e');
  await expect.poll(() => a.evaluate(() => { const n = window.__dm.net(); return [0, 1, 2, 3, 4].map((i) => n.mateAt(i)).find((p: any) => p?.hero === 2)?.cool ?? 0; }), { timeout: 9000 }).toBeGreaterThan(0);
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

test('M opens the sea chart, the captain clicks an island and the open sea, and Esc or M folds it up', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2569&mates=2', faults), chart = a.locator('#chart');
  await outToSea(a); await send(a, { anchor: 1, foe: { far: 60, bearing: 1.5, heading: 0 }, holdFire: true });
  const bound = () => a.evaluate(() => { const v = window.__dm.net().voyage; return [v.bound, v.toX, v.toZ]; });
  await a.keyboard.press('m'); await expect(chart).toBeVisible();
  // It unrolls first, and is narrower until it has.
  await chart.evaluate((e) => Promise.all(e.getAnimations().map((x) => x.finished)));
  const box = (await chart.boundingBox())!, to = (x: number, z: number) => a.mouse.move(box.x + box.width * (0.5 - (x - CHART.x) / CHART.wide / 2), box.y + box.height * (0.5 - (z - CHART.z) / CHART.tall / 2));
  // The raider is drawn as soon as the compass has her, and is gone from the chart once out of sight. Nothing else on it is this red before a course is set.
  const red = () => a.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('#chart canvas')!, d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 141) < 6 && Math.abs(d[i + 1] - 31) < 6 && Math.abs(d[i + 2] - 20) < 6) n++; return n; });
  await expect(a.locator('#foe-line')).not.toBeEmpty(); await expect.poll(red).toBeGreaterThan(20);
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT.replace('.png', '-raider.png') });
  // In a storm nobody sees 600 metres.
  await send(a, { storm: 1, foe: { far: 600, bearing: 1.5, heading: 0 }, holdFire: true }); await expect.poll(red).toBe(0); await send(a, { storm: 0 });
  await to(TRADER.x, TRADER.z); await expect(chart.locator('p')).toContainText('Bo sails to Penny Cay');
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT });
  const loaded = await a.evaluate(() => window.__dm.controls.firing);
  await a.mouse.down(); await a.mouse.up();
  await expect.poll(bound).toEqual([TRADER.id + 1, 0, 0]); expect(loaded).toBe(false);
  await to(200, -200); await a.mouse.down(); await a.mouse.up();
  await expect.poll(async () => { const [b, x, z] = await bound(); return b === 0 && Math.abs(x - 200) < 8 && Math.abs(z + 200) < 8; }).toBe(true);
  await expect(a.locator('#bo')).toContainText(/mark on the map|anchor|raising/i);
  await a.keyboard.press('Escape'); await expect(chart).toBeHidden(); await expect(a.locator('#pause')).toBeHidden();
  await a.keyboard.press('m'); await expect(chart).toBeVisible(); await a.keyboard.press('m'); await expect(chart).toBeHidden();
  expect(faults).toEqual([]);
});
