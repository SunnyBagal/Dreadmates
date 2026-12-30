// Starts a server of our own on this machine and nothing else. Every tool that tests rough treatment goes through here, so none can be pointed elsewhere.
import { fork } from 'node:child_process';
import { Client } from '@colyseus/sdk';

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Port 0 takes any free one. */
export async function ownServer(port = 0, env = {}) {
  const kid = fork(new URL('./host.mjs', import.meta.url), [String(port)], { env: { ...process.env, DM_TEST: '1', NODE_ENV: 'production', ...env }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let said = '', dead = false;
  kid.stdout.on('data', (d) => { said += d; }); kid.stderr.on('data', (d) => { said += d; });
  kid.on('exit', () => { dead = true; });
  const hear = () => new Promise((ok, no) => { kid.once('message', ok); kid.once('exit', (c) => no(new Error(`The server stopped (${c}).\n${said.slice(-3000)}`))); });
  kid.setMaxListeners(0);
  port = (await hear()).port;
  const ask = (m) => { if (dead) throw new Error(`The server is gone.\n${said.slice(-3000)}`); const p = hear(); kid.send(m); return p; };
  return { port, client: () => new Client(`http://127.0.0.1:${port}`), ask: () => ask('ask'), reset: () => ask('reset'), stop: () => { if (!dead) kid.send('quit'); }, get said() { return said; }, get dead() { return dead; } };
}
/** Someone who plays by the rules, and keeps a note of how the line feels to them. */
export function honest(room) {
  const me = { room, gone: 0, worst: 0, updates: 0, last: performance.now(), said: [] };
  const input = room.input({ mode: 'reliable' });
  for (const k of ['fire', 'hit', 'news', 'sold', 'bail', 'blast', 'shot', 'cut']) room.onMessage(k, (m) => me.said.push([k, m]));
  room.onStateChange(() => { const t = performance.now(); me.worst = Math.max(me.worst, t - me.last); me.last = t; me.updates++; });
  room.reconnection.enabled = false;
  room.onLeave((c) => { me.gone = c || 1; }); room.onError(() => {});
  let t = 0, due = performance.now();
  me.timer = setInterval(() => { const now = performance.now(); if (now - due > 300) due = now; for (; due <= now; due += 1000 / 60) { if (me.gone) return; const i = input.data; i.mz = 1; i.mx = 0; i.yaw = (t += 0.01) % 6.28; i.pitch = 0; i.buttons = 0; input.send(); } }, 8);
  me.reset = () => { me.worst = 0; me.updates = 0; me.last = performance.now(); };
  me.stop = () => { clearInterval(me.timer); return room.leave(); };
  return me;
}
