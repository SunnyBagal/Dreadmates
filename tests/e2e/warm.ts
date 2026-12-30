import { chromium, type FullConfig } from '@playwright/test';
import { CLIENT, SERVER } from './ports.ts';

declare const window: any;
/**
 * The Mac compiles each new shader once and keeps it for every browser after that. Left to the tests, up to six pages ask for
 * all seventy at the same moment: that alone takes the load from 6 to 70 and a start from one second to eighteen, on a quiet
 * machine (`FRESH=1 BUSY=4 node tools/cold.mjs 6`). So one page asks first, by itself, once for each ship.
 */
export default async function warm(config: FullConfig): Promise<void> {
  const { launchOptions, channel } = config.projects[0].use, browser = await chromium.launch({ ...launchOptions, channel }), took: number[] = [];
  for (const ship of [1, 2]) {
    const p = await browser.newPage(), began = Date.now();
    await p.goto(`http://localhost:${CLIENT}/?test=1&dpr=0.5&seed=5&port=${SERVER}&ship=${ship}`);
    await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60_000 });
    took.push(Date.now() - began);
    await p.close();
  }
  await browser.close();
  console.log(`Shaders ready: first page ${took[0]} ms, second ${took[1]} ms`);
}
