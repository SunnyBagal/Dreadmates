// How long each step of the server took, while a real game is played on it. Loaded before the server itself, it changes nothing but writes what was slow:
//   DM_STEPS=<file> NODE_OPTIONS=--import=$PWD/tools/server/steps.mjs PORT=... CLIENT=... tools/turn.sh share tools/with.sh node tools/together.mjs
// One line for every tenth of a second: when, the longest step and the longest gap between two steps in it, and the longest wait for the loop, in ms.
import { appendFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
const to = process.env.DM_STEPS;
if (to && process.argv[1]?.endsWith('server/src/main.ts')) {
  const { VoyageRoom } = await import('../../server/src/VoyageRoom.ts'), P = VoyageRoom.prototype, step = P.step, patch = P.broadcastPatch;
  let long = 0, gap = 0, sent = 0, n = 0, last = 0, lines = [];
  P.step = function (...a) { const t = performance.now(); try { return step.apply(this, a); } finally { const e = performance.now(); long = Math.max(long, e - t); if (last) gap = Math.max(gap, t - last); last = t; n++; } };
  if (patch) P.broadcastPatch = function (...a) { const t = performance.now(); try { return patch.apply(this, a); } finally { sent = Math.max(sent, performance.now() - t); } };
  setInterval(() => { if (n) lines.push(JSON.stringify({ at: Date.now(), step: +long.toFixed(2), gap: +gap.toFixed(1), patch: +sent.toFixed(2), n })); long = gap = sent = n = 0; if (lines.length > 9) { appendFileSync(to, `${lines.join('\n')}\n`); lines = []; } }, 100).unref();
}
