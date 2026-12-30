import { expect, test } from '@playwright/test';
import { open, outToSea, self, send } from './helpers.ts';

declare const window: any;

/** Swims for a while as told, watching where we are drawn against the world every frame. Runs in the page. */
const watch = async ({ keys, yaw, pitch, ms }: { keys: string[]; yaw: number | null; pitch: number; ms: number }) => {
  const d = window.__dm, n = d.net(), t0 = performance.now(), press = (type: string) => keys.forEach((code) => window.dispatchEvent(new KeyboardEvent(type, { code })));
  const feet = () => { const f = d.memory[n.slot].feet; return { x: f.x, y: f.y, z: f.z }; };
  let was = feet(), worst = 0, worstAt = '', last = 0, gap = 0, low = was.y, thin = 1, wrong = 0;
  press('keydown'); n.correction = 0;
  while (performance.now() - t0 < ms) {
    // Null means straight at her side.
    d.controls.yaw = yaw ?? Math.atan2(d.pose.x - was.x, d.pose.z - was.z); d.controls.pitch = pitch;
    const now: number = await new Promise(requestAnimationFrame), f = feet(), one = last ? (now - last) / 1000 : 0.1, dt = Math.max(0.012, one, gap); last = now; gap = one;
    const v = Math.hypot(f.x - was.x, f.y - was.y, f.z - was.z) / dt;
    if (v > worst) { worst = v; worstAt = `${Math.round(now - t0)} ms, y ${f.y.toFixed(1)}, dt ${dt.toFixed(3)}`; }
    was = f; low = Math.min(low, f.y); thin = Math.min(thin, n.breath); wrong = Math.max(wrong, n.correction);
  }
  press('keyup');
  const s = d.self();
  return { worst, worstAt, low, breath: thin, wrong, y: s.y, frame: s.frame, x: was.x, z: was.z, ping: n.ping, under: d.env.u.uUnder.value };
};

test('dive, look about, spend some breath and come up, with 150 ms of delay and no snap', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2569', faults);
  await outToSea(p);
  await send(p, { shark: false, water: [60, -1.3, 60] });
  await expect.poll(async () => (await self(p)).frame).toBe(1000);
  await p.waitForTimeout(500);
  const down = await p.evaluate(watch, { keys: ['KeyC'], yaw: 0, pitch: 0, ms: 2500 });
  console.log('down', JSON.stringify(down));
  expect(down.ping).toBeGreaterThan(120);
  expect(down.low).toBeLessThan(-6); expect(down.under).toBe(1); expect(down.breath).toBeLessThan(1);
  await expect(p.locator('#breath')).toBeVisible();
  const about = await p.evaluate(watch, { keys: ['KeyW'], yaw: 1, pitch: -0.4, ms: 2500 });
  console.log('about', JSON.stringify(about));
  const up = await p.evaluate(watch, { keys: ['Space'], yaw: 1, pitch: 0, ms: 6500 });
  console.log('up', JSON.stringify(up));
  expect(up.y).toBeGreaterThan(-1.5); expect(up.under).toBe(0);
  for (const r of [down, about, up]) { expect(r.wrong, r.worstAt).toBeLessThan(0.1); expect(r.worst, r.worstAt).toBeLessThan(9); }
  await expect(p.locator('#breath')).toBeHidden({ timeout: 6000 });
  expect(faults).toEqual([]);
});

test('swim against the side of a moving ship and down under her keel, with 150 ms of delay and no snap', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2569', faults);
  await outToSea(p);
  await send(p, { shark: false, anchor: 0, sail: 0, speed: 2.5, pace: 0.08 });
  for (const deep of [-2.9, -5]) {
    await p.evaluate((y) => { const d = window.__dm, s = Math.sin(d.pose.heading), c = Math.cos(d.pose.heading); d.net().room.send('test', { water: [d.pose.x + c * 6 + s * 5, y, d.pose.z - s * 6 + c * 5] }); }, deep);
    await expect.poll(async () => (await self(p)).frame).toBe(1000);
    await p.waitForTimeout(500);
    const r = await p.evaluate(watch, { keys: ['KeyC', 'KeyW'].slice(deep < -4 ? 1 : 0), yaw: null, pitch: 0, ms: 4000 });
    console.log('hull', deep, JSON.stringify(r));
    expect(r.wrong, r.worstAt).toBeLessThan(0.3); expect(r.worst, r.worstAt).toBeLessThan(9); expect(r.frame).toBe(1000);
  }
  expect(faults).toEqual([]);
});
