import { describe, expect, it } from 'vitest';
import {
  BASKETS, BTN, COUNTER_AT, CUTTER, LOAD, DT, FRAME, HOARD_AT, ISLANDS, PIER, PLACES_ON, PLAYER, SHIPS, STATION, Sea, TRADER, TRADER_AT, ashoreFrom, berthOf, deckHeight, digSite, groundHeight, hopAshore, hullHalfWidth, inland, islandAt, islandInSight, keepAfloat, landFloor, rng, shelter, shipPose, siteCount, stepPlayer, stepShip,
  LOOT, SHOP, TIDE, goalIsle, wrapAngle, atTrader, shopWalls, walledAt,
  type PlayerInput, type PlayerState,
} from '@dreadmates/shared';

const ashore = (x: number, z: number, o: Partial<PlayerState> = {}): PlayerState => ({
  frame: FRAME.LAND, x, y: landFloor(x, z, 9, 9), z, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, ...o,
});
const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, ...o });
const blocked = (x: number, z: number): boolean => islandAt(x, z)!.posts.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + PLAYER.radius + 0.05)
  || islandAt(x, z)!.walls.some((b) => b.top > groundHeight(x, z) + PLAYER.step && x > b.x0 - PLAYER.radius && x < b.x1 + PLAYER.radius && z > b.z0 - PLAYER.radius && z < b.z1 + PLAYER.radius);

