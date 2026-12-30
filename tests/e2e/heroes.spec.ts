import { expect, test, type Page } from '@playwright/test';
import { COUNTER_AT, CUTTER, TRADER, TRADER_AT, WARE, WARES, berthOf } from '../../shared/src/index.ts';
import { face, open, outToSea, self, send, ship } from './helpers.ts';

declare const window: any;
const ROPE = 104, WATER = 1000;
const card = (p: Page, hero: string) => p.locator('.card', { has: p.getByRole('heading', { name: hero, exact: true }) });
const look = (p: Page, yaw: number, pitch: number) => p.evaluate(([y, q]) => { const c = window.__dm.controls; c.yaw = y; c.pitch = q; }, [yaw, pitch]);

test('two friends join by link, pick different heroes, use an ability and sail, with 150 ms of delay', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2569', faults);
  await a.evaluate(() => window.__dm.choose());
  // The link has everything a friend needs.
  const link = new URL(await a.evaluate(() => window.__dm.invite()));
  const b = await open(browser, `room=${link.searchParams.get('room')}&port=${link.searchParams.get('port')}`, faults);
  await b.evaluate(() => window.__dm.choose());

  // Each sees what the other picks and is called, and cannot take the same hero.
  await a.getByLabel('Your name').fill('Anne');
  await card(b, 'Tully').locator('.take').click();
  await expect(card(b, 'Tully').locator('.who')).toHaveText('You');
  await expect(card(a, 'Tully').locator('.who')).toHaveText('Tully');
  await expect(card(a, 'Tully').locator('.take')).toBeDisabled();
  await expect(card(b, 'Rook').locator('.who')).toHaveText('Anne');
  await expect(card(b, 'Rook').locator('.take')).toBeDisabled();
  // Only the captain fills the empty places, and picks the ship.
  await expect(b.getByLabel('Nix comes along')).toBeHidden();
  await card(a, 'Nix').locator('.along').click();
  await expect(card(b, 'Nix').locator('.who')).toHaveText('Sails with you');
  await b.getByRole('button', { name: 'Ships', exact: true }).click();
  await expect(card(b, 'Cutter').locator('.who')).toHaveText('Your ship');
  await expect(card(b, 'Brig').locator('.take')).toBeDisabled();
  await a.evaluate(() => window.__dm.board()); await b.evaluate(() => window.__dm.board());
  await expect(a.locator('.choose')).toBeHidden();
  expect(await a.evaluate(() => window.__dm.net().crewSize)).toBe(2);
  await outToSea(a);

  // Rook throws his grapple at the mast and swings; his friend sees him on the rope.
  const slot = (await self(a)).slot;
  await send(a, { anchor: 1, sail: 0, place: [-1, 1.5, -1.6] });
  await expect.poll(async () => (await self(a)).x).toBeLessThan(-0.8);
  await look(a, 0.95, 1.05); await a.waitForTimeout(300);
  await a.evaluate(() => { window.__dm.net().correction = 0; });
  await a.keyboard.press('q');
  await expect.poll(async () => (await self(a)).station).toBe(ROPE);
  await expect.poll(() => b.evaluate((s) => window.__dm.net().mateAt(s).station, slot)).toBe(ROPE);
  await a.waitForTimeout(600);
  // Our own step and the server's agree about the flight, so nothing snaps.
  expect(await a.evaluate(() => window.__dm.net().correction)).toBeLessThan(0.3);
  await a.keyboard.press('Space');
  await expect.poll(async () => (await self(a)).station).toBe(0);
  await expect.poll(async () => (await self(a)).cool).toBeGreaterThan(0);

  // And away.
  await send(b, { anchor: 0, place: [0, 2.3, -5.9] }); await face(b, 0);
  await send(b, { mates: false });
  await expect(b.locator('#prompt')).toContainText('Take the wheel');
  await b.keyboard.press('f');
  await expect.poll(async () => (await self(b)).station).toBe(1);
  await b.keyboard.down('w');
  await expect.poll(async () => (await ship(a)).speed, { timeout: 12000 }).toBeGreaterThan(4);
  await b.keyboard.up('w');
  expect(faults).toEqual([]);
});

