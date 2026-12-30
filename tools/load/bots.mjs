// A handful of players with real connections, in a process of their own. Started by tools/load.mjs, never by hand.
// Each sends one input every sixtieth of a second, as the game does, and decodes every update it is sent.
import { performance } from 'node:perf_hooks';
import { Client } from '@colyseus/sdk';
import { BTN, CUTTER, FRAME, STATION, digSite, flightTime, siteCount, pitchFor, wrapAngle } from '@dreadmates/shared';
import { Hist } from './hist.mjs';

const o = JSON.parse(process.argv[2]), TICK = 1000 / 60;
/** Protocol codes: the low bits say what a frame is, the high ones that a clock reading comes first. */
const PATCH = 15, CODE = 0x1f;
const gap = new Hist(0.05), rtt = new Hist(0.05), size = new Hist(1), bots = [];
let live = false, skipped = 0;

class Bot {
  down = 0; up = 0; last = 0; inputs = 0; seen = {}; far = 0; px = 0; pz = 0; sites = 0;
  constructor(room, slot, phase) {
    this.room = room; this.slot = slot; this.phase = phase; this.due = performance.now() + phase * TICK;
    this.input = room.input({ mode: 'reliable' });
    const c = room.connection, get = c.events.onmessage, send = c.transport.send.bind(c.transport);
    c.events.onmessage = (e) => { this.receive(e.data); get(e); };
    c.transport.send = (d) => { if (live) this.up += d.byteLength ?? d.length; send(d); };
    for (const k of ['fire', 'hit', 'news', 'sold']) room.onMessage(k, (m) => { if (live) { const n = k === 'news' ? m.id : k; this.seen[n] = (this.seen[n] ?? 0) + 1; } });
    room.onMessage('horizon', () => {});
    room.onLeave(() => { this.gone = true; });
  }
  receive(data) {
    const now = performance.now(), code = new Uint8Array(data)[0] & CODE;
    if (live) this.down += data.byteLength;
    if (code !== PATCH) return;
    if (live) size.add(data.byteLength);
    if (live && this.last) gap.add(now - this.last);
    this.last = now;
  }
  get me() { return this.room.state.players?.get(this.room.sessionId); }

  /** What this one holds down and where it looks. One steers, one fires, one walks and jumps, one digs. */
  fill(i, t) {
    const p = this.me, st = this.room.state;
    i.mx = i.mz = i.buttons = 0; i.pitch = 0; i.yaw = 0;
    if (!p) return;
    const own = st.ship ?? st.ships.get(String(p.crew))?.ship, s = t + this.phase * 7;
    if (live) { const d = Math.hypot(p.x - this.px, p.z - this.pz); if (d < 1) this.far += d; }
    this.px = p.x; this.pz = p.z;
    if (p.frame === FRAME.WATER) { i.mz = 1; i.yaw = Math.abs(s % 6.28); i.buttons = s % 2 < 0.1 ? BTN.USE : 0; return; }
    if (p.station === STATION.HELM) { i.mz = 1; i.mx = Math.floor(s / 19) % 2 ? 1 : -1; i.yaw = Math.abs(Math.sin(s * 0.7)); return; }
    if (p.station >= STATION.CANNON && p.station < STATION.DOWN && own) {
      const gun = CUTTER.cannons[p.station - STATION.CANNON], foe = this.target(st, own, p.crew, gun);
      i.yaw = gun.side * Math.PI / 2 + Math.sin(s) * 0.5; i.pitch = pitchFor(90 + Math.sin(s * 0.6) * 40);
      if (foe) {
        // Aim where she will be when the ball comes down.
        const time = flightTime(Math.hypot(foe.x - own.x, foe.z - own.z)), x = foe.x + Math.sin(foe.heading) * foe.speed * time - own.x, z = foe.z + Math.cos(foe.heading) * foe.speed * time - own.z;
        i.yaw = wrapAngle(Math.atan2(x, z) - own.heading); i.pitch = pitchFor(Math.hypot(x, z));
      }
      i.yaw = (i.yaw + Math.PI * 2) % (Math.PI * 2);
      i.buttons = BTN.FIRE;
      return;
    }
    // Ashore: dig for six seconds, stroll for two.
    if (p.frame === FRAME.LAND) { const c = t % 8; i.yaw = Math.abs(s * 0.8 % 6.28); if (c < 6) i.buttons = BTN.USE; else i.mz = 1; return; }
    i.mz = 1; i.mx = Math.sin(s * 0.9) > 0.6 ? 1 : 0; i.yaw = (s * 0.7) % 6.28; i.pitch = Math.sin(s) * 0.4;
    i.buttons = (s % 3 < 0.1 ? BTN.JUMP : 0) | (this.slot === 3 ? BTN.MEND : 0);
  }
  /** The nearest ship this gun can swing to. */
  target(st, own, crew, gun) {
    if (!st.ships) return st.foes[0].is === 1 ? st.foes[0].ship : undefined;
    let best, near = 170;
    st.ships.forEach((s) => { if (s.id === crew) return; const d = Math.hypot(s.ship.x - own.x, s.ship.z - own.z); if (d < near && Math.abs(wrapAngle(Math.atan2(s.ship.x - own.x, s.ship.z - own.z) - own.heading - gun.side * Math.PI / 2)) < 0.9) { near = d; best = s.ship; } });
    return best;
  }
  /** Today's game only: the server's own test commands put each player to work, and keep the fight going. */
  direct(first) {
    if (o.room !== 'voyage' || this.gone) return;
    const say = (m) => this.room.send('test', m), foe = { far: 38, bearing: 1.5, heading: 0 };
    if (this.slot === 0) {
      if (first) say({ at: [0, 0, 0], sail: 1, anchor: 0, speed: 9, foe, station: STATION.HELM });
      else say({ flood: 0.3, station: STATION.HELM, ...(this.room.state.foes[0].is === 1 ? {} : { foe }) });
    }
    if (this.slot === 1) say({ station: STATION.CANNON });
    if (this.slot === 3) { const n = this.sites++ % siteCount, at = digSite(n); say({ site: n, land: [at.x + 0.8, at.z] }); }
  }
}

