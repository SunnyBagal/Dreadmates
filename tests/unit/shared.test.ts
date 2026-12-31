import { describe, expect, it } from 'vitest';
import {
  BTN, overSprit, CUTTER, DT, FRAME, PLAYER, SHIPS, STATION, Sea, WAVES, WAVE_COUNT, floorAt, holdHalfWidth, houseCeiling, HOUSE_DOOR, hullHalfWidth, inHouse, isClimbing, rng,
  TIDE, tideAt, shipPose, shipToWorld, stepPlayer, stepShip, waveAmplitude, waveBodyGLSL, worldToShip, type PlayerInput, type PlayerState,
} from '@dreadmates/shared';

const player = (o: Partial<PlayerState> = {}): PlayerState => ({
  frame: FRAME.SHIP, x: 0, y: CUTTER.deck, z: -2.2, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, ...o,
});
const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, ...o });

/** The sea's shader text, run as JavaScript. */
const shade = (): Function => new Function('px', 'pz', 'uAmp', 'uPhase', 'uSwell', 'uSwellHigh', 'uPit0', 'uPit1', 'uTide', `${waveBodyGLSL().replace(/float /g, 'let ').replace(/\b(sin|cos|sqrt|min|max|abs)\(/g, 'Math.$1(')}; return [ox, oy, oz, swell, swx, swz];`);

describe('waves', () => {
  it('the shader text gives the same surface as the game code', () => {
    const shader = shade();
    const r = rng(1), flat = { x: 0, y: 0, z: 0, w: 1 }, sea = new Sea(), out = { x: 0, y: 0, z: 0 };
    for (let n = 0; n < 500; n++) {
      sea.set(r() * 5000, r());
      const x = (r() - 0.5) * 2000, z = (r() - 0.5) * 2000;
      sea.displace(x, z, out);
      const g = shader(x, z, sea.amp, sea.phase, flat, 0, flat, flat, TIDE.drop * tideAt(sea.t));
      expect(g.slice(3)).toEqual([0, 0, 0]);
      expect(g[0]).toBeCloseTo(out.x, 4);
      expect(g[1]).toBeCloseTo(out.y, 4);
      expect(g[2]).toBeCloseTo(out.z, 4);
    }
  });
  it('never folds over itself, even in a full storm', () => {
    let steep = 0;
    for (let i = 0; i < WAVE_COUNT; i++) steep += waveAmplitude(i, 1) * WAVES[i].k;
    expect(steep).toBeLessThan(1);
  });
  it('finds the height above a point to within 2 cm in a storm', () => {
    const r = rng(2), sea = new Sea(), d = { x: 0, y: 0, z: 0 };
    let worst = 0;
    for (let n = 0; n < 2000; n++) {
      sea.set(r() * 1000, 1);
      const x = r() * 500, z = r() * 500;
      sea.displace(x, z, d);
      worst = Math.max(worst, Math.abs(sea.height(x + d.x, z + d.z) - d.y));
    }
    expect(worst).toBeLessThan(0.02);
  });
});

