import { expect } from '@playwright/test';
import { TREASURE } from '@dreadmates/shared';
import { open, send, test } from './helpers.ts';

declare const window: any;

test('from the spot where you start, turning to the island offers to sail there', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults), prompt = p.locator('#prompt');
  // A cannon is within reach from here. That must not hide the first thing a new player is told to look for.
  await expect(prompt).toContainText('Man the cannon');
  await p.evaluate((t) => { const d = window.__dm; d.controls.yaw = Math.atan2(t.x - d.pose.x, t.z - d.pose.z) - d.pose.heading; }, { x: TREASURE.x, z: TREASURE.z });
  await expect(prompt).toContainText('Sail to Gullbone Isle');
  await p.keyboard.press('t');
  await expect(p.locator('#bo')).toContainText('Gullbone Isle');
  await expect(prompt).not.toContainText('Sail to');
  expect(faults).toEqual([]);
});

test('a tap on T while the page stalls still sends her to the island, and is not taken for holding it', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await p.evaluate((t) => { const d = window.__dm; d.controls.yaw = Math.atan2(t.x - d.pose.x, t.z - d.pose.z) - d.pose.heading; }, { x: TREASURE.x, z: TREASURE.z });
  // Nobody presses before the game has seen what they look at.
  await expect(p.locator('#prompt')).toContainText('Sail to Gullbone Isle');
  await p.evaluate(async () => {
    const key = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyT', key: 't' })), frame = () => new Promise(requestAnimationFrame);
    key('keydown');
    const from = performance.now(); while (performance.now() - from < 700);
    // The page draws again before it hears that the key came up.
    await frame(); await frame();
    key('keyup');
  });
  await expect(p.locator('#bo')).toContainText('Gullbone Isle');
  expect(faults).toEqual([]);
});

test('the longest news keeps clear of the compass and the note', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await p.evaluate(() => { document.getElementById('stats')!.hidden = true; });
  for (const [width, height] of [[1024, 640], [1280, 720], [1512, 860], [1920, 1200]]) {
    await p.setViewportSize({ width, height });
    const over = await p.evaluate(() => {
      const e = document.getElementById('news')!, was = e.textContent, r = document.createRange(), hit: string[] = [];
      e.textContent = 'Widowmaw. The charts say nothing of it, and sailors will not speak of it.';
      r.selectNodeContents(e);
      const task = document.getElementById('task')!, hidden = task.hidden; task.hidden = false;
      for (const id of ['compass', 'task']) { const b = document.getElementById(id)!.getBoundingClientRect(); for (const a of r.getClientRects()) if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hit.push(id); }
      task.hidden = hidden; e.textContent = was;
      return hit;
    });
    expect(over, `${width} by ${height}`).toEqual([]);
  }
  expect(faults).toEqual([]);
});

test('the gauges of a gun and of the wheel keep clear of the bars, what they say, and the badge', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await p.evaluate(() => { document.getElementById('stats')!.hidden = true; });
  // Both have two.
  for (const [station, last] of [[12, '#gauge2'], [1, '#gauge2']] as const) {
    await send(p, { at: [0, 0, 0], breach: 2, flood: 0.3, station });
    await expect(p.locator(last)).toBeVisible(); await expect(p.locator('#water')).toBeVisible(); await expect(p.locator('#able')).toBeVisible();
    for (const [width, height] of [[960, 540], [1024, 640], [1280, 720], [1512, 860], [1920, 1200], [2560, 1440]]) {
      await p.setViewportSize({ width, height });
      for (const id of ['water', 'able']) {
        const gap = await p.evaluate((id) => { const a = document.getElementById(id)!.getBoundingClientRect(), g = document.getElementById('gauges')!.getBoundingClientRect(); return Math.max(g.left - a.right, a.left - g.right, g.top - a.bottom, a.top - g.bottom); }, id);
        expect(gap, `${id} at ${width} by ${height}, station ${station}`).toBeGreaterThan(4);
      }
    }
  }
  expect(faults).toEqual([]);
});

test('two who stand on the same spot do not see the inside of each other', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568', faults), b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2568`, faults);
  const drawn = () => a.evaluate(() => window.__dm.crew[1].mesh.visible);
  await expect.poll(drawn).toBe(true);
  await send(a, { place: [0, 1.5, 3] }); await send(b, { place: [0.2, 1.5, 3.1] });
  await expect.poll(drawn).toBe(false);
  await send(b, { place: [0, 1.5, 4.2] });
  await expect.poll(drawn).toBe(true);
  expect(faults).toEqual([]);
});

