import { expect } from '@playwright/test';
import { face, open, outToSea, self, send, test } from './helpers.ts';

declare const window: any;

test('T marks a raider for the whole crew, from the wheel, from 150 ms away, and anywhere else still means sail that way', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2569', faults);
  await outToSea(a);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2569`, faults);
  await send(a, { anchor: 0, sail: 1, speed: 5, holdFire: true, station: 1, foe: { far: 70, bearing: 1.2, heading: 0 } });
  await expect(b.locator('#foe-line')).toContainText(/^Raider \d+ m/);
  // A little off her, as one is in a hurry.
  await a.evaluate(() => { const d = window.__dm, f = d.fight().foes[0].pose; d.controls.yaw = Math.atan2(f.x - d.pose.x, f.z - d.pose.z) - d.pose.heading + 0.08; d.controls.pitch = -0.05; });
  await a.waitForTimeout(150);
  await a.keyboard.press('t');
  // Ours is there before the server has heard of it.
  expect(await a.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(document.getElementById('marked')!.classList.contains('on'))))))).toBe(true);
  await expect.poll(() => b.evaluate(() => window.__dm.net().voyage.mark)).toBe(1);
  await b.evaluate(() => { const d = window.__dm, f = d.fight().foes[0].pose; d.controls.yaw = Math.atan2(f.x - d.pose.x, f.z - d.pose.z) - d.pose.heading; });
  await expect(b.locator('#marked')).toHaveClass('on');
  await expect(b.locator('.speech:visible')).toContainText(/Marked|I see her/);
  // Of two, it is the one looked at, and the last word counts.
  await send(a, { foe2: { far: 80, bearing: -1.2, heading: 0 } });
  await expect(b.locator('#foe2-line')).toContainText(/ m/);
  await b.evaluate(() => { const d = window.__dm, f = d.fight().foes[1].pose; d.controls.yaw = Math.atan2(f.x - d.pose.x, f.z - d.pose.z) - d.pose.heading; });
  await b.waitForTimeout(150);
  await b.keyboard.press('t');
  await expect.poll(() => a.evaluate(() => window.__dm.net().voyage.mark)).toBe(2);
  // Looking away from her, T is an order to the helm as it ever was.
  const said = await a.evaluate(() => { const n = window.__dm.net(), was = n.order.bind(n); (window as any).orders = []; n.order = (o: any) => { (window as any).orders.push(o); was(o); }; return true; });
  expect(said).toBe(true);
  await a.evaluate(() => { const d = window.__dm; d.controls.yaw = Math.PI; });
  await a.waitForTimeout(150);
  await a.keyboard.press('t');
  expect(await a.evaluate(() => (window as any).orders.length)).toBe(1);
  // Gone, and the mark with her.
  await send(a, { foe2: { far: 60, bearing: -1.2, flood: 1 } });
  await expect.poll(() => b.evaluate(() => window.__dm.net().voyage.mark)).toBe(0);
  await expect(b.locator('#marked')).not.toHaveClass('on');
  expect(faults).toEqual([]);
});

test('F at the gun Bo is firing gives it to you, 150 ms away, and he goes to another', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2569', faults);
  await outToSea(a);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2569`, faults);
  await send(a, { anchor: 0, sail: 1, speed: 5, holdFire: true, station: 1, foe: { far: 45, bearing: 1.5, heading: 0 } });
  const bo = () => b.evaluate(() => window.__dm.net().voyage.players.get('bo').station);
  await expect.poll(bo, { timeout: 12000 }).toBeGreaterThanOrEqual(10);
  const gun = await bo();
  const at = await b.evaluate((id) => { const s = window.__dm.def().stations.find((o: any) => o.id === id); return { x: s.x, y: s.y, z: s.z, yaw: Math.atan2(s.prop.x - s.x, s.prop.z - s.z) }; }, gun);
  await face(b, at.yaw); await send(b, { place: [at.x, at.y, at.z] });
  await expect(b.locator('#prompt')).toContainText('Man the cannon');
  await b.keyboard.press('f');
  await expect.poll(async () => (await self(b)).station, { timeout: 1500 }).toBe(gun);
  await expect.poll(bo, { timeout: 9000 }).toBeGreaterThanOrEqual(10);
  expect(await bo()).not.toBe(gun);
  expect(faults).toEqual([]);
});

test("what a mate says never lies over the compass or the wind under it, wherever one looks", async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2569', faults);
  await outToSea(p);
  await send(p, { anchor: 1, holdFire: true, place: [0.8, 1.5, 0], foe: { far: 70, bearing: 1.2, heading: 0 } });
  await expect(p.locator('#foe-line')).toContainText(/ m/);
  await p.evaluate(() => { const d = window.__dm, f = d.fight().foes[0].pose; d.controls.yaw = Math.atan2(f.x - d.pose.x, f.z - d.pose.z) - d.pose.heading; d.controls.pitch = -0.05; });
  await p.waitForTimeout(150);
  await p.keyboard.press('t');
  await expect(p.locator('.speech:visible').first()).toBeVisible();
  // Looks all round while the words are up, high and low, so that every head passes behind the compass.
  const seen = await p.evaluate(() => new Promise<{ frames: number; beside: number; over: number }>((done) => {
    const d = window.__dm, out = { frames: 0, beside: 0, over: 0 }, began = performance.now(), keep = document.getElementById('compass')!;
    const step = (): void => {
      const t = (performance.now() - began) / 1000, k = keep.getBoundingClientRect();
      for (const b of document.querySelectorAll<HTMLElement>('.speech:not([hidden]):not(.aside)')) {
        const r = b.getBoundingClientRect(); out.frames++;
        if (r.left < k.right && r.right > k.left && r.top < k.bottom && r.bottom > k.top) out.over++;
        if (Math.abs(k.left - r.right - 10) < 1.5 || Math.abs(r.top - k.bottom - 10) < 1.5) out.beside++;
      }
      if (t > 3) return done(out);
      d.controls.yaw = t * 4.2; d.controls.pitch = -0.3 + 0.28 * Math.sin(t * 17);
      requestAnimationFrame(step);
    };
    step();
  }));
  expect(seen.over, JSON.stringify(seen)).toBe(0);
  // It did pass behind, or this would prove nothing.
  expect(seen.beside, JSON.stringify(seen)).toBeGreaterThan(0);
  expect(faults).toEqual([]);
});
