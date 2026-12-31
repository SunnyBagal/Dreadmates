import { describe, expect, it } from 'vitest';
import { BTN, DT, FRAME, PLAYER, RAIDER, SHIPS, STATION, deckHeight, onSprit, overSprit, rng, spritTop, stepPlayer, type PlayerState } from '@dreadmates/shared';
import { deckOf } from '../../server/src/brain/way.ts';
import { TestRoom, idle } from './room.ts';

const all = [...SHIPS, RAIDER];
const at = (over: Partial<PlayerState>): PlayerState => ({ frame: FRAME.SHIP, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, station: STATION.NONE, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, ...over });
/** A step, which must never move anybody more than 10 cm beyond their own walking, across or up. */
function step(d: (typeof SHIPS)[number], p: PlayerState, i: Parameters<typeof idle>[0]): void {
  if (d === RAIDER) p.frame = FRAME.FOE;
  // Their own walking is what they had or what they are left with: a wall may have stopped them within the step.
  const { x, y, z } = p, was = Math.hypot(p.vx, p.vy, p.vz) * DT; stepPlayer(d, p, idle(i), DT);
  const by = Math.max(Math.hypot(p.x - x, p.z - z), Math.abs(p.y - y)), own = Math.hypot(p.vx, p.vy, p.vz) * DT;
  expect(by, `${d.name} ${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`).toBeLessThan(Math.max(was, own) + 0.105);
}

describe('the bowsprit', () => {
  it('is reached by a jump over the bow, walked to its tip and back, on every ship that has one', () => {
    for (const d of all) {
      const z = d.bow - 1.6, p = at({ y: deckHeight(d, z), z, x: 0.12 });
      let n = 0;
      // Not quite straight, as nobody is.
      while (p.z < d.bow + d.sprit.out - 0.4 && n++ < 900) { step(d, p, { mz: 1, yaw: 0.09, buttons: n < 40 ? BTN.JUMP : 0 }); expect(p.y).toBeGreaterThan(d.deck - 0.1); }
      expect(p.z, `${d.name} got no further`).toBeGreaterThan(d.bow + d.sprit.out - 0.5);
      expect(p.y).toBeCloseTo(spritTop(d, p.z), 1); expect(Math.abs(p.x)).toBeLessThan(0.15);
      // It is slower going than the deck.
      expect(Math.hypot(p.vx, p.vz)).toBeLessThan(PLAYER.walk * 0.7);
      for (n = 0; n < 90; n++) step(d, p, {}); expect(onSprit(d, p)).toBe(true);
      for (n = 0; p.z > d.bow - 1 && n < 900; n++) step(d, p, { mz: 1, yaw: Math.PI + 0.07 });
      for (n = 0; n < 60; n++) step(d, p, {});
      expect(p.y, d.name).toBeCloseTo(deckHeight(d, p.z), 1);
    }
  });
  it('is not walked on to by accident, nor by mates or boarders', () => {
    for (const d of all) {
      const p = at({ y: deckHeight(d, d.bow - 2), z: d.bow - 2 });
      for (let n = 0; n < 200; n++) step(d, p, { mz: 1 });
      expect(p.z, d.name).toBeLessThan(d.bow - 0.8);
      const net = deckOf(d);
      for (let i = 0; i < net.size; i++) if (net.y[i] === net.y[i]) expect(net.z(i)).toBeLessThan(d.bow - 0.8);
    }
  });
  it('lets go of whoever steps off its side, jumps from its end or is thrown off it, and the sea has them', () => {
    for (const level of [1, 2, 3, 4]) for (const how of ['left', 'right', 'end', 'blast']) {
      const r = new TestRoom({ seed: 3, level }), a = r.join('a'), { room } = r, d = room.ship;
      r.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 6, storm: 0.6, holdFire: true });
      const z = d.bow + d.sprit.out * (how === 'end' ? 0.85 : 0.5); Object.assign(a, { x: 0, z, y: spritTop(d, z), station: 0, grounded: true });
      r.run(1); expect(a.frame, `${d.name} threw off one who stood still`).toBe(FRAME.SHIP); expect(a.grounded).toBe(true);
      if (how === 'blast') room.blast({ x: 0.6, y: spritTop(d, z) + 0.5, z });
      const i = how === 'end' ? idle({ mz: 1, buttons: BTN.JUMP }) : how === 'blast' ? idle() : idle({ mz: 1, yaw: how === 'left' ? Math.PI / 2 : -Math.PI / 2 });
      let n = 0; for (; a.frame === FRAME.SHIP && n < 300; n++) r.step({ a: i });
      expect(a.frame, `${d.name} ${how}`).toBe(FRAME.WATER); expect(n).toBeGreaterThan(15);
    }
  });
  it('never jerks anybody, wherever they fly at it from', () => {
    const dice = rng(8);
    for (const d of all) for (let k = 0; k < 500; k++) {
      const z = d.bow - 1.5 + dice() * (d.sprit.out + 2), p = at({ x: (dice() - 0.5) * 2, z, y: deckHeight(d, d.bow) + dice() * 4, vx: (dice() - 0.5) * 6, vy: (dice() - 0.7) * 8, vz: (dice() - 0.5) * 8, grounded: false }), yaw = dice() * 6.28;
      // The dice may put them half inside a rail or a mast. It is what comes after that counts.
      if (d === RAIDER) p.frame = FRAME.FOE;
      for (let n = 0; n < 10; n++) stepPlayer(d, p, idle({ yaw }), DT);
      for (let n = 0; n < 60 && p.y > -0.5; n++) step(d, p, { mz: 1, yaw, buttons: dice() < 0.05 ? BTN.JUMP : 0 });
      if (p.grounded && z > d.bow && overSprit(d, p.x, p.z)) expect(p.y).toBeCloseTo(spritTop(d, p.z), 0);
    }
  });
});
