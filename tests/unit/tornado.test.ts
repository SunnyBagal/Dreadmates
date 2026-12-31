import { describe, expect, it } from 'vitest';
import { BTN, FRAME, ISLANDS, LIFT, LOOT, ROCKS, SHIPS, WORLD_RADIUS, inRock, shipToWorld, Sea, TORNADO, drawn, holdAt, noTornado, shipPose, shove, stillThere, tornadoAt, tornadoForce } from '@dreadmates/shared';
import { astray, nearestAfloat, type Goal } from '../../client/src/goal.ts';
import { Whirler } from '../../server/src/tornado.ts';
import { TestRoom, idle } from './room.ts';

const plain = (p: any) => ({ frame: p.frame, x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz });
/** A ship out in open water, with nobody at the wheel and way off her unless told otherwise. */
function out(more: object = {}, o: object = {}): { r: TestRoom; a: any; st: any } {
  const r = new TestRoom({ seed: 3, mates: 0, ...o }), a = r.join('a', { hero: 3 });
  r.cheat('a', { at: [-120, 480, 0], anchor: 0, sail: 0, speed: 0, ...more }); r.step();
  return { r, a, st: r.room.state };
}
const far = (st: any): number => { const p = tornadoAt(st.tornado, st.t, { x: 0, z: 0 }); return Math.hypot(st.ship.x - p.x, st.ship.z - p.z); };

