import { expect, test, type Page } from '@playwright/test';
import { ACT, EYE, GUARDS, GUARD_POSTS, HOARD_AT, LAIR, LAIR_AT, LOOT, RIFLE, SHIPS, berthOf, groundHeight } from '../../shared/src/index.ts';
import { open, self, send } from './helpers.ts';

declare const window: any;
const hoard = (p: Page) => p.evaluate((kind) => { const a = [...window.__dm.net().voyage.loot].find((x: any) => x.kind === kind); return a && { by: a.by, frame: a.frame, x: a.x, z: a.z }; }, LOOT.HOARD);
/** They are only sent to those near enough to see them, so wait until they are. */
const acts = async (p: Page) => (await p.waitForFunction(() => window.__dm.net().room.state.guards?.length > 0)) && p.evaluate(() => [...window.__dm.net().room.state.guards].map((g: any) => g.act) as number[]);

test('whoever lifts the hoard wakes its guardians, falls, and wakes aboard with the hoard left ashore', async ({ browser }) => {
  test.setTimeout(100_000);
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568&storm=0', faults);
  const berth = berthOf(LAIR, SHIPS[0].beam);
  await send(p, { at: [berth.x, berth.z, 0], land: [HOARD_AT.x - 1.3, HOARD_AT.z] });
  // Asleep until something is done about it.
  expect((await acts(p)).every((a) => a === ACT.ASLEEP)).toBe(true);
  await p.evaluate(([x, z]) => { const d = window.__dm; setInterval(() => { const s = d.self(); if (s.frame === 2000 && !s.load) { d.controls.yaw = Math.atan2(x - s.x, z - s.z); d.controls.pitch = -0.4; } }, 50); }, [HOARD_AT.x, HOARD_AT.z]);
  await expect(p.locator('#prompt')).toContainText('Lift the hoard', { timeout: 10000 });
  await p.keyboard.press('f');
  await expect.poll(async () => (await self(p)).load).toBe(LOOT.HOARD);
  await expect.poll(async () => (await acts(p)).every((a) => a !== ACT.ASLEEP)).toBe(true);
  // Nobody fights back, so they win, and by their own blows.
  await expect.poll(() => p.evaluate(() => { const n = window.__dm.net(); return n.room.state.hp[n.slot]; }), { timeout: 25000 }).toBe(0);
  await expect.poll(async () => { const s = await self(p); return { frame: s.frame, load: s.load }; }, { timeout: 10000 }).toEqual({ frame: 0, load: 0 });
  const left = await hoard(p);
  expect(left).toMatchObject({ by: 0, frame: 2000 });
  expect(Math.hypot(left.x - LAIR_AT.x, left.z - LAIR_AT.z)).toBeLessThan(LAIR.r);
  await expect.poll(() => p.evaluate(() => { const n = window.__dm.net(); return n.room.state.hp[n.slot]; })).toBe(100);
  // They lose interest and go back to sleep beside it.
  await expect.poll(async () => (await acts(p)).every((a) => a === ACT.ASLEEP), { timeout: 45000 }).toBe(true);
  expect(faults).toEqual([]);
});

test('a rifle ball bites a sleeping guardian, and wakes it', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568&storm=0', faults);
  const berth = berthOf(LAIR, SHIPS[0].beam), g = GUARD_POSTS[1], x = g.x + Math.sin(g.yaw) * 9, z = g.z + Math.cos(g.yaw) * 9;
  await send(p, { at: [berth.x, berth.z, 0], land: [x, z] });
  await expect.poll(async () => (await self(p)).frame).toBe(2000);
  await p.keyboard.press('4');
  const rise = groundHeight(g.x, g.z) + 0.9 - groundHeight(x, z) - EYE;
  await p.evaluate(([yaw, pitch]) => { const d = window.__dm; setInterval(() => { d.controls.yaw = yaw; d.controls.pitch = pitch; }, 10); }, [g.yaw + Math.PI, Math.atan2(rise, 9)]);
  // A shot while the rifle still comes up does not count, so wait until it is in hand and the aim has settled.
  await expect.poll(async () => { const s: any = await self(p); return s.item === 3 && s.wait === 0; }).toBe(true);
  await p.waitForTimeout(600);
  expect((await acts(p))[1]).toBeLessThan(ACT.WAKING);
  await p.evaluate(() => { window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); });
  await expect.poll(async () => (await acts(p))[1]).toBeGreaterThanOrEqual(ACT.WAKING);
  expect(await p.evaluate(() => window.__dm.net().room.state.guards[1].hp)).toBeCloseTo(1 - RIFLE.damage / GUARDS[g.kind].health, 1);
  expect(faults).toEqual([]);
});

