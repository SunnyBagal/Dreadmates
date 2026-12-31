import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type * as THREE from 'three';
import { ISLANDS } from '@dreadmates/shared';
import { loadKit } from '../../client/src/scene/kit.ts';
import { raise, type Land } from '../../client/src/scene/land.ts';
import { shapeOf, holds } from '../../client/src/scene/models/hand.ts';
import { cargo, packHands, packLand, unpackLand } from '../../client/src/scene/parcel.ts';

const same = (a: THREE.BufferGeometry | undefined, b: THREE.BufferGeometry | undefined): void => {
  expect(!!a).toBe(!!b);
  if (!a || !b) return;
  expect(Object.keys(b.attributes).sort()).toEqual(Object.keys(a.attributes).sort());
  for (const [k, v] of Object.entries(a.attributes)) { expect(b.attributes[k].itemSize).toBe(v.itemSize); expect(Buffer.from(b.attributes[k].array.buffer).equals(Buffer.from(v.array.buffer))).toBe(true); }
  expect(b.index?.array).toEqual(a.index?.array);
  expect(b.drawRange).toEqual(a.drawRange);
  expect(b.boundingSphere!.radius).toBe(a.boundingSphere!.radius);
};

describe('the land, made by a worker', () => {
  let land: Land, back: Land;
  beforeAll(async () => {
    const file = readFileSync(new URL('../../client/public/kit.bin', import.meta.url));
    vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.length) }));
    const kit = await loadKit(); vi.unstubAllGlobals();
    land = raise(kit);
    // Copied first, as handing over empties what was here.
    const sent = structuredClone(packLand(land));
    back = unpackLand(structuredClone(sent, { transfer: cargo(sent) }));
  });
  it('arrives as it was sent, every island and every garden', () => {
    expect(back.isles.length).toBe(ISLANDS.length);
    land.isles.forEach((l, i) => { const b = back.isles[i]; same(l.near, b.near); same(l.far, b.far); same(l.props, b.props); same(l.small, b.small); same(l.pier, b.pier); });
    expect(back.gardens.length).toBe(land.gardens.length);
    land.gardens.forEach(({ geometry, ...at }, i) => { const { geometry: g, ...was } = back.gardens[i]; expect(was).toEqual(at); same(geometry, g); });
  });
  it('sends every way a hand closes', () => {
    const { hands } = structuredClone(packHands());
    expect(hands.map((h) => h.hold)).toEqual(holds());
    for (const h of hands) { const { g, skin } = shapeOf(h.hold); expect(h.skin).toBe(skin); expect(h.shape.parts.position.array).toEqual(g.getAttribute('position').array); expect(Object.keys(h.shape.parts)).toEqual(Object.keys(g.attributes)); }
  });
  it('keeps one set of corners for the near and the far ground', () => {
    for (const b of back.isles) expect(b.far.attributes.position).toBe(b.near.attributes.position);
  });
});
