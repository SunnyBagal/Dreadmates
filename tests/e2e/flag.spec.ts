import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_FLAG, RAIDER_FLAGS, readFlag } from '@dreadmates/shared';
import { open, send } from './helpers.ts';

declare const window: any;
const synced = (p: Page) => p.evaluate(() => window.__dm.net().flag);
const flying = (p: Page) => p.evaluate(() => window.__dm.ship().flag.text);

test('the captain makes a flag, everyone sees it, and it is still theirs after a reload', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568', faults);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2568`, faults);
  expect(await flying(b)).toBe(DEFAULT_FLAG);
  await a.evaluate(() => window.__dm.pause());
  await a.getByRole('button', { name: 'Your flag' }).click();
  const page = a.getByRole('dialog', { name: 'Your flag' });
  await expect(page).toBeVisible();
  await page.getByRole('radio', { name: 'Pattern: Rays' }).check({ force: true });
  await page.getByRole('radio', { name: 'Cloth: Navy' }).check({ force: true });
  await page.getByRole('radio', { name: 'Badge: Kraken' }).check({ force: true });
  // B is the weather key and V the view key in the game. Here they are letters.
  await page.getByLabel('Name on it').fill('');
  await page.getByLabel('Name on it').pressSequentially('Vile <b>Bells');
  await page.getByRole('button', { name: 'Fly it' }).click();
  await expect(page).toBeHidden();
  await expect(a.locator('#pause')).toBeVisible();
  await expect.poll(() => flying(b)).not.toBe(DEFAULT_FLAG);
  const text = await flying(b);
  expect(readFlag(text)).toMatchObject({ pattern: 11, ground: 8, badge: 3, name: 'Vile bBells' });
  expect(await a.evaluate(() => window.__dm.net().voyage.storm)).toBe(0);

  // The mate is no captain: the flag they make is kept, not flown.
  await b.evaluate((t) => { window.__dm.flagMaker.show(); window.__dm.net().hoist(t); }, RAIDER_FLAGS[1]);
  await expect(b.getByRole('button', { name: 'Fly it' })).toHaveCount(0);
  await b.getByRole('button', { name: 'Surprise me' }).click();
  await b.getByRole('button', { name: 'Keep it for later' }).click();
  await b.waitForTimeout(400);
  expect(await synced(a)).toBe(text);
  const kept = await b.evaluate(() => localStorage.getItem('dm-flag'));
  expect(readFlag(kept)).toBeDefined();

  // Both leave. Coming back alone, the old room is gone and the new ship sets out under the same flag.
  expect(faults).toEqual([]);
  await b.context().close();
  await a.reload();
  await a.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  expect(await flying(a)).toBe(text);
  // The browser itself notes that the old room turned us away. Nothing else may be wrong.
  expect(faults.filter((f) => !f.includes('status of 522'))).toEqual([]);
});

test('Esc closes the flag maker and nothing behind it', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568', faults);
  await a.evaluate(() => window.__dm.pause());
  await a.getByRole('button', { name: 'Your flag' }).click();
  const page = a.getByRole('dialog', { name: 'Your flag' });
  await page.getByRole('button', { name: 'Surprise me' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await a.keyboard.press('Escape');
  await expect(page).toBeHidden();
  await expect(a.locator('#pause')).toBeVisible();
  // Nothing was flown.
  expect(await synced(a)).toBe(DEFAULT_FLAG);
  expect(faults).toEqual([]);
});

test('the constellations come out at night, name themselves when looked at, and hide in a storm', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568&hour=12', faults);
  const drawn = () => a.evaluate(() => window.__dm.constellations.mesh.visible), gazed = () => a.evaluate(() => window.__dm.constellations.gazed);
  await expect.poll(drawn).toBe(false);
  await send(a, { hour: 23, at: [0, 0, 0] });
  await expect.poll(drawn).toBe(true);
  // Due north and 46 degrees up is the hub of the wheel.
  await a.evaluate(() => { const c = window.__dm.controls; c.yaw = -window.__dm.pose.heading; c.pitch = 46 * Math.PI / 180; });
  await expect.poll(gazed).toBe(0);
  await a.evaluate(() => { window.__dm.controls.pitch = -0.4; });
  await expect.poll(gazed).toBe(-1);
  await send(a, { storm: 1 });
  await expect.poll(drawn).toBe(false);
  expect(faults).toEqual([]);
});
