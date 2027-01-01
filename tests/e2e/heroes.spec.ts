import { expect, type Page } from '@playwright/test';
import { COUNTER_AT, CUTTER, HERO, RAIDER, TRADER, TRADER_AT, WARE, WARES, WORK, berthOf } from '../../shared/src/index.ts';
import { face, open, outToSea, self, send, ship, test } from './helpers.ts';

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
  await expect(b.getByRole('button', { name: 'Add Nix to crew' })).toBeHidden();
  await expect(b.locator('.along:visible')).toHaveCount(0);
  await card(a, 'Nix').getByRole('button', { name: 'Add Nix to crew' }).click();
  await expect(a.getByRole('button', { name: 'Remove Nix from crew' })).toBeVisible();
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

test('the Brig is free to all, and the Galleon is locked until the crew have bought her', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  const ships = async () => { await p.evaluate(() => window.__dm.choose()); await p.getByRole('button', { name: 'Ships', exact: true }).click(); };
  await ships();
  // She lies at the home pier, where any ship they may sail can be had.
  await expect(card(p, 'Brig').locator('.take')).toBeEnabled();
  await expect(card(p, 'Galleon').locator('.who')).toHaveText(/^Buy her from the trader on Penny Cay for \d+ gold$/);
  await expect(card(p, 'Galleon').locator('.take')).toBeDisabled();
  await p.evaluate(() => window.__dm.board());
  // At the trader, with the price in hand.
  const berth = berthOf(TRADER, CUTTER.beam);
  await send(p, { at: [berth.x, berth.z, 0], anchor: 1, speed: 0, gold: WARES[WARE.SHIP].gold, land: [COUNTER_AT.x, COUNTER_AT.z] });
  await face(p, TRADER_AT.yaw + Math.PI);
  await p.waitForFunction(() => window.__dm.handy().act === 'trade');
  await p.keyboard.press('f');
  await expect(p.locator('#stall')).toBeVisible();
  await p.keyboard.press(String(WARE.SHIP + 1));
  await expect.poll(() => p.evaluate(() => window.__dm.net().voyage.level)).toBe(3);
  await expect.poll(() => p.evaluate(() => localStorage.getItem('dm-fleet'))).toBe('8');
  await ships();
  await expect(card(p, 'Galleon').locator('.who')).toHaveText('Your ship');
  await expect(card(p, 'Cutter').locator('.who')).toHaveText('Press to sail her');
  // And she is there from the start of the next voyage.
  await p.evaluate(() => { history.replaceState(null, '', location.href.replace(/&room=[^&]*/, '') + '&choose=1'); });
  await p.reload();
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  await ships();
  // Every new crew starts on the Sloop, the smallest.
  await expect(card(p, 'Sloop').locator('.who')).toHaveText('Your ship');
  await expect(card(p, 'Galleon').locator('.who')).toHaveText('Press to sail her');
  await expect(card(p, 'Brig').locator('.take')).toBeEnabled();
  expect(faults).toEqual([]);
});

test('Rook hooks the raider and lands on her deck, with 150 ms of delay', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2569&hero=1', faults), FOE = 3000;
  await outToSea(p);
  // She crosses close by, slowly, with nobody left standing to shove him about.
  await send(p, { anchor: 1, sail: 0, speed: 0, mates: false, holdFire: true, foe: { far: 24, bearing: Math.PI / 2, heading: 0 }, fell: 1 });
  await send(p, { place: [CUTTER.beam - 0.9, CUTTER.deck, 0.4] });
  await expect.poll(async () => (await self(p)).x).toBeGreaterThan(CUTTER.beam - 1.2);
  // The server judges a throw by what was seen when it was made. She is put there out of nowhere, as no raider ever comes, so she must have been there for as long as it looks back.
  await p.waitForFunction(() => window.__dm.parts().enemy.visible); await p.waitForTimeout(1000);
  // The crosshair follows her near rail until the ring is on it.
  const ringed = await p.waitForFunction(([half, rail]) => {
    const dm = window.__dm, { enemy, ship } = dm.parts(), eye = dm.camera.position, c = dm.controls;
    if (!enemy.visible) return false;
    const to = enemy.localToWorld(eye.clone().set(-half, rail, 0)), dx = to.x - eye.x, dz = to.z - eye.z;
    c.yaw = Math.atan2(dx, dz) - dm.pose.heading; c.pitch = Math.atan2(to.y - eye.y, Math.hypot(dx, dz));
    let on = false;
    ship.parent.traverse((o: any) => { if (o.isSprite && o.renderOrder === 20 && o.visible && o.parent.visible) on ||= o.position.distanceTo(to) < 3; });
    return on;
  }, [RAIDER.beam, RAIDER.deck + RAIDER.rail] as const);
  expect(ringed).toBeTruthy();
  // From here on, how far he is drawn from one picture to the next.
  await p.evaluate(() => {
    const dm = window.__dm, w = window as any, slot = dm.net().slot;
    w.most = 0; dm.net().correction = 0; w.ropes = 0;
    let was = dm.memory[slot].feet.clone(), then = performance.now();
    const look = () => { const f = dm.memory[slot].feet, now = performance.now(); w.most = Math.max(w.most, f.distanceTo(was) - 24 * Math.min(0.25, (now - then) / 1000)); was = f.clone(); then = now; if (dm.self().station === 104) w.ropes++; requestAnimationFrame(look); };
    look();
  });
  await p.keyboard.press('q');
  await expect.poll(async () => (await self(p)).frame).toBe(FOE);
  await expect.poll(async () => { const s = await self(p); return s.frame === FOE && s.station === 0 && s.grounded; }).toBe(true);
  const on = await self(p);
  expect(on.y).toBeGreaterThan(RAIDER.deck - 0.1); expect(Math.abs(on.x)).toBeLessThan(RAIDER.beam);
  const how = await p.evaluate(() => ({ ropes: (window as any).ropes, most: (window as any).most, correction: window.__dm.net().correction }));
  console.log('hook', JSON.stringify(how));
  // He was seen on the rope, was never thrown about the picture, and the server had nothing to put right.
  expect(how.ropes).toBeGreaterThan(0); expect(how.most).toBeLessThan(0.6); expect(how.correction).toBeLessThan(0.3);
  // With nobody to dispute her deck she strikes, and he stands on it still, and walks.
  await expect.poll(() => p.evaluate(() => window.__dm.net().voyage.foes[0].is)).toBe(3);
  // The ship is his to use now. He lands by her mast, so that is offered first; anywhere else on deck he is sent down to her hold.
  await expect(p.locator('#prompt')).toContainText(/Climb to the crow's nest|down to her hold/);
  await face(p, 0); await p.keyboard.down('w'); await p.waitForTimeout(500); await p.keyboard.up('w');
  const after = await self(p);
  expect(after.frame).toBe(FOE); expect(after.z).toBeGreaterThan(on.z + 0.8);
  expect(faults).toEqual([]);
});

