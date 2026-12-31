import { expect } from '@playwright/test';
import { PLAY, acePlay } from '../../shared/src/index.ts';
import { open, outToSea, send, test } from './helpers.ts';

declare const window: any;
// Not a test but a camera: PICTURES=1 npx playwright test portraits. Every hero who sails with the raiders, close by: in the light, at the warning, and at the thing itself.
test('portraits of the heroes among the raiders', async ({ browser }, info) => {
  test.skip(!process.env.PICTURES, 'only when asked for'); test.setTimeout(175_000);
  const p = await open(browser, 'seed=5&hour=11&port=2568&hero=3', []);
  await p.setViewportSize({ width: 1280, height: 720 });
  const sharp = () => p.evaluate(() => { const r = window.__dm.renderer; r.setPixelRatio(1); r.setSize(1280, 720); });
  await outToSea(p);
  const shot = async (name: string) => { await sharp(); await p.waitForTimeout(120); await p.screenshot({ path: info.outputPath(`${name}.png`) }); };
  /** On the raider: from outside her rail on the side they stand, at the first of the two. */
  const near = (wide = false) => p.evaluate((w) => { const d = window.__dm, a = d.fight().foes[0].men.place(2), s = Math.sign(a.x) || 1; d.cam({ ship: true, foe: true, from: w ? { x: s * 9, y: 5, z: a.z + 5 } : { x: s * 4.6, y: 3.1, z: a.z + 1.6 }, to: { x: a.x * 0.6, y: w ? 3 : 2.5, z: a.z + (w ? -1 : 0.3) } }); }, wide);
  const names = ['', 'rook', 'ember', '', 'tully', 'gale', 'silk', 'saffron'], play = async () => acePlay(await p.evaluate(() => window.__dm.net().voyage.foes[0].aces));
  for (const [h, other] of [[1, 2], [4, 5], [6, 7], [2, 1], [5, 4], [7, 6]] as const) {
    await send(p, { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, flood: 0, mates: false, holdFire: true, place: [2, 1.5, 0.4], foe: { far: 16, bearing: 1.5, heading: 0 }, aces: [h, other] });
    await p.waitForTimeout(1600); await near(); await shot(`${names[h]}-1-light`);
    // Only this one now, so that it is his turn.
    await send(p, { holdFire: false, aces: [h], holed: h === 4 ? 3 : 0, bloody: h === 7 ? 60 : 0 });
    await expect.poll(play, { timeout: 14000, intervals: [50] }).toBe(PLAY.WARNING).catch(() => console.log(names[h], 'never began'));
    await near(); await p.waitForTimeout(700); await shot(`${names[h]}-2-warning`);
    for (let n = 0; n < 60 && await play() === PLAY.WARNING; n++) await p.waitForTimeout(50);
    if (h === 1) {
      // He stands on our deck now, and is looked for there.
      const over = await p.waitForFunction(() => window.__dm.fight().foes[0].men.over[2], null, { timeout: 5000 }).then(() => true, () => false);
      if (!over) console.log('rook never landed');
      await p.waitForTimeout(2300);
      await p.evaluate(() => { const d = window.__dm, a = d.fight().foes[0].men.place(2), s = Math.sign(a.x) || 1; d.cam({ ship: true, from: { x: a.x - s * 3.4, y: a.y + 2.4, z: a.z - 2.6 }, to: { x: a.x, y: a.y + 0.9, z: a.z } }); });
    } else await near(true);
    await p.waitForTimeout(h === 1 ? 60 : 900); await shot(`${names[h]}-3-done`);
  }
});
