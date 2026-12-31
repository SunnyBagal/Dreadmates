import { expect } from '@playwright/test';
import { open, send, test } from './helpers.ts';

declare const window: any;

test('two friends are told once what their Q does and what they can do together, clear of the crosshair', async ({ browser }) => {
  const faults: string[] = [], a = await open(browser, 'seed=5&port=2568&hero=5', faults), b = await open(browser, `room=${new URL(a.url()).searchParams.get('room')}&port=2568&hero=2`, faults);
  const news = [a, b].map((p) => p.locator('#news.on'));
  await expect(news[0]).toContainText('Q  Second Wind', { timeout: 12_000 });
  for (const [width, height] of [[960, 540], [1024, 640], [1280, 720], [1920, 1200]]) {
    await a.setViewportSize({ width, height });
    // It must end above the middle of the window, where the crosshair is.
    expect(await a.evaluate(() => document.getElementById('news')!.getBoundingClientRect().bottom / window.innerHeight), `${width} by ${height}`).toBeLessThan(0.47);
  }
  for (const n of news) await expect(n).toContainText('Tempest and Ember: Fanned!', { timeout: 25_000 });
  await send(a, { ult: 100 });
  await expect(news[0]).toContainText('X  Ride the Monster', { timeout: 25_000 });
  expect(await a.evaluate(() => localStorage.getItem('dm-taught'))).toContain('Q5');
  expect(faults).toEqual([]);
});
