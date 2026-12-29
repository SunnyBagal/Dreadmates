import { describe, expect, it } from 'vitest';
import {
  BTN, DT, FRAME, LOAD, PLAYER, SHIPS, STATION, aboardAt, deckHeight, floorAt, grabsHull, hullHalfWidth, stepPlayer, type PlayerInput, type PlayerState, type ShipDef,
} from '@dreadmates/shared';

const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, ...o });
const climber = (o: Partial<PlayerState>): PlayerState => ({
  frame: FRAME.SHIP, x: 0, y: PLAYER.float, z: 0, vx: 0, vy: 0, vz: 0, grounded: false, station: STATION.CLIMB_HULL, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, ...o,
});
/** Points all the way round the hull, as far off as a swimmer is kept. */
function* round(d: ShipDef): Generator<{ x: number; z: number }> {
  for (let z = d.stern + 0.05; z < d.bow; z += 0.15) for (const s of [1, -1]) yield { x: s * (hullHalfWidth(d, z) + 0.4), z };
  for (let x = -1.8; x <= 1.8; x += 0.3) yield { x, z: d.stern - 0.4 };
  for (const x of [-0.3, 0, 0.3]) yield { x, z: d.bow + 0.4 };
}

describe.each(SHIPS)('climbing the side of the $name', (d) => {
  const at = { x: 0, z: 0 };
  it('takes hold anywhere along the hull when you swim at it, or hold Space, and not when you swim away', () => {
    for (const p of round(d)) {
      const q = { ...p, y: PLAYER.float }, where = `${p.x.toFixed(2)}, ${p.z.toFixed(2)}`;
      aboardAt(d, p.x, p.z, at);
      const far = Math.hypot(at.x - p.x, at.z - p.z), dx = (at.x - p.x) / far, dz = (at.z - p.z) / far;
      expect(grabsHull(d, q, dx, dz, false), where).toBe(true);
      expect(grabsHull(d, q, 0, 0, true), where).toBe(true);
      expect(grabsHull(d, q, 0, 0, false), where).toBe(false);
      expect(grabsHull(d, q, -dx, -dz, true), where).toBe(false);
    }
    expect(grabsHull(d, { x: d.beam + 2, y: PLAYER.float, z: d.widest }, -1, 0, true)).toBe(false);
  });
  it('has you standing on deck in under two seconds from anywhere, chest in arms or not, and never jumps', () => {
    for (const load of [LOAD.NONE, LOAD.CHEST]) for (const from of round(d)) {
      const p = climber({ ...from, load }), where = `${from.x.toFixed(2)}, ${from.z.toFixed(2)}`;
      let steps = 0;
      while (!p.grounded && steps < 120) {
        const q = { ...p };
        stepPlayer(d, p, input({ mz: 1, yaw: from.x > 0 ? -Math.PI / 2 : Math.PI / 2 }), DT);
        expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z), where).toBeLessThan(Math.max(0.1, Math.hypot(q.vx, q.vy - 0.3, q.vz) * DT + 0.1));
        if (p.station) expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z), where).toBeLessThan(0.1);
        steps++;
      }
      expect(steps, where).toBeLessThan(120);
      expect(p.station).toBe(STATION.NONE);
      expect(p.load).toBe(load);
      expect(p.y, where).toBeCloseTo(floorAt(d, p.x, p.z, p.y), 5);
      expect(p.y, where).toBeGreaterThan(d.deck - 0.01);
      expect(Math.abs(p.x), where).toBeLessThan(hullHalfWidth(d, p.z) - 0.4);
      // And from there you can walk: nothing holds you where you landed.
      let best = 0;
      for (let k = 0; k < 8; k++) { const q = { ...p }; for (let i = 0; i < 40; i++) stepPlayer(d, q, input({ mz: 1, yaw: k * Math.PI / 4 }), DT); best = Math.max(best, Math.hypot(q.x - p.x, q.z - p.z)); }
      expect(best, where).toBeGreaterThan(1);
    }
  });
  it('keeps your way clear of the planking until you are over the rail', () => {
    for (const from of round(d)) {
      const p = climber(from);
      while (p.station) {
        stepPlayer(d, p, input({ mz: 1 }), DT);
        if (p.y < deckHeight(d, p.z) + d.rail - 0.1 && p.z > d.stern && p.z < d.bow) expect(Math.abs(p.x)).toBeGreaterThan(hullHalfWidth(d, p.z) + 0.05);
      }
    }
  });
  it('lets go if you pull back with S, and drops you in the water', () => {
    const p = climber({ x: d.beam + 0.4, z: d.widest });
    for (let i = 0; i < 20; i++) stepPlayer(d, p, input({ mz: 1 }), DT);
    expect(p.y).toBeGreaterThan(0);
    for (let i = 0; i < 90; i++) stepPlayer(d, p, input({ mz: -1, yaw: -Math.PI / 2 }), DT);
    expect(p.station).toBe(STATION.NONE);
    expect(p.y).toBeLessThan(-0.9);
    expect(p.held & BTN.JUMP).toBe(0);
  });
});

describe.each(SHIPS)('walking the $name', (d) => {
  it('slides round the corner of anything solid instead of catching on it', () => {
    for (const s of d.solids) {
      if (s.bot < d.deck - 1 || s.x1 - s.x0 > 1.5 || Math.max(s.top0, s.top1) < d.deck + 0.6) continue;
      // Walk straight at each corner, a hand's breadth in from the edge you would brush past.
      for (const [x, z, yaw] of [[s.x1 + 0.23, s.z0 - 0.8, 0], [s.x0 - 0.23, s.z0 - 0.8, 0], [s.x1 + 0.23, s.z1 + 0.8, Math.PI], [s.x0 - 0.23, s.z1 + 0.8, Math.PI]]) {
        const y = floorAt(d, x, z, d.deck + 0.3), p = climber({ x, y, z, station: 0, grounded: true });
        // Only where there is room to pass, and a level floor to do it on.
        const clear = (px: number, pz: number) => Math.abs(px) < hullHalfWidth(d, pz) - 0.55 && !d.solids.some((o) => o !== s && o.bot < y + 1.6 && Math.max(o.top0, o.top1) > y + 0.3 && px > o.x0 - 0.35 && px < o.x1 + 0.35 && pz > o.z0 - 0.35 && pz < o.z1 + 0.35);
        const out = x > (s.x0 + s.x1) / 2 ? 0.09 : -0.09, dir = Math.cos(yaw);
        let room = true;
        for (let k = 0; k <= 16; k++) if (!clear(x + out, z + dir * k * 0.1) || !clear(x, z + dir * k * 0.1) || Math.abs(floorAt(d, x + out, z + dir * k * 0.1, y) - y) > 0.01) room = false;
        if (!room) continue;
        for (let i = 0; i < 40; i++) stepPlayer(d, p, input({ mz: 1, yaw }), DT);
        expect(Math.abs(p.z - z), `${x.toFixed(2)}, ${z.toFixed(2)}`).toBeGreaterThan(1.6);
      }
    }
  });
});
