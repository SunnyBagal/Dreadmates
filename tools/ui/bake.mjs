// Draws the frames, bars, cloths and small pictures of the interface, and the art of the title, and bakes them: node tools/ui/bake.mjs
// Writes client/public/ui/*.webp, and client/src/sheet.css, which says where each piece lies.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fill, frame, lip } from './bars.mjs';
import { CELL, engrave } from './engrave.mjs';
import { paste, png, sheet } from './grain.mjs';
import { ICONS } from './icons.mjs';
import { S } from './metal.mjs';
import { hem, key, knob, plate, port, scrap, wear } from './panels.mjs';
import { folds, opening, sacking, storm } from './poster.mjs';

const root = new URL('../../', import.meta.url).pathname, to = `${root}client/public/ui/`, tmp = mkdtempSync(`${tmpdir()}/ui-`), css = [];
mkdirSync(to, { recursive: true });
let total = 0;
/** Half as sharp each way is plenty for soft things such as paper. */
const half = (s) => { const o = sheet(s.w >> 1, s.h >> 1); for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) { let a = 0; const c = [0, 0, 0]; for (const k of [0, 4, s.w * 4, s.w * 4 + 4]) { const q = (j * 2 * s.w + i * 2) * 4 + k, v = s.d[q + 3]; a += v / 4; for (let t = 0; t < 3; t++) c[t] += (s.d[q + t] * v) / 4; } o.d.set([...c.map((v) => (a ? v / a : 0)), a], (j * o.w + i) * 4); } return o; };
const save = (name, s, q = 58) => {
  writeFileSync(`${tmp}/${name}.png`, png(s));
  execFileSync('cwebp', ['-quiet', '-q', `${q}`, '-alpha_q', '60', '-m', '6', `${tmp}/${name}.png`, '-o', `${to}${name}.webp`]);
  const size = statSync(`${to}${name}.webp`).size; total += size; console.log(`${name}.webp ${s.w} by ${s.h}, ${(size / 1024).toFixed(1)} KB`);
};

// The small pictures, on a sheet of their own because they are shown at many sizes.
const names = Object.keys(ICONS), across = 5, small = sheet(across * CELL, Math.ceil(names.length / across) * CELL);
names.forEach((n, i) => { const x = i % across, y = Math.floor(i / across); paste(small, engrave(ICONS[n](), i + 5), x * CELL, y * CELL); css.push(`.ico-${n} { --x: ${x}; --y: ${y}; }`); });
save('icons', small, 62);

// The bars: frames, then paint, then the ragged ends of the paint.
const pieces = [
  ['ship-frame', frame(300, [[0, 20], [25, 8]], { seed: 3, rust: 0.62, bands: [0.25, 0.5, 0.75] })],
  ['me-frame', frame(250, [[0, 19]], { seed: 8, rust: 0.55 })],
  ['mate-frame', frame(190, [[0, 15]], { seed: 12, rust: 0.66, lip: 4, collar: 6 })],
  ['tube-frame', frame(220, [[0, 9]], { seed: 17, rust: 0.6, lip: 3.6, collar: 6 })],
  ['oak', fill(300, 20, 'oak', 4)], ['sea', fill(300, 8, 'sea', 5, true)], ['blood', fill(250, 19, 'blood', 6, true)], ['weed', fill(190, 15, 'weed', 7)], ['brass', fill(220, 9, 'brass', 9)], ['dry', fill(300, 8, 'dry', 22)], ['breath', fill(220, 9, 'sea', 15, true)],
  ['oak-lip', lip(20, 'oak', 5)], ['sea-lip', lip(8, 'sea', 5)], ['blood-lip', lip(19, 'blood', 3)], ['weed-lip', lip(15, 'weed', 8)], ['brass-lip', lip(9, 'brass', 6)], ['breath-lip', lip(9, 'sea', 16)],
  ['port', port()], ['knob', knob()],
];
const WHERE = { 'ship-frame': '.bar.ship > i::after', 'me-frame': '.bar.me > i::after', 'mate-frame': '.bar.mate-hp > i::after', 'tube-frame': '.bar.tube > i::after', dry: '.bar.ship > .wet', port: '.port', knob: '.switch::after, input[type="range"]::-moz-range-thumb, input[type="range"]::-webkit-slider-thumb' };
for (const [paint, on] of Object.entries({ oak: '.bar.ship > i', sea: '.bar.ship > .wet', blood: '.bar.me > i', weed: '.bar.mate-hp > i', brass: '.bar.tube > i', breath: '.bar.tube.air > i' })) { WHERE[paint] = `${on} > b`; WHERE[`${paint}-lip`] = `${on} > b::after`; }
const wide = 1040, gap = 6, put = []; let x = 0, y = 0, row = 0;
for (const [name, s] of pieces) { if (x + s.w > wide) { x = 0; y += row + gap; row = 0; } put.push([name, s, x, y]); x += s.w + gap; row = Math.max(row, s.h); }
const bars = sheet(wide, y + row);
for (const [name, s, a, b] of put) { paste(bars, s, a, b); for (const on of WHERE[name].split(', ')) css.push(`${on} { background-position: ${-a / S}px ${-b / S}px; }`); }
save('bars', bars);

save('edge', hem(), 50); save('sacking', sacking(), 50); save('folds', folds(), 40);
save('plate', plate(96, 48, 4, true), 60); save('slab', plate(96, 48, 6, false), 60); save('key', key(), 70);
save('wear', wear(), 45);
save('paper', half(scrap(340, 120, 3)), 66); save('signal', half(scrap(340, 110, 9, true)), 62);

// The title.
const { mask, rim } = opening(); save('skull', mask, 40); save('rim', rim, 45); save('storm', storm(), 62);

writeFileSync(`${root}client/src/sheet.css`, `/* Written by tools/ui/bake.mjs: where each baked piece lies on its sheet. Do not edit. */
:root { --bars: url("/ui/bars.webp"); --bars-wide: ${(wide / S).toFixed(3)}px; }
.ico { background: url("/ui/icons.webp") calc(var(--s) * -1 * var(--x)) calc(var(--s) * -1 * var(--y)) / calc(var(--s) * ${across}) auto no-repeat; }
${css.join('\n')}
`);
console.log(`${(total / 1024).toFixed(0)} KB in all`);
