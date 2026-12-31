import { describe, expect, it } from 'vitest';
import { FRAME, ISLANDS, MAW, Sea, mawAt, mawFlow, mawForce, momentOf, noPit, rng, TIDE, tideAt, sunkBy, waveBodyGLSL, whirl } from '@dreadmates/shared';

const shader = new Function('px', 'pz', 'uAmp', 'uPhase', 'uSwell', 'uSwellHigh', 'uPit0', 'uPit1', 'uTide', `${waveBodyGLSL().replace(/float /g, 'let ').replace(/\b(sin|cos|sqrt|min|max|abs)\(/g, 'Math.$1(')}; return [ox, oy, oz, pit, pix, piz];`);
const called = { from: 100, x: 300, z: -260 };
const vec = (p: { x: number; z: number; wide: number; deep: number }) => ({ x: p.x, y: p.z, z: p.wide, w: p.deep });

describe('a hole in the sea', () => {
  it('is the same in the shader and in the rules, slopes too, with two of them at once', () => {
    const r = rng(9), out = { x: 0, y: 0, z: 0 }; let met = 0;
    for (let n = 0; n < 1500; n++) {
      const sea = new Sea(); sea.maw = called; sea.set(called.from + r() * MAW.lasts, r()); Object.assign(sea.pits[1], { x: called.x + 25, z: called.z + 10, wide: 18, deep: 5 });
      const x = called.x + (r() - 0.5) * 90, z = called.z + (r() - 0.5) * 90, e = 1e-4; sea.displace(x, z, out);
      const g = shader(x, z, sea.amp, sea.phase, {}, 0, vec(sea.pits[0]), vec(sea.pits[1]), TIDE.drop * tideAt(sea.t));
      if (g[3] > 0.1) met++;
      expect(g[1]).toBeCloseTo(out.y, 4); expect(g[3]).toBeCloseTo(sunkBy(sea.pits, x, z), 6);
      expect(g[4]).toBeCloseTo((sunkBy(sea.pits, x + e, z) - sunkBy(sea.pits, x - e, z)) / (2 * e), 2);
      expect(g[5]).toBeCloseTo((sunkBy(sea.pits, x, z + e) - sunkBy(sea.pits, x, z - e)) / (2 * e), 2);
    }
    expect(met).toBeGreaterThan(400);
  });
  it('opens and shuts smoothly, and leaves the sea as it was', () => {
    const s = new Sea(), plain = new Sea(); s.maw = called; let was = 0, most = 0, deep = 0;
    for (let t = -1; t < MAW.lasts + 1; t += 1 / 60) { s.set(called.from + t, 0); plain.set(called.from + t, 0); const h = s.height(called.x, called.z) - plain.height(called.x, called.z); most = Math.max(most, Math.abs(h - was) * 60); was = h; deep = Math.min(deep, h); if (t < 0 || t > MAW.lasts) expect(h).toBe(0); expect(s.height(called.x + MAW.wide + 6, called.z)).toBe(plain.height(called.x + MAW.wide + 6, called.z)); }
    expect(deep).toBeLessThan(-MAW.deep * 0.9); expect(most).toBeLessThan(13);
  });
  it('is held flat by the lee of an island', () => {
    const i = ISLANDS[0], s = new Sea(), plain = new Sea(); s.maw = { from: 1, x: i.x + i.r, z: i.z }; s.set(6, 0); plain.set(6, 0);
    expect(plain.height(i.x + i.r, i.z) - s.height(i.x + i.r, i.z)).toBeLessThan(MAW.deep * 0.3);
  });
  it('runs round and inward, harder towards the eye, and not at all beyond the rim', () => {
    const f = { x: 0, z: 0 }; mawFlow(called, 1, called.x + 20, called.z, MAW.hull, f);
    expect(f.x).toBeLessThan(-3); expect(Math.abs(f.z)).toBeGreaterThan(4);
    mawFlow(called, 1, called.x + MAW.hull, called.z, MAW.hull, f); expect(Math.abs(f.x)).toBeLessThan(1e-9);
    expect(mawFlow(called, 1, called.x + MAW.wide + 0.1, called.z, MAW.hull, f)).toBe(0); expect(f).toEqual({ x: 0, z: 0 });
    expect(mawForce(0)).toBe(0); expect(mawForce(MAW.lasts)).toBe(0); expect(mawForce(5)).toBe(1); expect(mawAt({ from: 0, x: 0, z: 0 }, 5, noPit()).deep).toBe(0);
  });
  it('carries a swimmer alike on the page and on the server, however late the word is', () => {
    const swim = () => ({ frame: FRAME.WATER, station: 0, x: called.x + 14, y: -0.8, z: called.z, vx: 0, vy: 0, vz: 0 }), a = swim(), b = swim();
    for (let n = 0; n < 240; n++) {
      const seen = Math.round((called.from + 1) * 60) + n;
      // The page works it out nine steps after the moment it draws, the server eighteen.
      for (const [p, late] of [[a, 9], [b, 18]] as const) { whirl(called, p, momentOf(seen & 0xffff, (seen + late) / 60), 1 / 60); p.x += p.vx / 60; p.z += p.vz / 60; }
    }
    expect(a).toEqual(b); expect(Math.hypot(a.x - called.x, a.z - called.z)).toBeLessThan(14); expect(Math.hypot(a.vx, a.vz)).toBeGreaterThan(1.5);
  });
});
