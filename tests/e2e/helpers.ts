import type { Browser, Page } from '@playwright/test';

const BASE = 'http://localhost:4173';
declare const window: any;

/** Opens the game and fails the test on any console error or failed request. */
export async function open(browser: Browser, query: string, faults: string[]): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
  p.on('pageerror', (e) => faults.push(e.message));
  p.on('requestfailed', (r) => faults.push(`failed: ${r.url()}`));
  await p.goto(`${BASE}/?test=1&dpr=0.5&${query}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  await p.evaluate(() => window.__dm.board());
  return p;
}
export const self = (p: Page) => p.evaluate(() => window.__dm.self());
export const send = (p: Page, m: object) => p.evaluate((x) => window.__dm.net().room.send('test', x), m);
/** The ship starts tied up at home, where the water is calm. This puts her out in the open sea. */
export const outToSea = async (p: Page): Promise<void> => { await send(p, { at: [0, 0, 0] }); await p.waitForFunction(() => Math.hypot(window.__dm.pose.x, window.__dm.pose.z) < 5); };
export const face = (p: Page, yaw: number) => p.evaluate((y) => { window.__dm.controls.yaw = y; }, yaw);
export const ship = (p: Page) => p.evaluate(() => { const n = window.__dm.net().timeline.now; return { x: n[2], z: n[3], speed: n[5], wheel: n[7], sail: n[8], anchor: n[10] }; });
