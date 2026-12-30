// Two crewmates in Chrome through a whole passage: anchor up, a raider, her end. Records what each would hear and checks it:
// the same music at the same moment, silence when she is sighted, no clicks, no slow frames. node tools/listen.mjs <client port> <server port> [outdir] [0]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { picture, wav } from './music.mjs';
import { RATE } from '../client/src/music/synth.ts';
const [web, port, out = '.shots/music', slider] = process.argv.slice(2);
if (!web || !port) { console.error('Say which game to listen to: node tools/listen.mjs <client port> <server port> [outdir] [0 for no music, to compare frames]'); process.exit(1); }
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const faults = [];
async function aboard(query) {
  const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  p.on('pageerror', (e) => faults.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
  await p.goto(`http://localhost:${web}/?test=1&dpr=0.5&port=${port}&${query}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 40000 });
  await p.evaluate(async (mute) => {
    const d = window.__dm; d.board(); d.audio.wake(); if (mute) d.audio.volume('music', 0);
    const c = d.audio.ctx, code = 'registerProcessor("tap",class extends AudioWorkletProcessor{constructor(){super();this.b=[];this.n=0;this.at=0}process(i){const x=i[0];if(!this.n)this.at=currentTime;const l=x[0]??new Float32Array(128),r=x[1]??l;this.b.push(l.slice(),r.slice());this.n+=128;if(this.n>=12800){this.port.postMessage({at:this.at,b:this.b});this.b=[];this.n=0}return true}})';
    await c.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    const tap = new AudioWorkletNode(c, 'tap', { numberOfInputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
    d.audio.groups.music.connect(tap); tap.connect(c.destination);
    // The very first sample's moment, by the computer's own clock, so that two pages can be laid side by side.
    window.tape = { l: [], r: [], at: 0, zero: 0, rate: c.sampleRate, frames: [], long: [], note: [] };
    window.tape.zero = performance.timeOrigin + performance.now() - c.currentTime * 1000;
    tap.port.onmessage = (e) => { const T = window.tape; if (!T.l.length) T.at = e.data.at; for (let i = 0; i < e.data.b.length; i += 2) { T.l.push(e.data.b[i]); T.r.push(e.data.b[i + 1]); } };
    let was = performance.now(), tune = -1; const tick = (n) => { window.tape.frames.push(n - was); if (n - was > 20) window.tape.long.push([+c.currentTime.toFixed(2), Math.round(n - was)]); was = n; const v = d.net().voyage; if (v.tune !== tune) { tune = v.tune; window.tape.note.push([+c.currentTime.toFixed(2), tune]); } requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }, slider === '0');
  return p;
}
const a = await aboard('seed=5&hour=10'), room = await a.evaluate(() => window.__dm.net().room.roomId), b = await aboard(`room=${room}`), send = (m) => a.evaluate((x) => window.__dm.net().room.send('test', x), m), wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
await send({ at: [0, 0, 0], anchor: 0, sail: 1, pace: 1, holdFire: true });
await wait(22);
await send({ foe: { far: 200, bearing: 1.5, heading: 0 }, holdFire: true });
await wait(12);
await send({ foe: { far: 45, bearing: 1.5, heading: 0 }, holdFire: true, flood: 0.4 });
await wait(10);
await send({ foe: { far: 45, bearing: 1.5, heading: 0, flood: 1.5 }, flood: 0 });
await wait(12);
const tapes = [];
for (const p of [a, b]) {
  const T = await p.evaluate(() => { const T = window.tape, flat = (x) => { const n = x.length * 128, o = new Int16Array(n); x.forEach((v, i) => { for (let j = 0; j < 128; j++) o[i * 128 + j] = Math.max(-1, Math.min(1, v[j])) * 32767; }); let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }; return { l: flat(T.l), r: flat(T.r), at: T.at, zero: T.zero, rate: T.rate, frames: T.frames.slice(60), note: T.note, long: T.long, tally: window.__dm.audio.music.tally }; });
  const pcm = (s) => { const u = Buffer.from(s, 'base64'), i = new Int16Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)); return Float32Array.from({ length: Math.floor(i.length * RATE / T.rate) }, (_, k) => { const x = k * T.rate / RATE, j = x | 0, f = x - j; return ((i[j] ?? 0) * (1 - f) + (i[j + 1] ?? 0) * f) / 32768; }); };
  tapes.push({ ...T, l: pcm(T.l), r: pcm(T.r) });
}
await browser.close();
const [x, y] = tapes;
if (slider !== '0') writeFileSync(`${out}/in-the-game.wav`, wav(x.l, x.r)); if (slider !== '0') writeFileSync(`${out}/in-the-game.png`, picture(x.l, x.l.length / RATE));
// How far apart the two crewmates hear it: slide one tape against the other.
const shift = Math.round(((y.zero + y.at * 1000) - (x.zero + x.at * 1000)) / 1000 * RATE), apart = (from, secs) => { let best = 0, top = -1; for (let d = -4000; d <= 4000; d += 8) { let s = 0, p = 0, q = 0; for (let i = 0; i < secs * RATE; i += 5) { const u = x.l[from + i + shift] ?? 0, v = y.l[from + i + d] ?? 0; s += u * v; p += u * u; q += v * v; } const c = s / Math.sqrt(p * q + 1e-12); if (c > top) { top = c; best = d; } } return `${(best / RATE * 1000).toFixed(0)} ms (match ${top.toFixed(2)})`; };
const T0 = x.at, level = []; for (let i = 0; i + 1600 < x.l.length; i += 1600) { let s = 0; for (let j = 0; j < 1600; j++) s += x.l[i + j] ** 2; level.push(10 * Math.log10(s / 1600 + 1e-12)); }
console.log(`load ${loadavg()[0].toFixed(0)}, faults: ${faults.join(' | ') || 'none'}`);
for (const t of tapes) { const f = t.frames.sort((p, q) => p - q); console.log(`frames: ${f.length}, p95 ${f[Math.floor(f.length * 0.95)].toFixed(1)}, p99 ${f[Math.floor(f.length * 0.99)].toFixed(1)}, worst ${f.at(-1).toFixed(1)} ms; tally ${JSON.stringify(t.tally)}; slow frames [when, ms] ${JSON.stringify(t.long)}; tunes ${JSON.stringify(t.note)}`); }
if (slider === '0') process.exit(0);
const cut = x.note.find((n, i) => i > 1 && n[1] === 0);
console.log('level by half second (dB):', level.filter((_, i) => i % 10 === 0).map((v) => v.toFixed(0)).join(' '));
if (cut) console.log('each 50 ms round the sighting:', level.slice(Math.round((cut[0] - T0) * 20) - 4, Math.round((cut[0] - T0) * 20) + 10).map((v) => v.toFixed(0)).join(' '));
for (const n of [x.note.find((n) => n[1] === 6), x.note.find((n) => n[1] === 4)]) if (n) { const from = Math.round((n[0] + 6 - T0) * RATE) - shift; console.log(`crewmates apart at tune ${n[1]}: ${apart(Math.max(4000, from), 3)}`); }
