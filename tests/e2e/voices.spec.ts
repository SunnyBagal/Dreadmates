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
  expect(faults).toEqual([]);
  await p.reload({ waitUntil: 'commit' });
  // Whatever the page we left was still fetching is broken off by leaving it. That much, and nothing else, is our own doing.
  for (const f of faults.splice(0)) expect(f).toMatch(/^failed: http:\/\/localhost:\d+\/\S+ net::ERR_ABORTED$/);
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
  // It never lies over the big news, one line or three, nor over what mates out of sight are saying, in a small window or a large one.
  const apart = async (what: string): Promise<void> => {
    const [b, n] = await p.evaluate(() => ['lookout', 'news'].map((id) => { const e = document.getElementById(id)!, r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, text: e.textContent }; }));
    expect(n.text, what).not.toBe(''); expect(b.top, what).toBeGreaterThanOrEqual(n.bottom);
    const said = await p.evaluate(() => [...document.querySelectorAll('.speech.aside:not([hidden])')].map((e) => e.getBoundingClientRect().top));
    for (const top of said) expect(top, `${what}, words aside`).toBeGreaterThanOrEqual(b.bottom);
  };
  await expect(p.locator('#news')).toHaveText('Man the cannons!');
  await apart('one line');
  await expect(box).toBeHidden({ timeout: 8000 });
  await p.waitForTimeout(3000);
  await expect(box).toBeHidden();
  for (const [width, height] of [[960, 540], [1280, 720], [1920, 1200]]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => { const d = window.__dm; d.fight().tell('Storm ahead of us, and a raider coming out of it with all her guns run out! Reef the sail, close the hatches, and hold on to something until she is by.'); d.lookout.call('storm', d.pose.x + 90, d.pose.z); });
    await expect(box).toBeVisible(); await expect(p.locator('#news')).toHaveText(/^Storm ahead/);
    await p.waitForTimeout(100);
    await apart(`three lines at ${width}`);
    await expect(box).toBeHidden({ timeout: 8000 });
  }
  expect(faults).toEqual([]);
});

test('a tornado is called once, by one voice, with the side it stands on', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(p); await send(p, { anchor: 1 });
  // Everything anybody is asked to say from now on.
  await p.evaluate(() => { const v = window.__dm.audio.voices, say = v.say.bind(v); window.asked = []; v.say = (who: number, line: string, ...more: unknown[]) => { window.asked.push(line); return say(who, line, ...more); }; });
  await send(p, { tornado: 160 });
  const box = p.locator('#lookout');
  await expect(box).toBeVisible();
  await expect(box).toHaveAttribute('data-side', 'ahead'); await expect(box).toContainText(/tornado/i);
  await expect(p.locator('#news')).toHaveText(/^A tornado!/);
  await expect(box).toBeHidden({ timeout: 8000 });
  await p.waitForTimeout(3000);
  await expect(box).toBeHidden();
  // Something may drift by meanwhile, and is called too.
  expect(await p.evaluate(() => window.asked.filter((l: string) => l !== 'treasure'))).toEqual(['tornado']);
  expect(faults).toEqual([]);
});
