// Draws the Dreadmates logo and bakes it: node tools/logo/logo.mjs
// Writes assets/logo.svg (the drawing), client/public/logo.webp, and icon.svg in both places.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dice, pen, write } from './letters.mjs';
import { render } from './emblem.mjs';

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 540 }, deviceScaleFactor: 1.6 });
const sculpt = async (swords) => `data:image/png;base64,${(await render(page, 966, swords)).toString('base64')}`;
const emblem = await sculpt(false), swords = await sculpt(true);
const W = 1400, H = 540, root = new URL('../../', import.meta.url).pathname;
const r = dice(4711), n1 = (v) => v.toFixed(1);

/** A torn edge from one point to another: small bites everywhere, and now and then a deep one. */
function torn(x0, y0, x1, y1, bow, bite) {
  const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 9), nx = -(y1 - y0) / Math.hypot(x1 - x0, y1 - y0), ny = (x1 - x0) / Math.hypot(x1 - x0, y1 - y0), p = [];
  let deep = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (r() < 0.07) deep = bite * (1.2 + r() * 2.2);
    deep *= 0.55;
    const off = Math.sin(t * Math.PI * 3 + bow) * 6 + Math.sin(t * 17 + bow * 3) * 2.5 + (r() - 0.5) * bite + deep;
    p.push([x0 + (x1 - x0) * t + nx * off, y0 + (y1 - y0) * t + ny * off]);
  }
  return p;
}
const poly = (p) => `M${p.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}Z`;
const sheet = poly([...torn(84, 178, 1318, 170, 0.4, 4), ...torn(1318, 170, 1310, 412, 2, 5), ...torn(1310, 412, 92, 418, 1.2, 4), ...torn(92, 418, 84, 178, 0.7, 5)]);
// The ends are folded behind and hang a little lower, torn off short.
const tailL = poly([...torn(150, 214, 18, 222, 1, 3), ...torn(18, 222, 58, 338, 2, 6), ...torn(58, 338, 14, 460, 0.5, 6), ...torn(14, 460, 150, 452, 0, 4)]);
const tailR = poly([...torn(1250, 208, 1384, 216, 2, 3), ...torn(1384, 216, 1344, 330, 1, 6), ...torn(1344, 330, 1388, 454, 0.2, 6), ...torn(1388, 454, 1250, 448, 0, 4)]);
const foldL = 'M92 418 L150 453 L152 412 Z', foldR = 'M1310 412 L1250 449 L1248 406 Z';

