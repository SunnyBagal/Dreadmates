// Rough hands: nonsense, floods and impossible asks, against a server of our own that this starts and stops.
//   node tools/server/rough.mjs [--seconds 3] [--only names]       about half a minute: the tricks are shared among three servers
// Two honest crews play throughout, one sharing a room with whoever misbehaves. After each trick: is the server up, is everyone else still
// aboard, is every number in the room still a number, and what was the longest anyone else waited for an update?
import { fork } from 'node:child_process';
import { parseArgs } from 'node:util';
import { randomBytes } from 'node:crypto';
import { honest, ownServer, wait } from './own.mjs';

const { values: a } = parseArgs({ options: { part: { type: 'string' }, seconds: { type: 'string', default: '3' }, only: { type: 'string', default: '' } } });
const PARTS = 3;
if (a.part === undefined && !a.only) {
  const codes = await Promise.all(Array.from({ length: PARTS }, (_, i) => new Promise((ok) => fork(new URL(import.meta.url), ['--part', String(i), '--seconds', a.seconds]).on('exit', ok))));
  console.log(codes.some(Boolean) ? 'Something went wrong' : 'All held'); process.exit(codes.some(Boolean) ? 1 : 0);
}
const server = await ownServer(0, { HOLD: '0.3' }), long = Number(a.seconds) * 1000;
const url = `http://127.0.0.1:${server.port}/matchmake`;
const post = (path, body, type = 'application/json') => fetch(`${url}/${path}`, { method: 'POST', headers: { 'content-type': type }, body }).then((r) => r.status, () => 0);
/** People, and the bodies of those cut off, but not Bo. */
const crewOf = (r) => [...r.state.players.keys()].filter((k) => k !== 'bo').length;
const quiet = async (p) => { try { return await p; } catch { return undefined; } };

const home = await server.client().create('voyage', { seed: 3 }), mate = honest(home), other = honest(await server.client().create('voyage', { seed: 4 }));
/** Another way into the honest crew's room. */
const inside = new Set();
async function sneak() {
  // Those cut off before us may still have their places kept.
  let r; for (let n = 0; !r; n++) { try { r = await server.client().joinById(home.roomId); } catch (e) { if (n > 60) throw e; await wait(50); } }
  r.reconnection.enabled = false; r.onMessage('*', () => {}); r.onError(() => {}); r.gone = 0; inside.add(r); r.onLeave((c) => { r.gone = c || 1; inside.delete(r); }); r.raw = (b) => { try { r.connection.transport.send(b); } catch { /* it has been put off the ship */ } }; return r; }
const HUGE = 'x'.repeat(3500), deep = (n) => { let o = 1; for (let i = 0; i < n; i++) o = [o]; return o; };
const ODD = [undefined, null, NaN, Infinity, -Infinity, -1, 1e308, 2 ** 53, '', HUGE, 'stop', [], [NaN, NaN, NaN], {}, { __proto__: null, constructor: 1, toString: 1 }, { a: { b: deep(200) } }, true, new Uint8Array(100), new Date(NaN)];

