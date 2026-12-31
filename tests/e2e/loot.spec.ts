import { expect } from '@playwright/test';
import { CUTTER, FRAME, LOOT, RAIDER } from '../../shared/src/index.ts';
import { open, outToSea, self, send, test } from './helpers.ts';

declare const window: any;

test('a keg beside the raider holes her, and when she sinks her cargo can be hooked', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(p);
  await send(p, { foe: { far: 60, bearing: 1.5, heading: 0 }, holdFire: true });
  await expect.poll(() => p.evaluate(() => window.__dm.net().voyage.foes[0].is)).toBe(1);
  await p.waitForTimeout(500);
  await send(p, { mine: true });
  await expect.poll(() => p.evaluate(() => window.__dm.net().voyage.foes[0].ship.flood)).toBeGreaterThan(0.35);
  expect(await p.evaluate(() => window.__dm.net().holes.length && [...window.__dm.net().holes].some((h: any) => h.open))).toBe(false);

  await send(p, { foe: { far: 60, bearing: 1.5, heading: 0, flood: 1 } });
  const afloat = () => p.evaluate(() => [...window.__dm.net().voyage.loot].filter((a: any) => a.kind && a.frame === 1000 && !a.by).map((a: any) => ({ kind: a.kind, x: a.x, z: a.z })));
  // One barrel is certain. The rest of what bobs up is luck: see CARGO.
  await expect.poll(async () => (await afloat()).filter((a) => a.kind === LOOT.BARREL).length).toBeGreaterThanOrEqual(1);
  // Come alongside the first of them, and lean out with the hook.
  const b = (await afloat()).find((a) => a.kind === LOOT.BARREL)!;
  await send(p, { at: [b.x + 5, b.z - 3.2, 0], place: [-1.6, CUTTER.deck, 3.2] });
  await p.evaluate(() => { window.__dm.controls.yaw = -Math.PI / 2; });
  await expect(p.locator('#prompt')).toContainText('Hook the floating');
  await p.keyboard.press('f');
  await expect.poll(async () => (await self(p)).load).toBeGreaterThan(0);
  expect(faults).toEqual([]);
});

test('once her crew are beaten you walk down into a raider, and carry off what lies there', async ({ browser }) => {
  const faults: string[] = [], p = await open(browser, 'seed=5&port=2568', faults);
  await outToSea(p);
  await send(p, { foe: { far: 26, bearing: 1.5, heading: 0 }, holdFire: true, anchor: 1 });
  await expect.poll(() => p.evaluate(() => window.__dm.net().voyage.foes[0].is)).toBe(1);
  await send(p, { aboard: [0, RAIDER.hold.open.z1 + 0.6], fell: true });
  await expect.poll(async () => (await self(p)).frame).toBe(FRAME.FOE);
  await expect(p.locator('#prompt')).toContainText('Take the stairs down');
  // From her deck there is nothing to take. Aft, down the stairs.
  await p.evaluate(() => { window.__dm.controls.yaw = Math.PI; });
  await p.keyboard.down('w');
  await expect.poll(async () => (await self(p)).y, { intervals: [20] }).toBeLessThan(RAIDER.hold.floor + 0.1);
  await p.keyboard.up('w');
  expect(await p.evaluate(() => window.__dm.fight().foes[0].ship.open)).toBe(true);
  const at = await self(p), b = await p.evaluate((frame) => { const l = [...window.__dm.net().voyage.loot].find((a: any) => a.kind && a.kind !== 3 && a.frame === frame) as any; return { x: l.x, z: l.z }; }, FRAME.FOE);
  await send(p, { aboard: [b.x * 0.4, b.z, 0, RAIDER.hold.floor] });
  await p.evaluate((yaw) => { window.__dm.controls.yaw = yaw; }, Math.atan2(b.x, 0));
  await expect(p.locator('#prompt')).toContainText(/Pick up|Lift/);
  await p.keyboard.press('f');
  await expect.poll(async () => (await self(p)).load).toBeGreaterThan(0);
  expect(at.frame).toBe(FRAME.FOE); expect(faults).toEqual([]);
});