// The first and last letters carry the flourishes.
const dread = write('DREAD', {
  x: 116, y: 318, size: 95, gap: 1, big: { 0: 1.34 }, rough: 0.7,
  extra: { 0: [pen('M20 4.5 C-2 -4 -24 0 -30 14 C-34 26 -20 32 -13 24', [8, 7, 8, 9, 7, 1]), pen('M14 95.5 C-8 100 -24 104 -34 96', [8, 6, 4, 0.6])] },
});
const mates = write('MATES', {
  x: 842, y: 318, size: 93, gap: 0, big: { 0: 1.34 }, rough: 0.7, seed: 21,
  extra: {
    0: [pen('M12 0 C0 -10 -14 -6 -16 4 C-17 13 -8 15 -5 9', [7, 7, 8, 8, 6, 1])],
    4: [pen('M62 80 C58 112 22 112 -10 112 C-52 111 -92 116 -118 108', [12, 13, 8, 5, 3, 0.6])],
  },
});
const left = write('SINK OR SAIL', { x: 170, y: 384, size: 36, gap: 15, seed: 3 }), right = write('TOGETHER', { x: 900, y: 384, size: 36, gap: 25, seed: 5 });

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
  <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9cf98"/><stop offset=".5" stop-color="#d9b676"/><stop offset="1" stop-color="#b98a4c"/></linearGradient>
  <linearGradient id="roll" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a250c" stop-opacity=".5"/><stop offset=".07" stop-color="#fff0c4" stop-opacity=".32"/><stop offset=".17" stop-color="#4a250c" stop-opacity=".12"/><stop offset=".33" stop-color="#fff0c4" stop-opacity=".16"/><stop offset=".5" stop-color="#4a250c" stop-opacity=".28"/><stop offset=".67" stop-color="#fff0c4" stop-opacity=".16"/><stop offset=".83" stop-color="#4a250c" stop-opacity=".12"/><stop offset=".93" stop-color="#fff0c4" stop-opacity=".3"/><stop offset="1" stop-color="#4a250c" stop-opacity=".5"/></linearGradient>
  <linearGradient id="ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34130c"/><stop offset="1" stop-color="#120605"/></linearGradient>
  <filter id="old" x="-3%" y="-10%" width="106%" height="120%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency=".012 .03" numOctaves="5" seed="8" result="n"/>
    <feColorMatrix in="n" values="0 0 0 0 .28  0 0 0 0 .13  0 0 0 0 .03  0 2.2 0 0 -.92" result="stain"/>
    <feTurbulence type="fractalNoise" baseFrequency=".09 .7" numOctaves="4" seed="3" result="g"/>
    <feColorMatrix in="g" values="0 0 0 0 .22  0 0 0 0 .1  0 0 0 0 .02  1 0 0 0 -.47" result="grain"/>
    <feGaussianBlur in="SourceAlpha" stdDeviation="9" result="b"/>
    <feColorMatrix in="b" values="0 0 0 0 .2  0 0 0 0 .07  0 0 0 0 .01  0 0 0 -2 1.72" result="burn"/>
    <feGaussianBlur in="SourceAlpha" stdDeviation="1.6" result="b2"/>
    <feColorMatrix in="b2" values="0 0 0 0 .13  0 0 0 0 .04  0 0 0 0 0  0 0 0 -2.2 1.9" result="char"/>
    <feTurbulence type="fractalNoise" baseFrequency=".007 .012" numOctaves="4" seed="31" result="hills"/>
    <feColorMatrix in="hills" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="hill"/>
    <feDiffuseLighting in="hill" surfaceScale="15" diffuseConstant="1.27" lighting-color="#fff4de" result="lit"><feDistantLight azimuth="235" elevation="55"/></feDiffuseLighting>
    <feBlend in="SourceGraphic" in2="lit" mode="multiply" result="paper"/>
    <feMerge result="m"><feMergeNode in="paper"/><feMergeNode in="stain"/><feMergeNode in="grain"/><feMergeNode in="burn"/><feMergeNode in="char"/></feMerge>
    <feComposite in="m" in2="SourceAlpha" operator="in"/>
  </filter>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".35" stop-color="#e2a53c"/><stop offset=".6" stop-color="#9a5f18"/><stop offset="1" stop-color="#e8b04a"/></linearGradient>
  <filter id="gild" x="-5%" y="-10%" width="110%" height="125%" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceAlpha" stdDeviation="1.3" result="b"/>
    <feSpecularLighting in="b" surfaceScale="4" specularConstant="1.1" specularExponent="14" lighting-color="#fff0c0" result="s"><feDistantLight azimuth="230" elevation="38"/></feSpecularLighting>
    <feComposite in="s" in2="SourceAlpha" operator="in" result="shine"/>
    <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="shine"/></feMerge>
  </filter>
  <filter id="carve" x="-5%" y="-10%" width="110%" height="125%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency=".05 .4" numOctaves="4" seed="5" result="n"/>
    <feColorMatrix in="n" values="0 0 0 0 .62  0 0 0 0 .36  0 0 0 0 .16  0 2 0 0 -1.24" result="scratch"/>
    <feGaussianBlur in="SourceAlpha" stdDeviation="3" result="b"/>
    <feSpecularLighting in="b" surfaceScale="4" specularConstant=".34" specularExponent="12" lighting-color="#d98a4c" result="s"><feDistantLight azimuth="230" elevation="32"/></feSpecularLighting>
    <feMerge result="m"><feMergeNode in="SourceGraphic"/><feMergeNode in="scratch"/><feMergeNode in="s"/></feMerge>
    <feComposite in="m" in2="SourceAlpha" operator="in"/>
  </filter>
  <filter id="drop" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#100503" flood-opacity=".6"/></filter>
  <filter id="lift" x="-5%" y="-10%" width="110%" height="130%"><feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#1c0a04" flood-opacity=".7"/></filter>
  <clipPath id="on"><path d="${sheet}"/></clipPath>
