import { expect, test } from '@playwright/test';
import { HEROES, LINEUP } from '@dreadmates/shared';
import { open } from './helpers.ts';

declare const window: any;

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
