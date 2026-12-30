// Records what a player's own page would hear from the music, for listen.mjs and shanties/try.mjs.
import { RATE } from '../client/src/music/synth.ts';
export const faults = [];
export async function aboard(browser, web, port, query, { mute = false, before } = {}) {
  const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  await before?.(p);
  p.on('pageerror', (e) => faults.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
  await p.goto(`http://localhost:${web}/?test=1&dpr=0.5&port=${port}&${query}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 40000 });
  await p.evaluate(async (mute) => {
    const d = window.__dm; d.board(); d.audio.wake(); if (mute) d.audio.volume('music', 0);
    const c = d.audio.ctx, code = 'registerProcessor("tap",class extends AudioWorkletProcessor{constructor(){super();this.b=[];this.n=0;this.at=0}process(i){const x=i[0];if(!this.n)this.at=currentTime;const l=x[0]??new Float32Array(128),r=x[1]??l;this.b.push(l.slice(),r.slice());this.n+=128;if(this.n>=12800){this.port.postMessage({at:this.at,b:this.b});this.b=[];this.n=0}return true}})';
    await c.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    const tap = new AudioWorkletNode(c, 'tap', { numberOfInputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
    d.audio.groups.music.connect(tap); tap.connect(c.destination);
    // When the sound card's clock and the shared one stood at nothing, by the computer's own clock, so that two pages can be laid side by side. One reading can be 40 ms out, so it is read every frame.
    window.tape = { l: [], r: [], at: 0, zero: 0, rate: c.sampleRate, frames: [], long: [], note: [], zeros: [], shared: [] };
    tap.port.onmessage = (e) => { const T = window.tape; if (!T.l.length) T.at = e.data.at; for (let i = 0; i < e.data.b.length; i += 2) { T.l.push(e.data.b[i]); T.r.push(e.data.b[i + 1]); } };
    let was = performance.now(), tune = -1; const tick = (n) => { const T = window.tape, m = d.audio.music; T.zeros.push(performance.timeOrigin + performance.now() - c.currentTime * 1000); if (m.playing && !Number.isNaN(m.offset)) T.shared.push(T.zeros.at(-1) + m.offset * 1000); T.frames.push(n - was); if (n - was > 20) window.tape.long.push([+c.currentTime.toFixed(2), Math.round(n - was)]); was = n; const v = d.net().voyage; if (v.tune !== tune) { tune = v.tune; window.tape.note.push([+c.currentTime.toFixed(2), tune]); } requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }, mute);
  return p;
}
/** Take the tape off a page: sound at our own rate, and everything it noted. */
export async function tapeOf(p) {
  const T = await p.evaluate(() => { const T = window.tape, mean = (x) => x.reduce((q, v) => q + v, 0) / x.length, flat = (x) => { const n = x.length * 128, o = new Int16Array(n); x.forEach((v, i) => { for (let j = 0; j < 128; j++) o[i * 128 + j] = Math.max(-1, Math.min(1, v[j])) * 32767; }); let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }; return { l: flat(T.l), r: flat(T.r), at: T.at, zero: mean(T.zeros.slice(60)), shared: mean(T.shared.slice(-300)), rate: T.rate, frames: T.frames.slice(60), note: T.note, long: T.long, tally: window.__dm.audio.music.tally }; });
  const pcm = (s) => { const u = Buffer.from(s, 'base64'), i = new Int16Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)); return Float32Array.from({ length: Math.floor(i.length * RATE / T.rate) }, (_, k) => { const x = k * T.rate / RATE, j = x | 0, f = x - j; return ((i[j] ?? 0) * (1 - f) + (i[j + 1] ?? 0) * f) / 32768; }); };
  return { ...T, l: pcm(T.l), r: pcm(T.r) };
}
/** The place in `y`'s tape that is the same moment as the start of `x`'s. */
export const shiftOf = (x, y) => Math.round(((y.zero + y.at * 1000) - (x.zero + x.at * 1000)) / 1000 * RATE);
/** How far apart two crewmates hear it, sliding one tape against the other for `secs` from sample `from` of `y`. */
export function apart(x, y, from, secs) { const shift = shiftOf(x, y); let best = 0, top = -1; for (let d = -4000; d <= 4000; d += 8) { let s = 0, p = 0, q = 0; for (let i = 0; i < secs * RATE; i += 5) { const u = x.l[from + i + shift] ?? 0, v = y.l[from + i + d] ?? 0; s += u * v; p += u * u; q += v * v; } const c = s / Math.sqrt(p * q + 1e-12); if (c > top) { top = c; best = d; } } return `${(best / RATE * 1000).toFixed(0)} ms (match ${top.toFixed(2)})`; }
