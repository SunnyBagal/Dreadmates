// How does the game hold up on a bad connection? Runs the game's own client networking (client/src/net.ts and timeline.ts) at 60 frames
// a second, without a picture, over lines we spoil, against a server of our own.
//   node tools/server/line.mjs [--seconds 12] [--only word] [--stand 400]       under a minute: every line is tried at the same time
// With --stand the server itself does nothing for that many milliseconds every five seconds.
// For each line: you walk and turn on the deck of a ship under way, and a mate on a good line does the same.
//   put right   how far the server ever moved you from where you had put yourself (cm). Under 5 cannot be seen.
//   mate jerks  the largest leap of your mate, as drawn, in one frame beyond what running explains (cm)
//   ship jerks  the same for the ship under you
//   stalled     share of frames with nothing new to draw toward, so the world waited or froze
//   behind      how far in the past the world is drawn (ms)
import { parseArgs } from 'node:util';
import { ownServer, wait } from './own.mjs';
import { badLine } from './badline.mjs';

// What the page has and Node has not. One seat for all: each one is only good for its own room.
const kept = new Map(); globalThis.sessionStorage = globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } };
globalThis.addEventListener ??= () => {};
globalThis.location = { protocol: 'http:', hostname: '127.0.0.1' };
const { Net } = await import('../../client/src/net.ts');
const { C, S } = await import('../../client/src/timeline.ts');
const { FRAME } = await import('../../shared/src/index.ts');
const { values: a } = parseArgs({ options: { seconds: { type: 'string', default: '12' }, only: { type: 'string', default: '' }, stand: { type: 'string' } } });
const server = await ownServer(0, a.stand ? { STAND: a.stand } : {}), long = Number(a.seconds) * 1000;

/** Plays a client: a frame every sixtieth, walking to and fro. */
function play(net, mateSlot) {
  const me = { net, on: true, frames: 0, starved: 0, right: 0, mate: 0, ship: 0, delay: 0, was: undefined, lost: 0, freeze: 0, still: 0, t: 0 };
  let last = performance.now();
  net.onLost = () => { me.lost = performance.now(); };
  me.reset = () => { me.frames = me.right = me.mate = me.ship = me.delay = me.freeze = me.still = 0; me.starved = net.timeline.starved; me.was = undefined; };
  const frame = () => {
    if (!me.on) return;
    const now = performance.now(), raw = now - last, dt = Math.min(raw / 1000, 0.1);
    if (raw < 14) return;
    last = now;
    net.update(now, dt, (i) => { me.t++; i.mz = Math.floor(me.t / 70) % 2 ? 1 : -1; i.mx = 0; i.yaw = Math.sin(me.t / 200) + 1.2; i.pitch = 0; i.buttons = 0; i.item = 0; });
    const T = net.timeline.now, o = S.crew + mateSlot * C.size, at = [T[o + C.x], T[o + C.z], T[S.x], T[S.z]];
    me.frames++; me.right = Math.max(me.right, net.correction); me.delay += net.timeline.delay;
    if (me.was && raw < 60) {
      const by = Math.hypot(at[0] - me.was[0], at[1] - me.was[1]) - 5 * dt * 1.08, sail = Math.hypot(at[2] - me.was[2], at[3] - me.was[3]);
      me.mate = Math.max(me.mate, by); me.ship = Math.max(me.ship, sail - 12 * dt * 1.08);
      me.still = sail < 0.002 ? me.still + raw : 0; me.freeze = Math.max(me.freeze, me.still);
    }
    me.was = at;
  };
  me.timer = setInterval(frame, 4);
  me.away = () => { me.on = false; }; me.back = () => { me.on = true; };
  me.stop = async () => { clearInterval(me.timer); await net.leave().catch(() => {}); };
  return me;
}
const row = (name, x, more = '') => console.log(`${name.padEnd(34)} put right ${(x.right * 100).toFixed(1).padStart(6)} cm   mate jerks ${(Math.max(0, x.mate) * 100).toFixed(1).padStart(6)} cm   ship jerks ${(Math.max(0, x.ship) * 100).toFixed(1).padStart(6)} cm   stalled ${((x.net.timeline.starved - x.starved) / Math.max(1, x.frames) * 100).toFixed(1).padStart(5)}%   frozen ${x.freeze.toFixed(0).padStart(5)} ms   behind ${(x.delay / Math.max(1, x.frames) * 1000).toFixed(0).padStart(4)} ms   ${more}`);

