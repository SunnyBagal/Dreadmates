import { expect } from '@playwright/test';
import { HEROES } from '@dreadmates/shared';
import { open, outToSea, send, test } from './helpers.ts';

declare const window: any;

test('the screams are here soon after play begins, and one mouth never says two things at once', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await p.mouse.click(400, 300);
  // A first word asked for too early only sends for the file.
  await expect.poll(() => p.evaluate(() => window.__dm.audio.voices.say(1, 'ult')), { timeout: 15000 }).toBe(true);
  expect(await p.evaluate(() => window.__dm.audio.voices.say(1, 'ult'))).toBe(false);
  // Everybody else has a scream too, and an enemy's mouth is not ours.
  for (const h of HEROES.slice(1)) expect(await p.evaluate((id) => window.__dm.audio.voices.say(id, 'ult', { x: 5, y: 2, z: 5 }), h.id), h.name).toBe(true);
  expect(await p.evaluate(() => window.__dm.audio.voices.say(1, 'ult', { x: 5, y: 2, z: 5 }, true))).toBe(true);
  // A long way off nobody hears it.
  expect(await p.evaluate(() => window.__dm.audio.voices.say(2, 'ult', { x: 5000, y: 2, z: 5 }, true))).toBe(false);
  expect(faults).toEqual([]);
});

test('every pirate and Bo have their small lines, and each file is fetched only once somebody needs it', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults), got = new Set<string>();
  p.on('response', (r) => { const m = /voices\/(\w+)\.mp3/.exec(r.url()); if (m) got.add(m[1]); });
  // Somebody clicks all the while the page loads, which opens the sound early. Not a word is fetched before the first picture stands all the same.
  await p.reload({ waitUntil: 'commit' });
  for (let i = 0; i < 100 && !(await p.evaluate(() => performance.getEntriesByName('dm:shown').length).catch(() => 0)); i++) { await p.mouse.click(5, 5); await p.waitForTimeout(100); }
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  await p.evaluate(() => window.__dm.board());
  await p.waitForTimeout(1500);
  const { shown, first } = await p.evaluate(() => ({ shown: performance.getEntriesByName('dm:shown')[0].startTime, first: Math.min(...performance.getEntriesByType('resource').filter((e) => e.name.includes('voices/')).map((e) => e.startTime)) }));
  expect(first, 'the first voice').toBeGreaterThan(shown);
  expect(Number.isFinite(first), 'some voice was fetched').toBe(true);
  await p.mouse.click(400, 300);
  expect(got.has('smoke')).toBe(false);
  for (const who of [0, ...HEROES.map((h) => h.id)]) {
    // A call goes before small talk, so none of these has to wait for the crew to be quiet.
    await expect.poll(() => p.evaluate((id) => window.__dm.audio.voices.say(id, 'right'), who), { timeout: 15000, message: `voice ${who}` }).toBe(true);
  }
  expect(got.has('smoke')).toBe(true);
  expect(faults).toEqual([]);
});

test('a raider on the left is called once, with a face and a name for those who cannot hear', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  // First our ship, then the raider: which side she is on is reckoned from where we lie as she comes.
  await outToSea(p);
  await send(p, { anchor: 1, foe: { far: 60, bearing: 1.57, heading: 0 }, holdFire: true });
  const box = p.locator('#lookout');
  await expect(box).toBeVisible();
  await expect(box).toHaveAttribute('data-side', 'left');
  await expect(box).toContainText(/left/i);
  await expect(box).toBeHidden({ timeout: 8000 });
  await p.waitForTimeout(3000);
  await expect(box).toBeHidden();
  expect(faults).toEqual([]);
});
