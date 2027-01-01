import { expect } from '@playwright/test';
import { CUTTER, HOME, HEROES, LINEUP, SLOOP, berthOf } from '@dreadmates/shared';
import { open, send, test } from './helpers.ts';
import { CLIENT, SERVER } from './ports.ts';

declare const window: any;

test('a new crew starts on the Sloop and the invite names the friend already aboard', async ({ browser }) => {
  const faults: string[] = [], captain = await open(browser, 'seed=5&port=2568&choose=1', faults);
  await expect(captain.locator('#status')).toContainText('Sail solo');
  expect(await captain.evaluate(() => window.__dm.net().voyage.level)).toBe(SLOOP.level);
  const room = new URL(captain.url()).searchParams.get('room');
  const mate = await open(browser, `room=${room}&port=2568&choose=1`, faults);
  await expect(mate.locator('#status')).toContainText('Rook is aboard already.');
  await expect(mate.locator('#berths .lit')).toHaveText(['You', 'Rook']);
  expect(faults).toEqual([]);
});

test('somebody new and in a hurry chooses a pirate while the rest is made ready, and only then goes on deck', async ({ browser }) => {
  const faults: string[] = [], p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); }); p.on('pageerror', (e) => faults.push(e.message));
  // Presses everything in the very frame the first button opens, which nobody outside the page is quick enough for.
  await p.addInitScript(() => {
    const look = (): void => {
      const board = document.getElementById('board') as HTMLButtonElement | null, go = document.querySelector<HTMLButtonElement>('.choose-bar .main');
      if (!board || !go || board.disabled) { requestAnimationFrame(look); return; }
      const ready = window.__dm.ready(); board.click();
      const seen = !document.querySelector<HTMLElement>('.choose')!.hidden, faces = [...document.querySelectorAll<HTMLCanvasElement>('.pirates .card canvas')].filter((c) => c.width === 256 || c.height > 150).length;
      go.click(); document.querySelector<HTMLButtonElement>('[aria-label="Play as Ember"]')!.click();
      window.hasty = { ready, seen, faces, waits: go.disabled, aboard: !document.getElementById('hud')!.hidden };
    };
    requestAnimationFrame(look);
  });
  await p.goto(`http://localhost:${CLIENT}/?test=1&dpr=1&seed=5&port=${SERVER}&choose=1`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  expect(await p.evaluate(() => window.hasty)).toEqual({ ready: false, seen: true, faces: HEROES.length, waits: true, aboard: false });
  expect(await p.evaluate(() => performance.getEntriesByName('dm:open')[0].startTime < performance.getEntriesByName('dm:drawn')[0].startTime)).toBe(true);
  await expect.poll(() => p.evaluate(() => window.__dm.self().hero)).toBe(HEROES.find((h) => h.name === 'Ember')!.id);
  await p.getByRole('button', { name: 'Go aboard' }).click();
  await expect(p.locator('#hud')).toBeVisible();
  expect(faults).toEqual([]);
});

