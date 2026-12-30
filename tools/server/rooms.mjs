// Do rooms close cleanly? Opens and closes many, on a server of our own, and looks for anything left behind.
//   node tools/server/rooms.mjs [--rooms 100] [--at 10] [--hold 1]        about a minute
// A lost player's place is kept for --hold seconds: 120 in the real game, and `--rooms 20 --hold 120` tries that, in about six minutes.
// Each room gets two players who play for a moment. Half leave politely, half have their line cut. The first batch warms the server up,
// and is not counted: what matters is whether memory still grows between the second batch and the last.
import { parseArgs } from 'node:util';
import { honest, ownServer, wait } from './own.mjs';

const { values: a } = parseArgs({ options: { rooms: { type: 'string', default: '100' }, at: { type: 'string', default: '10' }, hold: { type: 'string', default: '1' } } });
const server = await ownServer(0, { HOLD: a.hold }), at = Number(a.at), batches = Math.ceil(Number(a.rooms) / at) + 1, heaps = [];
let most = 0;
for (let b = 0; b < batches; b++) {
  const crews = await Promise.all(Array.from({ length: at }, async (_, i) => {
    const first = await server.client().create('voyage', { seed: b * at + i, storm: i % 2, foe: i % 3 }), second = await server.client().joinById(first.roomId);
    const pair = [honest(first), honest(second)];
    // Busy rooms, with everything about: a raider, loot, guardians awake, and a timer that is still to go off.
    first.send('test', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 8, foe: { far: 60 }, afloat: [4, 20, 20], spark: 15 }); second.send('test', { guards: 'wake', breach: 3 });
    return pair;
  }));
  await wait(900);
  most = Math.max(most, (await server.ask()).rooms);
  await Promise.all(crews.flat().map((m, i) => (i % 4 < 2 ? m.stop().catch(() => {}) : (clearInterval(m.timer), m.room.connection.close()))));
  // Where someone was cut off, the room must outlive them for a while, and then go.
  await wait(400); const kept = (await server.ask()).rooms; if (!kept) { console.log('No place was kept for anyone who was cut off'); process.exit(1); }
  await wait(Number(a.hold) * 1000 + 300);
  const s = await server.ask();
  heaps.push(s.heapMB);
  if (b === batches - 1 || s.rooms || s.alive > 1) console.log(`after ${(b + 1) * at} rooms: ${s.rooms} open, ${s.listed} listed, ${s.alive} still in memory, heap ${s.heapMB.toFixed(1)} MB, timers and sockets ${JSON.stringify(s.handles)}`);
  if (b === batches - 1) {
    const half = Math.ceil(heaps.length / 2), rise = (heaps[heaps.length - 1] - heaps[1]) / ((heaps.length - 2) * at) * 1024;
    console.log(`most at once ${most}; heap after each batch: ${heaps.map((h) => h.toFixed(1)).join(' ')} MB; ${rise.toFixed(1)} KB a room since the second batch (last half ${((heaps.at(-1) - heaps[half]) / ((heaps.length - 1 - half) * at) * 1024).toFixed(1)})`);
    const bad = s.rooms || s.listed || s.alive > 1 || rise > 40 || s.faults || s.bad.length;
    server.stop(); console.log(bad ? 'Something was left behind' : 'Nothing left behind'); process.exit(bad ? 1 : 0);
  }
}
