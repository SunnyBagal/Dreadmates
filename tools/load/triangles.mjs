// How many triangles and draw calls one more ship, or one more pirate, adds. Counted from the game's own meshes, without a browser.
// node tools/load/triangles.mjs
// Counts what is handed to the graphics card for the picture itself, and again for the shadow of whatever casts one.
const blank = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4 * 1024 * 1024) : blank()), apply: () => blank(), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: blank }) };
globalThis.Path2D = class {}; globalThis.document.fonts = { check: () => true };
const { ShipMesh } = await import('../../client/src/scene/shipmesh.ts'), { CrewMesh } = await import('../../client/src/scene/crew.ts');
const { SHIPS } = await import('../../shared/src/index.ts');
const env = { u: new Proxy({}, { get: () => ({ value: blank() }) }) };
const count = (group) => {
  const n = { calls: 0, triangles: 0, shadow_calls: 0, shadow_triangles: 0 };
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
    n.calls++; n.triangles += t;
    if (o.castShadow) { n.shadow_calls++; n.shadow_triangles += t; }
  });
  return n;
};
for (const d of SHIPS) for (const enemy of [false, true]) console.log(d.name, enemy ? '(seen from outside)' : '(your own)', count(new ShipMesh(env, d, enemy).group));
console.log('One pirate', count(new CrewMesh(0, env).group));