/** What stands in the world by somebody's ability, by its number in the shared rules. */
const works = (p: Page, kind: number) => p.evaluate((k) => [...window.__dm.net().voyage.works].filter((w: any) => w.kind === k).map((w: any) => ({ frame: w.frame, n: w.n, yaw: w.yaw })), kind);
/** Is anything drawn by this hero's own file? */
const drawn = (p: Page, hero: number) => p.evaluate((h) => window.__dm.abilities.drawn(h), hero);
/** Works of a kind the server had told us of in the first picture with something of this hero's in it. */
const first = async (p: Page, hero: number, kind: number) => (await p.waitForFunction(([h, k]) => {
  const dm = window.__dm;
  return dm.abilities.drawn(h) && { known: [...dm.net().voyage.works].filter((w: any) => w.kind === k).length };
}, [hero, kind] as const, { polling: 'raf', timeout: 5000 }).then((r) => r.jsonValue()) as { known: number }).known;

test('a keg, the oak and the choir, seen by both of two friends, with 150 ms of delay', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2569&hero=2&mates=0', faults);
  await outToSea(a);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2569&hero=4`, faults);
  await send(a, { anchor: 1, sail: 0, speed: 0, mates: false, holdFire: true, foe: { far: 45, bearing: Math.PI / 2, heading: 0 } });
  await send(a, { place: [0, CUTTER.deck, 4] }); await send(b, { place: [0.9, CUTTER.deck, -1.5] });
  await a.waitForTimeout(700);

  // Our own keg is in the air before the server can have heard of it.
  await look(a, 0, -1.2); await a.waitForTimeout(100);
  await a.keyboard.press('q');
  expect(await first(a, HERO.EMBER, WORK.KEG)).toBe(0);
  for (const p of [a, b]) await expect.poll(() => works(p, WORK.KEG)).toHaveLength(1);
  await expect.poll(() => drawn(b, HERO.EMBER)).toBe(true);
  await expect.poll(async () => (await self(a)).cool).toBeGreaterThan(0);

  // Up comes the oak, at once for Tully, and on the same side for both.
  await look(b, Math.PI / 2, 0); await b.waitForTimeout(100);
  await b.keyboard.press('q');
  expect(await first(b, HERO.TULLY, WORK.BULWARK)).toBe(0);
  for (const p of [a, b]) await expect.poll(() => works(p, WORK.BULWARK)).toEqual([{ frame: 0, n: 7, yaw: 1 }]);
  await expect.poll(() => drawn(a, HERO.TULLY)).toBe(true);

  // An ultimate is called: both read the shout, both hear of the pair, and the raider feels it.
  await send(a, { place: [0, CUTTER.deck, 0.4], ult: 100, foe: { far: 45, bearing: Math.PI / 2, heading: 0 } }); await look(a, Math.PI / 2, 0); await a.waitForTimeout(500);
  await a.keyboard.press('x');
  for (const p of [a, b]) await expect(p.locator('#shout.on')).toContainText('Sing, my beauties!');
  for (const p of [a, b]) await expect.poll(() => works(p, WORK.CHOIR)).toHaveLength(1);
  await expect(b.locator('#pair.on')).toContainText('Oak and iron!');
  await expect.poll(() => a.evaluate(() => window.__dm.net().voyage.foes[0].ship.flood), { timeout: 9000 }).toBeGreaterThan(0.02);
  // It runs out, and has to be filled again.
  await expect.poll(() => works(a, WORK.CHOIR), { timeout: 12000 }).toHaveLength(0);
  expect(await a.evaluate(() => window.__dm.net().voyage.ults[window.__dm.self().slot])).toBeLessThan(30);
  expect(faults).toEqual([]);
});
