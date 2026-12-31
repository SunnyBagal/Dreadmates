import { expect, type Page } from '@playwright/test';
import { SERVER } from './ports.ts';
import { DEFAULT_FLAG, FLAG_BADGES, FLAG_SKULLS, RAIDER_FLAGS, readFlag } from '@dreadmates/shared';
import { open, send, test } from './helpers.ts';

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

  // Both leave. Whoever comes back finds the flag still up, and a ship of their own sets out under it.
  expect(faults).toEqual([]);
  await b.context().close();
  await a.reload();
  await a.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  expect(await flying(a)).toBe(text);
  await a.goto(`${new URL(a.url()).origin}/?test=1&dpr=0.5&seed=5&port=${SERVER}`);
  await a.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  expect(await flying(a)).toBe(text);
  // The browser itself notes that the old room turned us away. Nothing else may be wrong.
  expect(faults.filter((f) => !f.includes('status of 522'))).toEqual([]);
});

test('the skulls are fetched when first needed, reached by keyboard, and seen by the crew', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568', faults);
  const fetched = (p: Page) => p.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\/skulls-[^/]*\.js$/.test(r.name)).length);
  expect(await fetched(a)).toBe(0);
  await a.evaluate(() => window.__dm.pause());
  await a.getByRole('button', { name: 'Your flag' }).click();
  const page = a.getByRole('dialog', { name: 'Your flag' });
  await expect.poll(() => fetched(a)).toBe(1);
  // From the first skull the arrow key walks on through every other, and each comes into view.
  await page.getByRole('radio', { name: 'Badge: Skull', exact: true }).check({ force: true });
  for (const name of FLAG_BADGES.slice(FLAG_SKULLS)) {
    await a.keyboard.press('ArrowRight');
    const one = page.getByRole('radio', { name: `Badge: ${name}`, exact: true });
    await expect(one).toBeFocused();
    await expect(one).toBeChecked();
    await expect(one).toBeInViewport({ ratio: 0.9 });
  }
  await page.getByRole('button', { name: 'Fly it' }).click();
  await expect.poll(async () => readFlag(await flying(a))?.badge).toBe(FLAG_BADGES.length - 1);
  // Whoever joins now has never opened the flag maker, and gets the drawing all the same.
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2568`, faults);
  await expect.poll(async () => readFlag(await flying(b))?.badge).toBe(FLAG_BADGES.length - 1);
  await expect.poll(() => fetched(b)).toBe(1);
  expect(faults).toEqual([]);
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
  // Nothing was flown, and nothing was lost: we are told so, and the changes are there again.
  expect(await synced(a)).toBe(DEFAULT_FLAG);
  await expect(a.locator('#flag-note')).toContainText('Your changes are kept');
  await a.getByRole('button', { name: 'Your flag' }).click();
  await expect(page.getByRole('status')).toContainText('not flying yet');
  await page.getByRole('button', { name: 'Undo' }).click();
  // Back at the flag that flies, there is nothing to keep.
  await page.getByRole('button', { name: 'Leave the flag maker' }).click();
  await expect(page).toBeHidden();
  expect(await a.evaluate(() => localStorage.getItem('dm-flag-draft'))).toBeNull();
  expect(faults).toEqual([]);
});

test('the way out and the way to fly it are in sight at every size', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568', faults);
  await a.evaluate(() => { window.__dm.pause(); window.__dm.flagMaker.show(); });
  const page = a.getByRole('dialog', { name: 'Your flag' });
  for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 720], [960, 540], [700, 900]]) {
    await a.setViewportSize({ width, height });
    for (const name of ['Fly it', 'Close', 'Leave the flag maker']) await expect(page.getByRole('button', { name, exact: true }), `${name} at ${width}x${height}`).toBeInViewport({ ratio: 1 });
    // From 1280 by 720 up nothing has to be scrolled.
    if (width >= 1280) expect(await page.locator('form').evaluate((f) => f.scrollHeight - f.clientHeight), `${width}x${height}`).toBeLessThanOrEqual(1);
  }
  expect(faults).toEqual([]);
});

test('a flag can be made before going aboard, and moves to the masthead of another ship', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568&ship=2', faults);
  await a.evaluate(() => window.__dm.choose());
  await a.getByRole('button', { name: 'Flag', exact: true }).click();
  await a.getByRole('radio', { name: 'Badge: Crab' }).check({ force: true });
  await a.getByRole('button', { name: 'Fly it' }).click();
  // The ships are shown next, so that the new flag is seen flying.
  await expect(a.getByRole('button', { name: 'Ships', exact: true })).toHaveAttribute('aria-current', 'true');
  await expect.poll(async () => readFlag(await flying(a))?.badge).toBe(10);
  const text = await flying(a), old = await a.evaluate(() => { const d = window.__dm; d.oldShip = d.ship(); return d.def().level; });
  expect(old).toBe(2);
  await a.evaluate(() => window.__dm.net().pickShip(1));
  await expect.poll(() => a.evaluate(() => window.__dm.def().level)).toBe(1);
  await expect.poll(() => a.evaluate(() => window.__dm.ship() !== window.__dm.oldShip)).toBe(true);
  await expect.poll(() => flying(a)).toBe(text);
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
