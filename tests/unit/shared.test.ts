import { describe, expect, it } from 'vitest';
import {
  BTN, CANNONS, DT, FRAME, LADDERS, SHIP, SPAWNS, STATION, STATIONS, Sea, WAVES, WAVE_COUNT, floorAt, hullHalfWidth, rng,
  shipPose, shipToWorld, stepPlayer, stepShip, waveAmplitude, waveBodyGLSL, worldToShip, type PlayerInput, type PlayerState,
} from '@dreadmates/shared';

const player = (o: Partial<PlayerState> = {}): PlayerState => ({
  frame: FRAME.SHIP, x: 0.9, y: SHIP.deck, z: -1.6, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, yaw: 0, pitch: 0, ...o,
});
const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, ...o });

describe('waves', () => {
  it('the shader text gives the same surface as the game code', () => {
    const js = waveBodyGLSL().replace(/float /g, 'let ').replace(/\b(sin|cos)\(/g, 'Math.$1(');
    const shader = new Function('px', 'pz', 'uAmp', 'uPhase', `${js}; return [ox, oy, oz];`);
    const r = rng(1), sea = new Sea(), out = { x: 0, y: 0, z: 0 };
    for (let n = 0; n < 500; n++) {
      sea.set(r() * 5000, r());
      const x = (r() - 0.5) * 2000, z = (r() - 0.5) * 2000;
      sea.displace(x, z, out);
      const g = shader(x, z, sea.amp, sea.phase);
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

describe('ship', () => {
  it('converts to ship space and back exactly', () => {
    const sea = new Sea().set(40, 1), pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
    shipPose({ x: 30, z: -80, heading: 2.2, speed: 8, flood: 0 }, 0.2, sea, pose);
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    shipToWorld(pose, 1.5, 2.2, -7, a);
    worldToShip(pose, a.x, a.y, a.z, b);
    expect(b.x).toBeCloseTo(1.5, 9); expect(b.y).toBeCloseTo(2.2, 9); expect(b.z).toBeCloseTo(-7, 9);
  });
  it('stays put at anchor and sails once the anchor is up and sail is set', () => {
    const s = { x: 0, z: 0, heading: 0.5, speed: 0, flood: 0, wheel: 0, sail: 1, trim: 0, anchor: 1, turn: 0 };
    for (let i = 0; i < 600; i++) stepShip(s, i * DT, 0, DT);
    expect(Math.hypot(s.x, s.z)).toBeLessThan(0.01);
    s.anchor = 0;
    for (let i = 0; i < 1200; i++) stepShip(s, i * DT, 0, DT);
    expect(s.speed).toBeGreaterThan(5);
  });
  it('turns right when the wheel goes right', () => {
    const s = { x: 0, z: 0, heading: 0, speed: 8, flood: 0, wheel: 1, sail: 1, trim: 0, anchor: 0, turn: 0 };
    for (let i = 0; i < 120; i++) stepShip(s, i * DT, 0, DT);
    expect(s.x).toBeLessThan(0); // starboard is -x when facing +z
  });
  it('keeps stations, spawns and cannons on the deck, with room to stand', () => {
    for (const s of [...STATIONS, ...SPAWNS.map((p) => ({ ...p, y: SHIP.deck as number }))]) {
      const p = player({ x: s.x, y: s.y, z: s.z });
      for (let i = 0; i < 60; i++) stepPlayer(p, input(), DT);
      expect(Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z)).toBeLessThan(0.01);
    }
    for (const c of CANNONS) expect(Math.abs(c.x)).toBeLessThan(hullHalfWidth(c.z));
  });
});

describe('player step', () => {
  it('replays to the identical result', () => {
    const r = rng(3), inputs = Array.from({ length: 3000 }, () => input({
      mx: Math.round(r() * 2 - 1), mz: Math.round(r() * 2 - 1), yaw: r() * 6.28, buttons: r() < 0.05 ? BTN.JUMP : 0,
    }));
    const run = () => { const p = player(); for (const i of inputs) stepPlayer(p, i, DT); return p; };
    expect(run()).toEqual(run());
  });
  it('never leaves the deck or goes through it by walking', () => {
    const r = rng(4), p = player();
    let yaw = 0;
    for (let i = 0; i < 40000; i++) {
      if (i % 40 === 0) yaw = r() * 6.28;
      stepPlayer(p, input({ mz: 1, yaw }), DT);
      expect(Math.abs(p.x)).toBeLessThan(hullHalfWidth(p.z) + 0.001);
      expect(p.y).toBeGreaterThan(SHIP.deck - 0.01);
      expect(Number.isFinite(p.y)).toBe(true);
    }
  });
  it('walks up the stairs to the quarterdeck, on both sides', () => {
    for (const side of [1, -1]) {
      const p = player({ x: side * 1.85, z: -2.75 });
      for (let i = 0; i < 90; i++) stepPlayer(p, input({ mz: 1, yaw: Math.PI }), DT);
      expect(p.y).toBeCloseTo(SHIP.quarterdeck, 5);
      expect(p.z).toBeLessThan(SHIP.quarterZ);
    }
  });
  it('can jump the rail into the sea', () => {
    const p = player({ x: 2.2, z: 0.4 });
    for (let i = 0; i < 120; i++) stepPlayer(p, input({ mz: 1, yaw: Math.PI / 2, buttons: i % 20 < 10 ? BTN.JUMP : 0 }), DT);
    expect(p.x).toBeGreaterThan(hullHalfWidth(p.z));
    expect(p.y).toBeLessThan(0);
  });
  it('climbs both ladders onto the deck', () => {
    for (const l of LADDERS) {
      const p = player({ x: l.x, y: -1.2, z: l.z, station: l.id, grounded: false });
      for (let i = 0; i < 240; i++) stepPlayer(p, input(), DT);
      expect(p.station).toBe(STATION.NONE);
      expect(p.y).toBeCloseTo(floorAt(p.x, p.z, p.y), 5);
      expect(Math.abs(p.x)).toBeLessThan(hullHalfWidth(p.z) - 0.4);
    }
  });
  it('floats at the surface and swims', () => {
    const p = player({ frame: FRAME.WATER, x: 0, y: 3, z: 0, grounded: false });
    for (let i = 0; i < 400; i++) stepPlayer(p, input({ mz: 1 }), DT);
    expect(p.y).toBeCloseTo(-1.22, 1);
    expect(p.z).toBeGreaterThan(12);
  });
});