const TRICKS = {
  'random bytes, every first byte': async () => { for (let n = 0; n < 256; n++) { const r = await sneak(); for (let k = 0; k < 4; k++) r.raw(Uint8Array.of(n, ...randomBytes(k * 9))); await wait(4); await quiet(r.leave()); } },
  'inputs cut short, too long and full of noise': async () => {
    const r = await sneak(), input = r.input({ mode: 'reliable' }), send = r.connection.transport.send.bind(r.connection.transport); let sample;
    r.connection.transport.send = (d) => { sample = Uint8Array.from(d); send(d); }; input.data.mz = 1; input.data.yaw = 1; input.send(); r.connection.transport.send = send;
    for (let n = 0; n < 600; n++) { if (r.gone) break; const b = Uint8Array.from(sample); if (n % 3 === 0) r.raw(b.slice(0, 1 + n % b.length)); else if (n % 3 === 1) { b.set(randomBytes(b.length - 1), 1); r.raw(b); } else r.raw(Uint8Array.of(...b, ...randomBytes(n))); if (n % 20 === 0) await wait(5); }
    await wait(200); await quiet(r.leave());
  },
  'impossible inputs': async () => {
    const r = await sneak(), i = r.input({ mode: 'reliable' });
    for (let n = 0; n < 200; n++) { for (const k of ['mx', 'mz', 'yaw', 'pitch', 'buttons', 'item', 'aimYaw', 'aimPitch', 'seen']) { try { i.data[k] = [NaN, Infinity, -1e9, 1e9, 255, -128, 127][(n + k.length) % 7]; } catch { /* our own end will not write it */ } } try { i.send(); } catch { /* nor send it */ } if (n % 10 === 0) await wait(10); }
    await wait(200); await quiet(r.leave());
  },
  'every message with every odd value': async () => { for (const k of ['order', 'weather', 'test', 'hero', 'name', 'flag', 'say', 'ask', 'buy', 'team', 'captain', 'ship', 'crew', 'mark']) { const r = await sneak(); for (const v of ODD) { if (r.gone) break; if (k === 'test' && (typeof v === 'object' && v)) continue; try { r.send(k, v); } catch { /* ours will not write it */ } } await wait(30); await quiet(r.leave()); } },
  'messages of kinds nobody has heard of': async () => { for (const k of ['nope', '', '__proto__', 'constructor', '*', 0, 99999, HUGE]) { const r = await sneak(); try { r.send(k, { a: 1 }); } catch { /* too long for our end to write */ } await wait(15); await quiet(r.leave()); } },
  'one message larger than allowed': async () => { const r = await sneak(); r.send('order', 'x'.repeat(2e6)); await wait(300); await quiet(r.leave()); },
  'odd options when joining': async () => {
    for (const v of ODD) for (const k of ['t', 'storm', 'seed', 'level', 'foe', 'hour', 'name', 'hero', 'flag', 'ship', 'team']) { const r = await quiet(server.client().create('voyage', { [k]: v })); if (r) { r.onMessage('*', () => {}); r.onError(() => {}); if (r.state.players?.size !== 1) await wait(20); await quiet(r.leave()); } }
  },
  'very long and very strange names and flags': async () => {
    for (const v of [HUGE, '<img src=x onerror=alert(1)>', '\u0000\u202e\ud800', '💀'.repeat(900), ' '.repeat(3000)]) for (const o of [{ name: v }, { flag: v }, { name: v, flag: v, hero: v }]) { const r = await quiet(server.client().joinById(home.roomId, o)); if (!r) continue; r.onMessage('*', () => {}); r.onError(() => {}); await wait(30); for (const k of ['name', 'flag']) quiet(r.send(k, v)); await wait(30); for (const p of home.state.players.values()) if ((p.name ?? '').length > 40) throw new Error(`a name of ${p.name.length} reached the crew`); if ((home.state.flag ?? '').length > 400) throw new Error('a huge flag reached the crew'); await quiet(r.leave()); }
  },
  'inputs at a hundred times the pace': async () => { const r = await sneak(), i = r.input({ mode: 'reliable' }); i.data.mz = 1; for (const end = Date.now() + long; Date.now() < end && !r.gone;) { for (let n = 0; n < 100; n++) i.send(); await wait(16); } if (!r.gone) throw new Error('nobody put them off the ship'); },
  'four times the pace, to run faster': async () => { const r = await sneak(), i = r.input({ mode: 'reliable' }); i.data.mz = 1; i.data.yaw = 1.57; for (const end = Date.now() + long; Date.now() < end && !r.gone;) { for (let n = 0; n < 4; n++) i.send(); await wait(16); } await quiet(r.leave()); },
  'a flood of orders and of big messages': async () => { const r = await sneak(); for (const end = Date.now() + long; Date.now() < end && !r.gone;) { for (let n = 0; n < 300; n++) { try { r.send('order', n % 2 ? n : [HUGE]); } catch { /* closed */ } } await wait(10); } if (!r.gone) throw new Error('nobody put them off the ship'); },
  'a captain who changes everything all the time': async () => {
    const r = await server.client().create('voyage', { seed: 9, brig: true }); r.reconnection.enabled = false; r.onMessage('*', () => {}); r.onError(() => {}); r.gone = 0; r.onLeave((c) => { r.gone = c || 1; });
    // Just under the pace that gets one put off the ship.
    let n = 0; for (const end = Date.now() + long; Date.now() < end && !r.gone;) { for (let k = 0; k < 8; k++, n++) r.send(...[['team', n % 2 ? [0, 1, 2, 3] : []], ['ship', 1 + (n >> 3) % 2], ['hero', n % 4], ['name', `N${n}`], ['captain', n % 5]][n % 5]); await wait(16); }
    if (r.gone) throw new Error('put off the ship'); await quiet(r.leave());
  },
  'join and leave, over and over': async () => { for (const end = Date.now() + long; Date.now() < end;) { const r = await sneak(); r.connection.close(); await wait(20); } },
  'somebody who never reads what we send': async () => { const r = await sneak(); const s = r.connection.transport.ws?._socket; s?.pause?.(); await wait(long); s?.resume?.(); await quiet(r.leave()); },
  // Last: these leave seats taken for a quarter of a minute.
  'nonsense to the front door': async () => { for (const p of ['joinById/nope', 'create/nope', 'create/voyage', `joinById/${home.roomId}`, 'join/__proto__', 'x/y/z', '%00/%ff', 'reconnect/x']) for (const b of ['', '{', 'null', '[]', '1', JSON.stringify({ reconnectionToken: {} }), '{"__proto__":{"x":1}}', '['.repeat(20000)]) await post(p, b); },
  'seats asked for and never taken': async () => { await Promise.all(Array.from({ length: 40 }, () => post('create/voyage', '{}'))); await Promise.all(Array.from({ length: 6 }, () => post(`joinById/${home.roomId}`, '{}'))); },
};

