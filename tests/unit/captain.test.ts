import { describe, expect, it } from 'vitest';
import { RAIDER, RIDE, wrapAngle } from '@dreadmates/shared';
import { CAPTAIN, MOOD } from '../../server/src/captain.ts';
import { FOE } from '../../server/src/foe.ts';
import { DT, TestRoom } from './room.ts';

/** Us under way on a straight course with our guns quiet, and a raider or two about. */
function chase(more: object = {}, speed = 6) {
  const room = new TestRoom({ seed: 4 }), a = room.join('a'), r = room.room;
  r.battle.fire = () => false; r.battle.patchAll();
  room.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed, foe: { far: 60, bearing: Math.PI / 2, heading: 0 }, ...more });
  const s = r.sim, sail = (seconds: number, each: (t: number) => void = () => {}) => {
    // Straight on and sound, whatever Bo and her guns have to say about it.
    for (let n = 0; n < seconds * 60; n++) { room.step(); s.heading = 0; s.speed = speed; s.flood = 0; r.battle.patchAll(); r.state.hp[a.slot] = 100; if (Math.hypot(s.x, s.z) > 300) { for (const f of r.battle.foes) { f.x -= s.x; f.z -= s.z; } s.x = s.z = 0; } each(n * DT); }
  };
  sail(0.1);
  const [f, g] = r.battle.foes, off = (o = f) => Math.hypot(o.x - s.x, o.z - s.z), abeam = (o = f) => Math.sign((o.x - s.x) * Math.cos(s.heading) - (o.z - s.z) * Math.sin(s.heading));
  return { room, r, a, s, f, g, sail, off, abeam };
}

describe("a raider's captain", () => {
  it('lies beside us at gun range, and fires her side together', () => {
    const w = chase();
    let n = 0, far = 0; const at: number[] = [];
    w.sail(60, (t) => { if (t > 10 && w.f.captain.mood === MOOD.BEAM) { n++; far += w.off(); } });
    expect(far / n).toBeGreaterThan(24); expect(far / n).toBeLessThan(62);
    for (const m of w.room.sent) if (m.type === 'fire' && m.m.ship) at.push(m.m.t);
    // Most of her shots have another within a second of them.
    const paired = at.filter((t, i) => at.some((o, j) => i !== j && Math.abs(o - t) < 1)).length;
    expect(at.length).toBeGreaterThan(5); expect(paired / at.length).toBeGreaterThan(0.6);
  });
  it('tries to get across our stern after a while', () => {
    const w = chase();
    let raked = false, near = 99, behind = false, sides = new Set<number>();
    w.sail(110, () => { near = Math.min(near, w.off()); if (w.f.captain.mood === MOOD.RAKE) raked = true; if (raked && Math.abs(w.f.x - w.s.x) < 8 && w.f.z < w.s.z - 8) behind = true; sides.add(w.abeam()); });
    expect(near).toBeGreaterThan(14); expect(raked).toBe(true); expect(behind).toBe(true); expect(sides.size).toBe(2);
  });
  it('turns away when she is badly holed, keeps off while they mend, and comes back; and not for ever', () => {
    const w = chase(); w.r.battle.holdFire = true;
    const maul = () => { w.f.hurts.hull = Math.min(w.f.hurts.hull, 0.5); for (let i = 0; i < 4; i++) w.f.hurts.strike(RAIDER.beam, i - 2, 0.5); };
    maul(); w.sail(1); expect(w.f.captain.mood).toBe(MOOD.AWAY);
    let far = 0; w.sail(CAPTAIN.away + 1, () => { far = Math.max(far, w.off()); });
    expect(far).toBeGreaterThan(80); expect(far).toBeLessThan(170); expect(w.f.hurts.open).toBeLessThan(3);
    expect(w.f.captain.mood).not.toBe(MOOD.AWAY);
    w.sail(35); expect(w.off()).toBeLessThan(75);
    // Once is all.
    w.f.hurts.hull = 0.1; for (const h of w.f.hurts.holes) h.open = false; w.f.captain.mood = MOOD.BEAM; maul(); w.sail(1);
    expect(w.f.captain.mood).not.toBe(MOOD.AWAY);
  });
  it('closes in on a ship in trouble', () => {
    const w = chase(); w.r.battle.holdFire = true; const was = w.r.battle.patchAll; w.r.battle.patchAll = () => { was.call(w.r.battle); w.r.state.hull = 0.2; };
    let n = 0, far = 0; w.sail(26, (t) => { if (t > 12 && w.f.captain.mood === MOOD.CLOSE) { n++; far += w.off(); } });
    expect(n).toBeGreaterThan(600); expect(far / n).toBeLessThan(CAPTAIN.range - 2);
  });
  it('hunts with a friend from both sides at once', () => {
    const w = chase({ foe2: { far: 75, bearing: Math.PI / 2, heading: 0 } }); w.r.battle.holdFire = true;
    let both = 0, n = 0; w.sail(90, (t) => { if (t > 35) { n++; if (w.abeam(w.f) !== w.abeam(w.g)) both++; } });
    expect([w.f.is, w.g.is]).toEqual([FOE.SAILING, FOE.SAILING]); expect(both / n).toBeGreaterThan(0.6);
  });
  it('turns her bow into the great wave, when he sees it in time, and is not rolled then', () => {
    let saved = 0, rolled = 0;
    for (let k = 0; k < 12; k++) {
      const w = chase(); w.r.battle.holdFire = true; w.sail(k * 0.11 + 0.02);
      // More or less side-on to it as it comes near. One caught so is rolled, and may lose her captain over the side.
      w.room.cheat('a', { swell: 0 }); w.sail(1.5); w.f.heading = Math.PI - 0.84;
      let best = 9; w.sail(6, () => { const d = w.r.state.swell.dir + Math.PI; best = Math.min(best, Math.abs(wrapAngle(w.f.heading - d))); });
      const hit = w.room.sent.some((m) => m.type === 'able' && m.m.k === 'rolled' && m.m.ship === 1);
      if (hit) rolled++; else { saved++; expect(best).toBeLessThan(RIDE.bow); }
    }
    expect(saved).toBeGreaterThan(0); expect(rolled).toBeGreaterThan(0);
  });
});
