import { expect } from '@playwright/test';
import { test } from './helpers.ts';
import { CLIENT, SERVER } from './ports.ts';

declare const window: any;

test('the camera comes down to the deck once, a click cuts it short without a shot, and then the dials show', async ({ browser }) => {
  const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage(), faults: string[] = [];
  p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); }); p.on('pageerror', (e) => faults.push(e.message));
  await p.goto(`http://localhost:${CLIENT}/?test=1&dpr=0.5&seed=5&port=${SERVER}&fly=1`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  const far = () => p.evaluate(() => { const c = window.__dm.camera.position, s = window.__dm.self(), g = window.__dm.crew[window.__dm.net().slot].group.position; return Math.hypot(c.x - g.x, c.y - g.y, c.z - g.z) + 0 * s.x; });
  const hud = p.locator('#hud'), item = () => p.evaluate(() => window.__dm.controls.clicked || window.__dm.controls.firing);
  await p.evaluate(() => window.__dm.board());
  await expect(hud).toHaveClass(/arriving/);
  expect(await far()).toBeGreaterThan(8);
  await p.mouse.move(480, 270); await p.mouse.down(); expect(await item()).toBe(false); await p.mouse.up();
  await expect(hud).not.toHaveClass(/arriving/, { timeout: 1500 });
  expect(await far()).toBeLessThan(2.2);
  await expect(p.locator('.veil')).toHaveCount(0);
  // Back from a pause you are where you were.
  await p.evaluate(() => { window.__dm.pause(); window.__dm.board(); });
  await p.waitForTimeout(200);
  await expect(hud).not.toHaveClass(/arriving/);
  expect(faults).toEqual([]);
});
