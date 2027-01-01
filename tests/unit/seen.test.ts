// What the player sees of damage and of losing the ship, as far as it can be told without a browser.
import { expect, test } from 'vitest';
import type * as THREE from 'three';
import { FRAME, RAIDER, SHIPS, deckHeight, hullHalfWidth, type Pose } from '../../shared/src/index.ts';
import { astray, type Goal } from '../../client/src/goal.ts';
import { SCARS, Wounds } from '../../client/src/scene/wounds.ts';
import { S, SNAPSHOT_SIZE, Timeline } from '../../client/src/timeline.ts';

interface Spot { x: number; y: number; z: number }
/** Where each kind of mark is drawn. One that is not wanted has no size. */
const drawn = (w: Wounds): { broken: Spot[]; boards: Spot[] } => {
  const list = (o: THREE.InstancedMesh): Spot[] => { const out: Spot[] = [], a = o.instanceMatrix.array; for (let i = 0; i < a.length; i += 16) if (a[i] || a[i + 1] || a[i + 2]) out.push({ x: a[i + 12], y: a[i + 13], z: a[i + 14] }); return out; };
  const [broken, boards] = w.group.children as THREE.InstancedMesh[];
  return { broken: list(broken), boards: list(boards) };
};
const wounds = (d: (typeof SHIPS)[number]): Wounds => new Wounds(d, {} as THREE.Material, (z) => hullHalfWidth(d, z), (z) => deckHeight(d, z) + d.rail);

test('scars come as she is hurt, turn to boards as she is mended, and go when she is sound', () => {
  for (const d of [...SHIPS, RAIDER]) {
    const w = wounds(d);
    w.update(1);
    expect(drawn(w).broken).toHaveLength(0);
    expect(w.group.children.some((c) => c.visible)).toBe(false);
    w.update(0.5);
    expect(drawn(w).broken).toHaveLength(SCARS / 2);
    w.update(0.75);
    const half = drawn(w);
    expect(half.broken.length + half.boards.length).toBe(SCARS / 2);
    expect(half.boards.length).toBeGreaterThan(3);
    w.update(0);
    const all = drawn(w).broken;
    expect(all).toHaveLength(SCARS);
    // Both sides, along most of her, and never across a gun.
    expect(all.filter((p) => p.x > 0).length).toBe(SCARS / 2);
    expect(Math.max(...all.map((p) => p.z)) - Math.min(...all.map((p) => p.z))).toBeGreaterThan((d.bow - d.stern) * 0.55);
    for (const p of all) for (const c of d.cannons) if (c.kind !== 'mortar' && c.side === Math.sign(p.x) && p.y > c.y - 0.55) expect(Math.abs(p.z - c.z)).toBeGreaterThan(Math.min(1, 1.1 * d.fit));
    w.update(1);
    expect(drawn(w)).toEqual({ broken: [], boards: [] });
  }
});

test('a hole below shows from outside, on the same side, until she is renewed', () => {
  const w = wounds(SHIPS[0]), hole = { x: -1.2, y: 0.2, z: 1, open: true, mend: 0, size: 1 };
  w.update(1, [hole]);
  expect(drawn(w).broken).toHaveLength(1);
  expect(drawn(w).broken[0].x).toBeLessThan(0);
  hole.open = false; w.update(1, [hole]);
  expect(drawn(w).broken).toHaveLength(0); expect(drawn(w).boards).toHaveLength(1);
  hole.x = 0; w.update(1, [hole]);
  expect(drawn(w).boards).toHaveLength(0);
});

test('the ship is never drawn anywhere between the lost one and the next', () => {
  const line = new Timeline();
  const put = (t: number, x: number, flood: number): void => { const s = line.next; s.fill(0); s[S.t] = t; s[S.x] = x; s[S.z] = x; s[S.flood] = flood; line.commit(t); };
  for (let i = 0; i < 40; i++) put(i / 20, i < 20 ? 0 : 300, i < 20 ? 1.9 : 0);
  expect(line.now).toHaveLength(SNAPSHOT_SIZE);
  line.time = 0.5;
  const seen = new Set<number>();
  for (let t = 0.6; t < 1.4; t += 1 / 240) {
    line.time = t; line.update(t + line.delay);
    expect(line.now[S.z]).toBe(line.now[S.x]);
    // The water in her and where she lies change together.
    expect(line.now[S.flood] > 1).toBe(line.now[S.x] === 0);
    seen.add(line.now[S.x]);
  }
  expect([...seen].sort()).toEqual([0, 300]);
});

test('whoever was left behind is told where the ship is and how to get to her', () => {
  const at = (x: number): Pose => ({ x, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }), me = { x: 0, y: 0, z: 0 }, g: Goal = { title: '', text: '', x: 0, z: 0, place: '' };
  expect(astray(FRAME.SHIP, me, at(200), 0, g)).toBe(false);
  expect(astray(FRAME.WATER, me, at(30), 0, g)).toBe(false);
  expect(astray(FRAME.LAND, me, at(100), 0, g)).toBe(false);
  // While she is still going down there is no next one to point at.
  expect(astray(FRAME.WATER, me, at(200), 1.5, g)).toBe(false);
  expect(astray(FRAME.WATER, me, at(200), 0, g)).toBe(true);
  expect(g).toMatchObject({ x: 200, z: 0, place: 'the ship' });
  expect(g.text).toContain('press F');
  expect(astray(FRAME.LAND, me, at(200), 0, g)).toBe(true);
  expect(g.text).toContain('Press T');
});
