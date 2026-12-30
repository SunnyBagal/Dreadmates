// What does one server step cost, part by part, and what does each update weigh?
//   node tools/server/step.mjs                    every scene, 30 simulated seconds each, several times over
//   node tools/server/step.mjs --scene everything --seconds 120 --fields
//   node tools/server/step.mjs --json out.json    keep the numbers, to compare later
// It runs the game's own room and puts a stopwatch round every method the step calls, so new parts show up by themselves.
// Each part's time is its own: what it spends inside another part is counted there. The stopwatch adds a little, so `step`
// is timed again in runs without it. Bytes do not depend on how busy the Mac is. Times do, so every scene is played --again times,
// step for step the same, and each step counts at its quickest: another program does not interrupt the same step every time.
// That also hides the game's own pauses to free memory, so `one run` gives the best single run as it came.
import { performance } from 'node:perf_hooks';
import { loadavg } from 'node:os';
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Hist } from '../load/hist.mjs';
import { Weigh } from './weigh.mjs';
import { SCENES, Stage } from './scene.mjs';

const { values: a } = parseArgs({ options: { scene: { type: 'string', default: '' }, seconds: { type: 'string', default: '30' }, warm: { type: 'string', default: '10' }, fields: { type: 'boolean', default: false }, times: { type: 'boolean', default: true }, bytes: { type: 'boolean', default: false }, json: { type: 'string' }, again: { type: 'string', default: '4' }, limit: { type: 'string' } } });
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
    for (const m of ['step', 'work', 'record', 'blow', 'fire', 'use', 'look', 'begin', 'hands']) if (typeof v[m] === 'function') wrap(v, m, `${k}.${m}`);
  }
}

function run(name, scene, timed) {
  const s = new Stage(scene), whole = new Float64Array(seconds * 60), patch = new Float64Array(seconds * 30), parts = { on: false, now: new Map(), all: new Map() };
  let n = 0, m = 0;
  if (timed) watch(s.room, parts);
  const step = s.room.step.bind(s.room), send = s.room.broadcastPatch.bind(s.room), weigh = new Weigh(s.room.state);
  let live = false;
  s.room.step = (dt) => {
    parts.now.clear();
    const t = performance.now(); step(dt); const took = performance.now() - t;
    if (!live) return;
    whole[n] = took;
    let known = 0;
    const note = (k, v) => { let l = parts.all.get(k); if (!l) parts.all.set(k, (l = new Float64Array(seconds * 60))); l[n] = v; };
    for (const [k, v] of parts.now) { note(k, v); known += v; }
    if (timed) note('step (the rest)', took - known);
    n++;
  };
  s.room.broadcastPatch = () => { const on = parts.on; parts.on = false; if (live) weigh.patch(); const t = performance.now(), r = send(); if (live) patch[m++] = performance.now() - t; parts.on = on; return r; };
  for (let i = 0; i < warm * 60; i++) s.step();
  live = true; parts.on = timed; s.reset(); weigh.reset();
  for (let i = 0; i < seconds * 60; i++) s.step();
  s.close();
  return { whole, patch, parts, s, weigh };
}

const summed = (l) => { const h = hist(); for (const v of l) h.add(Math.max(0, v)); return h; };
/** Plays a scene several times and keeps each step's quickest time. */
function best(name, scene, timed, times) {
  const runs = Array.from({ length: times }, () => run(name, scene, timed)), first = runs[0], weight = (o) => [...o.s.bytes.values()].join();
  if (runs.some((o) => weight(o) !== weight(first))) console.log('  (these runs were not the same step for step, so the times are only a guide)');
  const least = (get) => get(first).map((_, i) => Math.min(...runs.map((o) => get(o)?.[i] ?? 0)));
  const single = Math.min(...runs.map((o) => summed(o.whole).at(0.99)));
  return { ...first, single, whole: summed(least((o) => o.whole)), patch: summed(least((o) => o.patch)), parts: new Map([...first.parts.all.keys()].map((k) => [k, summed(least((o) => o.parts.all.get(k)))])) };
}
for (const [name, scene] of Object.entries(SCENES)) {
  if (a.scene && !name.includes(a.scene)) continue;
  const plain = best(name, scene, false, a.bytes ? 1 : Number(a.again)), out = (all[name] = { load: loadavg()[0] });
  const down = [...plain.s.bytes.values()].map((b) => b / seconds / 1024), each = down.reduce((n, v) => n + v, 0) / down.length;
  Object.assign(out, { step: plain.whole.summary(3), one_run_p99: +f(plain.single), update: plain.patch.summary(3), KBps: { each: +f(each, 2), most: +f(Math.max(...down), 2) }, update_bytes: Math.round(each * 1024 * seconds / plain.s.patches), biggest: plain.s.most });
  console.log(`\n${name}   (load ${f(out.load, 1)})`);
  console.log(`  down ${f(each, 2)} KB/s a player, ${out.update_bytes} bytes an update, biggest ${out.biggest}`);
  if (a.bytes) { if (a.fields) plain.weigh.print(); continue; }
  console.log(`  step    p50 ${f(out.step.p50)}  p95 ${f(out.step.p95)}  p99 ${f(out.step.p99)}  max ${f(out.step.max)} ms   (one run: p99 ${f(plain.single)})\n  update  p50 ${f(out.update.p50)}  p95 ${f(out.update.p95)}  p99 ${f(out.update.p99)}  max ${f(out.update.max)} ms`);
  const { parts } = best(name, scene, true, Math.min(3, Number(a.again)));
  out.parts = Object.fromEntries([...parts].map(([k, h]) => [k, { mean: +(h.sum / (seconds * 60)).toFixed(4), p99: +h.at(0.99).toFixed(3), max: +h.max.toFixed(3) }]).sort((x, y) => y[1].mean - x[1].mean));
  for (const [k, v] of Object.entries(out.parts).slice(0, 14)) console.log(`    ${k.padEnd(22)} mean ${f(v.mean, 4)}  p99 ${f(v.p99)}  max ${f(v.max)}`);
  if (a.fields) plain.weigh.print();
}
if (a.json) writeFileSync(a.json, JSON.stringify(all, null, 1));
const worst = Math.max(...Object.values(all).map((o) => o.step.p99));
if (a.limit && worst > Number(a.limit)) { console.error(`Over the limit: ${worst} ms`); process.exit(1); }
process.exit(0);
