// Makes the title screen's pictures from the painted black flag: node tools/logo/logo.mjs
// Writes place.webp (a place aboard) and cloth.webp (the cloth that burns away) in client/public/ui, and assets/skull-flag.png.
// assets/logo.svg, icon.svg, skull*.svg and client/public/ui/bone.svg were traced from the same flag once, by hand.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { cloth } from './cloth.mjs';

const root = new URL('../../', import.meta.url).pathname, tmp = mkdtempSync(`${tmpdir()}/logo-`);
const flag = `data:image/webp;base64,${readFileSync(`${root}client/public/ui/black-flag.webp`).toString('base64')}`;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();

const webp = (png, to, q = '86') => execFileSync('cwebp', ['-quiet', '-q', q, '-alpha_q', '90', '-m', '6', png, '-o', `${root}client/public/ui/${to}.webp`]);

// The skull and blades as they are on the flag.
await page.setViewportSize({ width: 941, height: 941 });
await page.setContent(`<body style="margin:0;overflow:hidden"><img src="${flag}">`);
await page.screenshot({ path: `${root}assets/skull-flag.png` });

// One of the four places aboard: the skull without its blades, out of the traced drawing.
const traced = readFileSync(`${root}assets/skull.svg`, 'utf8').replace(/<svg[^>]*>|<\/svg>/g, '');
await page.setViewportSize({ width: 240, height: 320 });
await page.setContent(`<body style="margin:0"><svg width="240" height="320" viewBox="153 120 555 785"><clipPath id="face"><path transform="scale(1.568)" d="M108 190 150 118 215 92 300 82 388 108 428 160 442 200 434 300 424 372 398 386 382 384 372 480 335 575 215 575 178 490 166 384 146 386 118 372 104 350 112 240Z"/></clipPath><g clip-path="url(#face)">${traced}</g></svg>`);
await page.evaluate(() => Promise.all([...document.querySelectorAll('image')].map((i) => i.decode())));
await page.screenshot({ path: `${tmp}/place.png`, omitBackground: true });
webp(`${tmp}/place.png`, 'place');

await page.setContent('');
writeFileSync(`${tmp}/cloth.png`, Buffer.from((await page.evaluate(`(${cloth})(1600, 1000)`)).split(',')[1], 'base64'));
webp(`${tmp}/cloth.png`, 'cloth', '55');
await browser.close();
