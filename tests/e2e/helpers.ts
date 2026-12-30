import { loadavg } from 'node:os';
import { test as base, type Browser, type Page } from '@playwright/test';
import { CLIENT, here } from './ports.ts';

const BASE = `http://localhost:${CLIENT}`;
declare const window: any;

/**
 * Every test cleans up after itself. A page that `open` made is nobody's but ours to close: left alone, the ships of all the tests before sail on and are
 * drawn in the same browser. In one run of eight tests that made a start take 11 seconds, and the last one never got there in 25.
 */
export const test = base.extend<{ tidy: void }>({ tidy: [async ({ browser }, use) => { await use(); for (const c of browser.contexts()) await c.close(); }, { auto: true }] });

/** Opens the game and fails the test on any console error or failed request. */
export async function open(browser: Browser, query: string, faults: string[]): Promise<Page> {
  // With no port the page goes to 2567, and somebody may be playing there.
  if (!/\bport=\d+/.test(query)) throw new Error(`Say which server: port=2568 or port=2569, in "${query}"`);
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
  p.on('pageerror', (e) => faults.push(e.message));
  // A reload drops the tab's icon if it is still on its way. That is the browser's doing, not a fault.
  p.on('requestfailed', (r) => { const why = r.failure()?.errorText; if (!(why === 'net::ERR_ABORTED' && r.url().endsWith('/icon.svg'))) faults.push(`failed: ${r.url()} ${why}`); });
  const began = Date.now();
  await p.goto(`${BASE}/?test=1&dpr=0.5&${here(query)}`);
  const opened = Date.now() - began;
  const slow = await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 }).then(() => undefined, (e: Error) => e);
  // A slow start says which step it was on, so nobody has to guess.
  if (slow || Date.now() - began > 5000) {
    const steps = await Promise.race([p.evaluate(() => performance.getEntriesByType('mark').filter((m) => m.name.startsWith('dm:')).map((m) => `${m.name.slice(3)} ${Math.round(m.startTime)}`).join(', ') + `, it says "${document.getElementById('status')?.textContent}"`), new Promise<string>((r) => setTimeout(r, 3000, 'page not answering'))]);
    const said = `start took ${Date.now() - began} ms, page opened ${opened}, load ${loadavg()[0].toFixed(0)}, steps: ${steps}, faults: ${faults.join(' | ')}`;
    if (slow) throw new Error(`Not ready. ${said}`);
    console.log(said);
  }
  await p.evaluate(() => window.__dm.board());
  return p;
}
export const self = (p: Page) => p.evaluate(() => window.__dm.self());
export const send = (p: Page, m: object) => p.evaluate((x) => window.__dm.net().room.send('test', x), m);
/** The ship starts tied up at home, where the water is calm. This puts her out in the open sea. */
export const outToSea = async (p: Page): Promise<void> => { await send(p, { at: [0, 0, 0] }); await p.waitForFunction(() => Math.hypot(window.__dm.pose.x, window.__dm.pose.z) < 5); };
export const face = (p: Page, yaw: number) => p.evaluate((y) => { window.__dm.controls.yaw = y; }, yaw);
export const ship = (p: Page) => p.evaluate(() => { const n = window.__dm.net().timeline.now; return { x: n[2], z: n[3], speed: n[5], wheel: n[7], sail: n[8], anchor: n[10] }; });
