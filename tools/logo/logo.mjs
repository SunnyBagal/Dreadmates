// Cuts the game's logo out of the title screen's flag: node tools/logo/logo.mjs
// Writes client/public/logo.webp (skull and blades) and icon.svg in both places (the skull alone, close up).
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const root = new URL('../../', import.meta.url).pathname, tmp = mkdtempSync(`${tmpdir()}/logo-`);
const flag = `data:image/webp;base64,${readFileSync(`${root}client/public/ui/black-flag.webp`).toString('base64')}`;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();

/** A square of the flag, its left top corner at x, y and `side` wide in the flag's own pixels, drawn `size` wide with round corners. */
async function cut(x, y, side, size, to) {
  const k = size / side;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:none"><div style="width:${size}px;height:${size}px;overflow:hidden;position:relative;border-radius:${size * 0.2}px"><img src="${flag}" style="position:absolute;width:${1672 * k}px;left:${-x * k}px;top:${-y * k}px">`);
  await page.locator('img').evaluate((i) => i.decode());
  await page.screenshot({ path: `${tmp}/cut.png`, omitBackground: true });
  execFileSync('cwebp', ['-quiet', '-q', '86', '-m', '6', `${tmp}/cut.png`, '-o', to]);
}

await cut(0, 0, 941, 941, `${root}client/public/logo.webp`);
await cut(54, 130, 750, 256, `${tmp}/icon.webp`);
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><image width="160" height="160" href="data:image/webp;base64,${readFileSync(`${tmp}/icon.webp`).toString('base64')}"/></svg>`;
writeFileSync(`${root}client/public/icon.svg`, icon);
writeFileSync(`${root}assets/icon.svg`, icon);
await browser.close();
