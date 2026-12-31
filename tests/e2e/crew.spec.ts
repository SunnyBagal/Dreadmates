import { expect, type Browser, type Page } from '@playwright/test';
import { face, open, outToSea, self, send, ship, test } from './helpers.ts';

declare const window: any;

test('two friends join by link and sail the ship together', async ({ browser }) => {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(a);
  const room = new URL(a.url()).searchParams.get('room');
  const b = await open(browser, `room=${room}&port=2568`, faults);
  await expect.poll(() => a.evaluate(() => window.__dm.net().crewSize)).toBe(2);
  // Everyone aboard, Bo too, is drawn whole: one bad number in a joint would make a head or arm vanish.
  await a.waitForTimeout(500);
  expect(await a.evaluate(() => window.__dm.crew.filter((c: any) => c.group.visible).map((c: any) =>
    [...c.group.quaternion.toArray(), ...c.group.position.toArray(), ...c.rot].every(Number.isFinite)))).toEqual([true, true, true]);

  // Each sees the ship, themselves and the other at the bottom left, with a percentage, and nobody who is not there.
  for (const p of [a, b]) for (const bar of ['.ship', '.me', '.mate-hp:visible']) await expect(p.locator(`#vitals ${bar} .pct`)).toHaveText('100%');
  await send(b, { hurt: 40 });
  await expect(a.locator('#vitals .mate-hp:visible .pct')).toHaveText('60%'); await expect(b.locator('#vitals .me .pct')).toHaveText('60%');
  await expect(a.locator('#vitals .me .pct')).toHaveText('100%');

  // Friend B walks to the lever beside the wheel and brings the anchor up at one press. Friend A walks to the mast and drops the sail.
  await send(b, { place: [0.95, 2.3, -5.8] }); await face(b, Math.PI);
  await send(a, { place: [0, 1.5, -1.3] }); await face(a, 0);
  await expect(b.locator('#prompt')).toContainText('Raise the anchor');
  await expect(a.locator('#prompt')).toContainText('Work the sail');
  await b.keyboard.press('f'); await a.keyboard.press('f');
  await expect.poll(async () => (await self(a)).station).toBe(2);
  await expect.poll(async () => (await ship(a)).anchor, { timeout: 2000 }).toBeLessThan(0.1);
  // Nobody has to stay at it, and the same key would let it go again.
  expect((await self(b)).station).toBe(0); await expect(b.locator('#prompt')).toContainText('Drop the anchor');
  await a.keyboard.down('w');
  await expect.poll(async () => (await ship(b)).sail, { timeout: 9000 }).toBeGreaterThan(0.9);
  await a.keyboard.up('w');
  await expect.poll(async () => (await ship(b)).speed, { timeout: 15000 }).toBeGreaterThan(3);

  // Only one pair of hands at a time.
  await send(b, { place: [0, 1.5, -1.3] }); await face(b, 0);
  await expect(b.locator('#prompt')).toContainText('A mate has this');
  await a.keyboard.press('f');
  await expect.poll(async () => (await self(a)).station).toBe(0);
  expect(faults).toEqual([]);
});

test('one friend alone can sail from the wheel: W goes, A steers, S brakes and reverses, compass and wind shown', async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(p);
  await send(p, { anchor: 0, place: [0, 2.3, -5.9] }); await face(p, 0);
  await expect(p.locator('#prompt')).toContainText('Take the wheel');
  await p.keyboard.press('f');
  await expect.poll(async () => (await self(p)).station).toBe(1);
  // Hold W to go: the sail lets itself out. A steers only while it is held.
  await p.keyboard.down('w');
  await expect.poll(async () => (await ship(p)).speed, { timeout: 9000 }).toBeGreaterThan(6);
  expect((await ship(p)).sail).toBeGreaterThan(0.9);
  await p.keyboard.down('a');
  await expect.poll(async () => (await ship(p)).wheel).toBeLessThan(-0.9);
  await p.keyboard.up('a');
  await expect.poll(async () => Math.abs((await ship(p)).wheel)).toBeLessThan(0.01);
  await p.keyboard.up('w');
  // Hold S to brake, take the sail in, and then go astern.
  await p.keyboard.down('s');
  await expect.poll(async () => (await ship(p)).speed, { timeout: 9000 }).toBeLessThan(-0.8);
  await expect(p.locator('#gauge2')).toContainText('going astern');
  expect((await ship(p)).sail).toBeLessThan(0.05);
  await p.keyboard.up('s');
  await expect(p.locator('#wind-speed')).toHaveText(/^\d+ kn$/);
  await expect(p.locator('#wind-to')).toHaveText(/^wind to [NESW]{1,2}$/);
  // Look a quarter turn right from north and the card shows east at the top.
  await face(p, -Math.PI / 2 - await p.evaluate(() => window.__dm.pose.heading));
  await expect.poll(() => p.locator('#card').getAttribute('transform')).toMatch(/rotate\(-(8|9)\d\.\d\)/);
  expect(faults).toEqual([]);
});