const client = new Client(`http://localhost:${o.port}`);
for (const crew of o.crews) {
  let id;
  for (let slot = 0; slot < 4; slot++) {
    const room = o.room === 'world' ? await client.join('world', { crew, slot }) : id ? await client.joinById(id) : await client.create('voyage', { seed: crew + 1, storm: 1, level: 1 });
    id = room.roomId;
    bots.push(new Bot(room, slot, ((crew * 4 + slot) * 0.618) % 1));
  }
}
const begun = performance.now();
for (const b of bots) b.direct(true);
setInterval(() => { for (const b of bots) if (b.slot < 2) b.direct(false); }, 3000);
setInterval(() => { for (const b of bots) if (b.slot === 3) b.direct(false); }, 8000);
setInterval(() => {
  const now = performance.now();
  for (const b of bots) {
    if (b.gone) continue;
    if (now - b.due > 250) { skipped++; b.due = now; }
    for (; b.due <= now; b.due += TICK) { b.fill(b.input.data, (b.due - begun) / 1000); b.input.send(); if (live) b.inputs++; }
  }
}, 4);
setInterval(() => { if (live) for (const b of bots) rtt.add(b.room.clock.smoothedRtt()); }, 500);

let t0 = 0, elu0, cpu0;
process.on('message', (m) => {
  if (m === 'start') { live = true; skipped = 0; gap.reset(); rtt.reset(); size.reset(); for (const b of bots) { b.down = b.up = b.inputs = b.far = 0; b.seen = {}; } t0 = performance.now(); cpu0 = process.cpuUsage(); elu0 = performance.eventLoopUtilization(); }
  if (m === 'stop') {
    live = false;
    const s = (performance.now() - t0) / 1000, seen = {}, cpu = process.cpuUsage(cpu0);
    for (const b of bots) for (const [k, n] of Object.entries(b.seen)) seen[k] = (seen[k] ?? 0) + n;
    process.send({ stats: {
      gap: gap.pack(), rtt: rtt.pack(), size: size.pack(), skipped, gone: bots.filter((b) => b.gone).length, seen,
      busy: performance.eventLoopUtilization(elu0).utilization, cpu: (cpu.user + cpu.system) / 1e6 / s,
      bots: bots.map((b) => ({ slot: b.slot, down: b.down / s, up: b.up / s, inputs: b.inputs / s, metres: b.far })),
    } });
  }
  if (m === 'quit') process.exit(0);
});
process.on('disconnect', () => process.exit(0));
process.send('ready');
