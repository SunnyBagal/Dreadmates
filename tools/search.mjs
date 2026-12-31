// How long does it take to pick an island clean of what W3 hides there, from anchor down to anchor up? One player in the game's own room, walking, lifting and climbing by the game's own rules.
//   node tools/search.mjs [voyages: 20]        SEES=20 is how far off, in metres, they notice something lying about. MATES=1 lets three mates help, told to loot.
// They go round the island in a ring, take whatever they notice to the ship, and stop when the game says nothing is left: it tells how many there are as they land. Nobody dives here, so islands with pearls are left out.
import { BTN, FRAME, HOME, ISLANDS, ORDER, RICHES, SLOOP, TRADER, TREASURE, berthOf, worldToShip, worth } from '../shared/src/index.ts';
import { Field, shoreOf } from '../server/src/brain/way.ts';
import { TestRoom, idle } from '../tests/unit/room.ts';
import { pathToFileURL } from 'node:url';
const SEES = Number(process.env.SEES ?? 20), MATES = process.env.MATES === '1', LIMIT = 480;
/** One search. Seconds, and what it brought, or why it failed. */
export function search(seed, isle) {
  const r = new TestRoom({ seed, drawn: 1, mates: MATES ? 1 : 0, level: 4 }), { room } = r, me = r.join('a', { hero: 5, ...(MATES ? { team: [1, 2, 4] } : {}) }), b = { ...berthOf(isle, SLOOP.beam), heading: 0 }, trove = room.riches.troves[isle.id], rich = RICHES[trove.which], n = trove.pieces.length;
  if (rich.sunk) return undefined;
  r.cheat('a', { at: [b.x, b.z, b.heading], anchor: 1, sail: 0, speed: 0 }); r.run(1);
  const net = shoreOf(isle), pose = room.pose, home = room.haul, start = room.state.t, sq = (x, z) => { let best = -1, near = 1e9; for (let i = 0; i < net.size; i++) { const f = (net.x(i) - x) ** 2 + (net.z(i) - z) ** 2; if (f < near) { near = f; best = i; } } return best; };
  const clock = () => room.state.t - start; let steps = 0;
  const go = (yaw, buttons = 0, mz = 1) => { r.step({ a: idle({ yaw, mz, buttons }) }); steps++; if (clock() > LIMIT) throw new Error('too long'); };
  const press = (yaw) => { go(yaw, 0, 0); go(yaw, BTN.USE, 0); };
  const act = () => home.handyFor(me, pose, room.sea).act;
  /** Over land to a place, round what stands in the way. `until` may end it early. */
  const walk = (x, z, near, until = () => false) => {
    const f = new Field(net, sq(x, z)); f.grow(1e9, -1); let still = 0, px = me.x, pz = me.z;
    while (Math.hypot(me.x - x, me.z - z) > near && !until()) {
      let at = net.near(me.x, me.y, me.z, 1.6), tx = x, tz = z;
      if (at < 0) at = sq(me.x, me.z);
      if (Math.hypot(me.x - x, me.z - z) > 1.5) { const here = at; for (let k = 0; k < 4; k++) { let go = at; for (let d = 0; d < 8; d++) { const j = net.ways[at * 8 + d]; if (j >= 0 && f.far[j] < f.far[go]) go = j; } if (k && !net.clear(here, me.x, me.z, net.x(go), net.z(go))) break; at = go; } tx = net.x(at); tz = net.z(at); }
      const yaw = Math.atan2(tx - me.x, tz - me.z) + (still > 40 ? 1.2 : 0); for (let k = 0; k < 6; k++) go(yaw, still > 25 ? 1 : 0);
      still = Math.hypot(me.x - px, me.z - pz) < 0.15 ? still + 6 : 0; px = me.x; pz = me.z;
    }
  };
  const ashore = () => { const side = Math.sign(worldToShip(pose, isle.x, 0, isle.z, { x: 0, y: 0, z: 0 }).x), yaw = side * Math.PI / 2; let k = 0; while (me.frame === FRAME.SHIP) { go(yaw, k % 90 > 60 ? 1 : 0); if (k++ % 20 === 0 && act() === 'ashore') press(yaw); } while (me.frame !== FRAME.LAND || !me.grounded) go(Math.atan2(isle.x - me.x, isle.z - me.z)); };
  const aboard = () => {
    walk(isle.quay.x, isle.quay.z, 4, () => act() === 'climb' || me.frame === FRAME.WATER);
    while (me.frame !== FRAME.SHIP) { const l = SLOOP.ladders.map((o) => ({ x: pose.x + Math.cos(pose.heading) * o.side * (SLOOP.beam + 0.5) + Math.sin(pose.heading) * o.z, z: pose.z - Math.sin(pose.heading) * o.side * (SLOOP.beam + 0.5) + Math.cos(pose.heading) * o.z })).sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0], yaw = Math.atan2(l.x - me.x, l.z - me.z); if (act() === 'climb') press(yaw); else go(yaw); }
    while (me.station) go(0, 0, 0);
  };
  // The ring they walk, from where they land.
  const from = Math.atan2(b.x - isle.x, b.z - isle.z), ring = [0.62, 0.3].flatMap((k) => Array.from({ length: 9 }, (_, i) => { const g = from + (i / 9) * Math.PI * 2, x = isle.x + Math.sin(g) * isle.r * k, z = isle.z + Math.cos(g) * isle.r * k, s = sq(x, z); return [net.x(s), net.z(s)]; }));
  const lying = () => [...room.state.loot].filter((a) => a.kind === rich.kind && !a.by && a.frame === FRAME.LAND).map((a) => ({ a, far: Math.hypot(a.x - me.x, a.z - me.z) })).sort((p, q) => p.far - q.far), known = new Set();
  const look = () => { for (const { a, far } of lying()) if (far < SEES) known.add(a); return known.size > 0; }, got = () => { const lies = new Set(trove.pieces.map((p) => p.slot)); return n - trove.pieces.length - [...room.state.loot].filter((a, i) => a.kind === rich.kind && !lies.has(i) && (a.by || a.frame !== FRAME.SHIP)).length; }; // what the mates sold to the trader is gone, and counts
  let next = 0;
  try {
    ashore(); if (MATES) room.brains.order(me, ORDER.LOOT, -1);
    while (got() < n) {
      for (const a of known) if (a.by || a.frame !== FRAME.LAND || a.kind !== rich.kind) known.delete(a);
      if (!look()) { if (MATES && got() + [...room.state.loot].filter((a) => a.kind === rich.kind && a.by).length >= n) { go(0, 0, 0); continue; } if (next >= ring.length) throw new Error('never found'); const [x, z] = ring[next++]; walk(x, z, 2.5, look); continue; }
      const a = [...known].sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0];
      walk(a.x, a.z, 1.4, () => !!a.by); if (a.by) continue; const yaw = Math.atan2(a.x - me.x, a.z - me.z); press(yaw); if (me.load !== rich.kind) { known.delete(a); if (me.load) press(yaw + 2); continue; }
      known.delete(a); aboard(); go(0, 0, 0); press(0); if (me.load) press(1); if (got() < n) ashore();
    }
    if (me.frame !== FRAME.SHIP) aboard();
  } catch (e) { return { isle: isle.name, kind: rich.name, n, failed: e.message, got: got(), where: `frame ${me.frame} at ${(me.x - isle.x).toFixed(0)} ${(me.z - isle.z).toFixed(0)} act ${act()}`, ...(process.env.TRACE && { trace: { load: me.load, me: [me.x - isle.x, me.y, me.z - isle.z].map((v) => +v.toFixed(1)), berth: [b.x - isle.x, b.z - isle.z].map((v) => +v.toFixed(1)), quay: [isle.quay.x - isle.x, isle.quay.z - isle.z], loot: [...room.state.loot].filter((a) => a.kind === rich.kind).map((a) => [a.frame, a.by, +(a.x - isle.x).toFixed(1), +a.y.toFixed(1), +(a.z - isle.z).toFixed(1)]), crew: [...room.state.players.values()].map((q) => [q.hero, q.frame, q.load, q.hp, +(q.x - isle.x).toFixed(1), +q.y.toFixed(1), +(q.z - isle.z).toFixed(1)]) } }) }; }
  // To the wheel and the anchor up: a few steps and a key.
  return { isle: isle.name, kind: rich.name, n, seconds: clock() + 4, gold: n * worth(rich.kind, 0) };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = []; for (let v = Number(process.env.FROM ?? 1), end = v + Number(process.argv[2] ?? 20); v < end; v++) for (const i of [HOME, TREASURE, TRADER]) { const s = search(v, i); if (s) all.push(s); }
  const fine = all.filter((s) => !s.failed), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, mid = (a) => a.toSorted((x, y) => x - y)[a.length >> 1];
  for (const k of ['kind', 'isle']) for (const name of new Set(fine.map((s) => s[k]))) { const o = fine.filter((s) => s[k] === name); if (o.length) console.log(`${name.padEnd(14)} ${String(o.length).padStart(3)} searches, middle ${mid(o.map((s) => s.seconds)).toFixed(0)} s, ${Math.min(...o.map((s) => s.seconds)).toFixed(0)} to ${Math.max(...o.map((s) => s.seconds)).toFixed(0)}, ${(mean(o.map((s) => s.gold)) / mean(o.map((s) => s.seconds)) * 60).toFixed(0)} gold a minute`); }
  if (!fine.length) { console.log(all); process.exit(1); }
  console.log(`All: ${fine.length} searches, mean ${mean(fine.map((s) => s.seconds)).toFixed(0)} s, middle ${mid(fine.map((s) => s.seconds)).toFixed(0)} s, ${mean(fine.map((s) => s.gold)).toFixed(0)} gold each. Failed: ${all.filter((s) => s.failed).map((s) => `${s.isle} ${s.kind} ${s.got}/${s.n} ${s.failed}, ${s.where}`).join('; ') || 'none'}`);
  process.exit(0); // the room keeps its clocks running
}