test('fall overboard, swim, and climb back aboard with 150 ms of delay', async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, 'seed=5&port=2569', faults);
  await outToSea(p);
  await send(p, { place: [1.5, 1.5, -0.6] }); await face(p, Math.PI / 2);
  await expect.poll(async () => (await self(p)).x).toBeGreaterThan(1.4);
  await p.keyboard.down('w'); await p.keyboard.down('Space');
  await expect.poll(async () => (await self(p)).frame, { timeout: 8000 }).toBe(1000);
  await p.keyboard.up('Space'); await p.keyboard.up('w');
  // Turn round and swim back to the ladder.
  await face(p, -Math.PI / 2);
  await p.keyboard.down('w');
  await expect(p.locator('#prompt')).toContainText('Climb aboard', { timeout: 8000 });
  await p.keyboard.up('w');
  await p.keyboard.press('f');
  await expect.poll(async () => { const s = await self(p); return s.frame === 0 && s.station === 0 && s.grounded; }, { timeout: 8000 }).toBe(true);
  expect((await self(p)).y).toBeGreaterThan(1.4);
  expect(faults).toEqual([]);
});

/** Hold every message for 0 to 60 ms more, as an uneven connection would, and now and then all of them for `stall` ms. */
const unsettle = (p: Page, stall = 0) => p.evaluate((stall) => {
  // One queue, because a timer each can fire out of order (they round to whole milliseconds), and a WebSocket never delivers out of order.
  const c = window.__dm.net().room.connection.transport.ws, real = c.onmessage, queue: { e: any; at: number }[] = [];
  let last = 0, stop = performance.now() + 500;
  const next = () => setTimeout(() => {
    while (queue.length && queue[0].at <= performance.now()) real.call(c, queue.shift()!.e);
    if (queue.length) next();
  }, queue[0].at - performance.now());
  c.onmessage = (e: any) => {
    const now = performance.now();
    last = Math.max(last, now + Math.random() * 60);
    if (stall && now > stop) { last = now + stall; stop = now + 900; }
    if (queue.push({ e, at: last }) === 1) next();
  };
}, stall);

for (const [ship, name, stall] of [[1, 'cutter', 0], [2, 'brig', 0], [3, 'galleon', 0], [1, 'cutter on a line and a page that stall', 250]] as const) test(`swim at the side of a moving ${name} and be back on deck, chest in arms, with 150 ms of delay and no snap`, async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, `seed=5&port=2569&ship=${ship}`, faults);
  await outToSea(p);
  const deck = await p.evaluate(() => window.__dm.def().deck);
  if (stall) await unsettle(p, stall);
  for (const z of [6, 1]) {
    // Over the side with the chest, while she makes way slowly enough to be caught.
    await send(p, { anchor: 0, sail: 0, speed: 3, pace: 0.09, place: [0, deck, 0.9] });
    await p.waitForTimeout(300);
    await send(p, { hands: 1 });
    await expect.poll(async () => (await self(p)).load).toBe(1);
    await send(p, { swim: true, over: z });
    await expect.poll(async () => (await self(p)).frame).toBe(1000);
    await p.waitForTimeout(400);
    // Look at her side and hold W. Watch where we are drawn, against the ship, every frame until we stand on deck.
    const r = await p.evaluate(async (hang) => {
      const d = window.__dm, n = d.net(), t0 = performance.now(), key = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyW' }));
      const local = () => { const f = d.memory[n.slot].feet, dx = f.x - d.pose.x, dz = f.z - d.pose.z, s = Math.sin(d.pose.heading), c = Math.cos(d.pose.heading); return { x: c * dx - s * dz, y: f.y - d.pose.y, z: s * dx + c * dz }; };
      key('keydown'); n.correction = 0;
      let was = local(), worst = 0, climbed = 0, last = 0, gap = 0, worstAt = '';
      const look = () => { const f = d.self(); d.controls.yaw = f.frame === 0 ? -Math.PI / 2 : d.pose.heading - Math.PI / 2; };
      while (performance.now() - t0 < 6000) {
        look();
        // Once on the way the page itself is held up too.
        if (hang && performance.now() - t0 > 500) { hang = false; for (const to = performance.now() + 200; performance.now() < to;); }
        // The picture's own clock, and the frame before's length too: this may run either side of the game's own frame.
        const now: number = await new Promise(requestAnimationFrame), l = local(), one = last ? (now - last) / 1000 : 0.1, dt = Math.max(0.012, one, gap); last = now; gap = one;
        const s = d.self(), v = Math.hypot(l.x - was.x, l.y - was.y, l.z - was.z) / dt;
        if (v > worst) { worst = v; worstAt = `${Math.round(now - t0)} ms, frame ${s.frame}, station ${s.station}, dt ${dt.toFixed(3)}, moved ${(l.x - was.x).toFixed(2)} ${(l.y - was.y).toFixed(2)} ${(l.z - was.z).toFixed(2)}, ship ${n.timeline.now[5].toFixed(1)} m/s`; }
        was = l;
        if (s.station === 103) climbed ||= now - t0;
        if (s.frame === 0 && s.station === 0 && s.grounded) break;
      }
      key('keyup');
      const s = d.self();
      return { took: performance.now() - t0, climbed, worst, worstAt, load: s.load, y: s.y, x: s.x, station: s.station, frame: s.frame, correction: n.correction, ping: n.ping, starved: n.timeline.starved };
    }, stall > 0);
    console.log(name, JSON.stringify(r));
    expect(r.ping).toBeGreaterThan(120);
    expect(r.climbed).toBeGreaterThan(0);
    expect(r.frame).toBe(0); expect(r.station).toBe(0); expect(r.load).toBe(1);
    expect(r.y).toBeGreaterThan(deck - 0.1);
    expect(r.took).toBeLessThan(3600);
    // Metres a second across the picture. Climbing is about 5, falling to the deck about the same: a snap would be far more.
    expect(r.worst).toBeLessThan(11);
  }
  expect(faults).toEqual([]);
});