test("the choosing screen's styles stay in it: at sea our own bar reads like the ship's", async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2569', faults);
  const look = (at: string) => p.locator(at).evaluate((e) => { const c = getComputedStyle(e); return [c.fontSize, c.fontFamily, c.fontWeight, c.color, c.letterSpacing, c.lineHeight]; });
  expect(await look('#health .pct')).toEqual(await look('#ship .pct'));
  // A label's line is one dot less than its bar is tall, and the ship's bar is the taller of the two.
  expect((await look('#health .name')).slice(0, -1)).toEqual((await look('#ship .name')).slice(0, -1));
  const shape = (at: string) => p.locator(at).evaluate((e) => { const c = getComputedStyle(e); return [c.display, c.alignItems, c.gap]; });
  expect(await shape('#health')).toEqual(await shape('#ship'));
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

test('the Sloop can be asked for at sea, and is there at the next pier', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568&ship=1', faults);
  await send(p, { at: [0, 0, 0], anchor: 1 });
  await p.waitForFunction(() => Math.hypot(window.__dm.pose.x, window.__dm.pose.z) < 5);
  await p.evaluate(() => window.__dm.choose());
  await p.getByRole('button', { name: 'Your ship Cutter' }).click();
  const sloop = p.locator('.hulls .card').first();
  await expect(sloop).toContainText('she waits for you at the next pier');
  await sloop.locator('.take').click();
  await expect(sloop).toContainText('Waits for you at the next pier');
  await expect(p.locator('.vessel')).toHaveText('Your ship Cutter, then the Sloop');
  const home = berthOf(HOME, CUTTER.beam);
  await send(p, { at: [home.x, home.z, 0], anchor: 1 });
  await expect(sloop.locator('.who')).toHaveText('Your ship');
  expect(await p.evaluate(() => window.__dm.def().name)).toBe('Sloop');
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
  await button('Play as Squall').click();
  await expect(button('Play as Squall')).toHaveAttribute('aria-pressed', 'true');
  await expect(p.locator('.lineup')).toContainText('Squall');
  await expect(p.locator('.lineup .remove')).toHaveCount(3);
  // A person's seat bears their own name, a mate's that of the pirate. The plate ends where the cards do, whatever the name.
  for (const name of ['Jo', 'John Wick', 'Wilhelmina Straw']) {
    await p.getByLabel('Your name').fill(name);
    await expect(p.locator('.lineup .self b')).toHaveText(name);
    const edge = (at: string) => p.locator(at).last().evaluate((e) => e.getBoundingClientRect().right);
    expect(Math.abs(await edge('.me .called') - await edge('.pirates .card')), name).toBeLessThan(1.5);
    // Nor may the plate end in empty room: its longer line, the name or the words over it, fills it.
    const spare = await p.locator('.me .called').evaluate((plate) => {
      const field = plate.querySelector('input')!, over = document.createRange(), pen = document.createElement('canvas').getContext('2d')!;
      over.selectNodeContents(plate.querySelector('span')!); pen.font = getComputedStyle(field).font;
      const pencil = parseFloat(getComputedStyle(plate.querySelector('span')!).fontSize) * 1.5;
      return field.parentElement!.getBoundingClientRect().width - Math.max(pen.measureText(field.value).width, over.getBoundingClientRect().width + pencil);
    });
    expect(spare, `room after ${name}`).toBeLessThan(4);
  }
  await expect(p.locator('.lineup')).toContainText('Ember');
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

test('the light behind the pirate is painted anew when the window changes size', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await p.evaluate(() => window.__dm.choose());
  // The share of the open middle of the screen that glows like the late sun.
  const sun = async () => {
    await p.evaluate(async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); });
    const png = (await p.screenshot()).toString('base64');
    return p.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const g = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      g.drawImage(image, 0, 0);
      const { data: c } = g.getImageData(image.width * 0.36, image.height * 0.2, image.width * 0.3, image.height * 0.4);
      let lit = 0;
      for (let i = 0; i < c.length; i += 4) if (c[i] > 200 && c[i + 1] > 90 && c[i + 1] < 215 && c[i + 2] < 140) lit++;
      return lit / (c.length / 4);
    }, png);
  };
  const first = await sun();
  expect(first).toBeGreaterThan(0.15);
  for (const [width, height] of [[1440, 900], [1000, 600]]) {
    // The ships have a plain blue light. It must not stay behind the pirates.
    await p.getByRole('button', { name: 'Ships', exact: true }).click();
    expect(await sun()).toBeLessThan(0.05);
    await p.setViewportSize({ width, height });
    await p.getByRole('button', { name: 'Pirates', exact: true }).click();
    expect(await sun(), `${width}x${height}`).toBeGreaterThan(first * 0.7);
  }
  expect(faults).toEqual([]);
});

test('a friend joins by typing the code, and is told plainly when a code will not do', async ({ browser }) => {
  const faults: string[] = [], leaver: string[] = [], a = await open(browser, 'seed=5&port=2568', faults), b = await open(browser, 'seed=5&port=2568', leaver);
  const code = new URL(a.url()).searchParams.get('room')!, own = new URL(b.url()).searchParams.get('room')!;
  expect(code).toMatch(/^[B-Z]{5}$/); expect(own).not.toBe(code);
  await expect(a.locator('#extras .code b')).toHaveText(code);
  // The title again, as it stands before going aboard.
  await b.evaluate(() => { document.getElementById('menu')!.hidden = false; });
  await b.getByRole('button', { name: "Join a friend's ship" }).click();
  const field = b.getByLabel("Your friend's code"), say = b.locator('#join-say'), tell = async (text: string) => { await field.fill(text); await field.press('Enter'); };
  await tell('hello'); await expect(say).toContainText('five letters');
  await tell(own); await expect(say).toContainText('your own ship');
  // Every place taken by a friend. Each is a new one, not somebody coming back to the seat this page remembers.
  await a.evaluate(async () => { const { net } = window.__dm, port = Number(new URLSearchParams(location.search).get('port')); window.more = []; for (const hero of [2, 3, 4]) { sessionStorage.removeItem('dm-seat'); window.more.push(await net().constructor.join({ roomId: net().room.roomId, port, hero })); } });
  await tell(code); await expect(say).toContainText('Four is a full crew');
  await a.evaluate(() => Promise.all(window.more.map((n: any) => n.leave())));
  await expect.poll(() => a.evaluate(() => window.__dm.net().crewSize)).toBe(1);
  await tell(`${code.slice(0, 2)} ${code.slice(2)}`.toLowerCase());
  await b.waitForURL((u) => u.searchParams.get('room') === code);
  await b.waitForFunction(() => window.__dm?.ready());
  await expect.poll(() => a.evaluate(() => window.__dm.net().crewSize)).toBe(2);
  // The ship they left is no more. The browser itself notes the refused request.
  const c = await open(browser, `room=${own}&port=2568`, []);
  await expect(c.locator('#status')).toContainText(`The voyage of ship ${own} is over`);
  // Going over to the other ship leaves the page, and the browser cuts off a song it was still fetching.
  expect(leaver.filter((f) => !/^failed: .*\/songs\/\S+ net::ERR_ABORTED$/.test(f))).toEqual([]);
  expect(faults).toEqual([]);
});
