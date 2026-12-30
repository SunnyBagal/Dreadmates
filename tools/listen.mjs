// Two crewmates in Chrome through a whole passage: anchor up, a raider, her end. Records what each would hear and checks it:
// the same music at the same moment, silence when she is sighted, no clicks, no slow frames. node tools/listen.mjs <client port> <server port> [outdir] [0]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { picture, wav } from './music.mjs';
import { aboard, apart, faults, shiftOf, tapeOf } from './tape.mjs';
import { RATE } from '../client/src/music/synth.ts';
const [web, port, out = '.shots/music', slider] = process.argv.slice(2);
if (!web || !port) { console.error('Say which game to listen to: node tools/listen.mjs <client port> <server port> [outdir] [0 for no music, to compare frames]'); process.exit(1); }
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const a = await aboard(browser, web, port, 'seed=5&hour=10', { mute: slider === '0' }), room = await a.evaluate(() => window.__dm.net().room.roomId), b = await aboard(browser, web, port, `room=${room}`, { mute: slider === '0' }), send = (m) => a.evaluate((x) => window.__dm.net().room.send('test', x), m), wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
await send({ at: [0, 0, 0], anchor: 0, sail: 1, pace: 1, holdFire: true });
await wait(22);
await send({ foe: { far: 200, bearing: 1.5, heading: 0 }, holdFire: true });
await wait(12);
await send({ foe: { far: 45, bearing: 1.5, heading: 0 }, holdFire: true, flood: 0.4 });
await wait(10);
await send({ foe: { far: 45, bearing: 1.5, heading: 0, flood: 1.5 }, flood: 0 });
// Long enough to hear the shanty that follows a win.
await wait(26);
const tapes = [];
for (const p of [a, b]) {
  tapes.push(await tapeOf(p));
}
await browser.close();
const [x, y] = tapes;
if (slider !== '0') writeFileSync(`${out}/in-the-game.wav`, wav(x.l, x.r)); if (slider !== '0') writeFileSync(`${out}/in-the-game.png`, picture(x.l, x.l.length / RATE));
// How far apart the two crewmates hear it: slide one tape against the other.
const shift = shiftOf(x, y);
const T0 = x.at, level = []; for (let i = 0; i + 1600 < x.l.length; i += 1600) { let s = 0; for (let j = 0; j < 1600; j++) s += x.l[i + j] ** 2; level.push(10 * Math.log10(s / 1600 + 1e-12)); }
console.log(`load ${loadavg()[0].toFixed(0)}, faults: ${faults.join(' | ') || 'none'}`);
for (const t of tapes) { const f = t.frames.sort((p, q) => p - q); console.log(`frames: ${f.length}, p95 ${f[Math.floor(f.length * 0.95)].toFixed(1)}, p99 ${f[Math.floor(f.length * 0.99)].toFixed(1)}, worst ${f.at(-1).toFixed(1)} ms; tally ${JSON.stringify(t.tally)}; slow frames [when, ms] ${JSON.stringify(t.long)}; tunes ${JSON.stringify(t.note)}`); }
if (slider === '0') process.exit(0);
const cut = x.note.find((n, i) => i > 1 && n[1] === 0);
console.log('level by half second (dB):', level.filter((_, i) => i % 10 === 0).map((v) => v.toFixed(0)).join(' '));
if (cut) console.log('each 50 ms round the sighting:', level.slice(Math.round((cut[0] - T0) * 20) - 4, Math.round((cut[0] - T0) * 20) + 10).map((v) => v.toFixed(0)).join(' '));
for (const n of [x.note.find((n) => n[1] === 6), x.note.find((n) => n[1] === 4)]) if (n) { const from = Math.round((n[0] + 6 - T0) * RATE) - shift; console.log(`crewmates apart at tune ${n[1]}: ${apart(x, y, Math.max(4000, from), 3)}`); }