/** On the black island on a line of 150 ms, close by the great one, who begins this blow once we look. `ready` runs on the page before he does. */
const faced = async (browser: any, faults: string[], blow: object, ready: () => void): Promise<Page> => {
  const p = await open(browser, 'seed=5&port=2569&storm=0&mates=0', faults), berth = berthOf(LAIR, SHIPS[0].beam), g = GUARD_POSTS[0];
  await send(p, { at: [berth.x, berth.z, 0], land: [g.x + Math.sin(g.yaw) * 14, g.z + Math.cos(g.yaw) * 14] });
  await acts(p); await expect.poll(async () => (await self(p)).frame).toBe(2000);
  await p.waitForTimeout(800);
  await p.evaluate(ready);
  await send(p, { guards: blow });
  return p;
};
const hp = (p: Page) => p.evaluate(() => { const n = window.__dm.net(); return n.room.state.hp[n.slot]; });

test('from 150 ms away a blow that goes through us hurts, and is felt as it does', async ({ browser }) => {
  const faults: string[] = [], p = await faced(browser, faults, { act: ACT.SMASH, far: 2.6 }, () => {
    const d = window.__dm, was = d.guards.onStruck; window.felt = [];
    d.guards.onStruck = (h: boolean) => { window.felt.push(performance.now()); was(h); };
    const look = () => { const n = d.net(); if (window.hurt === undefined && n.room.state.hp[n.slot] < 100) window.hurt = performance.now(); requestAnimationFrame(look); }; look();
  });
  await p.waitForFunction(() => window.hurt !== undefined, null, { timeout: 8000 });
  expect(await hp(p)).toBeLessThan(60);
  const [felt, hurt] = await p.evaluate(() => [window.felt[0], window.hurt] as number[]);
  // Felt first, and the word of it comes one trip there and back later.
  expect(felt).toBeLessThan(hurt); expect(hurt - felt).toBeLessThan(600);
  expect(faults).toEqual([]);
});

test('from 150 ms away a jump over the low sweep that looks good is good', async ({ browser }) => {
  const faults: string[] = [], p = await faced(browser, faults, { act: ACT.REAP, far: 3 }, () => {
    const d = window.__dm, REAP = 11; window.felt = 0; d.guards.onStruck = () => { window.felt++; };
    let down = false;
    const look = () => {
      const m = d.guards.master;
      if (m.act === REAP) { if (m.age > 0.45 && !down) { down = true; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })), 100); } if (m.age > 1.15 && window.after === undefined) window.after = [d.net().hp, window.felt, down]; }
      requestAnimationFrame(look);
    }; look();
  });
  await p.waitForFunction(() => window.after !== undefined, null, { timeout: 8000 });
  expect(await p.evaluate(() => window.after)).toEqual([100, 0, true]);
  expect(faults).toEqual([]);
});

test('from 150 ms away the whirl draws us in without one jump', async ({ browser }) => {
  const faults: string[] = [], p = await faced(browser, faults, { act: ACT.WHIRL, part: 1, far: 12 }, () => {
    const d = window.__dm, WHIRL = 17; window.pull = { path: 0, worst: 0, correction: 0 };
    const look = () => {
      const n = d.net(), m = d.guards.master;
      // From before the wind takes hold until well into it, and before the anchor can reach us.
      if (m.act === WHIRL && m.age > 0.6 && m.age < 2.4) {
        const x = n.value('x'), z = n.value('z'), w = window.pull;
        if (w.x === undefined) { n.correction = 0; w.sx = x; w.sz = z; }
        w.x = x; w.z = z; w.path = Math.hypot(x - w.sx, z - w.sz); w.correction = Math.max(w.correction, n.correction);
      } else if (m.act === WHIRL && m.age >= 2.4) window.done = true;
      requestAnimationFrame(look);
    }; look();
  });
  await p.waitForFunction(() => window.done, null, { timeout: 12000 });
  const w = await p.evaluate(() => window.pull);
  expect(w.path).toBeGreaterThan(1.5); expect(w.correction).toBeLessThan(0.12);
  expect(faults).toEqual([]);
});
