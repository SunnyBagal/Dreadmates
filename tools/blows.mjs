// The guardians by ear, as far as a tool has one. Has each of them strike in Chrome, one blow at a time, notes every sound the page asks for and when, and records what comes out at the very end, after the last limiter.
// It says whether each sound is heard once, and before the blow it warns of; how loud each blow is and whether anything clips; and how the battle tune fills up from part to part. Whether it pleases, only a person can say.
// node tools/blows.mjs <client port> <server port> [outdir]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { ACT, GUARD_POSTS, GUARD, LAIR, SHIPS, berthOf, blowOf } from '../shared/src/index.ts';
import { loudness, wav } from './music.mjs';
import { RATE } from '../client/src/music/synth.ts';

const [web, port, out = '.shots/blows'] = process.argv.slice(2);
if (!web || !port) { console.error('Say which game to listen to: node tools/blows.mjs <client port> <server port> [outdir]'); process.exit(1); }
mkdirSync(out, { recursive: true });
const NAME = Object.fromEntries(Object.entries(ACT).map(([k, v]) => [v, k])), wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), dB = (v) => (20 * Math.log10(v + 1e-9)).toFixed(1).padStart(6), faults = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
p.on('pageerror', (e) => faults.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
// Whatever is joined to the speakers is the last thing in the chain.
await p.addInitScript(() => { const was = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...a) { if (to instanceof AudioDestinationNode) window.last ??= this; return was.call(this, to, ...a); }; });
await p.goto(`http://localhost:${web}/?test=1&dpr=0.5&port=${port}&seed=5&storm=0&mates=0&hour=10`);
await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 40000 });
const send = (m) => p.evaluate((x) => window.__dm.net().room.send('test', x), m);
await p.evaluate(async () => {
  const d = window.__dm; d.board(); d.audio.wake(); const c = d.audio.ctx;
  await c.audioWorklet.addModule(URL.createObjectURL(new Blob(['registerProcessor("tap",class extends AudioWorkletProcessor{process(i){const x=i[0];if(x[0])this.port.postMessage({at:currentTime,l:x[0].slice(),r:(x[1]??x[0]).slice()});return true}})'], { type: 'text/javascript' })));
  window.ear = { rate: c.sampleRate, notes: [], last: [], music: [], limit: 0 };
  for (const [k, n] of [['last', window.last], ['music', d.audio.groups.music]]) { const t = new AudioWorkletNode(c, 'tap', { outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' }); n.connect(t); const mute = c.createGain(); mute.gain.value = 0; t.connect(mute).connect(c.destination); t.port.onmessage = (e) => window.ear[k].push(e.data); }
  // Every sound the page asks for, by name; the ones made on the spot are told apart by what they begin with.
  const note = (name) => window.ear.notes.push([c.currentTime, name]);
  // What we feel ourselves is one thing, however many sounds it is made of.
  const felt = d.guards.onStruck; d.guards.onStruck = (h) => { const w = window.inner; note('FELT'); window.inner = true; felt(h); window.inner = w; };
  for (const k of ['toll', 'groan', 'chain', 'clack', 'chitter', 'crash', 'stomp', 'smack']) { const was = d.audio[k].bind(d.audio); d.audio[k] = (...a) => { if (!window.inner) note(k === 'stomp' && a[1] === 0.5 ? 'step' : k); const w = window.inner; window.inner = true; was(...a); window.inner = w; }; }
  const play = d.audio.play.bind(d.audio), KNOWN = { 260: 'whoosh', 240: 'gale', 300: 'blaze' };
  d.audio.play = (far, reach, make, voice) => { let first = true; const tell = (n) => { if (first && !window.inner) { first = false; note(n); } }; play(far, reach, (v, a) => make(v, { hiss: (...x) => { tell(KNOWN[x[1]] ?? `hiss ${x[1]}`); a.hiss(...x); }, tone: (...x) => { tell(reach === 34 ? 'bellow' : `tone ${x[1]}`); a.tone(...x); } }), voice); };
  const look = () => { window.ear.limit = Math.min(window.ear.limit, window.last.reduction ?? 0); requestAnimationFrame(look); }; look();
});
const g = GUARD_POSTS[0], berth = berthOf(LAIR, SHIPS[0].beam), crab = GUARD_POSTS.findIndex((x) => x.kind !== GUARD.BELLWARDEN);
await send({ at: [berth.x, berth.z, 0], land: [g.x + Math.sin(g.yaw) * 14, g.z + Math.cos(g.yaw) * 14] });
await wait(1.5);
/** Has a guardian strike and gives back what was heard, with times counted from when the page first showed the act. */
async function strike(act, o) {
  await p.evaluate(({ act, who }) => { const e = window.ear, G = window.__dm.guards; e.notes = []; e.last = []; e.music = []; e.limit = 0; e.from = undefined; const nth = G.began[who].nth; const look = () => { const w = G.began[who]; if (w.act === act && w.nth !== nth) { e.from = window.__dm.audio.ctx.currentTime; return; } requestAnimationFrame(look); }; look(); }, { act, who: o.who ?? 0 });
  await send({ guards: { act, ...o } });
  await p.waitForFunction(() => window.ear.from !== undefined, null, { timeout: 5000 });
  const b = blowOf(act, o.part ?? 0); await wait(b.wind + b.strike + 0.9);
  return p.evaluate(() => {
    const e = window.ear, of = (x) => { let top = 0, over = 0, most = 0, at = 0, sum = 0; const win = Math.round(0.4 * e.rate / 128), q = []; for (const f of x) { if (f.at < e.from) continue; let s = 0; for (let i = 0; i < 128; i++) { const v = Math.max(Math.abs(f.l[i]), Math.abs(f.r[i])); if (v > top) { top = v; at = f.at - e.from; } if (v >= 1) over++; s += (f.l[i] ** 2 + f.r[i] ** 2) / 256; } q.push(s); sum += s; if (q.length > win) sum -= q[q.length - win - 1]; if (q.length >= win) most = Math.max(most, sum / win); } return { top, over, at, most: Math.sqrt(most) }; };
    const flat = (k) => e.last.flatMap((f) => [...f[k]]);
    return { notes: e.notes.map(([t, n]) => [t - e.from, n]), out: of(e.last), music: of(e.music), limit: e.limit, danger: window.__dm.net().voyage.danger, l: flat('l'), r: flat('r'), rate: e.rate };
  });
}
// The first one also sends the others to their graves, which is loud.
await strike(ACT.FEINT, { far: 13 }); await strike(ACT.SNAP, { far: 13, who: crab }); await strike(ACT.FEINT, { far: 13 }); await wait(1);
const tape = []; let bad = 0;
console.log('blow        warned from  strikes at   out: peak  loud     music loud  limiter   heard, in seconds from the first sight of it');
for (const [act, o] of [['SMASH', { far: 5 }], ['FEINT', { far: 5 }], ['REAP', { far: 5 }], ['THROW', { far: 9 }], ['PULL', { far: 9 }], ['RUSH', { far: 9 }], ['LEAP', { far: 9 }], ['RAMPAGE', { far: 9, part: 1 }], ['TURN', { far: 9, part: 1 }], ['WHIRL', { far: 13, part: 1 }], ['RING', { far: 9, part: 2 }], ['FLING', { far: 9, part: 2 }], ['SNAP', { far: 4, who: crab }], ['RAKE', { far: 4, who: crab }], ['POUNCE', { far: 6, who: crab }]]) {
  const h = await strike(ACT[act], o), b = blowOf(ACT[act], o.part ?? 0), first = h.notes.find(([, n]) => n !== 'step' && n !== 'FELT')?.[0] ?? Infinity, twice = [];
  // The same sound again within a twentieth of a second is one sound too many.
  h.notes.forEach(([t, n], i) => { if (h.notes.some(([u, m], j) => j < i && m === n && n !== 'step' && t - u < 0.05)) twice.push(n); });
  const late = first > b.wind - 0.2, hot = h.out.over > 0; bad += late + hot + (twice.length > 0);
  console.log(act.padEnd(11), first.toFixed(2).padStart(10), b.wind.toFixed(2).padStart(12), `${dB(h.out.top)} dB`.padStart(13), dB(h.out.most), dB(h.music.most).padStart(12), h.limit.toFixed(1).padStart(9), '  ', h.notes.map(([t, n]) => `${n} ${t.toFixed(2)}`).join(', '), late ? 'NO WARNING' : '', hot ? `CLIPS ${h.out.over}` : '', twice.length ? `TWICE ${twice}` : '');
  tape.push(h);
}
const step = tape[0].rate / RATE, side = (k) => Float32Array.from(tape.flatMap((h) => Array.from({ length: Math.floor(h[k].length / step) }, (_, i) => h[k][Math.floor(i * step)])));
writeFileSync(`${out}/blows.wav`, wav(side('l'), side('r')));
// The worst that can come together: he lands beside us while four fire, two blades ring and a broadside goes.
{
  const all = p.evaluate(() => new Promise((done) => { const d = window.__dm, G = d.guards, nth = G.began[0].nth, look = () => { const w = G.began[0]; if (w.nth !== nth && w.struck) { const a = d.audio; for (let i = 0; i < 4; i++) a.shot(i, i > 1); a.blade('steel', 0); a.boom(4); a.boom(8); a.smack(0); done(); return; } requestAnimationFrame(look); }; look(); })), h = await strike(ACT.LEAP, { far: 5 }); await all;
  bad += h.out.over > 0; console.log(`everything at once: peak ${dB(h.out.top)} dB, ${h.out.over} samples clipped, limiter ${h.limit.toFixed(1)} dB`);
}
console.log('\npart  danger  layers let in          the band alone, as the ear weighs it');
for (const part of [0, 1, 2]) {
  // Let the danger climb, then listen to eight seconds of it.
  for (let i = 0; i < 3; i++) { await strike(ACT.FEINT, { far: 13, part }); await wait(0.6); }
  const heard = []; let danger = 0;
  for (let i = 0; i < 4; i++) { const h = await strike(ACT.FEINT, { far: 13, part }); danger = h.danger; heard.push(await p.evaluate(() => ({ l: window.ear.music.flatMap((f) => [...f.l]), r: window.ear.music.flatMap((f) => [...f.r]), rate: window.ear.rate }))); await wait(0.1); }
  const k = heard[0].rate / RATE, side = (s) => Float32Array.from(heard.flatMap((h) => Array.from({ length: Math.floor(h[s].length / k) }, (_, i) => h[s][Math.floor(i * k)]))), L = loudness(side('l'), side('r')), rooms = await p.evaluate(() => window.__dm.audio.music.rooms.map((x) => x.gain.value));
  console.log(String(part + 1).padEnd(5), String(danger).padStart(6), '  ', rooms.map((x) => x.toFixed(2)).join(' '), `${L.lufs.toFixed(1)} LUFS`.padStart(16), `  tune ${await p.evaluate(() => window.__dm.net().voyage.tune)}`);
}
await browser.close();
console.log(`faults: ${faults.join(' | ') || 'none'}; ${bad} things to look at; all of it in ${out}/blows.wav`);