describe.each(ISLANDS)('$name', (isle) => {
  it('is nowhere too steep to walk', () => {
    let worst = 0;
    for (let x = -70; x < 70; x += 0.7) for (let z = -70; z < 70; z += 0.7) {
      const X = isle.x + x, Z = isle.z + z;
      if (inland(isle, X, Z) < 0) continue;
      worst = Math.max(worst, Math.hypot(groundHeight(X + 0.05, Z) - groundHeight(X - 0.05, Z), groundHeight(X, Z + 0.05) - groundHeight(X, Z - 0.05)) / 0.1);
    }
    expect(worst).toBeLessThan(1.05);
  });

  it('never skips: walking and jumping anywhere, no step moves you further than your own speed could', () => {
    const r = rng(isle.id + 5), skips: string[] = [];
    for (let k = 0; k < 900; k++) {
      const g = r() * 6.283, far = isle.r * 1.15 * Math.sqrt(r());
      // Half of them start by something solid or on the pier, where it is easiest to go wrong. Some drop in from above.
      const o = isle.posts[Math.floor(r() * isle.posts.length)], q = isle.piers.posts[Math.floor(r() * isle.piers.posts.length)];
      const w = isle.walls[Math.floor(r() * isle.walls.length)];
      const pick = r(), [x, z] = w && r() < 0.3 ? [w.x0 - 1 + r() * (w.x1 - w.x0 + 2), w.z0 - 1 + r() * (w.z1 - w.z0 + 2)] : pick < 0.35 ? [o.x + (r() - 0.5) * 5, o.z + (r() - 0.5) * 5] : pick < 0.6 && q ? [q.x + (r() - 0.5) * 6, q.z + (r() - 0.5) * 6] : [isle.x + Math.sin(g) * far, isle.z + Math.cos(g) * far];
      const p = ashore(x, z, { grounded: false });
      p.y = Math.max(-1, p.y) + r() * 2.5;
      let yaw = r() * 6.28;
      for (let i = 0; i < 150; i++) {
        if (i % 40 === 0) yaw += (r() - 0.5) * 3;
        const was = { ...p };
        stepPlayer(CUTTER, p, input({ mz: 1, yaw, buttons: i % 24 < 12 ? BTN.JUMP : 0 }), DT);
        const across = Math.hypot(p.x - was.x, p.z - was.z), up = p.y - was.y;
        if (across > 0.19 || up > 0.13 || up < Math.min(was.vy, 0) * DT - 0.105) skips.push(`${was.x.toFixed(2)},${was.y.toFixed(2)},${was.z.toFixed(2)} moved ${across.toFixed(2)} up ${up.toFixed(2)}`);
      }
    }
    expect(skips.length, skips.slice(0, 12).join('\n')).toBe(0);
  });

  it('replays to the identical result', () => {
    const r = rng(3), inputs = Array.from({ length: 2000 }, () => input({ mx: Math.round(r() * 2 - 1), mz: 1, yaw: r() * 6.28, buttons: r() < 0.05 ? BTN.JUMP : 0 }));
    const run = () => { const p = ashore(isle.x, isle.z); for (const i of inputs) stepPlayer(CUTTER, p, i, DT); return p; };
    expect(run()).toEqual(run());
  });

  it('can be crossed on foot from the landing to everywhere that matters', () => {
    const size = 0.5, n = 350, seen = new Uint8Array(n * n), key = (x: number, z: number) => Math.round((x - isle.x) / size + n / 2) * n + Math.round((z - isle.z) / size + n / 2);
    const sx = isle.quay.x - isle.side * (isle.pier ? 1 : 2.5), stack: [number, number][] = [[sx, isle.quay.z]];
    seen[key(sx, isle.quay.z)] = 1;
    while (stack.length) {
      const [x, z] = stack.pop()!, y = landFloor(x, z, 2, 2);
      for (const [a, b] of [[size, 0], [-size, 0], [0, size], [0, -size]]) {
        const X = x + a, Z = z + b, k = key(X, Z);
        // Where the sea falls some of it lies further out, and is walked to at low water.
        if (seen[k] || Math.hypot(X - isle.x, Z - isle.z) > (isle.shoals ? 84 : 68)) continue;
        const f = landFloor(X, Z, y, 0.6);
        if (f < (isle.shoals ? 0.8 - TIDE.drop : -1) || f - y > 0.45 || blocked(X, Z)) continue;
        seen[k] = 1;
        stack.push([X, Z]);
      }
    }
    const goals = [...BASKETS.filter((b) => islandAt(b.x, b.z) === isle), ...Array.from({ length: siteCount }, (_, i) => digSite(i)).filter((o) => o.isle === isle), ...PLACES_ON[isle.id], ...(isle.trader ? [COUNTER_AT] : []), ...(isle.lair ? [HOARD_AT, ...isle.lair.guards.map((g) => ({ x: isle.x + g.x, z: isle.z + g.z }))] : [])];
    expect(goals.length).toBeGreaterThan(0);
    for (const g of goals) { expect(blocked(g.x, g.z), JSON.stringify(g)).toBe(false); expect(seen[key(g.x, g.z)], JSON.stringify(g)).toBe(1); }
  });

  it.each(SHIPS)('keeps the $name out of the shallows and off the pier from every side', (d) => {
    for (let k = 0; k < 40; k++) {
      const g = (k / 40) * 6.283, s = { x: isle.x + Math.sin(g) * 130, z: isle.z + Math.cos(g) * 130, heading: g + Math.PI, speed: 9, flood: 0, wheel: 0, sail: 1, trim: 0, anchor: 0, pace: 1, turn: 0 };
      for (let i = 0; i < 30 * 60; i++) {
        const { x, z } = s;
        stepShip(d, s, i * DT, 0, DT);
        expect(Math.hypot(s.x - x, s.z - z)).toBeLessThan(0.7);
      }
      // Still afloat: nothing under her but water, all along the keel.
      for (const l of [-0.5, 0, 0.5]) expect(groundHeight(s.x + Math.sin(s.heading) * l * d.bow, s.z + Math.cos(s.heading) * l * d.bow)).toBeLessThan(d.keel);
      for (const b of isle.boxes) expect(s.x > b.x0 && s.x < b.x1 && s.z > b.z0 && s.z < b.z1).toBe(false);
    }
  });

  it.each(SHIPS)('has a berth the $name can lie in, with the shore in reach', (d) => {
    const b = berthOf(isle, d.beam), s = { ...b, heading: 0 };
    expect(keepAfloat(d, s)).toBe(false);
    expect(groundHeight(b.x, b.z)).toBeLessThan(d.keel);
    expect(shelter(b.x, b.z)).toBeLessThan(0.15);
    if (isle.pier) expect(landFloor(b.x - isle.side * (d.beam + 1.5), b.z + d.ladderZ, 9, 9)).toBe(PIER.top);
  });
});