test('climb to the lookout, go below, and use the Esc panel', async ({ browser }) => {
  const faults: string[] = [];
  const p = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(p);
  await send(p, { place: [-0.9, 1.5, 0] }); await face(p, Math.PI / 2);
  await expect(p.locator('#prompt')).toContainText("Climb to the crow's nest");
  await p.keyboard.press('f');
  await expect.poll(async () => (await self(p)).station).toBe(102);
  await p.keyboard.down('w');
  await expect.poll(async () => { const s = await self(p); return s.station === 0 && s.y; }, { timeout: 9000 }).toBeCloseTo(10.5, 1);
  await p.keyboard.up('w');
  await expect(p.locator('#prompt')).toContainText('Climb down');

  // Down the stairs into the hold. It is below the waterline, but dry.
  await send(p, { place: [0, 1.5, 4] }); await face(p, Math.PI);
  await p.keyboard.down('w');
  await expect.poll(async () => (await self(p)).y, { timeout: 6000 }).toBeCloseTo(-0.45, 1);
  await p.waitForTimeout(400);
  await p.keyboard.up('w');
  expect(await p.locator('#under').evaluate((e) => (e as HTMLElement).style.opacity)).not.toBe('1');

  // Esc opens the panel on its settings, and Esc closes it again.
  await p.keyboard.press('Escape');
  const panel = p.locator('#pause .sheet');
  await expect(panel).toBeVisible();
  // Room for sponsors is there at every size it fits, clear of the panel, empty, and takes no clicks.
  for (const [width, height, slots] of [[960, 540, 1], [1280, 680, 2], [1440, 700, 3], [1440, 900, 3], [1920, 1080, 3], [700, 500, 0]]) {
    await p.setViewportSize({ width, height });
    const at = await p.evaluate(() => [...document.querySelectorAll('.sponsor')].filter((e) => e.getClientRects().length).map((e) => ({ ...e.getBoundingClientRect().toJSON(), text: e.innerHTML, taps: getComputedStyle(e).pointerEvents })));
    expect(at, `${width} by ${height}`).toHaveLength(slots);
    const m = (await panel.boundingBox())!;
    expect(m.height).toBeGreaterThan(380); expect(m.y).toBeGreaterThanOrEqual(0); expect(m.y + m.height).toBeLessThanOrEqual(height);
    for (const s of at) {
      expect(s.text).toBe(''); expect(s.taps).toBe('none');
      expect(s.left >= 0 && s.top >= 0 && s.right <= width && s.bottom <= height).toBe(true);
      expect(s.right <= m.x || s.left >= m.x + m.width || s.bottom <= m.y).toBe(true);
    }
  }
  await p.setViewportSize({ width: 960, height: 540 });
  await p.getByText('Steady', { exact: true }).click();
  await p.getByLabel('Field of view').fill('90');
  await p.getByLabel('Invert up and down').check();
  expect(await p.evaluate(() => window.__dm.controls.invert)).toBe(true);
  expect(await p.evaluate(() => window.localStorage.getItem('dm-motion'))).toBe('0');
  await p.getByRole('button', { name: 'Reset to defaults' }).click();
  await expect(p.getByLabel('Field of view')).toHaveValue('74');
  await p.getByRole('button', { name: 'Controls' }).click();
  await expect(p.getByText('Hold to brake, then go astern')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await p.keyboard.press('Escape');
  await expect(panel).toBeVisible();
  const old = new URL(p.url()).searchParams.get('room');
  await p.getByRole('button', { name: 'Exit to title' }).click();
  await expect(p.getByRole('button', { name: 'Come aboard' })).toBeEnabled({ timeout: 25000 });
  expect(new URL(p.url()).searchParams.get('room')).not.toBe(old);
  expect(faults).toEqual([]);
});

/** Watch someone on a fast ship in a full storm, on a bad connection. */
async function stormDeck(browser: Browser, jitter: boolean) {
  const faults: string[] = [];
  const a = await open(browser, 'seed=5&storm=1&port=2569', faults);
  await outToSea(a);
  const b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2569`, faults);
  if (jitter) for (const p of [a, b]) await unsettle(p);
  await send(a, { sail: 1, anchor: 0, speed: 9, wheel: 0.6, pace: 1 });
  await a.waitForTimeout(3000);
  const still = await a.evaluate(async () => {
    const d = window.__dm, n = d.net(), other = n.crewAt + ((n.slot + 1) % 4) * 14, s0 = d.self();
    const o0 = [n.timeline.now[other + 2], n.timeline.now[other + 4]];
    let own = 0, mate = 0, ship = 0; const h0 = n.timeline.now[2];
    for (let i = 0; i < 300; i++) {
      await new Promise(requestAnimationFrame);
      const s = d.self();
      own = Math.max(own, Math.hypot(s.x - s0.x, s.y - s0.y, s.z - s0.z));
      mate = Math.max(mate, Math.hypot(n.timeline.now[other + 2] - o0[0], n.timeline.now[other + 4] - o0[1]));
      ship = Math.max(ship, Math.abs(n.timeline.now[2] - h0));
    }
    return { own, mate, ship };
  });
  // Now B paces the deck while both sides measure the smoothness of what is drawn.
  await send(b, { place: [0.9, 1.5, -2.2] });
  await b.waitForTimeout(600);
  await b.evaluate(() => { window.__dm.net().correction = 0; });
  const watch = (p: Page, mine: boolean) => p.evaluate(async (me) => {
    const d = window.__dm, n = d.net(), at = n.crewAt + (me ? n.slot : (n.slot + 1) % 4) * 14;
    let px = NaN, pz = 0, worst = 0, back = 0, moved = 0, last = performance.now();
    for (let i = 0; i < 200; i++) {
      await new Promise(requestAnimationFrame);
      const now = performance.now(), dt = Math.max(0.008, (now - last) / 1000); last = now;
      const x = me ? d.self().x : n.timeline.now[at + 2], z = me ? d.self().z : n.timeline.now[at + 4];
      if (!Number.isNaN(px)) { const s = Math.hypot(x - px, z - pz); moved += s; worst = Math.max(worst, s / dt); if (z - pz < -0.01) back++; }
      px = x; pz = z;
    }
    return { worst, back, moved, correction: n.correction, ping: n.ping, delay: n.timeline.delay, starved: n.timeline.starved };
  }, mine);
  await face(b, 0);
  await b.keyboard.down('w');
  const [own, mate] = await Promise.all([watch(b, true), watch(a, false)]);
  await b.keyboard.up('w');
  console.log(jitter ? 'uneven' : 'steady', JSON.stringify({ still, own, mate }));
  expect(faults).toEqual([]);
  expect(still.ship).toBeGreaterThan(5);
  expect(still.own).toBeLessThan(0.01);
  expect(still.mate).toBeLessThan(0.01);
  expect(own.ping).toBeGreaterThan(120);
  expect(own.moved).toBeGreaterThan(3);
  expect(own.correction).toBeLessThan(0.01);
  expect(own.back).toBe(0);
  expect(mate.moved).toBeGreaterThan(3);
  expect(mate.back).toBe(0);
}
test('nobody slides or snaps on deck in a storm with 150 ms of steady delay', ({ browser }) => stormDeck(browser, false));
test('nobody slides or snaps on deck in a storm with uneven delay', ({ browser }) => stormDeck(browser, true));
