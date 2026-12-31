import { expect, type Page } from '@playwright/test';
import { face, open, outToSea, self, send, test } from './helpers.ts';

declare const window: any;
const flood = (p: Page) => p.evaluate(() => window.__dm.net().timeline.now[6]);

test('man a cannon and sink a raider with 150 ms of delay, while a mate watches', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2569', faults);
  await outToSea(a);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2569`, faults);
  // At a cruise: she circles a stopped ship, and half sunk like this she cannot keep up with full sail.
  await send(a, { anchor: 0, sail: 1, speed: 5, trim: 0.25, holdFire: true, place: [0.8, 1.5, 0.85], foe: { far: 36, bearing: 1.5, heading: 0, flood: 0.85 } }); await face(a, Math.PI / 2);
  await expect(b.locator('#news')).toContainText('Man the cannons!');
  // Which way she lies is called by whoever stands watch, and shown for those who cannot hear.
  await expect(b.locator('#lookout')).toContainText(/left/i);
  await expect(b.locator('#lookout')).toHaveAttribute('data-side', 'left');
  await expect(b.locator('#foe-line')).toContainText(/^Raider \d+ m/);
  await expect(a.locator('#prompt')).toContainText('Man the cannon');
  await a.keyboard.press('f');
  await expect.poll(async () => (await self(a)).station).toBe(12);
  await expect(a.locator('#gauge')).toContainText('ready');

  // Your own gun must answer the click at once, long before the server hears of it.
  const answer = await a.evaluate(async () => {
    const f = window.__dm.fight(), t0 = performance.now();
    window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
    while (f.since[2] > 5 && performance.now() - t0 < 2000) await new Promise(requestAnimationFrame);
    return performance.now() - t0;
  });
  expect(answer).toBeLessThan(100);
  // The mate sees it fired too.
  await expect.poll(() => b.evaluate(() => window.__dm.fight().since[2])).toBeLessThan(2);

  // Keep the gun on her, holding the button to fire as fast as it loads.
  await a.evaluate(() => {
    const d = window.__dm, f = d.fight(), turn = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
    window.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
    setInterval(() => {
      // Point where she will be when the ball gets there, and tip the barrel up for the drop. The ball keeps our own way, so only the difference between the ships counts.
      const T = d.net().timeline.now, vx = Math.sin(T[15]) * T[16] - Math.sin(T[4]) * T[5], vz = Math.cos(T[15]) * T[16] - Math.cos(T[4]) * T[5];
      let dx = f.foes[0].pose.x - d.pose.x, dz = f.foes[0].pose.z - d.pose.z;
      const time = Math.hypot(dx, dz) / 75;
      dx += vx * time; dz += vz * time;
      const far = Math.hypot(dx, dz) - 2.4, drop = 10 * (far / 75) ** 2;
      d.controls.yaw = turn(Math.atan2(dx, dz) - d.pose.heading);
      d.controls.pitch = Math.atan((f.foes[0].pose.y + 1.2 - (d.pose.y + 2.1) + drop) / far);
    }, 50);
  });
  await expect(b.locator('#foe-line')).toContainText('sinking', { timeout: 32000 });
  await expect(a.locator('#news')).toContainText('She is going down!');
  await expect(a.locator('#foe-line')).toBeHidden({ timeout: 14000 });
  expect(faults).toEqual([]);
});

test('a holed ship floods until the crew patch her, then pumps dry', async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(p);
  await send(p, { breach: 1, flood: 0.1, place: [0, 1.5, -1.3] });
  await expect(p.locator('#news')).toContainText('We are holed!');
  await expect(p.locator('#water')).toContainText('1 hole below');
  await expect(p.locator('#alarm')).toContainText('Repairs needed');
  await expect(p.locator('#alarm')).toContainText(/1 hole below. Patch it or she sinks in \d min/);
  const before = await flood(p);
  await p.waitForTimeout(1500);
  expect(await flood(p)).toBeGreaterThan(before + 0.005);
  const hole = await p.evaluate(() => { const h = window.__dm.net().holes[0]; return { x: h.x, z: h.z }; });
  await send(p, { place: [hole.x - Math.sign(hole.x) * 0.8, -0.45, hole.z] });
  await expect(p.locator('#prompt')).toContainText('Hold to patch the hole');
  await p.keyboard.down('r');
  await p.waitForTimeout(600);
  // Letting go too soon does not mend it.
  await p.keyboard.up('r');
  expect(await p.evaluate(() => window.__dm.net().holes[0].open)).toBe(true);
  await p.keyboard.down('r');
  await expect(p.locator('#news')).toContainText('All patched', { timeout: 6000 });
  await p.keyboard.up('r');
  await expect(p.locator('#alarm')).toBeHidden();
  await expect.poll(() => flood(p), { timeout: 12000 }).toBe(0);
  await expect(p.locator('#water')).toBeHidden();
  expect(faults).toEqual([]);
});

test('Bo leaves the wheel to whoever takes it, works the gun that bears, and comes back, at 150 ms', async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, 'seed=5&port=2569', faults);
  await outToSea(p);
  const bo = () => p.evaluate(() => { const n = window.__dm.net().timeline.now, at = window.__dm.net().crewAt + 4 * 14; return { x: n[at + 2], z: n[at + 4], station: n[at + 7] }; });
  expect((await bo()).station).toBe(1);
  await send(p, { anchor: 0, sail: 1, speed: 5, trim: 0.25, holdFire: true, place: [0, 2.3, -5.9], foe: { far: 40, bearing: 1.5, heading: 0 } }); await face(p, 0);
  await expect(p.locator('#prompt')).toContainText('Take the wheel');
  await p.keyboard.press('f');
  await expect.poll(async () => (await bo()).station, { timeout: 9000 }).toBeGreaterThanOrEqual(10);
  expect((await bo()).x).toBeGreaterThan(0);
  await expect(p.locator('#bo')).toHaveText('at the guns');
  // He fires, and he hits.
  await expect(p.locator('#foe-line')).toContainText('% flooded', { timeout: 14000 });
  // She turns up on the other side, and so does he.
  await send(p, { foe: { far: 40, bearing: -1.5, heading: 0 } });
  await expect.poll(async () => { const b = await bo(); return b.station >= 10 && b.x < 0; }, { timeout: 9000 }).toBe(true);
  // Let go of the wheel and he takes it back.
  await p.keyboard.press('f');
  await expect.poll(async () => (await self(p)).station).toBe(0);
  await expect.poll(async () => (await bo()).station, { timeout: 9000 }).toBe(1);
  expect(faults).toEqual([]);
});

test('a flooded ship is emptied a bucketful at a time, and the prompt counts them, at 150 ms', async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, 'seed=5&port=2569', faults);
  await outToSea(p);
  const load = async () => (await self(p)).load;
  await send(p, { flood: 0.6, place: [0.3, 1.5, 1.25] }); await face(p, Math.PI);
  await expect(p.locator('#alarm')).toContainText('The buckets hang on the mast. 5 bucketfuls');
  await expect(p.locator('#prompt')).toContainText('Take a bucket');
  // The pumps do nothing about this much.
  await expect.poll(() => flood(p)).toBeCloseTo(0.6, 4);
  const before = await flood(p);
  await p.waitForTimeout(1200);
  expect(await flood(p)).toBeCloseTo(before, 3);
  await p.keyboard.press('f');
  await expect.poll(load).toBe(6);
  for (let i = 0; i < 3; i++) {
    const wet = await flood(p);
    await send(p, { place: [0.9, -0.45, 0] });
    await expect(p.locator('#prompt')).toContainText(`Fill the bucket      ${5 - i} bucketfuls to go`);
    await p.keyboard.press('f');
    await expect.poll(load).toBe(7);
    await send(p, { place: [1.3, 1.5, 2.4] }); await face(p, Math.PI / 2);
    await expect(p.locator('#prompt')).toContainText('Throw the water over the side');
    if (i === 1) await p.keyboard.press('f');
    else await p.evaluate(() => { window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); });
    await expect.poll(load).toBe(6);
    await expect.poll(() => flood(p)).toBeLessThan(Math.max(0.001, wet - 0.12));
  }
  // Three of the five, and the pumps do the rest.
  await expect(p.locator('#alarm')).toBeHidden();
  await expect.poll(() => flood(p), { timeout: 14000 }).toBe(0);
  await expect(p.locator('#prompt')).toContainText('Hang the bucket back up');
  await p.keyboard.press('f');
  await expect.poll(load).toBe(0);
  expect(faults).toEqual([]);
});

test('knocked out and back up, then down with the ship, and awake on the next one', async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(p);
  await send(p, { hurt: 40 });
  await expect(p.locator('#health')).toContainText('60');
  await send(p, { hurt: 80 });
  await expect(p.locator('#prompt')).toContainText('Knocked out');
  await expect.poll(async () => (await self(p)).station, { timeout: 7000 }).toBe(0);
  await expect(p.locator('#health .pct')).toHaveText('100%');

  await send(p, { breach: 3, flood: 0.999 });
  await expect(p.locator('#news')).toContainText('She is lost');
  await expect(p.locator('#prompt')).toContainText('Swim for it, or stay with her');
  const was = await p.evaluate(() => { const n = window.__dm.net().timeline.now; return [n[2], n[3]]; });
  // Nobody is thrown into the sea: whoever stays aboard goes under with her, and the picture goes dark.
  await expect(p.locator('#under')).toHaveCSS('opacity', '1', { timeout: 9000 });
  expect((await self(p)).frame).toBe(0);
  await expect(p.locator('#veil')).toHaveCSS('opacity', '1', { timeout: 9000 });
  await expect(p.locator('#news')).toContainText('A new ship', { timeout: 12000 });
  await expect(p.locator('#veil')).toHaveCSS('opacity', '0', { timeout: 9000 });
  expect((await self(p)).frame).toBe(0);
  const far = await p.evaluate(([x, z]) => { const n = window.__dm.net().timeline.now; return Math.hypot(n[2] - x, n[3] - z); }, was);
  expect(far).toBeGreaterThan(140);
  expect(await flood(p)).toBe(0);
  expect((await self(p)).y).toBeGreaterThan(1.4);
  await expect(p.locator('#water')).toBeHidden();
  expect(faults).toEqual([]);
});

test('swim out of a sinking ship, then hold F and wake aboard the next one', async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(p);
  await send(p, { flood: 1.3 });
  await expect(p.locator('#under')).toHaveCSS('opacity', '1', { timeout: 9000 });
  await p.keyboard.down('Space');
  await expect.poll(async () => (await self(p)).frame).toBe(1000);
  await p.waitForTimeout(1500);
  await p.keyboard.up('Space');
  await expect(p.locator('#prompt')).toContainText('Hold to wake on the next ship');
  await p.keyboard.down('f');
  await expect(p.locator('#gauge')).toContainText('Give up');
  await expect.poll(async () => (await self(p)).frame, { timeout: 14000 }).toBe(0);
  await p.keyboard.up('f');
  // The picture runs a tenth of a second behind our own hands.
  await expect.poll(() => flood(p)).toBe(0);
  expect(faults).toEqual([]);
});

test('Bo hauls the anchor and sails where you look, stops when told, and hands over the wheel', async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(p);
  const now = () => p.evaluate(() => { const n = window.__dm.net().timeline.now; return { t: n[0], heading: n[4], speed: n[5], anchor: n[10] }; });
  await expect(p.locator('#bo')).toHaveText('waiting for orders');
  await face(p, -0.6);
  await p.keyboard.press('t');
  // He walks to the capstan and hauls for himself: 7 seconds to weigh, and 12 or 13 until she makes 4 m/s.
  await expect(p.locator('#bo')).toContainText('sailing', { timeout: 12000 });
  const at = (await now()).t, began = Date.now();
  await expect.poll(async () => (await now()).speed, { timeout: 20000 }).toBeGreaterThan(4).catch(async (e) => { console.log(`the game ran ${((await now()).t - at).toFixed(1)} s in ${((Date.now() - began) / 1000).toFixed(1)} s`); throw e; });
  await expect.poll(async () => Math.abs((await now()).heading + 0.6), { timeout: 12000 }).toBeLessThan(0.06);
  await p.keyboard.down('t'); await p.waitForTimeout(700); await p.keyboard.up('t');
  await expect(p.locator('#bo')).toHaveText('waiting for orders', { timeout: 12000 });
  expect(Math.abs((await now()).speed)).toBeLessThan(0.5);
  await send(p, { place: [0, 2.3, -5.9] }); await face(p, 0);
  await expect(p.locator('#prompt')).toContainText('Take the wheel');
  await p.keyboard.press('f');
  await expect(p.locator('#bo')).toHaveText('you have the wheel');
  expect(faults).toEqual([]);
});

test('at night a raider is on the display only while she could be seen', async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, 'seed=5&port=2568&hour=23', faults);
  await outToSea(p);
  await send(p, { holdFire: true, anchor: 1, foe: { far: 500, bearing: 1.5, heading: 0 } });
  // She is there, but this player is not even told where.
  await expect.poll(() => p.evaluate(() => window.__dm.net().room.state.foes[0].is)).toBe(1);
  expect(await p.evaluate(() => window.__dm.net().room.state.foes[0].ship?.x)).toBeUndefined();
  await expect(p.locator('#foe-line')).toBeHidden();
  await send(p, { holdFire: true, foe: { far: 30, bearing: 1.5, heading: 0 } });
  await expect(p.locator('#foe-line')).toContainText(/^Raider \d+ m/);
  await expect(p.locator('#foe-line')).toBeVisible();
  expect(faults).toEqual([]);
});
