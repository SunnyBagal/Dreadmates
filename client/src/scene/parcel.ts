import * as THREE from 'three';
import type { Isle, Land } from './land.ts';
import { holds, lend, shapeOf, type Hold } from './models/hand.ts';

/** A mesh's numbers, as they travel from a worker to the page. */
interface Parcel { index?: Uint16Array | Uint32Array; parts: Record<string, { array: THREE.TypedArray; size: number }>; ball: [number, number, number, number]; count: number }
/** An island's far ground shares its corners with the near one, so only its triangles are sent. */
interface IsleParcel { near: Parcel; far: Uint16Array | Uint32Array; props: Parcel; small: Parcel; pier?: Parcel }
export interface LandParcel { isles: IsleParcel[]; gardens: { x: number; z: number; r: number; main: number; all: number; shape: Parcel }[] }

const list = (g: THREE.BufferGeometry): Uint16Array | Uint32Array => g.index!.array as Uint16Array | Uint32Array;
function pack(g: THREE.BufferGeometry): Parcel {
  if (!g.boundingSphere) g.computeBoundingSphere();
  const { center: c, radius } = g.boundingSphere!;
  return { index: g.index ? list(g) : undefined, count: g.drawRange.count, ball: [c.x, c.y, c.z, radius], parts: Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, { array: a.array, size: a.itemSize }])) };
}
function unpack(p: Parcel): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), [x, y, z, r] = p.ball;
  for (const [k, a] of Object.entries(p.parts)) g.setAttribute(k, new THREE.BufferAttribute(a.array, a.size));
  if (p.index) g.setIndex(new THREE.BufferAttribute(p.index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r);
  g.drawRange.count = p.count;
  return g;
}

export const packLand = (l: Land): LandParcel => ({
  isles: l.isles.map((i) => ({ near: pack(i.near), far: list(i.far), props: pack(i.props), small: pack(i.small), pier: i.pier && pack(i.pier) })),
  gardens: l.gardens.map(({ geometry, ...at }) => ({ ...at, shape: pack(geometry) })),
});
export const unpackLand = (l: LandParcel): Land => ({
  isles: l.isles.map((i): Isle => {
    const near = unpack(i.near), far = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(near.attributes)) far.setAttribute(k, a);
    far.setIndex(new THREE.BufferAttribute(i.far, 1));
    far.boundingSphere = near.boundingSphere;
    return { near, far, props: unpack(i.props), small: unpack(i.small), pier: i.pier && unpack(i.pier) };
  }),
  gardens: l.gardens.map(({ shape, ...at }) => ({ ...at, geometry: unpack(shape) })),
});
/** The shapes of the hands, which are wanted before the land. */
export interface HandParcel { hands: { hold: Hold; skin: number; shape: Parcel }[] }
export const packHands = (): HandParcel => ({ hands: holds().map((hold) => { const { g, skin } = shapeOf(hold); return { hold, skin, shape: pack(g) }; }) });
export const lendHands = (p: HandParcel): void => { for (const { hold, skin, shape } of p.hands) lend(hold, unpack(shape), skin); };
/** What is handed over, not copied. */
export function cargo(l: LandParcel): ArrayBuffer[] {
  const out = new Set<ArrayBuffer>(), of = (p?: Parcel): void => { if (!p) return; if (p.index) out.add(p.index.buffer as ArrayBuffer); for (const a of Object.values(p.parts)) out.add(a.array.buffer as ArrayBuffer); };
  for (const i of l.isles) { of(i.near); of(i.props); of(i.small); of(i.pier); out.add(i.far.buffer as ArrayBuffer); }
  for (const g of l.gardens) of(g.shape);
  return [...out];
}

/** The land, made on another core while the page builds the ships and the crew. If that cannot be had, the page makes it itself. */
export function loadLand(kit: () => Promise<import('./kit.ts').Kit>): Promise<Land> {
  return new Promise<LandParcel>((ok, no) => {
    const w = new Worker(new URL('./land-worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<LandParcel | HandParcel>) => { if ('hands' in e.data) return lendHands(e.data); w.terminate(); ok(e.data); };
    w.onerror = (e) => { w.terminate(); no(new Error(e.message)); };
  }).then(unpackLand, async (e) => { console.warn('The islands are made without a worker.', e); return (await import('./land.ts')).raise(await kit()); });
}