let bad = 0;
await wait(800);
for (const [n, [name, trick]] of Object.entries(TRICKS).entries()) {
  if (a.only ? !name.includes(a.only) : n % PARTS !== Number(a.part)) continue;
  await server.reset(); mate.reset(); other.reset();
  let wrong = '';
  try { await Promise.race([trick(), wait(25000).then(() => { throw new Error('took too long'); })]); } catch (e) { wrong = e.message.split('\n')[0]; }
  for (const r of inside) quiet(r.leave());
  await wait(250);
  if (server.dead) { console.log(`FAIL  ${name}: the server died\n${server.said.slice(-2500)}`); process.exit(1); }
  // The crew's room has room for four. Give the one who left time to be gone.
  const at = Date.now(); while (crewOf(home) > 1 && Date.now() - at < 3000) await wait(50);
  const s = await server.ask(), faults = [wrong, mate.gone && `the crew mate was dropped (${mate.gone})`, other.gone && `another crew was dropped (${other.gone})`, s.bad.length && `not numbers: ${s.bad}`, s.faults && `${s.faults} errors inside the room`, crewOf(home) !== 1 && `${crewOf(home)} players left behind`].filter(Boolean);
  if (faults.length) bad++;
  console.log(`${faults.length ? 'FAIL' : 'ok  '}  ${name.padEnd(48)} longest wait: same room ${mate.worst.toFixed(0)} ms, another room ${other.worst.toFixed(0)} ms${faults.length ? `\n      ${faults.join('; ')}` : ''}`);
}
await quiet(mate.stop()); await quiet(other.stop());
const errors = server.said.split('\n').filter((l) => /TypeError|RangeError|ReferenceError/.test(l));
if (errors.length) console.log(`The server wrote ${errors.length} errors, such as:\n  ${[...new Set(errors)].slice(0, 6).join('\n  ')}`);
server.stop();
process.exit(bad ? 1 : 0);
