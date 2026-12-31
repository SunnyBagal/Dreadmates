import { describe, expect, it } from 'vitest';
import { TIDE, tideAt, CUTTER, ISLANDS, SWELL, Sea, crestAt, noCrest, rng, shelter, shipPose, swellShape, waveBodyGLSL } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

const shader = new Function('px', 'pz', 'uAmp', 'uPhase', 'uSwell', 'uSwellHigh', 'uPit0', 'uPit1', 'uTide', `${waveBodyGLSL().replace(/float /g, 'let ').replace(/\b(sin|cos|sqrt|min|max|abs)\(/g, 'Math.$1(')}; return [ox, oy, oz, swell, swx, swz, lee];`);
const called = { from: 100, x: 30, z: -20, dir: 0.8 };
const at = (age: number, storm = 0.3): Sea => { const s = new Sea(); s.swell = called; return s.set(called.from + age, storm); };

describe('the great wave', () => {
  it('is the same hill in the shader and in the rules, slopes too', () => {
    const r = rng(4), out = { x: 0, y: 0, z: 0 }; let met = 0;
    for (let n = 0; n < 1500; n++) {
      const sea = at(r() * SWELL.lasts, r()), c = sea.crest, x = c.x + (r() - 0.5) * 300, z = c.z + (r() - 0.5) * 300, u = { x: c.x, y: c.z, z: c.dx, w: c.dz };
      sea.displace(x, z, out);
      const g = shader(x, z, sea.amp, sea.phase, u, c.high, { w: 0 }, { w: 0 }, TIDE.drop * tideAt(sea.t)), e = 1e-4, h = (a: number, b: number) => c.high * swellShape(c, a, b);
      if (g[3] > 0.1) met++;
      expect(g[1]).toBeCloseTo(out.y, 4);
      expect(g[4]).toBeCloseTo((h(x + e, z) - h(x - e, z)) / (2 * e), 2);
      expect(g[5]).toBeCloseTo((h(x, z + e) - h(x, z - e)) / (2 * e), 2);
    }
    expect(met).toBeGreaterThan(200);
  });
  it('leaves the sea exactly as it was before, after, and where it is not', () => {
    const plain = new Sea();
    for (const age of [-5, 0, SWELL.lasts, 300]) { const s = at(age); plain.set(s.t, s.storm); for (let x = -200; x < 200; x += 37) expect(s.height(x, 50)).toBe(plain.height(x, 50)); }
    const s = at(8); plain.set(s.t, s.storm);
    expect(s.height(s.crest.x + s.crest.dx * 60, s.crest.z + s.crest.dz * 60)).toBe(plain.height(s.crest.x + s.crest.dx * 60, s.crest.z + s.crest.dz * 60));
  });
  it('lifts and sinks smoothly: no spot moves faster than a ship can follow', () => {
    const s = new Sea(); s.swell = called; let was = NaN, top = 0, most = 0;
    for (let t = 0; t < SWELL.lasts + 1; t += 1 / 60) { const h = s.set(called.from + t, 0).height(called.x, called.z); if (!Number.isNaN(was)) most = Math.max(most, Math.abs(h - was) * 60); was = h; top = Math.max(top, h); }
    expect(top).toBeGreaterThan(SWELL.high * 0.9); expect(most).toBeLessThan(12);
  });
  it('is flattened by the lee of an island, so nothing at a pier is thrown about', () => {
    const i = ISLANDS[0], c = noCrest(), s = new Sea(), plain = new Sea();
    s.swell = { from: 1, x: i.x, z: i.z, dir: 0 };
    for (let t = 0; t < SWELL.lasts; t += 0.1) { s.set(1 + t, 0); plain.set(1 + t, 0); crestAt(s.swell, 1 + t, c); expect(Math.abs(s.height(i.x + i.r, i.z) - plain.height(i.x + i.r, i.z))).toBeLessThan(SWELL.high * shelter(i.x + i.r, i.z) + 0.05); }
  });
  it('stands a ship on her stern when it comes from behind, and rolls one that lies across it', () => {
    const pose = () => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 });
    let nose = 0, over = 0;
    for (let t = 0; t < SWELL.lasts; t += 0.05) {
      const s = at(t, 0);
      nose = Math.max(nose, Math.abs(shipPose(CUTTER, { x: called.x, z: called.z, heading: called.dir, speed: 0, flood: 0 }, 0, s, pose()).pitch));
      over = Math.max(over, Math.abs(shipPose(CUTTER, { x: called.x, z: called.z, heading: called.dir + Math.PI / 2, speed: 0, flood: 0 }, 0, s, pose()).roll));
    }
    expect(nose).toBeGreaterThan(0.25); expect(over).toBeGreaterThan(0.15); expect(nose).toBeLessThan(0.6);
  });
  it('is carried by the state: the room and a late joiner stand on the same water', () => {
    const w = new TestRoom(); w.join('a'); w.cheat('a', { at: [0, 0, 0], swell: 0 });
    w.run(6);
    const st = w.room.state, late = new Sea();
    late.swell = { from: st.swell.from, x: Math.fround(st.swell.x), z: Math.fround(st.swell.z), dir: Math.fround(st.swell.dir) };
    late.set(st.t, st.storm);
    expect(late.crest.high).toBeGreaterThan(6);
    expect(late.height(late.crest.x, late.crest.z)).toBeCloseTo(w.room.sea.height(late.crest.x, late.crest.z), 3);
  });
});