describe('the stall', () => {
  const X = TRADER.x, Z = TRADER.z, go = (p: PlayerState, x: number, z: number, seconds: number) => { for (let i = 0; i < seconds * 60; i++) stepPlayer(CUTTER, p, input({ mz: 1, yaw: Math.atan2(x - p.x, z - p.z) }), DT); return p; };
  it.each([LOAD.CHEST, LOAD.BARREL, LOAD.POWDER])('lets you walk up the path with your arms full (%i), to the counter and no further', (load) => {
    const p = go(ashore(X + 24, Z + 1.5, { load }), COUNTER_AT.x, COUNTER_AT.z, 6);
    expect(atTrader(p.x, p.z)).toBe(true);
    go(p, TRADER_AT.x, TRADER_AT.z, 3);
    expect(p.x).toBeGreaterThan(X + SHOP.counter.x1 + PLAYER.radius - 0.02);
    expect(atTrader(p.x, p.z)).toBe(true); // Pressed right up against it, he still trades.
  });
  it('is open in front only: he does not trade through its walls, and nobody gets in through them', () => {
    for (let k = 0; k < 40; k++) {
      const g = (k / 40) * 6.283, p = ashore(X + 10.5 + Math.sin(g) * 7, Z + Math.cos(g) * 7);
      if (blocked(p.x, p.z)) continue;
      for (let i = 0; i < 300; i++) {
        stepPlayer(CUTTER, p, input({ mz: 1, yaw: g + Math.PI, buttons: i % 50 < 10 ? BTN.JUMP : 0 }), DT);
        const across = Math.abs(p.z - Z);
        // Never behind the counter, and wherever he trades there is no wall between you.
        expect(p.x > X + SHOP.x0 && p.x < X + SHOP.counter.x0 && across < SHOP.z1).toBe(false);
        if (atTrader(p.x, p.z)) expect(p.x > X + SHOP.x1 || (p.x > X + SHOP.counter.x1 && across < SHOP.z1 - SHOP.wall)).toBe(true);
      }
    }
  });
  it('has walls only just wider than the counter, and a canopy only just wider than those', () => {
    const { walls, roofs } = shopWalls(0, 0, 0), wide = Math.max(...walls.map((b) => b.z1)) - Math.min(...walls.map((b) => b.z0));
    expect(wide).toBeLessThan(4.5); expect(SHOP.x1 - SHOP.counter.x1).toBeLessThan(0.5);
    expect(roofs[0].z1 - roofs[0].z0 - wide).toBeLessThan(1);
    // Nothing stands between a customer and the counter.
    expect(walls.some((b) => b.x1 > SHOP.counter.x1 && b.z0 < SHOP.z1 - SHOP.wall && b.z1 > SHOP.z0 + SHOP.wall)).toBe(false);
  });
  it('stops a camera at its walls and its canopy, but not where a customer stands', () => {
    const g = groundHeight(COUNTER_AT.x, COUNTER_AT.z);
    expect(walledAt(COUNTER_AT.x, g + 1.6, COUNTER_AT.z)).toBe(false);
    for (const [x, up, z] of [[10.5, 1.6, SHOP.z1 - 0.05], [SHOP.x0 + 0.05, 1.6, 0], [10.5, 3, 0]]) expect(walledAt(X + x, g + up, Z + z)).toBe(true);
  });
});

