import { expect } from '@playwright/test';
import { CLIENT, SERVER } from './ports.ts';
import { self, test } from './helpers.ts';
declare const window: any;

/** Cmd+Shift+4 on a Mac: the page must let go of the mouse, or the system's crosshair cannot move. */
test('Cmd lends the mouse back for a screenshot, and a click returns it', async ({ page: p }) => {
  await p.goto(`http://localhost:${CLIENT}/?test=1&mouse=1&dpr=0.5&seed=3&port=${SERVER}`);
  await expect(p.getByRole('button', { name: 'Come aboard' })).toBeEnabled({ timeout: 25000 });
  await p.getByRole('button', { name: 'Come aboard' }).click();
  const held = () => p.evaluate(() => !!document.pointerLockElement);
  const buttons = () => p.evaluate(() => { const i = { mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0 }; window.__dm.controls.fill(i); return [i.mx, i.mz, i.buttons]; });
  // The browser says it holds the mouse a moment before the page hears of it, and until then keys do nothing.
  await expect.poll(async () => await held() && await p.evaluate(() => window.__dm.controls.active)).toBe(true);

  // Walking, looking and holding F when Cmd goes down. The Mac never reports those keys coming up.
  // F goes down in mid jump, where it reaches nothing: a cannon stands within reach of this spot, and a gunner does not walk.
  await p.keyboard.press('Space');
  await expect.poll(async () => (await self(p)).grounded, { intervals: [20] }).toBe(false);
  await p.keyboard.down('f');
  await p.keyboard.down('w');
  await expect.poll(async () => Math.hypot((await self(p)).vx, (await self(p)).vz)).toBeGreaterThan(1);
  expect((await self(p)).station).toBe(0);
  await p.keyboard.down('Meta');
  await expect.poll(held).toBe(false);
  await p.keyboard.down('Shift');
  await p.keyboard.press('4');
  await p.keyboard.up('Shift');
  await p.keyboard.up('Meta');
  expect(await p.evaluate(() => window.__dm.controls.item)).toBe(0); // That 4 was not for the rifle.
  expect(await buttons()).toEqual([0, 0, 0]);
  await expect.poll(async () => Math.hypot((await self(p)).vx, (await self(p)).vz), { intervals: [30] }).toBeLessThan(0.1); // Often, as the quiet time below runs from Cmd.
  await expect(p.locator('#pause')).toBeHidden();
  await expect(p.locator('#hud')).toBeVisible();
  // Nothing about the mouse in the picture. The reminder comes once it is moving over the page again.
  await expect(p.locator('#grab')).toBeHidden();
  await p.mouse.move(300, 200);
  await expect(p.locator('#grab')).toBeHidden();
  await p.waitForTimeout(900);
  await p.mouse.move(340, 230);
  await p.mouse.move(420, 300);
  await expect(p.locator('#grab')).toBeVisible();

  // Keys still walk, but only a click takes the mouse, and that click does not fire.
  await p.keyboard.up('w');
  await p.keyboard.up('f');
  await p.keyboard.press('d');
  expect(await held()).toBe(false);
  await p.mouse.click(400, 300);
  await expect.poll(held).toBe(true);
  expect(await p.evaluate(() => window.__dm.controls.firing)).toBe(false);
  await expect(p.locator('#grab')).toBeHidden();
  await expect(p.locator('#pause')).toBeHidden();

  // Losing the mouse any other way still opens the panel.
  await p.evaluate(() => document.exitPointerLock());
  await expect(p.locator('#pause')).toBeVisible();
});