describe.each(SHIPS)('ship: $name', (D) => {
  it('converts to ship space and back exactly', () => {
    const sea = new Sea().set(40, 1), pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
    shipPose(D, { x: 30, z: -80, heading: 2.2, speed: 8, flood: 0 }, 0.2, sea, pose);
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    shipToWorld(pose, 1.5, 2.2, -7, a);
    worldToShip(pose, a.x, a.y, a.z, b);
    expect(b.x).toBeCloseTo(1.5, 9); expect(b.y).toBeCloseTo(2.2, 9); expect(b.z).toBeCloseTo(-7, 9);
  });
  it('stays put at anchor and sails once the anchor is up and sail is set', () => {
    const s = { x: 0, z: 0, heading: 0.5, speed: 0, flood: 0, wheel: 0, sail: 1, trim: 0, anchor: 1, pace: 1, turn: 0 };
    for (let i = 0; i < 600; i++) stepShip(D, s, i * DT, 0, DT);
    expect(Math.hypot(s.x, s.z)).toBeLessThan(0.01);
    s.anchor = 0;
    // Not so long that the quickest of them meets a rock.
    for (let i = 0; i < 900; i++) stepShip(D, s, i * DT, 0, DT);
    expect(s.speed).toBeGreaterThan(5);
  });
  it('drives like a car: W gathers speed, letting go runs on, S brakes and then goes astern', () => {
    const s = { x: 0, z: 0, heading: 2.4, speed: 0, flood: 0, wheel: 0, sail: 1, trim: 0, anchor: 0, pace: 1, turn: 0 };
    const run = (seconds: number, pace: number) => { s.pace = pace; for (let i = 0; i < seconds * 60; i++) stepShip(D, s, i * DT, 0, DT); return s.speed; };
    const fast = run(14, 1);
    expect(fast).toBeGreaterThan(D.handling.top * 0.7);
    const easy = run(20, 0);
    expect(easy).toBeLessThan(fast * 0.7); expect(easy).toBeGreaterThan(1); // Still sailing, so you can leave the wheel and fight.
    run(14, 1);
    expect(run(fast / D.handling.brake + 0.1, -1)).toBeLessThanOrEqual(0.01);
    expect(run(8, -1)).toBeLessThan(-1.5);
    s.sail = 0; run(30, 0);
    expect(Math.abs(s.speed)).toBeLessThan(0.1);
  });
  it('steers only while you hold the key, and the pedals spring back too', () => {
    const helm = D.stations.find((s) => s.id === STATION.HELM)!, p = player({ x: helm.x, y: helm.y, z: helm.z, station: helm.id });
    for (let i = 0; i < 40; i++) stepPlayer(D, p, input({ mx: 1, mz: 1 }), DT);
    expect(p.ctl).toBe(1); expect(p.ctl2).toBe(1);
    for (let i = 0; i < 30; i++) stepPlayer(D, p, input(), DT);
    expect(p.ctl).toBe(0); expect(p.ctl2).toBe(0);
    for (let i = 0; i < 30; i++) stepPlayer(D, p, input({ mz: -1 }), DT);
    expect(p.ctl2).toBe(-1);
  });
  it('turns tighter at half speed than flat out, and the other way going astern', () => {
    const radius = (speed: number) => {
      const s = { x: 0, z: 0, heading: 0, speed, flood: 0, wheel: 1, sail: 1, trim: 0, anchor: 0, pace: speed < 0 ? -1 : 1, turn: 0 };
      for (let i = 0; i < 240; i++) { s.speed = speed; stepShip(D, s, 0, 0, DT); }
      return speed / -s.turn;
    };
    expect(radius(D.handling.top / 2)).toBeLessThan(radius(D.handling.top) * 0.6);
    expect(radius(-2)).toBeGreaterThan(0); // Bow swings left with the wheel to the right.
  });
  it('turns right when the wheel goes right', () => {
    const s = { x: 0, z: 0, heading: 0, speed: 8, flood: 0, wheel: 1, sail: 1, trim: 0, anchor: 0, pace: 1, turn: 0 };
    for (let i = 0; i < 120; i++) stepShip(D, s, i * DT, 0, DT);
    expect(s.x).toBeLessThan(0); // starboard is -x when facing +z
  });
  it('keeps stations, spawns and cannons on the deck, with room to stand', () => {
    for (const s of [...D.stations.filter((s) => !isClimbing(s.id)), ...D.spawns.map((p) => ({ ...p, y: D.deck }))]) {
      const p = player({ x: s.x, y: s.y, z: s.z });
      for (let i = 0; i < 60; i++) stepPlayer(D, p, input(), DT);
      expect(Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z)).toBeLessThan(0.01);
    }
    for (const c of D.cannons) expect(Math.abs(c.x)).toBeLessThan(hullHalfWidth(D, c.z));
    expect(D.cannons).toHaveLength({ Sloop: 2, Cutter: 4, Brig: 6, Galleon: 11 }[D.name]!);
    // Evenly spaced along the deck, and those below come between those above.
    for (const row of [D.cannonZ, [...D.cannonZ, ...(D.lowerZ ?? [])].sort((a, b) => a - b)]) for (let i = 2; i < row.length; i++) expect(row[i] - row[i - 1]).toBeCloseTo(row[1] - row[0], 5);
  });
});

