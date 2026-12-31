import { beforeAll, describe, expect, it } from 'vitest';
import { HERO } from '@dreadmates/shared';

const pen: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4 * 1024 * 1024) : pen), apply: () => pen, set: () => true });
const stub: any = new Proxy({}, { get: () => new Proxy({}, { get: () => ({ value: 0 }) }) });
let bodies: any, more: any, figs: any;
beforeAll(async () => {
  (globalThis as any).document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => pen, style: {} }) };
  bodies = await import('../../client/src/scene/crew.ts'); more = await import('../../client/src/scene/newcomers.ts'); figs = await import('../../client/src/scene/figs.ts');
});
const all = Object.values(HERO).filter((h) => h > 0);

describe('ten bodies', () => {
  it('gives every hero a body of their own, none dearer than the first four', () => {
    const cost = all.map((h) => new bodies.CrewMesh(more.lookOf(h), stub).mesh.geometry.getAttribute('position').count / 3);
    expect(new Set(all.map((h) => more.lookOf(h))).size).toBe(all.length);
    for (const n of cost) expect(n).toBeLessThan(7500);
  });
  it('never puts a hero in the clothes of a raider, Bo or the trader', () => {
    for (const h of all) expect([4, 5, 6, 7]).not.toContain(more.lookOf(h));
  });
  it('tells them apart by outline: seen from behind at 40 metres, each new one differs from every other in a fifth of what they cover', () => {
    const cells = all.map((h) => {
      const c = new bodies.CrewMesh(more.lookOf(h), stub), at = c.mesh.geometry.getAttribute('position'), s = c.mesh.scale, on = new Set<number>();
      // Points spread over every triangle, dropped into squares of ten centimetres, much as a far screen would show them.
      for (let i = 0; i < at.count; i += 3) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0.33, 0.33], [0.5, 0], [0, 0.5], [0.5, 0.5]]) {
        const x = (at.getX(i) * (1 - u - v) + at.getX(i + 1) * u + at.getX(i + 2) * v) * s.x, y = (at.getY(i) * (1 - u - v) + at.getY(i + 1) * u + at.getY(i + 2) * v) * s.y;
        on.add(Math.round(x * 10) * 100 + Math.round(y * 10));
      }
      return on;
    });
    for (let b = 4; b < all.length; b++) for (let a = 0; a < b; a++) {
      let both = 0; for (const c of cells[a]) if (cells[b].has(c)) both++;
      expect(1 - both / (cells[a].size + cells[b].size - both), `${all[a]} and ${all[b]}`).toBeGreaterThan(0.2);
    }
  });
  it('lets nobody wave their own habits about while they work, swim or fight', () => {
    const v = { frame: 0, speed: 0, forward: 0, station: 0, grounded: true, time: 1.5, busy: 0, load: 0, item: 0 };
    for (const hero of [HERO.GALE, HERO.SILK, HERO.SAFFRON, HERO.JUNO, HERO.MARLOW, HERO.SMOKE]) {
      const moved = (o: object) => { const w = new Float32Array(33); more.manner({ ...v, hero, ...o }, w, 1); return w.some((x) => x !== 0); };
      expect(moved({})).toBe(true);
      for (const o of [{ station: 1 }, { frame: 1000 }, { item: 1 }, { busy: 1 }, { load: 1 }, { grounded: false }]) expect(moved(o)).toBe(false);
    }
  });
});

describe('Figs', () => {
  it('is small, cheap, and finite in everything he does', () => {
    const f = new figs.FigsMesh(undefined);
    expect(f.mesh.geometry.getAttribute('position').count / 3).toBeLessThan(1200);
    for (const act of Object.values(figs.FIGS) as number[]) for (let t = 0; t < 12; t += 1 / 30) f.animate(act, t, act === figs.FIGS.RUN ? 7 : 0, 0.3, t > 8, 1 / 30);
    f.group.updateMatrixWorld(true);
    expect(f.group.children[0].children[0].matrixWorld.elements.every(Number.isFinite)).toBe(true);
  });
});
