// What does one server step cost, part by part, and what does each update weigh?
//   node tools/server/step.mjs                    every scene, 60 simulated seconds each
//   node tools/server/step.mjs --scene everything --seconds 120 --fields
//   node tools/server/step.mjs --json out.json    keep the numbers, to compare later
// It runs the game's own room and puts a stopwatch round every method the step calls, so new parts show up by themselves.
// Each part's time is its own: what it spends inside another part is counted there. The stopwatch adds a little, so `step`
// is timed again in a second run without it. Bytes do not depend on how busy the Mac is. Times do: look at `load`.
import { performance } from 'node:perf_hooks';
import { loadavg } from 'node:os';
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Hist } from '../load/hist.mjs';
import { Weigh } from './weigh.mjs';
import { SCENES, Stage } from './scene.mjs';

const { values: a } = parseArgs({ options: { scene: { type: 'string', default: '' }, seconds: { type: 'string', default: '60' }, warm: { type: 'string', default: '10' }, fields: { type: 'boolean', default: false }, times: { type: 'boolean', default: true }, bytes: { type: 'boolean', default: false }, json: { type: 'string' }, limit: { type: 'string' } } });
const seconds = Number(a.seconds), warm = Number(a.warm), all = {};
const hist = () => new Hist(0.001, 60000), f = (v, d = 3) => v.toFixed(d);

/** Wraps every method of the room and of the objects it owns, once each. */
function watch(room, parts) {
  const stack = [], done = new Set();
  const wrap = (o, k, name) => {
    const was = o[k];
    o[k] = function (...args) {
      if (!parts.on) return was.apply(this, args);
      const me = { inner: 0 }, t = performance.now();
      stack.push(me);
      try { return was.apply(this, args); } finally {
        const whole = performance.now() - t;
        stack.pop();
        if (stack.length) stack[stack.length - 1].inner += whole;
        parts.now.set(name, (parts.now.get(name) ?? 0) + whole - me.inner);
      }
    };
  };
  const SKIP = new Set(['constructor', 'step', 'testCommand']);
  for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(room))) if (!SKIP.has(k) && !k.startsWith('on') && typeof Object.getOwnPropertyDescriptor(Object.getPrototypeOf(room), k).value === 'function') wrap(room, k, k);
  // The objects it owns: only what the room itself calls, not their inner workings.
  for (const [k, v] of Object.entries(room)) {
    if (!v || typeof v !== 'object' || done.has(v) || ['state', 'clock', 'presence', 'clients', 'inputs'].includes(k) || k.startsWith('_')) continue;
    const proto = Object.getPrototypeOf(v);
    if (!proto || proto === Object.prototype || proto === Array.prototype || ArrayBuffer.isView(v)) continue;
    done.add(v);
    for (const m of ['step', 'work', 'record', 'blow', 'fire', 'use', 'look']) if (typeof v[m] === 'function') wrap(v, m, `${k}.${m}`);
  }
}

function run(name, scene, timed) {
  const s = new Stage(scene), whole = hist(), patch = hist(), parts = { on: false, now: new Map(), hist: new Map() };
  if (timed) watch(s.room, parts);
  const step = s.room.step.bind(s.room), send = s.room.broadcastPatch.bind(s.room), weigh = new Weigh(s.room.state);
  let live = false;
  s.room.step = (dt) => {
    parts.now.clear();
    const t = performance.now(); step(dt); const took = performance.now() - t;
    if (!live) return;
    whole.add(took);
    let known = 0;
    for (const [k, v] of parts.now) { let h = parts.hist.get(k); if (!h) parts.hist.set(k, (h = hist())); h.add(v); known += v; }
    if (timed) { let h = parts.hist.get('step (the rest)'); if (!h) parts.hist.set('step (the rest)', (h = hist())); h.add(took - known); }
  };
  s.room.broadcastPatch = () => { const on = parts.on; parts.on = false; if (live) weigh.patch(); const t = performance.now(), r = send(); if (live) patch.add(performance.now() - t); parts.on = on; return r; };
  for (let i = 0; i < warm * 60; i++) s.step();
  live = true; parts.on = timed; s.reset(); weigh.reset();
  for (let i = 0; i < seconds * 60; i++) s.step();
  s.close();
  return { whole, patch, parts, s, weigh };
}

for (const [name, scene] of Object.entries(SCENES)) {
  if (a.scene && !name.includes(a.scene)) continue;
  const plain = run(name, scene, false), out = (all[name] = { load: loadavg()[0] });
  const down = [...plain.s.bytes.values()].map((b) => b / seconds / 1024), each = down.reduce((n, v) => n + v, 0) / down.length;
  Object.assign(out, { step: plain.whole.summary(3), update: plain.patch.summary(3), KBps: { each: +f(each, 2), most: +f(Math.max(...down), 2) }, update_bytes: Math.round(each * 1024 * seconds / plain.s.patches), biggest: plain.s.most });
  console.log(`\n${name}   (load ${f(out.load, 1)})`);
  console.log(`  down ${f(each, 2)} KB/s a player, ${out.update_bytes} bytes an update, biggest ${out.biggest}`);
  if (a.bytes) { if (a.fields) plain.weigh.print(); continue; }
  console.log(`  step    p50 ${f(out.step.p50)}  p95 ${f(out.step.p95)}  p99 ${f(out.step.p99)}  max ${f(out.step.max)} ms\n  update  p50 ${f(out.update.p50)}  p95 ${f(out.update.p95)}  p99 ${f(out.update.p99)}  max ${f(out.update.max)} ms`);
  const { parts } = run(name, scene, true);
  out.parts = Object.fromEntries([...parts.hist].map(([k, h]) => [k, { mean: +(h.sum / (seconds * 60)).toFixed(4), p99: +h.at(0.99).toFixed(3), max: +h.max.toFixed(3) }]).sort((x, y) => y[1].mean - x[1].mean));
  for (const [k, v] of Object.entries(out.parts).slice(0, 14)) console.log(`    ${k.padEnd(22)} mean ${f(v.mean, 4)}  p99 ${f(v.p99)}  max ${f(v.max)}`);
  if (a.fields) plain.weigh.print();
}
if (a.json) writeFileSync(a.json, JSON.stringify(all, null, 1));
const worst = Math.max(...Object.values(all).map((o) => o.step.p99));
if (a.limit && worst > Number(a.limit)) { console.error(`Over the limit: ${worst} ms`); process.exit(1); }
process.exit(0);