test('Bo is nobody’s hero and no friend: alone you sail alone, and may change back to Rook', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await p.evaluate(() => window.__dm.choose());
  const cards = p.locator('.card'), rook = cards.nth(0).locator('.take'), ember = cards.nth(1).locator('.take');
  await expect(p.locator('.choose-say')).toContainText('You sail alone');
  await ember.click();
  await expect(ember).toHaveAttribute('aria-pressed', 'true');
  await expect(rook).toBeEnabled();
  await rook.click();
  await expect(rook).toHaveAttribute('aria-pressed', 'true');
  expect(faults).toEqual([]);
});

test('left behind in the water, F has to be held, and a gauge shows how long', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await send(p, { at: [0, 0, 0], shark: false, water: [90, 0, 0] });
  await expect(p.locator('#prompt')).toContainText('Hold to give up and wake aboard');
  await p.keyboard.down('f');
  await expect(p.locator('#gauge')).toContainText('keep holding');
  await expect.poll(() => p.evaluate(() => window.__dm.self().frame)).toBe(0);
  await p.keyboard.up('f');
  await expect(p.locator('#gauge')).toBeHidden();
  expect(faults).toEqual([]);
});

test('a change of sharpness never shows an empty picture', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568', faults);
  // `dpr` fixes the size of the picture, and then nothing is ever wiped.
  await a.goto(a.url().replace('dpr=0.5&', ''));
  // Leaving the first page drops whatever was still on its way to it. That is the browser's doing, not a fault.
  faults.splice(0, faults.length, ...faults.filter((f) => !f.endsWith('net::ERR_ABORTED')));
  await a.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 }); await a.evaluate(() => window.__dm.board());
  await a.waitForTimeout(1000);
  // Every frame is looked at after the game has drawn it and before it is shown, on a machine whose graphics chip is slow. The game waits for the chip by reading a dot
  // of the picture, so that is where the time goes: time lost outside the drawing looks like a browser holding the page back, and then the picture rightly stays sharp.
  const seen = await a.evaluate(() => new Promise<{ frames: number; empty: number; sizes: string[] }>((done) => {
    const game = [...document.querySelectorAll('canvas')].find((c) => c.clientWidth === innerWidth && c.clientHeight === innerHeight)!, eye = document.createElement('canvas'), g = eye.getContext('2d', { willReadFrequently: true })!, sizes = new Set<string>(), until = performance.now() + 9000;
    const gl = window.__dm.renderer.getContext(), read = gl.readPixels, slow = (ms: number) => { const t = performance.now(); while (performance.now() - t < ms) { /* drawing */ } };
    gl.readPixels = function (...a: unknown[]) { slow(60); return read.apply(this, a); };
    eye.width = eye.height = 4; let frames = 0, empty = 0;
    const look = () => {
      requestAnimationFrame(look);
      g.clearRect(0, 0, 4, 4); g.drawImage(game, 0, 0, 4, 4); frames++; sizes.add(`${game.width}x${game.height}`);
      if (g.getImageData(1, 1, 1, 1).data[3] === 0) empty++;
      slow(60);
      if (performance.now() > until) done({ frames, empty, sizes: [...sizes] });
    };
    requestAnimationFrame(look);
  }));
  console.log('sharpness', seen);
  expect(seen.sizes.length).toBeGreaterThan(1); expect(seen.empty).toBe(0); expect(faults).toEqual([]);
});

test('the words in the middle keep clear of the bars, with four mates hurt and the longest there are', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568', faults);
  for (const [width, height] of [[960, 540], [1120, 630], [1000, 700], [1180, 760], [1280, 720], [1440, 900]]) {
    await a.setViewportSize({ width, height });
    const over = await a.evaluate(() => {
      const $ = (id: string) => document.getElementById(id)!, real = $('prompt'), words = real.cloneNode(false) as HTMLElement, out: string[] = [];
      for (const m of document.querySelectorAll<HTMLElement>('#vitals .mate-hp')) { m.hidden = false; m.querySelector('.pct')!.textContent = '57%'; }
      for (const id of ['water', 'eat']) $(id).hidden = false;
      $('water').textContent = '100% water, going down';
      real.after(words);
      const box = (e: Element) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
      for (const [cls, text] of [['on', 'Find the gold mark on the compass, look that way and press T. Bo will take her there.'], ['on', 'Swim for it, or stay with her to the end'], ['on low', 'F Let go      W S sail      A D steer      Mouse look']]) {
        words.className = cls; words.textContent = text; const w = box(words);
        for (const e of document.querySelectorAll('#vitals .bar:not([hidden]) > *')) { const k = box(e).width ? box(e) : e.getBoundingClientRect(); if (k.width && k.left < w.right && k.right > w.left && k.top < w.bottom && k.bottom > w.top) out.push(`${text.slice(0, 12)} over ${e.className || e.id || e.tagName}`); }
      }
      words.remove(); return { mates: document.querySelectorAll('#vitals .mate-hp:not([hidden])').length, out };
    });
    expect(over, `${width}x${height}`).toEqual({ mates: 4, out: [] });
  }
  expect(faults).toEqual([]);
});
