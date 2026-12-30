// Random hands on the real room, and what must stay true whatever they do. Used by room.test.ts, and by `node tests/unit/fuzz.ts <first seed> <seeds> <minutes>`.
import { BTN, FRAME, HANDS, ISLANDS, ITEM, LOOT, LOOT_SLOTS, STATION, WORLD_RADIUS, berthOf, digSite, groundHeight, holdHalfWidth, isBucket, isClimbing, landFloor, rng, type PlayerInput } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const KEYS = [BTN.USE, BTN.USE, BTN.USE, BTN.JUMP, BTN.FIRE, BTN.FIRE, BTN.MEND, BTN.LOAD, BTN.EAT, BTN.ABILITY, BTN.ABILITY];
const [HOME, TREASURE, TRADER, LAIR] = ISLANDS;
/** What a message may carry when somebody writes their own. */
const ODD: unknown[] = [undefined, null, NaN, Infinity, -Infinity, -1, 0.5, 3, 1e308, 2 ** 53, '', 'stop', 'x'.repeat(3000), '\u0000\ud800', [], [NaN, NaN, NaN], [1, 1, 1, 1, 1, 1, 1, 1, 1], {}, { a: { b: [{}] } }, { length: 1e9 }, { __proto__: null, toString: 1 }, true, new Uint8Array(100), new Date(NaN)];
export interface Fault { t: number; what: string; more: string }