/** You on the spoiled line and a mate on a good one, on a ship that sails herself. */
async function pair(how) {
  const good = await badLine(server.port), bad = await badLine(server.port, how);
  const mateNet = await Net.join({ roomId: null, port: good.port, seed: 5, foe: 0, hour: 12 }), room = mateNet.room.roomId;
  kept.clear(); // Two tabs, not one that comes back.
  const net = await Net.join({ roomId: room, port: bad.port });
  net.room.send('test', { at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, pace: 1 });
  const you = play(net, mateNet.slot), mate = play(mateNet, net.slot);
  await wait(3500); you.reset(); mate.reset();
  return { you, mate, bad, good, room, end: async () => { await you.stop(); await mate.stop(); bad.close(); good.close(); } };
}
const LINES = {
  'a good line': {}, '150 ms': { rtt: 150 }, '250 ms': { rtt: 250 }, '150 ms, up to 60 ms uneven': { rtt: 150, uneven: 60 }, '100 ms, 3 in 100 lost': { rtt: 100, loss: 0.03 }, '250 ms, uneven and lossy': { rtt: 250, uneven: 80, loss: 0.03 },
};
const jobs = Object.entries(LINES).map(([name, how]) => [name, async () => { const p = await pair(how); await wait(long); row(name, p.you, `(as your mate sees you: jerks ${(Math.max(0, p.mate.mate) * 100).toFixed(1)} cm)`); await p.end(); }]);
jobs.push(['two seconds of nothing', async () => {
  const p = await pair({ rtt: 100 }), slot = p.you.net.slot;
  p.bad.hold(); await wait(2000); const seen = [...p.mate.net.room.state.players.keys()].length - 1; p.bad.release();
  const t = performance.now(); await wait(1500); const lost = p.you.lost; p.you.reset(); p.mate.reset();
  await wait(4000); row('two seconds of nothing, after', p.you, `still aboard: ${!lost && seen === 2 && p.you.net.slot === slot}, back within ${((performance.now() - t) / 1000 - 4).toFixed(1)} s`); await p.end();
}]);
jobs.push(['twelve seconds in the background', async () => {
  const p = await pair({ rtt: 60 });
  p.you.away(); await wait(12000); p.you.back(); await wait(50); p.you.was = undefined; const right = p.you.net.correction; await wait(700); p.you.reset(); await wait(3000);
  row('12 s in the background, after', p.you, `still aboard: ${!p.you.lost}, put right on return ${(right * 100).toFixed(0)} cm`); await p.end();
}]);
jobs.push(['cut off without a goodbye', async () => {
  const p = await pair({ rtt: 60 }), t = performance.now();
  const slot = p.you.net.slot, body = () => p.mate.net.room.state.players.get(p.you.net.room.sessionId), at = () => performance.now() - t, s1 = (v) => (v / 1000).toFixed(1);
  let hushed = 0, gone = 0, dropped = 0, both = 0; p.bad.hold(); p.you.net.onHold = (w) => { if (w) dropped ||= at(); };
  while ((!gone || !dropped) && at() < 16000) { await wait(50); if (p.you.net.hushed) { hushed ||= at(); if (dropped) both++; } if (body()?.bot) gone ||= at(); }
  // And the line comes back.
  if (both) throw new Error('two notices at once about the one line');
  p.bad.cut(); p.bad.release(); const u = performance.now(); while (body()?.bot && performance.now() - u < 12000) await wait(50);
  console.log(`${'a dead line'.padEnd(34)} you are told after ${s1(hushed)} s, the page starts coming back after ${s1(dropped)}, a mate minds your body after ${s1(gone)}; line mended: ${body() && !body().bot && !p.you.lost && p.you.net.slot === slot ? `in your own body again after ${s1(performance.now() - u)} s` : 'DID NOT COME BACK'}`);
  await p.mate.stop(); clearInterval(p.you.timer); p.bad.close(); p.good.close();
}]);
for (const loss of [0, 0.02]) jobs.push([`swimming ${loss ? 'on a lossy line' : ''}`, async () => {
  const p = await pair({ rtt: 448, uneven: 120, loss }), slot = p.you.net.slot, top = { own: 0, seen: 0, told: 0 }, was = {};
  p.you.net.room.send('test', { at: [0, 0, 0], sail: 1, anchor: 0, speed: 8 }); await wait(500); p.you.net.room.send('test', { swim: true, over: 6 }); await wait(2500);
  // Speed over a quarter of a second, in the water: as you see yourself, as your mate sees you, and as the server says.
  const speed = (k, x, z) => { const now = performance.now(), l = (was[k] ??= []); l.push([now, x, z]); while (now - l[0][0] > 250) l.shift(); if (now - l[0][0] > 200) top[k] = Math.max(top[k], Math.hypot(x - l[0][1], z - l[0][2]) / ((now - l[0][0]) / 1000)); };
  for (const end = performance.now() + long; performance.now() < end; await wait(16)) {
    if (p.you.net.self.frame !== FRAME.WATER) { was.own = was.seen = undefined; continue; }
    speed('own', p.you.net.value('x'), p.you.net.value('z'));
    const T = p.mate.net.timeline.now, o = S.crew + slot * C.size; if (T[o + C.frame] === FRAME.WATER) speed('seen', T[o + C.x], T[o + C.z]);
    const q = p.mate.net.room.state.players.get(p.you.net.room.sessionId); top.told = Math.max(top.told, Math.hypot(q.vx, q.vz));
  }
  console.log(`${`swimming, 448 ms, uneven${loss ? ', lossy' : ''}`.padEnd(34)} fastest: as you see yourself ${top.own.toFixed(1)} m/s, as your mate sees you ${top.seen.toFixed(1)}, as the server says ${top.told.toFixed(1)}`); await p.end();
}]);
jobs.push(['reload in the middle of a fight', async () => {
  const p = await pair({ rtt: 100 });
  p.mate.net.room.send('test', { foe: { far: 45, bearing: 1.5, heading: 0 }, flood: 0.4, breach: 2 }); await wait(1500);
  // The page goes, and the same address opens again.
  const me = p.you.net.room; me.reconnection.enabled = false; p.bad.cut(); const t = performance.now(); await wait(50);
  sessionStorage.setItem('dm-seat', JSON.stringify({ room: p.room, token: me.reconnectionToken }));
  const again = await Net.join({ roomId: p.room, port: p.bad.port }).catch((e) => e);
  if (!(again instanceof Net)) console.log(`reload in a fight                  could not get back: ${again.message}`);
  else { const v = again.voyage; await wait(300); console.log(`${'reload in a fight'.padEnd(34)} back aboard after ${((performance.now() - t) / 1000 - 0.3).toFixed(2)} s, ${again.returned ? 'in your old body' : 'AS A STRANGER'}, crew of ${[...v.players.keys()].filter((k) => k !== 'bo').length}, raider ${v.foes?.[0]?.ship?.x !== undefined ? 'seen' : 'MISSING'}, ${[...v.holes].filter((h) => h.open).length} holes, flood ${v.ship.flood.toFixed(2)}`); await again.leave(); }
  clearInterval(p.you.timer); await p.mate.stop(); p.bad.close(); p.good.close();
}]);
jobs.push(['cut in the first moments', async () => {
  const good = await badLine(server.port), bad = await badLine(server.port, { rtt: 60 }), mateNet = await Net.join({ roomId: null, port: good.port, seed: 5, foe: 0 }), mate = play(mateNet, 1); kept.clear();
  const net = await Net.join({ roomId: mateNet.room.roomId, port: bad.port }), slot = net.slot, you = play(net, 0); let back = 0;
  net.room.onReconnect(() => { back = performance.now(); }); await wait(200); bad.cut(); const t = performance.now(); while (!back && performance.now() - t < 10000) await wait(20);
  console.log(`${'cut 0.2 s after coming aboard'.padEnd(34)} ${back && !you.lost && net.slot === slot ? `back in your own body after ${((back - t) / 1000).toFixed(2)} s` : 'NEVER CAME BACK'}, crew of ${[...mateNet.voyage.players.keys()].filter((k) => k !== 'bo').length}`);
  await you.stop(); await mate.stop(); bad.close(); good.close();
}]);
const done = await Promise.allSettled(jobs.filter(([n]) => n.includes(a.only)).map(([, f]) => f()));
const wrong = done.filter((d) => d.status === 'rejected'); for (const w of wrong) console.log('FAILED', w.reason);
const s = await server.ask(); if (s.faults || s.bad.length) { console.log('Trouble in the room:', s.faults, s.bad); wrong.push(1); }
server.stop(); process.exit(wrong.length ? 1 : 0);
