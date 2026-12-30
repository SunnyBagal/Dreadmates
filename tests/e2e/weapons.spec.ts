import { expect, test, type Page } from '@playwright/test';
import { face, open, outToSea, self, send } from './helpers.ts';

declare const window: any;
const men = (p: Page) => p.evaluate(() => window.__dm.net().voyage.men & 7);
/** Click once, and say how long our own hand took to answer, in milliseconds. */
const click = (p: Page) => p.evaluate(async () => {
  const d = window.__dm, w = d.weapons(), slot = d.net().slot, t0 = performance.now();
  w.since[slot] = 9;
  window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
  while (w.since[slot] > 1 && performance.now() - t0 < 1500) await new Promise(requestAnimationFrame);
  return performance.now() - t0;
});
/** Keep the crosshair on one of the raider's crew, as drawn on this screen. */
const track = (p: Page, i: number) => p.evaluate((n) => {
  const d = window.__dm;
  d.sway(0); clearInterval(window.tracking);
  window.tracking = setInterval(() => {
    const g = d.fight().crew[n].group.matrixWorld.elements, f = d.memory[d.net().slot].feet, dx = g[12] - f.x, dy = g[13] + 1.25 - f.y - 1.54, dz = g[14] - f.z;
    d.controls.yaw = Math.atan2(dx, dz) - d.pose.heading; d.controls.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }, 4);
}, i);

test('shoot the raider\'s crew from a moving deck with 150 ms of delay: your hand answers at once, and a ball goes where you saw them', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2569', faults);
  await outToSea(a);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2569`, faults);
  await send(a, { anchor: 0, sail: 1, speed: 7, holdFire: true, place: [1.2, 1.5, -0.4], foe: { far: 26, bearing: 1.5, heading: 0 } });
  await expect.poll(() => men(a)).toBe(7);
  await a.keyboard.press('4');
  await expect(a.locator('#arms')).toContainText('Rifle');
  await track(a, 0);
  await a.waitForTimeout(700);
  await a.evaluate(() => { window.__dm.net().correction = 0; });
  expect(await click(a)).toBeLessThan(100);
  // The captain falls, on both screens, and the mate sees who fired.
  await expect.poll(() => men(a)).toBe(6);
  await expect.poll(() => men(b)).toBe(6);
  expect((await self(a)).rifle).toBe(0);
  await expect(a.locator('#shots .in')).toHaveCount(0);
  // One ball only. R loads another, slowly.
  await a.keyboard.press('r');
  await expect.poll(async () => (await self(a)).charge).toBeGreaterThan(0);
  expect((await self(a)).rifle).toBe(0);
  await expect.poll(async () => (await self(a)).rifle, { timeout: 5000 }).toBe(1);

  // Two pistol balls for one of the others. The wheel changes weapon too.
  await a.evaluate(() => window.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 })));
  await expect(a.locator('#arms')).toContainText('Pistol');
  await track(a, 1);
  await a.waitForTimeout(500);
  expect(await click(a)).toBeLessThan(100);
  await a.waitForTimeout(400);
  expect(await click(a)).toBeLessThan(100);
  await expect.poll(() => men(a)).toBe(4);
  expect((await self(a)).pistol).toBe(0);
  expect(await a.evaluate(() => window.__dm.net().correction)).toBeLessThan(0.01);
  expect(faults).toEqual([]);
});

test('mates see what you hold and cannot be hurt by it, and full arms put it away', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(a);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2568`, faults);
  await send(a, { place: [0, 1.5, -2.4] }); await send(b, { place: [0, 1.5, -1.2] }); await face(a, 0);
  await a.waitForTimeout(400);
  const seenBy = () => b.evaluate(() => { const c = window.__dm.crew[0].hand.children.filter((m: any) => m.visible); return c.length; });
  expect(await seenBy()).toBe(0);
  for (const key of ['2', '3', '4']) {
    await a.keyboard.press(key);
    await expect.poll(seenBy).toBe(1);
    await a.waitForTimeout(300);
    expect(await click(a)).toBeLessThan(100);
    await a.waitForTimeout(300);
  }
  expect(await b.evaluate(() => window.__dm.net().hp)).toBe(100);
  // Lift the chest and the gun is put by. It comes back when your hands are free.
  await send(a, { hands: 1 });
  await expect.poll(seenBy).toBe(0);
  await expect(a.locator('#arms')).toBeHidden();
  await a.keyboard.press('f');
  await expect.poll(async () => (await self(a)).load).toBe(0);
  await expect.poll(seenBy).toBe(1);
  expect(faults).toEqual([]);
});

test('raiders on deck take aim, fire, and wound you, until they are shot down', async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(p);
  await send(p, { place: [1.2, 1.5, -0.4], foe: { far: 18, bearing: 1.5, heading: 0 } });
  // Hold the ship together, so only the muskets matter here.
  await p.evaluate(() => { const n = window.__dm.net(); window.shots = 0; const on = n.onBattle; n.onBattle = (k: string, m: any) => { on(k, m); if (k === 'shot' && m.slot < 0) window.shots++; }; setInterval(() => n.room.send('test', { flood: 0 }), 1000); window.aimed = false; setInterval(() => { if ((n.voyage.men & 48) > 0) window.aimed = true; }, 20); });
  await expect.poll(() => p.evaluate(() => window.aimed), { timeout: 12000 }).toBe(true);
  await expect.poll(() => p.evaluate(() => window.shots), { timeout: 20000 }).toBeGreaterThan(1);
  expect(faults).toEqual([]);
});

test('hold the right button with empty hands: the spyglass comes up, and what it rests on is marked for the whole crew', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2569', faults);
  await outToSea(a);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2569`, faults);
  await send(a, { anchor: 1, holdFire: true, place: [1.4, 1.5, -0.4], foe: { far: 90, bearing: 1.5, heading: 0 } });
  await a.waitForFunction(() => window.__dm.net().timeline.now[12] === 1);
  // Follow her with the glass.
  await a.evaluate(() => setInterval(() => { const d = window.__dm, f = d.fight().pose, m = d.memory[d.net().slot].feet; d.controls.yaw = Math.atan2(f.x - m.x, f.z - m.z) - d.pose.heading; d.controls.pitch = 0; }, 8));
  const fov = await a.evaluate(() => window.__dm.camera.fov);
  await a.evaluate(() => window.dispatchEvent(new MouseEvent('mousedown', { button: 2 })));
  await expect(a.locator('#glass')).toBeVisible();
  await expect(a.locator('#glass-tag')).toContainText('Raider');
  await expect.poll(() => a.evaluate(() => window.__dm.camera.fov)).toBeLessThan(fov / 2);
  // The mate sees it up, and hears what was seen.
  await expect.poll(() => b.evaluate(() => [...window.__dm.net().voyage.players.values()].some((p: { item: number }) => p.item === 4))).toBe(true);
  for (const p of [a, b]) await expect.poll(() => p.evaluate(() => window.__dm.glass().marks.length)).toBe(1);
  await expect(a.locator('#spied-marks')).toContainText('Raider');
  // The wheel zooms, and leaves the hand alone.
  await a.evaluate(() => window.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 })));
  await expect(a.locator('#glass-power')).toHaveText('×5');
  await a.evaluate(() => window.dispatchEvent(new MouseEvent('mouseup', { button: 2 })));
  await expect(a.locator('#glass')).toBeHidden();
  await expect.poll(async () => (await self(a)).item).toBe(0);
  expect(faults).toEqual([]);
});
