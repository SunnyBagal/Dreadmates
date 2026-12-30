import { expect } from '@playwright/test';
import { HEROES, LINEUP, SLOOP } from '@dreadmates/shared';
import { open, test } from './helpers.ts';

declare const window: any;

test('a new crew starts on the Sloop and the invite names the friend already aboard', async ({ browser }) => {
  const faults: string[] = [], captain = await open(browser, 'seed=5&port=2568&choose=1', faults);
  await expect(captain.locator('#status')).toContainText('Sail solo');
  expect(await captain.evaluate(() => window.__dm.net().voyage.level)).toBe(SLOOP.level);
  const room = new URL(captain.url()).searchParams.get('room');
  const mate = await open(browser, `room=${room}&port=2568&choose=1`, faults);
  await expect(mate.locator('#status')).toContainText('Rook is aboard already.');
  expect(faults).toEqual([]);
});

test('previewing a pirate keeps every target still and leaving keeps the preview', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await p.evaluate(() => window.__dm.choose());
  await p.setViewportSize({ width: 1280, height: 720 });
  await expect(p.locator('.row .mine')).toBeVisible();
  await expect(p.locator('.mine .along')).toBeHidden();
  await expect(p.locator('.crown:visible')).toHaveCount(0);
  const cards = p.locator('.card:visible');
  const positions = () => cards.evaluateAll((els) => els.map((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  }));
  for (const lineup of [HEROES, LINEUP]) {
    const heroes = lineup === HEROES;
    if (!heroes) await p.getByRole('button', { name: 'Ships', exact: true }).click();
    await expect(cards.locator('h3')).toHaveText(lineup.map((item) => item.name));
    const before = await positions();
    for (const [i, item] of lineup.entries()) {
      // Near the edge, where a change of one text line used to move the target away.
      const box = before[i], x = box.x + box.width / 4, y = box.y + box.height - 4;
      await p.mouse.move(x, y);
      if (heroes) await expect(p.locator('.about h2')).toHaveText(item.name);
      const cursors = await p.evaluate(async ([x, y]) => {
        const samples = [];
        for (let frame = 0; frame < 4; frame++) {
          await new Promise(requestAnimationFrame);
          samples.push(getComputedStyle(document.elementFromPoint(x, y)!).cursor);
        }
        return samples;
      }, [x, y]);
      const expected = await cards.nth(i).locator('.take').isEnabled() ? 'pointer' : 'default';
      expect(cursors, item.name).toEqual(Array(4).fill(expected));
      expect(await positions(), item.name).toEqual(before);
    }
    if (heroes) {
      await p.mouse.move(2, 2);
      await expect(p.locator('.about h2')).toHaveText(HEROES.at(-1)!.name);
      await cards.first().locator('.take').focus();
      await expect(p.locator('.about h2')).toHaveText(HEROES[0].name);
    }
  }
  expect(faults).toEqual([]);
});

test('crew seats fill separately from playing a pirate and stay put when a mate leaves', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2569&choose=1', faults);
  await p.evaluate(() => window.__dm.choose());
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  const add = (name: string) => button(`Add ${name} to crew`), remove = (name: string) => button(`Remove ${name} from crew`);
  await expect(p.locator('.lineup li')).toHaveCount(4);
  await expect(p.locator('.lineup .open-seat')).toHaveCount(3);
  await expect(p.locator('.pirates input[type=checkbox]')).toHaveCount(0);
  await expect(add('Rook')).toBeHidden();
  for (const name of ['Ember', 'Saffron', 'Tully']) {
    await add(name).click();
    await expect(remove(name)).toBeVisible();
    await expect(add(name)).toBeHidden();
    await expect(button('Play as Rook')).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(add('Nix')).toBeDisabled();
  const last = await remove('Tully').boundingBox();
  await remove('Saffron').click();
  await expect(add('Nix')).toBeEnabled();
  expect(await remove('Tully').boundingBox()).toEqual(last);
  await add('Nix').focus();
  await p.keyboard.press('Enter');
  await expect(remove('Nix')).toBeVisible();
  await button('Play as Gale').click();
  await expect(button('Play as Gale')).toHaveAttribute('aria-pressed', 'true');
  await expect(p.locator('.lineup')).toContainText('Gale');
  await expect(p.locator('.lineup .remove')).toHaveCount(3);
  expect(faults).toEqual([]);
});

test('a new captain can add a mate without losing the existing crew', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568', faults);
  const room = new URL(a.url()).searchParams.get('room');
  const b = await open(browser, `room=${room}&port=2568&hero=2`, faults);
  for (const p of [a, b]) await p.evaluate(() => window.__dm.choose());
  await a.getByRole('button', { name: 'Add Nix to crew' }).click();
  await expect(b.locator('.lineup')).toContainText('Nix');
  await a.getByRole('button', { name: 'Make captain' }).click();
  await expect(a.locator('.lineup .remove')).toHaveCount(0);
  await b.getByRole('button', { name: 'Add Tully to crew' }).click();
  await expect(b.getByRole('button', { name: 'Remove Tully from crew' })).toBeVisible();
  await expect(b.getByRole('button', { name: 'Remove Nix from crew' })).toBeVisible();
  await expect(a.locator('.crew-size')).toContainText('4 / 4');
  expect(faults).toEqual([]);
});