describe.each(SHIPS)('player step: $name', (D) => {
  const spawn = { ...D.spawns[0], y: D.deck };
  it('replays to the identical result', () => {
    const r = rng(3), inputs = Array.from({ length: 3000 }, () => input({
      mx: Math.round(r() * 2 - 1), mz: Math.round(r() * 2 - 1), yaw: r() * 6.28, buttons: r() < 0.05 ? BTN.JUMP : 0,
    }));
    const run = () => { const p = player(spawn); for (const i of inputs) stepPlayer(D, p, i, DT); return p; };
    expect(run()).toEqual(run());
  });
  it('never leaves the deck or goes through it by walking', () => {
    const r = rng(4), p = player(spawn);
    let below = 0;
    let yaw = 0;
    for (let i = 0; i < 40000; i++) {
      if (i % 40 === 0) yaw = r() * 6.28;
      stepPlayer(D, p, input({ mz: 1, yaw }), DT);
      expect(Math.abs(p.x)).toBeLessThan(hullHalfWidth(D, p.z) + 0.001);
      // Down in the hold you stay inside its walls, on its floor or its stairs.
      expect(p.y).toBeGreaterThan(D.hold.floor - 0.01);
      if (p.y < D.deck - PLAYER.step - 0.3) {
        below++;
        expect(Math.abs(p.x)).toBeLessThan(holdHalfWidth(D, p.z, D.hold.floor + 0.25));
        expect(p.z).toBeGreaterThan(D.hold.z0); expect(p.z).toBeLessThan(D.hold.z1);
      }
      expect(Number.isFinite(p.y)).toBe(true);
    }
    expect(below).toBeGreaterThan(0); // The walk really did find the hold.
  });
  it('stops cleanly at the bow, without stepping past the line and being pulled back', () => {
    for (const x of [-0.6, -0.3, 0, 0.3, 0.6]) {
      const p = player({ y: D.deck, x, z: D.bow - 1.8 });
      for (let i = 0; i < 120; i++) {
        const z = p.z;
        stepPlayer(D, p, input({ mz: 1 }), DT);
        expect(p.z).toBeGreaterThanOrEqual(z);
      }
      expect(p.z).toBeCloseTo(D.bow - 0.9, 5);
    }
  });
  it('walks up every stair to the quarterdeck', () => {
    for (const [x0, x1] of D.stairs.x) {
      const p = player({ x: (x0 + x1) / 2, y: D.deck, z: D.stairs.z1 + 0.45 });
      for (let i = 0; i < 90; i++) stepPlayer(D, p, input({ mz: 1, yaw: Math.PI }), DT);
      expect(p.y).toBeCloseTo(D.quarterdeck, 5);
      expect(p.z).toBeLessThan(D.quarterZ);
    }
  });
  it('has no gap beside or behind the stairs: only the doorway leads under the quarterdeck', () => {
    const r = rng(12);
    let inside = 0;
    for (let k = 0; k < 400; k++) {
      const p = player({ x: (r() * 2 - 1) * (hullHalfWidth(D, D.quarterZ) - 0.5), y: D.deck, z: D.stairs.z1 + 0.4 });
      if (floorAt(D, p.x, p.z, D.deck) > D.deck + 0.01) continue;
      const yaw = Math.PI + (r() - 0.5) * 1.6, jumps = r() < 0.5;
      for (let i = 0; i < 150; i++) {
        const z = p.z;
        stepPlayer(D, p, input({ mz: 1, yaw, buttons: jumps && i % 30 < 15 ? BTN.JUMP : 0 }), DT);
        // Over the rail and into the sea is another matter.
        if (Math.abs(p.x) > hullHalfWidth(D, p.z)) break;
        if (z >= D.quarterZ && p.z < D.quarterZ && p.y < D.quarterdeck - PLAYER.step) { expect(D.house).toBe(true); expect(Math.abs(p.x)).toBeLessThan(HOUSE_DOOR); }
        if (inHouse(D, p.y, p.z)) { inside++; expect(p.y + PLAYER.height).toBeLessThan(houseCeiling(D) + 0.001); }
      }
    }
    if (D.house) expect(inside).toBeGreaterThan(0); else expect(inside).toBe(0);
  });
  it('goes down to the hold and back up on deck', () => {
    const o = D.hold.open, p = player({ x: 0, y: D.deck, z: o.z1 + 0.5 });
    for (let i = 0; i < 150; i++) { stepPlayer(D, p, input({ mz: 1, yaw: Math.PI }), DT); expect(p.x).toBeCloseTo(0, 6); }
    expect(p.y).toBeCloseTo(D.hold.floor, 5);
    expect(p.z).toBeLessThan(o.z0);
    // Round the mast, through the door into the captain's cabin, and back.
    const walk = (x: number, z: number) => {
      for (let i = 0; i < 400 && Math.hypot(x - p.x, z - p.z) > 0.06; i++) stepPlayer(D, p, input({ mz: 1, yaw: Math.atan2(x - p.x, z - p.z) }), DT);
      for (let i = 0; i < 30; i++) stepPlayer(D, p, input(), DT);
      expect(Math.hypot(x - p.x, z - p.z)).toBeLessThan(0.4);
    };
    const side = D.mast.r + 0.45;
    walk(side, o.z0 - 0.4); walk(side, D.mast.z - 0.9); walk(0, D.cabin.z + 0.5); walk(0, D.cabin.z - 1.4);
    expect(p.z).toBeLessThan(D.cabin.z - 1);
    for (let i = 0; i < 60; i++) { stepPlayer(D, p, input({ buttons: i % 20 < 10 ? BTN.JUMP : 0 }), DT); expect(p.y + PLAYER.height).toBeLessThan(D.cabin.ceiling); }
    walk(0, D.cabin.z + 0.5); walk(side, D.mast.z - 0.9); walk(side, o.z0 - 0.4); walk(0, o.z0 - 0.4);
    expect(p.y).toBeCloseTo(D.hold.floor, 5);
    // The deck is overhead: jumping does not take you through it.
    for (let i = 0; i < 120; i++) { stepPlayer(D, p, input({ buttons: i % 20 < 10 ? BTN.JUMP : 0 }), DT); expect(p.y + PLAYER.height).toBeLessThan(D.deck); }
    for (let i = 0; i < 220; i++) stepPlayer(D, p, input({ mz: p.z < o.z1 + 0.4 ? 1 : 0 }), DT);
    expect(p.y).toBeCloseTo(D.deck, 5);
  });
  it('never gets stuck or shoved about by jumping anywhere below deck', () => {
    const r = rng(8), p = player({ x: 0, y: D.hold.floor, z: D.cabin.z + 1 });
    let yaw = 0, cabin = 0;
    for (let i = 0; i < 20000; i++) {
      if (i % 30 === 0) yaw = r() * 6.28;
      const x = p.x, z = p.z;
      stepPlayer(D, p, input({ mz: 1, yaw, buttons: i % 14 < 7 ? BTN.JUMP : 0 }), DT);
      expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(0.45);
      if (p.z < D.cabin.z - 0.4 && p.y < 0.5) cabin++;
    }
    expect(cabin).toBeGreaterThan(0);
  });
  it('never skips: jumping and walking anywhere, no step moves you further than your own speed could', () => {
    const r = rng(11), skips: string[] = [];
    for (let k = 0; k < 2500; k++) {
      const z = D.stern - 0.5 + r() * (D.bow - D.stern + 1), w = Math.max(0.3, hullHalfWidth(D, z));
      // Half of them start at the rail, where it is easiest to go wrong. Some drop in from above.
      const x = (r() < 0.5 ? (0.7 + r() * 0.5) * Math.sign(r() - 0.5) : r() * 2 - 1) * w;
      const p = player({ x, z, y: D.quarterdeck + D.rail + r() * 2.5, grounded: false });
      let yaw = r() * 6.28;
      for (let i = 0; i < 150; i++) {
        if (i % 40 === 0) yaw += (r() - 0.5) * 3;
        const q = { ...p };
        stepPlayer(D, p, input({ mz: 1, yaw, buttons: i % 24 < 12 ? BTN.JUMP : 0 }), DT);
        const across = Math.hypot(p.x - q.x, p.z - q.z), up = p.y - q.y;
        // Walking is 7.7 cm a step. Being eased out of something may add to that, but never a jump cut.
        if (across > 0.19 || up > 0.13 || up < Math.min(q.vy, 0) * DT - 0.105) skips.push(`${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)} moved ${across.toFixed(2)} up ${up.toFixed(2)}`);
      }
    }
    expect(skips.length, skips.slice(0, 12).join('\n')).toBe(0);
  });
  it('climbs the mast to the crow\'s nest, stays in it, and climbs down', () => {
    const at = D.stations.find((s) => s.id === STATION.CLIMB_MAST)!, p = player({ x: at.x, y: D.deck, z: at.z, station: at.id });
    for (let i = 0; i < 20; i++) stepPlayer(D, p, input(), DT);
    expect(p.y).toBe(D.deck); // Waits for you.
    for (let i = 0; i < 400; i++) stepPlayer(D, p, input({ mz: p.station ? 1 : 0 }), DT);
    expect(p.station).toBe(STATION.NONE);
    expect(p.y).toBeCloseTo(D.nest.y, 5);
    const r = rng(6);
    for (let i = 0; i < 3000; i++) {
      stepPlayer(D, p, input({ mz: 1, yaw: Math.floor(i / 30) * r() * 6 }), DT);
      expect(p.y).toBeCloseTo(D.nest.y, 5);
      expect(Math.hypot(p.x - D.mast.x, p.z - D.mast.z)).toBeLessThan(D.nest.r);
    }
    p.station = at.id;
    for (let i = 0; i < 400; i++) stepPlayer(D, p, input({ mz: p.station ? -1 : 0 }), DT);
    expect(p.station).toBe(STATION.NONE);
    expect(p.y).toBeCloseTo(D.deck, 5);
  });
  it('can dive from the crow\'s nest and land on deck or in the sea, never inside something', () => {
    for (let k = 0; k < 24; k++) {
      const yaw = (k / 24) * Math.PI * 2, p = player({ x: Math.sin(yaw) * 0.7, y: D.nest.y, z: D.mast.z + Math.cos(yaw) * 0.7 });
      for (let i = 0; i < 400; i++) stepPlayer(D, p, input({ mz: i < 90 ? 1 : 0, yaw, buttons: i < 10 ? BTN.JUMP : 0 }), DT);
      // The bowsprit holds you up as well as the deck does.
      const onBoard = Math.abs(p.x) < hullHalfWidth(D, p.z) || overSprit(D, p.x, p.z);
      expect(p.y).toBeLessThan(D.nest.y - 2);
      if (onBoard) expect(p.y).toBeCloseTo(floorAt(D, p.x, p.z, p.y), 4); else expect(p.y).toBeLessThan(0);
    }
  });
  it('can jump the rail into the sea', () => {
    const p = player({ x: hullHalfWidth(D, D.ladderZ) - 0.9, y: D.deck, z: D.ladderZ });
    for (let i = 0; i < 120; i++) stepPlayer(D, p, input({ mz: 1, yaw: Math.PI / 2, buttons: i % 20 < 10 ? BTN.JUMP : 0 }), DT);
    expect(p.x).toBeGreaterThan(hullHalfWidth(D, p.z));
    expect(p.y).toBeLessThan(0);
  });
  it('climbs both ladders onto the deck', () => {
    for (const l of D.ladders) {
      const p = player({ x: l.x, y: -1.2, z: l.z, station: l.id, grounded: false });
      for (let i = 0; i < 240; i++) stepPlayer(D, p, input(), DT);
      expect(p.station).toBe(STATION.NONE);
      expect(p.y).toBeCloseTo(floorAt(D, p.x, p.z, p.y), 5);
      expect(Math.abs(p.x)).toBeLessThan(hullHalfWidth(D, p.z) - 0.4);
    }
  });
  it('floats at the surface and swims', () => {
    const p = player({ frame: FRAME.WATER, x: 0, y: 3, z: 0, grounded: false });
    for (let i = 0; i < 400; i++) stepPlayer(D, p, input({ mz: 1 }), DT);
    expect(p.y).toBeCloseTo(-1.22, 1);
    expect(p.z).toBeGreaterThan(12);
  });
});
