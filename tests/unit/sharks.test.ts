import { describe, expect, it } from 'vitest';
import { BTN, FIN, FRAME, HP, ISLANDS, ITEM, SHARK, SHARKS, WRECKS, rng, seaBed, type PlayerInput } from '@dreadmates/shared';
import { Sharks } from '../../server/src/sharks.ts';
import { TestRoom, idle } from './room.ts';

/** Somebody at sea with a shark `far` metres off, coming to look. */
function meet(at: [number, number, number] = [500, -8, 500], far = 40, seed = 3) {
  const r = new TestRoom({ seed }), p = r.join('a'), st = r.room.state, sharks: Sharks = r.room.sharks;
  (sharks as any).random = rng(seed);
  r.cheat('a', { water: at });
  sharks.calm = true;
  if (!sharks.come(p, far)) throw new Error('no room for one');
  r.room.diving.air.fill(1e6);
  return { r, p, st, sharks, s: st.sharks[0] };
}

describe('sharks', () => {
  it('are met on few dives, and never by anyone aboard, ashore or in the shallows', () => {
    const count = (place: (r: TestRoom) => void, seed: number): number => {
      const r = new TestRoom({ seed }), sharks: Sharks = (r.join('a'), r.room.sharks);
      (sharks as any).random = rng(seed); place(r);
      for (let n = 0; n < 60 * 60; n++) sharks.step(1 / 60);
      return sharks.about;
    };
    const isle = ISLANDS[1];
    let open = 0, wreck = 0, safe = 0;
    for (let seed = 1; seed <= 60; seed++) {
      open += count((r) => r.cheat('a', { water: [500, -8, 500] }), seed) ? 1 : 0;
      wreck += count((r) => r.cheat('a', { water: [WRECKS[0].x + 12, -10, WRECKS[0].z] }), seed) ? 1 : 0;
      safe += count((r) => { if (seed % 3 === 0) r.cheat('a', { water: [isle.x - isle.r - 6, -1.3, isle.z] }); if (seed % 3 === 1) r.cheat('a', { land: [isle.x, isle.z] }); }, seed);
    }
    // A minute in open water, twelve seconds of it free.
    expect(open).toBeLessThan(18); expect(wreck).toBeGreaterThan(open); expect(wreck).toBeLessThan(45); expect(safe).toBe(0);
  });
  it('go round you for a while, stop and face you, and only then come', () => {
    const { r, s, st, p } = meet(), seen: number[] = [];
    let t = 0, bit = 0, turned = 0;
    while (t < 60 && !bit) { r.step(); t += 1 / 60; if (seen.at(-1) !== s.act) seen.push(s.act); if (s.act === SHARK.TURN) turned += 1 / 60; if (st.hp[p.slot] < HP.full) bit = t; }
    expect(seen.slice(0, 4)).toEqual([SHARK.CRUISE, SHARK.CIRCLE, SHARK.TURN, SHARK.RUSH]);
    expect(bit).toBeGreaterThan(10); expect(turned).toBeGreaterThan(1.2);
  });
  it.each(Array.from({ length: 12 }, (_, i) => i + 1))('take a mouthful at a time, seconds apart, and even someone who does nothing lives through it (%i)', (seed) => {
    const { r, st, p, s } = meet([500, -8, 500], 30, seed), bites: number[] = [];
    let hp = HP.full;
    // Once it has gone nothing more can happen: no other comes in these waters.
    for (let n = 0; n < 60 * 80 && s.act !== SHARK.GONE; n++) { r.step(); if (st.hp[p.slot] < hp) { expect(hp - st.hp[p.slot]).toBe(SHARKS.bite); hp = st.hp[p.slot]; bites.push(n / 60); } }
    expect(hp).toBeGreaterThan(25); expect(s.act).toBe(SHARK.GONE); expect(bites.length).toBeGreaterThan(0);
    for (let k = 1; k < bites.length; k++) expect(bites[k] - bites[k - 1]).toBeGreaterThan(5);
  });
  it('miss a swimmer who goes aside when they turn', () => {
    let bites = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const { r, st, p, s } = meet([500, -8, 500], 30, seed);
      for (let n = 0; n < 60 * 60 && s.act !== SHARK.GONE; n++) {
        const away = Math.atan2(p.x - s.x, p.z - s.z) + Math.PI / 2, i: PlayerInput = s.act === SHARK.RUSH || s.act === SHARK.TURN && n % 60 > 20 ? idle({ mz: 1, yaw: away }) : idle();
        r.step({ a: i });
      }
      bites += (HP.full - st.hp[p.slot]) / SHARKS.bite;
    }
    // Forty-eight rushes.
    expect(bites).toBeLessThan(5);
  });
  it('are turned by a blade in the face, and go for good when badly cut', () => {
    const { r, st, p, s, sharks } = meet();
    let acts = new Set<number>();
    for (let n = 0; n < 60 * 60 && s.act !== SHARK.GONE; n++) {
      const to = Math.atan2(s.x - p.x, s.z - p.z), near = Math.hypot(s.x - p.x, s.z - p.z) < 5.6; // A cut takes a moment to get there.
      r.step({ a: idle({ item: ITEM.SWORD, yaw: to, aimYaw: to, aimPitch: Math.atan2(s.y - p.y - 1.2, 3), buttons: near && s.act === SHARK.RUSH ? BTN.FIRE : 0, seen: Math.round(st.t * 60) & 0xffff }) });
      acts.add(s.act);
    }
    expect(st.hp[p.slot]).toBe(HP.full); expect(acts.has(SHARK.FLEE)).toBe(true); expect(s.hp).toBeLessThan(1); expect(sharks.about).toBe(0);
  });
  it('die when they are hit hard enough, and can be hit no more', () => {
    const { r, s, sharks } = meet();
    r.step();
    sharks.strike(0, 500, 0, 0, 0);
    expect(s.act).toBe(SHARK.DEAD);
    r.step();
    expect(sharks.sweep({ x: s.x, y: s.y + 3, z: s.z }, { x: s.x, y: s.y - 3, z: s.z }, 1)).toBeUndefined();
    r.run(16); expect(s.act).toBe(SHARK.GONE);
  });
  it('let you go once you are aboard, or in the shallows', () => {
    const { r, s } = meet([500, -8, 500], 20);
    r.cheat('a', { at: [490, 470, 0], anchor: 1 }); r.run(4); r.cheat('a', { place: [0, 2, 0] }); r.run(6);
    expect(s.act).toBe(SHARK.FLEE); r.run(26); expect(s.act).toBe(SHARK.GONE);
  });
  const shore = ISLANDS[1];
  it.each<[string, number, number, number]>([
    ['open water', 500, -2, 500], ['the deep', 500, -30, 500], ['inside a wreck', WRECKS[0].x, WRECKS[0].y + 0.3, WRECKS[0].z - 1], ['beside a wreck', WRECKS[1].x + 9, WRECKS[1].y + 1, WRECKS[1].z],
    ['off a beach to the west', shore.x - shore.r - 24, -6, shore.z], ['off a beach to the south', shore.x, -5, shore.z + shore.r + 26],
  ])('never swim through the ground, a wreck or the air, and never jump: %s', (_, ...at) => {
    // The worst of every step, looked at once at the end.
    let leap = 0, high = -Infinity, shallow = -Infinity, ground = Infinity, timbers = Infinity;
    for (let seed = 1; seed <= 5; seed++) {
      const { r, s } = meet(at, 34, seed), go = rng(seed);
      let x = s.x, y = s.y, z = s.z, yaw = 0;
      for (let n = 0; n < 60 * 40 && s.act !== SHARK.GONE; n++) {
        if (n % 90 === 0) yaw = go() * 6.28;
        r.step({ a: idle({ mz: n % 200 < 120 ? 1 : 0, yaw }) });
        if (s.act === SHARK.GONE) break;
        leap = Math.max(leap, Math.hypot(s.x - x, s.y - y, s.z - z)); x = s.x; y = s.y; z = s.z;
        const bed = seaBed(x, z);
        high = Math.max(high, y); shallow = Math.max(shallow, bed); ground = Math.min(ground, y - bed);
        for (const w of WRECKS) if (Math.hypot(x - w.x, z - w.z) < 8) timbers = Math.min(timbers, y - w.y);
      }
    }
    expect(leap).toBeGreaterThan(0); expect(leap).toBeLessThan(0.2);
    expect(high).toBeLessThanOrEqual(FIN + 1e-6); expect(shallow).toBeLessThan(-SHARKS.shoal + 0.01); expect(ground).toBeGreaterThan(0.3); expect(timbers).toBeGreaterThan(4);
  });
  it('take turns: two never rush at once', () => {
    const { r, st, sharks, p } = meet([500, -8, 500], 25);
    expect(sharks.come(p, 25)).toBe(true); expect(sharks.come(p, 25)).toBe(false);
    for (let n = 0; n < 60 * 40; n++) { r.step(); const [a, b] = st.sharks, on = (o: { act: number }) => o.act === SHARK.TURN || o.act === SHARK.RUSH; expect(on(a) && on(b)).toBe(false); }
    expect(st.hp[p.slot]).toBeGreaterThanOrEqual(0); expect(p.frame === FRAME.WATER || st.hp[p.slot] === 100).toBe(true);
  });
  it('leave castaways be until the next ship has come, and are not at them the moment she does', () => {
    const { r, st, p, s, sharks } = meet([500, -1.22, 500], 30);
    sharks.calm = false; (sharks as any).random = () => 0;
    for (let t = 0; t < 12; t += 1 / 60) r.step({ a: idle({ mz: 1 }) });
    expect(s.act).toBeGreaterThan(SHARK.GONE);
    r.cheat('a', { flood: 1 }); st.ship.flood = 1;
    let gone = 0, sank = 0;
    for (; sank < 90 && st.ship.flood >= 1; sank += 1 / 60) { r.step({ a: idle({ mz: 1 }) }); if (!sharks.about) gone ||= sank; else if (sank > 5) expect([SHARK.FLEE]).toContain(s.act); }
    expect(st.ship.flood).toBeLessThan(1); expect(p.frame).toBe(FRAME.WATER); expect(st.hp[p.slot]).toBe(HP.full);
    // Asked to come at every chance, none does for a while yet.
    for (let t = 0; t < 11; t += 1 / 60) { r.step({ a: idle({ mz: 1 }) }); expect(st.sharks.filter((q: any) => q.act !== SHARK.GONE && q.act !== SHARK.FLEE).length).toBe(0); }
  });
});
