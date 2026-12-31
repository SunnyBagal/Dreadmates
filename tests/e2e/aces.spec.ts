import { expect } from '@playwright/test';
import { open, outToSea, send, test } from './helpers.ts';

declare const window: any;

test('two of our heroes among the raiders look like themselves, and are announced before they act', async ({ browser }, info) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(p);
  await send(p, { anchor: 1, sail: 0, speed: 0, mates: false, place: [2, 1.5, 0.4], foe: { far: 14, bearing: 1.5, heading: 0 }, aces: [2, 6] });
  const men = () => p.evaluate(() => window.__dm.fight().foes[0].crew.map((c: any) => [c.mesh.geometry.uuid, c.mesh.material.color.getHex()]));
  await expect.poll(async () => (await men())[2][1]).toBe(0xecd1cd);
  const [, plain, one, two] = await men();
  expect(new Set([plain[0], one[0], two[0]]).size).toBe(3); expect(two[1]).toBe(0xecd1cd); expect(plain[1]).toBe(0xffffff);
  const look = () => p.evaluate(() => { const d = window.__dm, f = d.fight().foes[0], ours = d.pose, dx = f.pose.x - ours.x, dz = f.pose.z - ours.z, n = Math.hypot(dx, dz); d.controls.yaw = Math.atan2(dx, dz) - ours.heading; d.controls.pitch = 0; return n; });
  await look(); await p.waitForTimeout(400); await p.screenshot({ path: info.outputPath('crew.png') });
  await expect(p.locator('#news')).toContainText('Ember is with them', { timeout: 20000 });
  await look(); await p.waitForTimeout(900); await p.screenshot({ path: info.outputPath('ember.png') });
  await expect(p.locator('#news')).toContainText('Nightshade is with them', { timeout: 20000 });
  await p.waitForTimeout(3500); await look(); await p.waitForTimeout(300); await p.screenshot({ path: info.outputPath('silk.png') });
  expect(faults).toEqual([]);
});
