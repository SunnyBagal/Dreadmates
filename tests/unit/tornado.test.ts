import { describe, expect, it } from 'vitest';
import { FRAME, LIFT, LOOT, SHIPS, Sea, TORNADO, drawn, holdAt, noTornado, shipPose, tornadoAt, tornadoForce } from '@dreadmates/shared';
import { Whirler } from '../../server/src/tornado.ts';
import { TestRoom, idle } from './room.ts';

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
  it('never wanders near an island, and lets a ship at anchor lie', () => {
    let steps = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { r, st } = out({ anchor: 1 }, { seed }); const p = { x: 0, z: 0 };
      for (let k = 0, g = seed; k < 40; k++, g += 1.7) { const x = Math.sin(g) * (100 + k * 14), z = Math.cos(g) * (100 + k * 14); if (Whirler.open(x, z)) { r.room.whirler.set(x, z, 200); break; } }
      for (let i = 0; i < 60 * 150; i++) { st.t += 1 / 60; r.room.whirler.step(1 / 60); if (i % 30) continue; tornadoAt(st.tornado, st.t, p); steps++; expect(Whirler.open(p.x, p.z), `${p.x} ${p.z}`).toBe(true); }
    }
    expect(steps).toBeGreaterThan(1000);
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
