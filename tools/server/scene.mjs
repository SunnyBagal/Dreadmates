// The real room with no network and no clock, driven by hand as fast as it will go, in situations worth measuring.
// Used by tools/server/step.mjs. The same seed gives the same fight every time.
import { BTN, DT, FRAME, GUARD_POSTS, LAIR, MAX_CREW, STATION, digSite, pitchFor, rng, wrapAngle } from '@dreadmates/shared';
import { VoyageRoom } from '../../server/src/VoyageRoom.ts';

const hands = (over) => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, item: 0, aimYaw: 0, aimPitch: 0, seen: 0, ...over });
const JOINED = 1;

export class Stage {
  /** Bytes handed to each player's connection since the last `reset`, and the largest single update. */
  bytes = new Map(); most = 0; patches = 0; steps = 0;
  constructor(scene, seed = 7) {
    Math.random = rng(seed);
    this.scene = scene;
    this.queue = new Map();
    const r = this.room = new VoyageRoom();
    r.__init();
    r.onCreate({ seed: 5, foe: 0, ...scene.options });
    // Our own hands turn the handle: no timers.
    r.patchRate = null; r.setFixedTimestep(() => {}, 1);
    r.inputs = { get: (id) => { const q = this.queue.get(id) ?? []; this.queue.set(id, []); return q; } };
    for (let i = 0; i < scene.crew; i++) this.join(`p${i}`, typeof scene.wants === 'function' ? scene.wants(i) : scene.wants);
    scene.set?.(this);
  }
  join(id, wants) {
    const c = { sessionId: id, id, state: JOINED, raw: (d) => { if (d.length > 9 || (d[0] & 31) === 15) { this.bytes.set(id, (this.bytes.get(id) ?? 0) + d.length); this.most = Math.max(this.most, d.length); } }, enqueueRaw() {}, send() {}, sendBytes() {}, leave() {} };
    this.bytes.set(id, 0);
    this.room.clients.push(c);
    this.room.onJoin(c, wants);
    return c;
  }
  p(i) { return this.room.state.players.get(`p${i}`); }
  cheat(i, m) { this.room.testCommand({ sessionId: `p${i}` }, m); }
  step() {
    const st = this.room.state, t = this.steps * DT;
    for (let i = 0; i < this.scene.crew; i++) this.queue.set(`p${i}`, [hands(this.scene.play?.(this, i, t))]);
    if (this.steps % 60 === 0) this.scene.keep?.(this);
    this.room.step(DT);
    this.steps++;
    // As in the game: an update every other step.
    if (this.steps % 2 === 0) { this.room.broadcastPatch(); this.patches++; }
    return st;
  }
  reset() { for (const k of this.bytes.keys()) this.bytes.set(k, 0); this.most = 0; this.patches = 0; }
  close() { this.room.clock.clear(); this.room.clock.stop(); this.room.autoDispose = false; }
}

const wander = (i, t) => { const s = t + i * 7; return { mz: 1, mx: Math.sin(s * 0.9) > 0.6 ? 1 : 0, yaw: (s * 0.7) % 6.28, pitch: Math.sin(s) * 0.4, buttons: s % 3 < 0.1 ? BTN.JUMP : 0 }; };
const steers = (t) => ({ mz: 1, mx: Math.floor(t / 9) % 3 - 1, yaw: Math.abs(Math.sin(t * 0.7)) });
const shoots = (s, t) => { const o = s.room.battle.foes[0], w = s.room.sim; return { yaw: wrapAngle(Math.atan2(o.x - w.x, o.z - w.z) - w.heading + Math.sin(t) * 0.05 + 6.2831) + 0, pitch: pitchFor(Math.hypot(o.x - w.x, o.z - w.z)), buttons: BTN.FIRE }; };
const swordsman = (s, i, t) => {
  const p = s.p(i), g = [...s.room.state.guards].filter((q) => q.act !== 6).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  if (!g) return wander(i, t);
  const yaw = Math.atan2(g.x - p.x, g.z - p.z), back = Math.sin(t * 1.4 + i) > 0.3;
  return { mz: back ? -1 : 1, mx: i % 2 ? 1 : -1, yaw: (yaw + 6.2831853) % 6.2831853, aimYaw: (yaw + 6.2831853) % 6.2831853, buttons: BTN.FIRE, item: i % 2 ? 1 : 2 };
};
const spill = (s, n, near) => { for (let k = 0; k < n; k++) s.room.haul.float([4, 5, 8][k % 3], near.x + (k % 5) * 12 - 24, near.z + Math.floor(k / 5) * 14 - 20); };
const night = { hour: 0 }, day = { hour: 12 };