describe('the tornado', () => {
  it('draws a ship from 80 m, and full sail in the worst of winds beats it outside 50 m but not near its foot', () => {
    expect(drawn(TORNADO.reach)).toBe(0);
    for (const d of SHIPS) { expect(d.handling.top * 0.72, d.name).toBeGreaterThan(drawn(50) + TORNADO.drift); expect(d.handling.top * 0.72, d.name).toBeLessThan(drawn(28) + TORNADO.drift); }
  });
  it('comes down, holds, and thins away', () => {
    const w = { ...noTornado(), from: 10, until: 100 };
    expect([tornadoForce(w, 10), tornadoForce(w, 50), tornadoForce(w, 100)]).toEqual([0, 1, 0]);
    expect(tornadoForce(w, 14)).toBeGreaterThan(0.2); expect(tornadoForce(undefined, 5)).toBe(0);
  });
  it('lifts her smoothly: no jump at the start, none on the way, and out of the water by the end', () => {
    const w = { ...noTornado(), from: 1, until: 200, at: 50, vx: 2, vz: 2, held: 1, since: 60, out: 24, turn: 1 }, sea = new Sea(), d = SHIPS[1]; sea.tornado = w;
    const h = { x: 0, z: 0, up: 0, yaw: 0 }, pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
    let last: any, most = 0, tilt = 0;
    for (let t = 60; t < 60 + LIFT.breaks; t += 1 / 60) {
      holdAt(w, t, h); sea.set(t, 0.8); shipPose(d, { x: h.x, z: h.z, heading: h.yaw, speed: 0, flood: 0 }, 0, sea, pose);
      if (last) { most = Math.max(most, Math.hypot(pose.x - last.x, pose.z - last.z, pose.y - last.y) * 60); tilt = Math.max(tilt, Math.abs(pose.roll - last.roll) * 60, Math.abs(pose.pitch - last.pitch) * 60); }
      last = { ...pose };
    }
    expect(most).toBeLessThan(26); expect(tilt).toBeLessThan(0.8);
    expect(pose.y).toBeGreaterThan(18);
  });

  it('takes a ship that drifts, breaks her, and leaves her crew alive, hurt and swimming while the next ship comes', () => {
    const { r, a, st } = out();
    r.room.haul.stow([LOOT.CHEST, LOOT.BARREL, LOOT.BARREL, LOOT.POWDER]);
    r.cheat('a', { tornado: 60 });
    let i = 0; for (; i < 60 * 40 && !st.tornado.held; i++) r.step({ a: idle() });
    expect(st.tornado.held).toBe(1);
    let high = 0; for (i = 0; i < 60 * 9 && a.frame === FRAME.SHIP; i++) { r.step({ a: idle() }); high = Math.max(high, r.room.pose.y); }
    expect(high).toBeGreaterThan(18);
    expect(a.frame).toBe(FRAME.WATER); expect(st.hp[a.slot]).toBeGreaterThan(0); expect(st.hp[a.slot]).toBeLessThan(100);
    // Another ship, whole, some way off.
    expect(r.room.sim.flood).toBe(0); expect(Math.hypot(r.room.sim.x - a.x, r.room.sim.z - a.z)).toBeGreaterThan(40);
    const mid = tornadoAt(st.tornado, st.t, { x: 0, z: 0 }), rain = st.loot.filter((l: any) => l.kind && l.frame === FRAME.WATER && !l.by && Math.hypot(l.x - mid.x, l.z - mid.z) < 130);
    const chest = rain.find((l: any) => l.kind === LOOT.CHEST);
    expect(chest?.deep).toBe(true);
    expect(rain.filter((l: any) => l.kind === LOOT.BARREL && !l.deep).length).toBe(2);
    for (const l of rain) { const d = Math.hypot(l.x - mid.x, l.z - mid.z); expect(d).toBeGreaterThan(TORNADO.ring.from - 14); expect(d).toBeLessThan(TORNADO.ring.to + 14); }
    for (i = 0; i < 60 * 6; i++) r.step({ a: idle() });
    expect(st.hp[a.slot]).toBeGreaterThan(0); expect(a.y).toBeLessThan(2);
  });
  it('has taken the ship from about her crew: her picture, a moment late, pushes nobody any more', () => {
    const { r, a } = out(), was = { ...r.room.pose };
    r.cheat('a', { tornado: 60 });
    for (let i = 0; i < 60 * 50 && a.frame === FRAME.SHIP; i++) { Object.assign(was, r.room.pose); expect(stillThere(was, r.room.state.ship)).toBe(true); r.step({ a: idle() }); }
    expect(a.frame).toBe(FRAME.WATER);
    // Where she was they would be pushed out of her side.
    expect(shove(r.room.ship, was, 0, { ...plain(a) }, r.room.sea.height(a.x, a.z))).toBe(true);
    expect(stillThere(was, r.room.state.ship)).toBe(false);
    // A ship under way is only a little ahead of her picture.
    expect(stillThere({ x: 0, z: 0 }, { x: 0, z: 6, flood: 0.4 })).toBe(true); expect(stillThere({ x: 0, z: 0 }, { x: 0, z: 0, flood: 2 })).toBe(false);
  });
  it('is told of once, with the place where it stands, however long it stays and whatever it does', () => {
    const { r, st } = out(), seen = (): any[] => r.sent.filter((s) => s.type === 'news' && s.m.id === 'tornado-seen');
    r.cheat('a', { tornado: 60 });
    const at = { x: st.tornado.x, z: st.tornado.z };
    for (let i = 0; i < 60 * 40 && !st.tornado.held; i++) r.step({ a: idle() });
    for (let i = 0; i < 60 * 9; i++) r.step({ a: idle() });
    expect(seen().length).toBe(1); expect(seen()[0].m).toMatchObject(at);
  });
  it.each([[0, true], [0.8, true], [-0.8, true], [2, true], [3.1, true], [0, false]])('Bo, sailing, with one coming down %f off the bow, sees it: %s', (g, sees) => {
    const { r, st } = out({ sail: 1, speed: 6 });
    r.room.bo.sail(r.room.sim.heading, false); if (!sees) r.room.bo.tornado = undefined;
    const { sim } = r.room, h = sim.heading; sim.heading = h + g; r.cheat('a', { tornado: 200 }); sim.heading = h; r.step();
    let near = Infinity; for (let i = 0; i < 60 * 45; i++) { r.step({ a: idle() }); near = Math.min(near, far(st)); }
    if (!sees) return expect(near).toBeLessThan(TORNADO.takes + 1);
    expect(near).toBeGreaterThan(80);
    // And he has gone on with his voyage, not run back and forth before it.
    expect(Math.hypot(sim.x + 120, sim.z - 480)).toBeGreaterThan(200);
  });
  it('takes a raider that is led into it', () => {
    const { r, st } = out({ foe: { far: 60, bearing: 1.57, heading: 0 } });
    const f = r.room.battle.foes[0]; expect(f.sailing).toBe(true);
    r.cheat('a', { holdFire: true }); r.room.whirler.set(f.x + 30, f.z, 200); st.tornado.from = st.t - TORNADO.falls;
    let held = false; for (let i = 0; i < 60 * 25 && f.is; i++) { r.step({ a: idle() }); held ||= st.tornado.held === 2; }
    expect(held).toBe(true); expect(f.is).toBe(0);
  });
  /** A raider in its grip, and what befalls her there. */
  const gripped = (then: (r: TestRoom, f: any) => void): { r: TestRoom; f: any; st: any; drop: number } => {
    const { r, st } = out({ foe: { far: 60, bearing: 1.57, heading: 0 } }), f = r.room.battle.foes[0];
    r.cheat('a', { holdFire: true }); r.room.whirler.set(f.x + 30, f.z, 200); st.tornado.from = st.t - TORNADO.falls;
    for (let i = 0; i < 60 * 25 && st.tornado.held !== 2; i++) r.step({ a: idle() });
    for (let i = 0; i < 180; i++) r.step({ a: idle() });
    then(r, f);
    let drop = 0; for (let i = 0, was = f.pose.y; i < 60 * 9 && f.is; i++) { r.step({ a: idle() }); if (f.is) drop = Math.max(drop, was - f.pose.y); was = f.pose.y; }
    return { r, f, st, drop };
  };
  it.each([['has had enough and runs', (_: TestRoom, f: any) => { f.fled = true; f.away = 1e4; }], ['fills with water', (_: TestRoom, f: any) => { f.flood = 1; }]] as const)('breaks a raider who %s while it has her, and lets nobody vanish or fall out of the sky', (_, then) => {
    const { r, f, drop } = gripped(then);
    // Filling her in one step sets her a good metre lower.
    expect(f.is).toBe(0); expect(drop).toBeLessThan(1.5);
    expect(r.sent.filter((s) => s.type === 'broke').length).toBe(1);
  });
  it('has a raider who stands on our deck go over the side when it takes his ship, and not vanish later', () => {
    const { r, st } = out({ foe: { far: 24, bearing: 1.57, heading: 0 } }), f = r.room.battle.foes[0], man = f.crew.fencers.men[1];
    r.cheat('a', { holdFire: true }); r.room.whirler.set(f.x + 30, f.z, 200); st.tornado.from = st.t - TORNADO.falls;
    for (let i = 0; i < 60 * 25 && st.tornado.held !== 2; i++) r.step({ a: idle() });
    man.over = true; expect(f.crew.hp[1]).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) r.step({ a: idle() });
    expect(f.is).toBe(1); expect(f.crew.hp[1]).toBeLessThanOrEqual(0); expect(f.crew.hp[2]).toBeGreaterThan(0);
  });
  it('breaks our own ship too if she fills with water up there', () => {
    const { r, a, st } = out(); r.cheat('a', { tornado: 60 });
    for (let i = 0; i < 60 * 40 && !st.tornado.held; i++) r.step({ a: idle() });
    for (let i = 0; i < 180; i++) r.step({ a: idle() });
    r.room.sim.flood = 1;
    for (let i = 0; i < 60 * 9 && a.frame === FRAME.SHIP; i++) r.step({ a: idle() });
    expect(r.sent.filter((s) => s.type === 'broke').length).toBe(1); expect(a.frame).toBe(FRAME.WATER); expect(st.hp[a.slot]).toBeGreaterThan(0);
  });
  // The tightest places it may stand in: as near as it is let to every rock, island and the edge of the world.
  const edge = (o: object): boolean => !('r' in o);
  const tight = [...ROCKS.map((o) => ({ ...o, name: `rock ${o.x} ${o.z}` })), ...ISLANDS, { x: 0, z: 0, name: 'the edge' }].map((o) => {
    let at: { x: number; z: number } | undefined;
    for (let g = 0; g < 6.28 && !at; g += 0.4) for (let r = edge(o) ? WORLD_RADIUS : 0; !at && r >= 0 && r <= WORLD_RADIUS; r += edge(o) ? -1 : 1) { const x = o.x + Math.sin(g) * r, z = o.z + Math.cos(g) * r; if (Whirler.open(x, z)) at = { x, z }; }
    return [o.name, at!, o] as const;
  });
  it.each(tight)('throws nobody and nothing on to rock or land, nor out of the world, by %s', (_, w, o) => {
    const g = Math.atan2(o.x - w.x, o.z - w.z), { r, a, st } = out({ at: [w.x + Math.sin(g) * 20, w.z + Math.cos(g) * 20, g] }, { seed: 4 });
    const b = r.join('b', { hero: 1 }); r.cheat('b', { place: [0, r.room.ship.deck, 2] }); r.cheat('a', { place: [0, r.room.ship.deck, -2] });
    r.room.haul.stow([LOOT.CHEST, LOOT.COFFER, LOOT.BARREL, LOOT.BARREL, LOOT.SILVER]);
    r.room.whirler.set(w.x, w.z, 300); st.tornado.from = st.t - TORNADO.falls; st.tornado.vx = st.tornado.vz = 0;
    // From one step to the next nobody is anywhere else than they were: they are thrown from just where they stood.
    const eye = (p: any): any => (p.frame === FRAME.SHIP ? shipToWorld(r.room.pose, p.x, p.y, p.z, { x: 0, y: 0, z: 0 }) : { x: p.x, y: p.y + r.room.sea.height(p.x, p.z), z: p.z });
    let i = 0, from: any[] = [], leap = 0; for (; i < 60 * 12 && a.frame === FRAME.SHIP; i++) { from = [a, b].map(eye); r.step({ a: idle(), b: idle() }); if (a.frame === FRAME.WATER) for (const [k, p] of [a, b].entries()) { const e = eye(p); leap = Math.max(leap, Math.hypot(e.x - from[k].x, e.y - from[k].y, e.z - from[k].z)); } }
    expect(leap).toBeLessThan(0.75);
    expect(a.frame).toBe(FRAME.WATER); expect(b.frame).toBe(FRAME.WATER);
    const was = [a, b].map((p) => ({ x: p.x, z: p.z }));
    let deep = 0;
    for (i = 0; i < 60 * 12; i++) {
      r.step({ a: idle(), b: idle() });
      for (const [k, p] of [a, b].entries()) {
        expect(p.frame).toBe(FRAME.WATER); expect(inRock({ x: p.x, y: 0, z: p.z })).toBe(false); expect(Math.hypot(p.x, p.z)).toBeLessThan(WORLD_RADIUS);
        expect(Math.hypot(p.x - was[k].x, p.z - was[k].z)).toBeLessThan(0.3); was[k] = { x: p.x, z: p.z }; deep = Math.min(deep, p.y);
      }
    }
    // They go under, and are up again before their breath is short, without a key touched.
    expect(deep).toBeGreaterThan(-4.5); expect(a.y).toBeGreaterThan(-1.6); expect(b.y).toBeGreaterThan(-1.6);
    for (const l of st.loot) if (l.kind && l.frame === FRAME.WATER) { expect(inRock({ x: l.x, y: 0, z: l.z })).toBe(false); expect(Math.hypot(l.x, l.z)).toBeLessThan(WORLD_RADIUS); }
    expect(st.hp[a.slot]).toBeGreaterThan(0); expect(st.hp[b.slot]).toBeGreaterThan(0);
  });
  it('is followed by the next ship, which Bo truly sails to whoever swims, and the compass leads to the chests', () => {
    const { r, a, st } = out({}, { mates: 1 }); r.cheat('a', { tornado: 40 });
    for (let i = 0; i < 60 * 40 && !st.tornado.held; i++) r.step({ a: idle() });
    // However long it might have stayed, it goes once it has had our ship.
    expect(st.tornado.until).toBeGreaterThan(st.t + 100);
    while (a.frame === FRAME.SHIP) r.step({ a: idle() });
    const off = (): number => Math.hypot(st.ship.x - a.x, st.ship.z - a.z), g: Goal = { title: '', text: '', x: 0, z: 0, place: '' };
    expect(astray(a.frame, a, r.room.pose, 0, g, true)).toBe(true); expect(g.title).toContain('next ship'); expect(g.text).toContain('sails her to you');
    expect(off()).toBeGreaterThan(100); for (let i = 0; i < 60 * 45 && off() > 15 && a.frame === FRAME.WATER; i++) r.step({ a: idle() });
    expect(off()).toBeLessThan(16);
    const at = (x: number, kind: number, deep = false): any => ({ kind, by: 0, deep, frame: FRAME.WATER, x, y: 0, z: 0 }), loot = [at(120, LOOT.CHEST, true), at(20, LOOT.BARREL), at(60, LOOT.COFFER, true), at(10, LOOT.PLANKS)];
    expect([...nearestAfloat(loot, { x: 0, z: 0 }, new Int8Array(3), [0, 2])]).toEqual([2, 0, 3]);
    expect([...nearestAfloat(loot, { x: 0, z: 0 }, new Int8Array(3))]).toEqual([3, 1, -1]);
  });
  it('has Bo fetch the friend who is still in the sea when somebody else has woken aboard with F', () => {
    const { r, a, st } = out({}, { mates: 1 }), b = r.join('b', { hero: 5 }); r.cheat('a', { tornado: 40 });
    for (let i = 0; i < 60 * 60 && (a.frame === FRAME.SHIP || b.frame === FRAME.SHIP); i++) r.step({ a: idle(), b: idle() });
    expect(b.frame).toBe(FRAME.WATER);
    r.run(2, { a: idle(), b: idle() });
    for (let i = 0; i < 60 * 5 && a.frame !== FRAME.SHIP; i++) r.step({ a: idle({ buttons: i ? BTN.USE : 0 }), b: idle() });
    expect(a.frame).toBe(FRAME.SHIP); expect(b.frame).toBe(FRAME.WATER); expect(Math.hypot(st.ship.x - b.x, st.ship.z - b.z)).toBeGreaterThan(100);
    for (let i = 0; i < 60 * 60 && b.frame !== FRAME.SHIP; i++) r.step({ a: idle(), b: idle() });
    expect(b.frame).toBe(FRAME.SHIP); expect(st.hp[b.slot]).toBeGreaterThan(0);
  });
  it('never wanders near an island, and lets a ship at anchor lie', () => {
    let steps = 0, way = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { r, st } = out({ anchor: 1 }, { seed }); const p = { x: 0, z: 0 };
      for (let k = 0, g = seed; k < 40; k++, g += 1.7) { const x = Math.sin(g) * (100 + k * 14), z = Math.cos(g) * (100 + k * 14); if (Whirler.open(x, z)) { r.room.whirler.set(x, z, 200); break; } }
      st.storm = 1; const from = { x: st.tornado.x, z: st.tornado.z };
      for (let i = 0; i < 60 * 150; i++) { st.t += 1 / 60; r.room.whirler.step(1 / 60); if (i % 30) continue; expect(st.tornado.from).toBeGreaterThan(0); tornadoAt(st.tornado, st.t, p); steps++; way = Math.max(way, Math.hypot(p.x - from.x, p.z - from.z)); expect(Whirler.open(p.x, p.z), `${p.x} ${p.z}`).toBe(true); }
    }
    expect(steps).toBeGreaterThan(1000); expect(way).toBeGreaterThan(80);
  });
  it('comes only in a storm, one at a time, and not in every storm', () => {
    let storms = 0, came = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const { r, st } = out({}, { seed }), w = r.room.whirler; w.natural = true;
      st.front.from = st.t + 1; st.front.holds = 130; storms++;
      let seen = false;
      for (let i = 0; i < 60 * 260; i++) { st.t += 1 / 60; const age = st.t - st.front.from; st.storm = age < 0 ? 0 : Math.min(1, age / 80) * Math.max(0, Math.min(1, (290 - age) / 80)); w.step(1 / 60); if (st.tornado.from && !seen) { seen = true; came++; expect(st.storm).toBeGreaterThan(0.6); const d = far(st); expect(d).toBeGreaterThan(250); expect(d).toBeLessThan(400); } }
    }
    expect(came).toBeGreaterThan(3); expect(came).toBeLessThan(storms);
  });
});