test('a reload, and a lost connection, bring you back to your own hero and place', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2568&hero=3', faults);
  await outToSea(a);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2568`, faults);
  await send(a, { anchor: 1, sail: 0, place: [0.9, 1.5, -2.2] });
  await a.waitForTimeout(300);
  const was = await self(a), crew = () => b.evaluate(() => window.__dm.net().crewSize), captain = () => b.evaluate(() => window.__dm.net().voyage.captain - 1);
  expect(was.hero).toBe(3); expect(await captain()).toBe(was.slot);

  await a.reload();
  await a.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  await a.evaluate(() => window.__dm.board());
  expect(await a.evaluate(() => window.__dm.net().returned)).toBe(true);
  const now = await self(a);
  expect([now.slot, now.hero, now.name]).toEqual([was.slot, 3, 'Nix']);
  await expect.poll(crew).toBe(2);
  await expect.poll(captain).toBe(was.slot);

  // The line is cut with no reload. It says so, a mate minds the body, and then it carries on by itself.
  await a.evaluate(() => {
    const e = document.getElementById('cut-off')!;
    new MutationObserver(() => { if (!e.hidden) window.told = e.innerText; }).observe(e, { attributes: true });
    window.__dm.net().room.connection.transport.ws.close();
  });
  await expect.poll(() => a.evaluate(() => window.told)).toContain('Lost the connection');
  await expect(a.locator('#cut-off')).toBeHidden({ timeout: 10000 });
  await expect.poll(crew).toBe(2);
  const back = await self(a);
  expect([back.slot, back.hero]).toEqual([was.slot, 3]);
  // And the hands work again.
  await send(a, { place: [0.9, 1.5, -2.2] }); await face(a, 0); await a.waitForTimeout(400);
  // Being put there was a jump of its own. From here on nothing should need putting right.
  await a.evaluate(() => { window.__dm.net().correction = 0; });
  const from = (await self(a)).z;
  await a.keyboard.down('w'); await a.waitForTimeout(500); await a.keyboard.up('w');
  expect((await self(a)).z).toBeGreaterThan(from + 1);
  expect(await a.evaluate(() => window.__dm.net().correction)).toBeLessThan(0.05);
  expect((await self(a)).frame).not.toBe(WATER);
  expect(faults).toEqual([]);
});

test('the Brig is locked until the crew have bought her, and then she is yours', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  const ships = async () => { await p.evaluate(() => window.__dm.choose()); await p.getByRole('button', { name: 'Ships', exact: true }).click(); };
  await ships();
  await expect(card(p, 'Brig').locator('.who')).toHaveText(/^Buy her from the trader on Penny Cay for \d+ gold$/);
  await expect(card(p, 'Brig').locator('.take')).toBeDisabled();
  await p.evaluate(() => window.__dm.board());
  // At the trader, with the price in hand.
  const berth = berthOf(TRADER, CUTTER.beam);
  await send(p, { at: [berth.x, berth.z, 0], anchor: 1, speed: 0, gold: WARES[WARE.BRIG].gold, land: [COUNTER_AT.x, COUNTER_AT.z] });
  await face(p, TRADER_AT.yaw + Math.PI);
  await p.waitForFunction(() => window.__dm.handy().act === 'trade');
  await p.keyboard.press('e');
  await expect(p.locator('#stall')).toBeVisible();
  await p.keyboard.press(String(WARE.BRIG + 1));
  await expect.poll(() => p.evaluate(() => window.__dm.net().voyage.level)).toBe(2);
  await expect.poll(() => p.evaluate(() => localStorage.getItem('dm-brig'))).toBe('1');
  await ships();
  await expect(card(p, 'Brig').locator('.who')).toHaveText('Your ship');
  await expect(card(p, 'Cutter').locator('.who')).toHaveText('Yours too. Press to sail her');
  // And she is there from the start of the next voyage.
  await p.evaluate(() => { history.replaceState(null, '', location.href.replace(/&room=[^&]*/, '') + '&choose=1'); });
  await p.reload();
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  await ships();
  await expect(card(p, 'Cutter').locator('.who')).toHaveText('Your ship');
  await expect(card(p, 'Brig').locator('.who')).toHaveText('Yours too. Press to sail her');
  await expect(card(p, 'Brig').locator('.take')).toBeEnabled();
  expect(faults).toEqual([]);
});