/** Each: how many are aboard, how it is set up, what each player does with their hands, and what is put right once a second. */
export const SCENES = {
  // One player.
  'alone, moored, still': { crew: 1, options: { ...day, foe: 0 } },
  'alone, sailing by day': { crew: 1, options: day, set: (s) => s.cheat(0, { at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, station: STATION.HELM }), play: (s, i, t) => steers(t) },
  'alone, raider unseen by night': { crew: 1, options: night, set: (s) => s.cheat(0, { at: [0, 0, 0], sail: 1, anchor: 0, speed: 9, holdFire: true, foe: { far: 330, bearing: 2.6 }, station: STATION.HELM }), play: (s, i, t) => ({ mz: 1 }), keep: (s) => { const f = s.room.battle.foes[0], o = s.room.sim; if (Math.hypot(f.x - o.x, f.z - o.z) < 240) s.cheat(0, { foe: { far: 330, bearing: 2.6 } }); } },
  // Four.
  'four, sailing by day': { crew: 4, options: day, set: (s) => s.cheat(0, { at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, station: STATION.HELM }), play: (s, i, t) => (i ? wander(i, t) : steers(t)) },
  'four, sea fight in a storm': {
    crew: 4, options: { ...day, storm: 1 },
    set: (s) => { s.cheat(0, { at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, foe: { far: 40, bearing: 1.5, heading: 0 }, station: STATION.HELM }); s.cheat(1, { station: STATION.CANNON }); s.cheat(2, { station: STATION.CANNON + 1 }); spill(s, 12, { x: 30, z: 60 }); },
    play: (s, i, t) => (i === 0 ? steers(t) : i < 3 ? shoots(s, t) : { ...wander(i, t), buttons: BTN.MEND }),
    keep: (s) => { s.cheat(0, { flood: Math.min(s.room.sim.flood, 0.3), station: STATION.HELM, ...(s.room.state.foes[0].is === 1 ? {} : { foe: { far: 45, bearing: 1.5, heading: 0 } }) }); s.cheat(1, { station: STATION.CANNON }); s.cheat(2, { station: STATION.CANNON + 1 }); },
  },
  // Everything the game has, all at once: two fight guardians, two fight the raider, and the sea is full of loot.
  'everything at once': {
    crew: 4, options: { ...day, storm: 1 },
    set: (s) => {
      s.cheat(0, { at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, foe: { far: 40, bearing: 1.5, heading: 0 }, station: STATION.HELM }); s.cheat(1, { station: STATION.CANNON }); spill(s, 20, { x: 30, z: 60 });
      for (const i of [2, 3]) s.cheat(i, { land: [GUARD_POSTS[0].x + 4, GUARD_POSTS[0].z + i * 2] });
      s.cheat(2, { guards: 'wake' });
    },
    play: (s, i, t) => (i === 0 ? steers(t) : i === 1 ? shoots(s, t) : swordsman(s, i, t)),
    keep: (s) => {
      const st = s.room.state;
      s.cheat(0, { flood: Math.min(s.room.sim.flood, 0.3), station: STATION.HELM, ...(st.foes[0].is === 1 ? {} : { foe: { far: 45, bearing: 1.5, heading: 0 } }) }); s.cheat(1, { station: STATION.CANNON });
      for (const i of [2, 3]) { st.hp[i] = 100; if (s.p(i).frame !== FRAME.LAND || Math.hypot(s.p(i).x - LAIR.x, s.p(i).z - LAIR.z) > LAIR.r) s.cheat(i, { land: [GUARD_POSTS[0].x + 4, GUARD_POSTS[0].z + i * 2] }); }
      if (!s.room.guards.alive) s.cheat(2, { guards: 'sleep' });
      if (!s.room.guards.awake) s.cheat(2, { guards: 'wake' });
    },
  },
  // The most brains there can be: Bo and three hired heroes at work in a sea fight, while the one player swims with two sharks.
  'one player, Bo, three heroes, two sharks': {
    crew: 1, wants: { hero: 0, team: [0, 1, 2, 3] }, options: { ...day, storm: 0.6, mates: 1 },
    set: (s) => s.cheat(0, { at: [0, 0, 0], sail: 1, anchor: 0, speed: 6, foe: { far: 60, bearing: 1.5, heading: 0 } }),
    play: (s, i, t) => wander(i, t),
    keep: (s) => { const st = s.room.state; st.hp[0] = 100; s.room.sharks.calm = false; if (s.p(0).frame !== FRAME.WATER) s.cheat(0, { swim: true, over: 5 }); for (const q of st.sharks) if (!q.act) s.cheat(0, { shark: 14 }); s.cheat(0, { flood: Math.min(s.room.sim.flood, 0.3), breach: s.steps % 1200 ? 0 : 2, ...(st.foes[0].is === 1 ? {} : { foe: { far: 60, bearing: 1.5, heading: 0 } }) }); },
  },
  // A full crew and Bo in a sea fight: one at the wheel, and three over on her deck, who fight there and use their abilities as often as they may.
  'four and Bo, boarding, with abilities': {
    crew: 4, wants: (i) => ({ hero: 1 + (i % 4) }), options: { ...day, storm: 0.4 },
    set: (s) => { s.cheat(0, { at: [0, 0, 0], sail: 0.6, anchor: 0, speed: 4, foe: { far: 24, bearing: 1.5, heading: 0 }, station: STATION.HELM }); for (const i of [1, 2, 3]) s.cheat(i, { aboard: [i - 2, i * 2 - 4] }); },
    play: (s, i, t) => (i === 0 ? steers(t) : { ...wander(i, t), aimYaw: (t * 2 + i) % 6.28, item: 1, buttons: (Math.floor(t * 4 + i) % 3 ? 0 : BTN.FIRE) | (Math.floor(t * 2 + i) % 2 ? BTN.ABILITY : 0) }),
    keep: (s) => {
      const st = s.room.state;
      if (st.foes[0].is !== 1) s.cheat(0, { foe: { far: 24, bearing: 1.5, heading: 0 } });
      s.cheat(0, { flood: Math.min(s.room.sim.flood, 0.3), station: STATION.HELM });
      for (const i of [1, 2, 3]) { const p = s.p(i); st.hp[i] = 100; p.cool = 0; if (s.steps % 180 === 0 && p.frame !== FRAME.FOE) s.cheat(i, { aboard: [i - 2, i * 2 - 4] }); }
    },
  },
  'four, two ashore digging': {
    crew: 4, options: day, set: (s) => { const at = digSite(0); s.cheat(0, { at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, site: 0, station: STATION.HELM }); for (const i of [2, 3]) s.cheat(i, { land: [at.x + 0.8, at.z + i - 2.5] }); },
    play: (s, i, t) => (i === 0 ? steers(t) : i === 1 ? wander(i, t) : { yaw: 4.7, buttons: BTN.USE }), keep: (s) => { if (s.steps % 1200 === 0) s.cheat(0, { site: s.steps / 1200 }); },
  },
};
export { MAX_CREW };
