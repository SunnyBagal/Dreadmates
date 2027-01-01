// Cuts the title screen's pictures out of its black flag: node tools/logo/logo.mjs
// Writes scurvy-few.webp (the name), banner.webp (the button's cloth) and place.webp (a place aboard) in client/public/ui, and assets/skull-flag.png.
// assets/logo.svg, icon.svg and skull*.svg were traced from the same flag once, by hand.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { banner } from './banner.mjs';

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
writeFileSync(`${tmp}/banner.png`, Buffer.from((await page.evaluate(`(${banner})(1600, 290)`)).split(',')[1], 'base64'));
webp(`${tmp}/banner.png`, 'banner', '80');

// The name is cut through the cloth like the skull: the same sky behind it, frayed at the edges, with a thread of fire along them.
const font = readFileSync(`${root}client/public/fonts/grenze-gotisch-700.woff2`).toString('base64'), W = 1440, H = 400;
const name = (more) => `<text x="720" y="285" text-anchor="middle" font-family="Name" font-weight="700" font-size="330" textLength="1350" lengthAdjust="spacingAndGlyphs" ${more}>Scurvy Few</text>`;
await page.setViewportSize({ width: W, height: H });
await page.setContent(`<style>@font-face{font-family:Name;font-weight:700;src:url(data:font/woff2;base64,${font})}body{margin:0}</style>
<svg width="${W}" height="${H}"><defs>
<filter id="fray" x="-5%" y="-10%" width="110%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="4" seed="11"/><feDisplacementMap in="SourceGraphic" scale="7" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="glow" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="13"/></filter>
<linearGradient id="dawn" x2="0" y2="1"><stop stop-color="#fff3d0" stop-opacity=".5"/><stop offset=".55" stop-color="#ffd27a" stop-opacity=".25"/><stop offset="1" stop-color="#ff9a3c" stop-opacity=".3"/></linearGradient>
<mask id="hole" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><g filter="url(#fray)">${name('fill="#fff"')}</g></mask></defs>
<g filter="url(#glow)" opacity=".28">${name('fill="#e0480a" stroke="#e0480a" stroke-width="6"')}</g>
<g filter="url(#fray)">${name('fill="#ff7a14" stroke="#ff7a14" stroke-width="3"')}</g>
<g mask="url(#hole)"><image href="${flag}" width="${1672 * 4.6}" x="-1110" y="-1010"/><rect width="${W}" height="${H}" fill="url(#dawn)"/></g></svg>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${tmp}/name.png`, omitBackground: true });
webp(`${tmp}/name.png`, 'scurvy-few');
await browser.close();