/** Plays `minutes` with up to four crew and gives everything that went wrong. */
export function fuzz(seed: number, minutes: number, level = 1): { faults: Fault[]; seen: Record<string, number> } {
  const r = rng(seed), room = new TestRoom({ mates: Number(process.env.MATES ?? 0), seed, level, foe: undefined }), st = room.room.state, faults: Fault[] = [], seen: Record<string, number> = {};
  const wild = rng(seed + 7919), real = Math.random; Math.random = r;
  const hands = new Map<string, { i: PlayerInput; left: number }>(), was = new Map<string, { x: number; y: number; z: number; v: number; frame: number; station: number; hp: number; load: number }>(), down = new Map<string, number>(), still = new Map<string, number>();
  let n = 0, chest = '', cheated = false, shout = '';
  const fault = (what: string, more: unknown = ''): void => { if (faults.length < 40) faults.push({ t: +(n / 60).toFixed(2), what, more: JSON.stringify(more) }); };
  const pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const join = (): void => { const id = `p${n}-${Math.floor(r() * 1e6)}`; room.join(id, { hero: 1 + Math.floor(r() * 4) }); };
  /** The people aboard. Bo is one of the players too, but he never leaves. */
  const people = (): string[] => [...st.players.keys()].filter((id: any) => !st.players.get(id).bot) as string[];
  join(); join();
  /** Drop the crew into the middle of something, as the browser tests do. */
  const scene = (): void => {
    const id = pick(people()); if (!id) return;
    const isle = pick([HOME, TREASURE, TRADER, LAIR]), b = berthOf(isle, room.room.ship.beam), site = digSite(st.site), spots = [[site.x + 1, site.z], [TRADER.x + 17.5, TRADER.z], [LAIR.x + 10, LAIR.z], [isle.x + isle.side * 25, isle.z]];
    room.cheat(id, pick<object>([
      { at: [b.x, b.z, 0], anchor: 1, speed: 0 }, { at: [0, 0, 0], anchor: 0, sail: 1 }, { land: pick(spots) }, { land: pick(spots) }, { land: pick(spots) }, { foe: { far: 45, bearing: 1.5, heading: 0 } }, { flood: r() * 1.2 }, { breach: 3 },
      { hands: pick([st.loot[0].by ? LOOT.BARREL : LOOT.CHEST, LOOT.BARREL, LOOT.POWDER, LOOT.COFFER, LOOT.HOARD, LOOT.PLANKS]) }, { hurt: 60 }, { hurt: 100 }, { swim: true, over: r() * 10 - 5 }, { spark: 0.1 }, { guards: 'wake' }, { bucket: st.players.get(id).load ? undefined : 1 }, { stow: [4, 5, 8, 4, 10] }, { planks: pick([0, 3, 6]) }, { place: [1.4, room.room.ship.deck, 1.5] }, { mine: true }, { hour: 23 }, { flood: 1.3 }, { aboard: [0.3, -1.2] }, { aboard: [0.3, 0.8] }, { aboard: [-0.5, 3], fell: true },
    ]));
  };
  for (; n < minutes * 3600 && faults.length < 40; n++) {
    cheated = r() < 1 / 400; if (cheated) scene();
    if (r() < 1 / 2400 && people().length < 4) join();
    if (r() < 1 / 3600 && people().length > 1) { const id = pick(people()), load = st.players.get(id).load; room.leave(id); if (load && !isBucket(load) && !st.loot.some((a: any) => a.kind === load && !a.by)) fault('loot lost when someone left', load); was.delete(id); hands.delete(id); down.delete(id); }
    // Every kind of message the room listens to, whatever threads add later, with something odd in it. They have a random stream of their own, so old seeds replay.
    if (wild() < 1 / 30) {
      const kinds = Object.keys(room.room.onMessageEvents.events).filter((k) => k !== 'test'), type = kinds[Math.floor(wild() * kinds.length)], ids = [...st.players.keys(), 'nobody'], sessionId = ids[Math.floor(wild() * ids.length)], v = ODD[Math.floor(wild() * ODD.length)];
      try { room.room.onMessageEvents.emit(type, { sessionId, send() {}, leave() {}, error() {} }, v); } catch (e) { fault(`message ${type} threw`, [String(v).slice(0, 30), (e as Error).message]); }
      // The captain may well ask for the other ship. Everyone is then put on her deck.
      if (type === 'ship') cheated = true;
      seen[`odd ${type}`] = (seen[`odd ${type}`] ?? 0) + 1;
    }
    // Someone on the raider's deck, and marks through the spyglass that make some sense.
    if (wild() < 1 / 1500 && st.foes[0].is && people().length) { cheated = true; room.cheat(people()[Math.floor(wild() * people().length)], { aboard: [wild() * 2 - 1, wild() * 8 - 4] }); }
    if (wild() < 1 / 40) { const ids = [...st.players.keys()], who = ids[Math.floor(wild() * ids.length)], h = hands.get(who), m = { what: Math.floor(wild() * 7), id: wild() < 0.7 ? Math.floor(wild() * 5) : Math.floor(wild() * 45) - 1 }; if (h) h.i.item = ITEM.GLASS; try { room.room.onMessageEvents.emit('spy', { sessionId: who }, m); } catch (e) { fault('spying threw', [m, (e as Error).message]); } if (room.sent.some((s) => s.type === 'spied')) seen.spied = (seen.spied ?? 0) + 1; }
    // An ultimate, full and called at once, wherever they are and whatever is about.
    if (wild() < 1 / 900 && people().length) { const id = people()[Math.floor(wild() * people().length)]; room.cheat(id, { ult: 100 }); shout = id; }
    // Left behind in the sea, where F held gives up, or below by a worn hull with planks to nail on.
    if (wild() < 1 / 1500 && people().length) {
      const id = people()[Math.floor(wild() * people().length)], d = room.room.ship; cheated = true;
      if (!st.players.get(id).load) { if (wild() < 0.5) room.cheat(id, { water: [wild() * 400 - 200, -wild() * 5, wild() * 400 - 200] }); else { st.hull = 0.2 + wild() * 0.6; room.cheat(id, { planks: Math.floor(wild() * 4), place: [holdHalfWidth(d, 0, d.hold.floor + 0.25) - 0.4, d.hold.floor, 0] }); } }
    }
    const go: Record<string, PlayerInput> = {};
    for (const id of st.players.keys() as Iterable<string>) {
      let h = hands.get(id);
      if (!h || h.left-- <= 0) hands.set(id, (h = { left: 5 + Math.floor(r() * 90), i: idle({ mx: pick([-1, 0, 0, 1]), mz: pick([-1, 0, 1, 1, 1]), yaw: r() * 6.28, pitch: r() - 0.5, buttons: (r() < 0.6 ? pick(KEYS) : 0) | (r() < 0.2 ? pick(KEYS) : 0), item: pick([0, 0, 1, 2, 3]), aimYaw: r() * 6.28, aimPitch: r() - 0.5, seen: Math.round(st.t * 60) & 0xffff }) }));
      go[id] = h.i;
      // Now and then one arrives with a field missing or spoilt.
      if (wild() < 1 / 300) go[id] = { ...h.i, [['mx', 'mz', 'yaw', 'pitch', 'buttons', 'item', 'hands', 'aimYaw', 'seen'][Math.floor(wild() * 9)]]: wild() < 0.5 ? undefined : NaN };
    }
    if (shout && go[shout]) { go[shout] = { ...go[shout], hands: HANDS.ULT, aimYaw: go[shout].aimYaw ?? 0 }; shout = ''; }
    // A mate sent home and hired again later is somebody new.
    for (const id of was.keys()) if (!st.players.has(id)) was.delete(id);
    const before = st.loot.map((a: any) => ({ kind: a.kind, by: a.by, frame: a.frame, deep: a.deep })), told = room.sent.length;
    try { room.step(go); } catch (e) { fault('threw', (e as Error).stack?.split('\n').slice(0, 4)); break; }
    const news = room.sent.slice(told);
    for (const m of news) { const k = m.type === 'news' ? `news ${m.m.id}` : m.type === 'able' || m.type === 'ult' ? `${m.type} ${m.m.hero} ${m.m.k}` : m.type === 'pair' ? `pair ${m.m.id}` : m.type; seen[k] = (seen[k] ?? 0) + 1; }
    room.sent.length = 0;
    // The next ship has come: those who went down with the last one wake on her deck in this very step.
    const woke = news.some((m) => m.type === 'news' && m.m.id === 'new-ship');
    // The great chest is never lost: there is always exactly one.
    if (st.loot[0].kind !== LOOT.CHEST) { if (chest !== 'gone') fault('the chest is gone'); chest = 'gone'; }
    const s = st.ship;
    for (const k of ['x', 'z', 'heading', 'speed', 'flood', 'wheel', 'sail', 'trim', 'anchor', 'pace']) if (!Number.isFinite(s[k])) { fault(`ship ${k} is not a number`); return { faults, seen }; }
    if (Math.hypot(s.x, s.z) > WORLD_RADIUS + 60) fault('ship out of the world', [s.x, s.z]);
    const load = new Map<number, number>();
    for (let i = 0; i < LOOT_SLOTS; i++) {
      const a = st.loot[i], o = before[i];
      if (![a.x, a.y, a.z, a.yaw, a.work].every(Number.isFinite)) fault('loot is not a number', { i, kind: a.kind, frame: a.frame, x: a.x, y: a.y, z: a.z });
      if (a.by && a.kind) load.set(a.by - 1, (load.get(a.by - 1) ?? 0) + 1);
      if (a.kind && !a.by && a.frame === FRAME.SHIP && o.by && (Math.abs(a.x) > 6 || a.y > 14)) fault('loot set down out of reach', { kind: a.kind, x: a.x, y: a.y, z: a.z });
      if (a.kind && !a.by && !a.deep && a.frame === FRAME.LAND && o.by && a.y < groundHeight(a.x, a.z) - 0.3) fault('loot under the ground', { kind: a.kind, x: a.x, y: a.y, z: a.z });
    }
    for (const [id, p] of st.players as Iterable<[string, any]>) {
      if (![p.x, p.y, p.z, p.vx, p.vy, p.vz, p.yaw, p.ctl, p.ctl2, p.cool, p.knack, p.hook, p.ax, p.ay, p.az, p.rope].every(Number.isFinite)) { fault('player is not a number', { x: p.x, y: p.y, z: p.z, station: p.station }); return { faults, seen }; }
      const held = load.get(p.slot) ?? 0, o = was.get(id);
      if (held > 1) fault('carries two things', { held });
      if (held && !p.load) fault('carries loot with empty hands', { slot: p.slot, frame: p.frame, station: p.station });
      if (!held && p.load && !isBucket(p.load)) fault('hands full of nothing', { load: p.load, frame: p.frame });
      if (isBucket(p.load) && p.frame !== FRAME.SHIP) fault('bucket off the ship');
      const hp = st.hp[p.slot];
      down.set(id, p.station === STATION.DOWN || hp <= 0 ? (down.get(id) ?? 0) + 1 : 0);
      if (down.get(id) === 15 * 60) fault('down for 15 seconds', { hp, frame: p.frame, station: p.station });
      if (o && o.frame === p.frame && o.hp > 0 && hp > 0) {
        // Nothing moves anyone more than 10 cm a step beyond their own way. Squeezed between two things on deck it can briefly be 20.
        const far = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z), own = Math.max(o.v, Math.hypot(p.vx, p.vy, p.vz)) / 60;
// The hull shoulders swimmers aside faster than that, so that she never sails through them.
        if (!cheated && !woke && p.frame !== FRAME.WATER && far > own * 1.05 + 0.2 && p.station === o.station && (p.station === STATION.NONE || (isClimbing(p.station) && p.station !== STATION.ROPE))) fault(`moved too far in one step in frame ${p.frame}, station ${p.station}, ${far > 1 ? 'metres' : 'under a metre'}`, { far, own, by: [p.x - o.x, p.y - o.y, p.z - o.z].map((v) => +v.toFixed(3)), at: [p.x, p.y, p.z].map((v) => +v.toFixed(2)), use: go[id]?.buttons, flood: s.flood, ship: Math.hypot(p.x - s.x, p.z - s.z), speed: s.speed, news: news.map((m) => m.type) });
      }
      if (p.frame === FRAME.SHIP && p.y < -2.5 && !isClimbing(p.station)) fault('fell through the ship', { x: p.x, y: p.y, z: p.z, station: p.station });
      if (p.frame === FRAME.LAND && p.y < landFloor(p.x, p.z, p.y + 1, 1) - 2.2) fault('under the ground', { x: p.x, y: p.y, z: p.z });
      if (isClimbing(p.station) && p.station !== STATION.ROPE && o && o.station === p.station) { still.set(id, (still.get(id) ?? 0) + 1); if (still.get(id) === 20 * 60 && p.station !== STATION.CLIMB_MAST) fault('climbing for 20 seconds', { station: p.station, x: p.x, y: p.y, z: p.z }); } else still.set(id, 0);
      was.set(id, { x: p.x, y: p.y, z: p.z, v: Math.hypot(p.vx, p.vy, p.vz), frame: p.frame, station: p.station, hp, load: p.load });
    }
    const slots = [...st.players.values()].map((p: any) => p.slot);
    for (const slot of load.keys()) if (!slots.includes(slot)) fault('loot in the arms of someone who has gone', { slot });
    if (new Set(slots).size !== slots.length) fault('two in one place', slots);
    const stations = [...st.players.values()].map((p: any) => p.station).filter((x: number) => x > 0 && !isClimbing(x) && x !== STATION.DOWN);
    if (new Set(stations).size !== stations.length) fault('two at one station', stations);
  }
  Math.random = real;
  return { faults, seen };
}

if (process.argv[1]?.endsWith('fuzz.ts')) {
  const [from, count, minutes] = process.argv.slice(2).map(Number), all: Record<string, number> = {}, kinds = new Map<string, { n: number; eg: string }>();
  const t0 = Date.now();
  for (let s = from; s < from + count; s++) { const { faults, seen } = fuzz(s, minutes, 1 + (s % 2)); for (const k in seen) all[k] = (all[k] ?? 0) + seen[k]; for (const f of faults) { const k = kinds.get(f.what) ?? { n: 0, eg: `seed ${s} at ${f.t}: ${f.more}` }; k.n++; kinds.set(f.what, k); } }
  console.log(`${count} seeds of ${minutes} min in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  console.log([...kinds].map(([k, v]) => `${v.n} x ${k}: ${v.eg}`).join('\n') || 'no faults');
  console.log(JSON.stringify(all));
  process.exit(0);
}