describe('the lie of the land', () => {
  it('gives open water its full waves, and harbours almost none', () => {
    expect(shelter(0, 0)).toBe(1);
    const sea = new Sea().set(100, 1), b = berthOf(TRADER, 2.45);
    let most = 0;
    for (let i = 0; i < 400; i++) { sea.set(i, 1); most = Math.max(most, Math.abs(sea.height(b.x, b.z))); }
    expect(most).toBeLessThan(0.45);
  });
  it('knows which island you are looking at', () => {
    for (const a of ISLANDS) for (const b of ISLANDS) {
      if (a === b) continue;
      const p = berthOf(a, 2.45), yaw = Math.atan2(b.x - p.x, b.z - p.z);
      // Unless a nearer one stands in the way, or beside it.
      const far = Math.hypot(b.x - p.x, b.z - p.z);
      if (far > 880 || ISLANDS.some((c) => c !== b && Math.hypot(c.x - p.x, c.z - p.z) < far && Math.abs(wrapAngle(Math.atan2(c.x - p.x, c.z - p.z) - yaw)) < 0.6)) continue;
      expect(islandInSight(p.x, p.z, yaw)).toBe(b);
      expect(islandInSight(p.x, p.z, yaw + 0.3)).not.toBe(b);
    }
  });
  it('takes the island the gold mark is on from every berth, however far off and whatever lies before it', () => {
    for (const a of ISLANDS) for (const b of ISLANDS) {
      if (a === b) continue;
      const p = berthOf(a, 2.45), yaw = Math.atan2(b.x - p.x, b.z - p.z);
      expect(islandInSight(p.x, p.z, yaw + 0.03, b, a)).toBe(b);
      // Well to one side of it, the mark decides nothing.
      expect(islandInSight(p.x, p.z, yaw + 0.7, b, a)).toBe(islandInSight(p.x, p.z, yaw + 0.7, undefined, a));
      // And with no mark there, the island she is moored at hides none behind it.
      if (Math.hypot(b.x - p.x, b.z - p.z) < 900) expect(islandInSight(p.x, p.z, yaw, undefined, a)).not.toBe(a);
    }
  });
  it('still knows the island she is moored at when there is nothing behind it', () => {
    for (const a of ISLANDS) {
      const p = berthOf(a, 2.45), over = Array.from({ length: 63 }, (_, i) => islandInSight(p.x, p.z, i / 10, undefined, a));
      expect(over).toContain(a); expect(islandInSight(p.x, p.z, Math.atan2(a.x - p.x, a.z - p.z), a, a)).toBeDefined();
    }
  });
  it('sends the crew where the chest is, and with the chest to the trader', () => {
    const at = (o: object) => goalIsle([{ kind: LOOT.CHEST, by: 0, frame: FRAME.LAND, deep: true, x: 0, y: 0, z: 0, yaw: 0, ...o }] as never, 0), isle = digSite(0).isle;
    expect(at({})).toBe(isle); expect(at({ deep: false, x: isle.x, z: isle.z })).toBe(isle);
    expect(at({ by: 2 })).toBe(TRADER); expect(at({ frame: FRAME.SHIP, deep: false })).toBe(TRADER); expect(at({ frame: FRAME.WATER })).toBeUndefined();
  });
  it('hardly slows you to carry a chest or a barrel, and knocked out you go nowhere', () => {
    const far = (o: Partial<PlayerState>) => { const s = digSite(1), p = ashore(s.x, s.z, o); for (let i = 0; i < 60; i++) stepPlayer(CUTTER, p, input({ mz: 1, yaw: 2.2 }), DT); return Math.hypot(p.x - s.x, p.z - s.z); };
    for (const load of [LOAD.CHEST, LOAD.CRATE, LOAD.BARREL, LOAD.POWDER]) expect(far({ load }) / far({})).toBeCloseTo(0.9, 1);
    expect(far({ station: STATION.DOWN })).toBeLessThan(0.01);
  });
});

describe.each(SHIPS)('stepping off the $name at a pier', (d) => {
  it('is offered along the rail, and always lands on something dry', () => {
    const sea = new Sea();
    for (const isle of ISLANDS.filter((i) => i.pier)) for (const heading of [0, Math.PI]) {
      let offered = 0;
      for (let z = d.stern + 0.6; z < d.bow - 0.6; z += 0.2) for (const t of [3, 11, 27]) {
        const pose = shipPose(d, { ...berthOf(isle, d.beam), heading, speed: 0, flood: 0 }, 0, sea.set(t, 1), { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 });
        // The island lies on this side of her.
        const side = -isle.side * Math.cos(heading), p = ashore(side * (hullHalfWidth(d, z) - 0.7), z);
        p.frame = FRAME.SHIP; p.y = deckHeight(d, z);
        const l = ashoreFrom(d, pose, p, side * Math.PI / 2);
        if (!l) continue;
        offered++;
        hopAshore(pose, p, l.side);
        for (let i = 0; i < 180; i++) stepPlayer(d, p, input({}), DT);
        expect(p.grounded, `${isle.name} z ${z.toFixed(1)}`).toBe(true);
        expect(p.y, `${isle.name} z ${z.toFixed(1)}`).toBeGreaterThan(0.8);
      }
      expect(offered).toBeGreaterThan(20);
    }
  });
});