</defs>
<g filter="url(#drop)">
  <g filter="url(#old)"><path d="${tailL}" fill="#a87a40"/><path d="${tailR}" fill="#a87a40"/></g>
  <path d="${foldL}" fill="#3a1c0a"/><path d="${foldR}" fill="#3a1c0a"/>
  <g filter="url(#old)"><path d="${sheet}" fill="url(#paper)"/></g>
  <path d="${sheet}" fill="url(#roll)"/>
</g>
<g clip-path="url(#on)" fill="none" stroke="#5a2f12" stroke-opacity=".3" stroke-width="1.6">
  <path d="M80 200 L1320 396 M80 396 L1320 200 M330 160 L440 430 M1070 160 L960 430"/>
  <path d="M196 208 C260 184 330 236 420 206 S560 190 600 214" stroke="#8c2413" stroke-opacity=".62" stroke-width="3.4" stroke-dasharray="11 9"/>
  <path d="M1262 190 l17 18 m0 -18 l-17 18" stroke="#8c2413" stroke-opacity=".8" stroke-width="5"/>
</g>
<g filter="url(#drop)"><image href="${swords}" x="398" y="-15" width="604" height="580.8"/></g>
<path d="${dread.d}${mates.d}" fill="#2a1006" stroke="#1a0804" stroke-width="11" stroke-linejoin="round" filter="url(#lift)"/>
<g filter="url(#gild)"><path d="${dread.d}${mates.d}" fill="url(#gold)" stroke="url(#gold)" stroke-width="6" stroke-linejoin="round"/></g>
<g filter="url(#carve)"><path d="${dread.d}${mates.d}" fill="url(#ink)"/></g>
<path d="${left.d}${right.d}" fill="#2a0f09"/>
<g filter="url(#drop)"><image href="${emblem}" x="398" y="-15" width="604" height="580.8"/></g>
</svg>`;
writeFileSync(`${root}assets/logo.svg`, svg);
console.log('ends', dread.end, mates.end, left.end, right.end);

// The icon is the same skull, close up, on a red flag. Small enough to sit inside the drawing file.
await page.setViewportSize({ width: 160, height: 160 });
await page.setContent(`<body style="margin:0;background:none"><div style="width:160px;height:160px;box-sizing:border-box;overflow:hidden;position:relative;border-radius:34px;background:radial-gradient(circle at 50% 40%,#b5301d,#5c100b);box-shadow:inset 0 0 0 5px #d99a2f"><style>img{position:absolute;width:262px;left:-51px;top:-42px}</style><img src="${swords}"><img src="${emblem}">`);
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><image width="160" height="160" href="data:image/png;base64,${(await page.screenshot({ omitBackground: true })).toString('base64')}"/></svg>`;
writeFileSync(`${root}client/public/icon.svg`, icon);
writeFileSync(`${root}assets/icon.svg`, icon);
await page.setViewportSize({ width: W, height: H });

// Baked at more than twice the size it is shown, because browsers differ in how they draw the paper's grain.
await page.setContent(`<body style="margin:0;background:none">${svg}`);
const tmp = mkdtempSync(`${tmpdir()}/logo-`);
await page.screenshot({ path: `${tmp}/logo.png`, omitBackground: true });
execFileSync('cwebp', ['-quiet', '-q', '82', '-alpha_q', '90', '-m', '6', `${tmp}/logo.png`, '-o', `${root}client/public/logo.webp`]);
await browser.close();
