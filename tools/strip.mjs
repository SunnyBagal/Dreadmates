// Strips of frames of a swing, drawn here in Node from the game's own shapes and motion: no browser, no server, about a second.
//   node tools/strip.mjs [smash reap rush rampage whirl fling leap pull ring turn reeling snap rake pounce balk ...] [part2] [part3]      the guardians, seen by somebody four paces off
//   node tools/strip.mjs [fall back cleave lunge draw guard rest chain pistol rifle wheel carry bucket ...] [third] [model] [look<n>]      writes .shots/strip-<name>.png
// Twelve frames to a strip, left to right and down. `third` shows the same moments from outside, from the front quarter.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Just enough of a page for the modules to load. Nothing here is drawn by the browser.
const pen = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4 * 1024 * 1024) : pen), apply: () => pen, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => pen, style: {} }), createElementNS: () => ({ style: {} }) };
globalThis.self ??= globalThis;
const root = new URL('../client/', import.meta.url), at = createRequire(new URL('package.json', root));
const THREE = await import(pathToFileURL(at.resolve('three').replace('three.cjs', 'three.module.js')).href);
const { ArmsView } = await import(new URL('src/scene/arms.ts', root).href), { lendHand } = await import(new URL('src/scene/hands.ts', root).href);
{ const f = readFileSync(new URL('public/hands.bin', root)); lendHand(f.buffer.slice(f.byteOffset, f.byteOffset + f.length)); }
const { CrewMesh } = await import(new URL('src/scene/crew.ts', root).href);
const models = await import(new URL('src/scene/models/index.ts', root).href);
const { CUT, ITEM, STROKES } = await import(new URL('../shared/src/index.ts', import.meta.url).href);

/** A picture with depth. */
class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.rgb = new Float32Array(w * h * 3); this.z = new Float32Array(w * h).fill(Infinity); }
  sky(x0, y0, w, h, pitch = 0) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y0 + y) * this.w + x0 + x) * 3, k = y / h - 0.5 - pitch, c = k < 0 ? [0.5 + k * 0.3, 0.66 + k * 0.2, 0.74] : [0.36 - k * 0.2, 0.3 - k * 0.16, 0.24 - k * 0.12]; this.rgb.set(c, i); }
    for (let y = 0; y < h; y++) this.rgb.set([0.1, 0.1, 0.1], ((y0 + y) * this.w + x0) * 3);
  }
  /** One mesh, as it stands in the world, seen by `camera`, into one frame of the strip. */
  mesh(o, camera, x0, y0, w, h, flat, wide = 1) {
    const g = o.geometry, pos = g.getAttribute('position'), col = g.getAttribute('color'), shine = g.getAttribute('shine'), idx = g.index, n = Math.min(idx ? idx.count : pos.count, g.drawRange.count), v = new THREE.Vector3(), L = new THREE.Vector3(-0.45, 0.75, 0.5).normalize();
    const world = [], clip = [], m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), eye = camera.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (o.isSkinnedMesh) o.applyBoneTransform(i, v);
      v.applyMatrix4(o.matrixWorld);
      world.push(v.clone());
      const e = m.elements, W = e[3] * v.x + e[7] * v.y + e[11] * v.z + e[15];
      clip.push([(e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12]) / W * wide, (e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13]) / W * wide, W]);
    }
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), N = new THREE.Vector3(), H = new THREE.Vector3(), V = new THREE.Vector3();
    for (let t = 0; t < n; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => (idx ? idx.getX(t + k) : t + k)), A = clip[a], B = clip[b], C = clip[c];
      if (A[2] < 0.06 || B[2] < 0.06 || C[2] < 0.06) continue;
      e1.subVectors(world[b], world[a]); e2.subVectors(world[c], world[a]); N.crossVectors(e1, e2).normalize();
      V.subVectors(eye, world[a]).normalize(); if (N.dot(V) < 0) N.negate();
      const s = shine ? shine.getX(a) : 0, spec = Math.max(0, N.dot(H.addVectors(L, V).normalize())) ** 24 * (0.15 + s * 0.9), k = 0.42 + 0.68 * Math.max(0, N.dot(L));
      const paint = (i) => (flat ? flat[i % 3] : (col ? col.getComponent(a, i) : 0.7) ** (1 / 2.2) * k + spec);
      const rgb = [paint(0), paint(1), paint(2)], alpha = (col?.itemSize === 4 ? (col.getW(a) + col.getW(b) + col.getW(c)) / 3 : 1);
      const X = (p) => x0 + (p[0] * 0.5 + 0.5) * w, Y = (p) => y0 + (0.5 - p[1] * 0.5) * h, ax = X(A), ay = Y(A), bx = X(B), by = Y(B), cx = X(C), cy = Y(C), area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(area) < 1e-6) continue;
      for (let y = Math.max(y0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(y0 + h - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(x0 + 1, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(x0 + w - 1, Math.max(ax, bx, cx)); x++) {
        const px = x + 0.5, py = y + 0.5, u = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area, q = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area;
        if (u < 0 || q < 0 || u + q > 1) continue;
        const z = 1 / ((1 - u - q) / A[2] + u / B[2] + q / C[2]), i = y * this.w + x;
        if (z >= this.z[i]) continue;
        if (alpha >= 1) this.z[i] = z;
        for (let r = 0; r < 3; r++) this.rgb[i * 3 + r] += (rgb[r] - this.rgb[i * 3 + r]) * alpha;
      }
    }
  }
  save(path) {
    // Two by two samples to a dot.
    const w = this.w >> 1, h = this.h >> 1, raw = Buffer.alloc(h * (w * 3 + 1));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let r = 0; r < 3; r++) { let s = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s += this.rgb[((y * 2 + b) * this.w + x * 2 + a) * 3 + r]; raw[y * (w * 3 + 1) + 1 + x * 3 + r] = Math.max(0, Math.min(255, s * 63.75)); }
    const crc = (b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
    const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; };
    const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
    writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
  }
}
const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

const OUT = process.env.OUT ?? fileURLToPath(new URL('../.shots/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const words = process.argv.slice(2), third = words.includes('third'), W = 640, H = 360, COLS = 4, ROWS = 3, DT = 1 / 60;

if (words.includes('model')) {
  const c = new Canvas(W * 3, H * 2), views = [[-1.571, 0.05], [1.571, 0.25], [-0.6, 0.5], [2.6, 0.35], [0, 0.1], [-1.2, -0.5]];
  const item = words.find((w) => ['pistol', 'rifle'].includes(w)) ?? 'cutlass', o = new THREE.Mesh(models[item]()), box = new THREE.Box3().setFromObject(o), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  o.updateMatrixWorld(true);
  views.forEach(([yaw, pitch], i) => {
    const cam = new THREE.PerspectiveCamera(30, W / H, 0.01, 50), d = i === 4 ? size * 0.9 : size * 1.25;
    cam.position.set(mid.x + Math.sin(yaw) * Math.cos(pitch) * d, mid.y + Math.sin(pitch) * d, mid.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(mid); cam.updateMatrixWorld(true);
    const x = (i % 3) * W, y = Math.floor(i / 3) * H; c.sky(x, y, W, H, 1); c.mesh(o, cam, x, y, W, H);
  });
  c.save(`${OUT}strip-model-${item}.png`);
}

// Pirates by look (see lookOf): front, side, back and walking, then all of them 40 metres off. `heroes` for the four newest, or numbers after it.
if (words.includes('heroes')) {
  const stub = new Proxy({}, { get: () => new Proxy({}, { get: () => ({ value: 0 }) }) }), nums = words.filter((w) => /^\d+$/.test(w)).map(Number), whos = nums.length ? nums : [8, 9, 10, 11], each = 320, tall = 400;
  const c = new Canvas(each * 8, tall * whos.length + 300), heroOfLook = (who) => (who < 4 ? who + 1 : who >= 8 ? who - 3 : 0);
  const put = (who, moment, speed, turn, cam, x, y, w, h, sky = true) => {
    const body = new CrewMesh(who, stub), view = { frame: 0, speed, forward: speed, station: 0, grounded: true, ctl: 0, pitch: 0, time: 0, y: 0, busy: 0, load: 0, item: 0, hero: heroOfLook(who) };
    for (let n = 0; n < 60; n++) { view.time = moment + n * DT; body.animate(view, DT); }
    body.group.rotation.y = turn; body.group.updateMatrixWorld(true); body.mesh.skeleton.update();
    if (sky) c.sky(x, y, w, h, 0.1);
    c.mesh(body.mesh, cam, x, y, w, h);
    return body.mesh.geometry.getAttribute('position').count / 3;
  };
  const near = new THREE.PerspectiveCamera(34, each / tall, 0.05, 100); near.position.set(0, 1.25, 4.3); near.lookAt(0, 1.08, 0); near.updateMatrixWorld(true);
  whos.forEach((who, r) => {
    let n = 0;
    [[4.6, 0, 0], [4.6, 0, 0.7], [4.6, 0, 1.57], [4.6, 0, 2.6], [0.6, 0, 0.3], [0.7, 0, -0.5], [2, 4.6, 0.9], [2.12, 4.6, 1.57]].forEach(([moment, speed, turn], i) => { n = put(who, moment, speed, turn, near, i * each, r * tall, each, tall); });
    console.log('look', who, 'triangles', n);
  });
  // As small as they are at 40 metres on a 1080p screen, twice over.
  const far = new THREE.PerspectiveCamera(70, 1, 0.1, 100), all = [0, 1, 2, 3, 8, 9, 10, 11]; far.position.set(0, 1.6, 40); far.lookAt(0, 1.2, 0); far.zoom = 4320 / 300; far.updateProjectionMatrix(); far.updateMatrixWorld(true);
  all.forEach((who, i) => put(who, 4.6, 0, i % 2 ? 0.6 : 2.6, far, i * each, tall * whos.length, 300, 300));
  c.save(`${OUT}strip-heroes.png`);
}

// Figs at everything he does, from the front quarter and close to.
if (words.includes('figs')) {
  const { FigsMesh } = await import(new URL('src/scene/figs.ts', root).href), each = 400, c = new Canvas(each * 6, each * 2), cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  cam.position.set(0.75, 0.62, 1.35); cam.lookAt(0, 0.27, -0.03); cam.updateMatrixWorld(true);
  [[0, 2, 0], [0, 6, 0], [0, 11, 0], [0, 16, 0], [0, 21, 0], [3, 3, 0, true], [1, 1, 6], [1, 1.12, 6], [1, 1.3, 6, true], [4, 1, 6], [2, 1, 0], [2, 1.3, 0]].forEach(([act, until, speed, load], i) => {
    const f = new FigsMesh(new THREE.MeshStandardMaterial());
    for (let t = 0; t < until; t += DT) f.animate(act, t, speed, 0, !!load, DT);
    f.group.updateMatrixWorld(true); f.mesh.skeleton.update();
    const x = (i % 6) * each, y = Math.floor(i / 6) * each; c.sky(x, y, each, each, 0.1); c.mesh(f.mesh, cam, x, y, each, each);
    if (!i) console.log('triangles', f.mesh.geometry.getAttribute('position').count / 3);
  });
  c.save(`${OUT}strip-figs.png`);
}

// The guardians at each of their acts, from the first warning to standing open. The bar under each frame is red while it can hurt.
const GUARDIANS = { smash: 9, throw: 10, reap: 11, rush: 12, feint: 13, rampage: 14, leap: 15, pull: 16, whirl: 17, fling: 18, ring: 19, turn: 20, reeling: 21, snap: 7, pounce: 8, rake: 22, balk: 23, asleep: 0, waking: 2, hunting: 3, cover: 24 };
for (const name of words.filter((w) => w in GUARDIANS)) {
  const { GuardMesh } = await import(new URL('src/scene/guards.ts', root).href), { blowOf, GUARDS } = await import(new URL('../shared/src/index.ts', import.meta.url).href);
  const act = GUARDIANS[name], kind = GUARDS[0].blows.includes(act) || words.includes('crab') ? 0 : 1, part = words.includes('part3') ? 2 : words.includes('part2') ? 1 : 0, b = blowOf(act, part), long = b ? b.wind + b.strike + Math.min(b.rest * 0.8, 1.2) : act === 21 ? 2.4 : 2.2;
  const m = new GuardMesh(kind, { u: { uTime: { value: 0 } } }), c = new Canvas(W * COLS, H * ROWS), cam = new THREE.PerspectiveCamera(kind ? 50 : 40, W / H, 0.05, 100), g = m.mesh.geometry, glow = g.getAttribute('glow'), pos = g.getAttribute('position');
  // What only shows later in the fight is left out here, as the shader leaves it out.
  const kept = []; for (let i = 0; i < pos.count; i++) if (glow.getX(Math.floor(i / 3) * 3) <= part + 1.5) kept.push(i); m.mesh.geometry = g.clone(); m.mesh.geometry.setIndex(kept); 
  cam.position.set(kind ? -3.4 : -1.8, 1.7, kind ? 7 : 4.4); cam.lookAt(0, kind ? 1.9 : 0.8, 0.4); cam.updateMatrixWorld(true);
  const from = Math.max(0, b ? 0 : 0), view = { act: 3, age: 9, speed: 0, hp: 1, time: 0, part };
  for (let n = 0; n < 60; n++) { view.time += DT; m.animate(view, DT); }
  view.act = act;
  let next = 0;
  for (let n = 0; next < 12; n++) {
    view.age = from + n * DT; view.time += DT; m.animate(view, DT);
    if (view.age < from + (long - from) * next / 11 - 1e-6) continue;
    m.group.updateMatrixWorld(true); m.mesh.skeleton.update();
    const x = (next % COLS) * W, y = Math.floor(next / COLS) * H; c.sky(x, y, W, H, 0.05); c.mesh(m.mesh, cam, x, y, W, H);
    const hot = b && view.age >= b.wind && view.age <= b.wind + b.strike; for (let q = 0; q < 10; q++) for (let k = 0; k < W * Math.min(1, view.age / long) - 1; k++) c.rgb.set(hot ? [0.9, 0.15, 0.1] : [0.8, 0.75, 0.5], ((y + H - 1 - q) * c.w + x + k) * 3);
    next++;
  }
  const file = `${OUT}strip-${name}${part ? `-part${part + 1}` : ''}.png`;
  c.save(file); console.log(file, 'triangles', g.getAttribute('position').count / 3);
}

/** What a player does through a strip, as the arms are told it: a list of moments, one a step. */
const swing = (cuts, from, to) => {
  const s = []; let step = 0, ago = 9;
  for (let n = 0; n < 40; n++) s.push({ item: ITEM.SWORD, cut: 0, since: 9, guard: 0 });
  for (const cut of cuts) for (step = 1; step <= STROKES[cut].next; step++) s.push({ item: ITEM.SWORD, cut, since: (ago = (step - 1) * DT), guard: 0 });
  for (let n = 0; n < 24; n++) s.push({ item: ITEM.SWORD, cut: cuts.at(-1), since: (ago += DT), guard: 0 });
  return { s, from: 40 + (from ?? -1), to: to === undefined ? undefined : 40 + to };
};
const long = (c) => STROKES[c].wind + STROKES[c].sweep;
const gun = (item, load) => { const s = []; for (let n = 0; n < 150; n++) s.push({ item, cut: 0, since: n < 20 ? 9 : (n - 20) * DT, guard: 0, charge: n < 40 ? 0 : Math.min(1, (n - 40) / load) }); return { s, from: 8, to: 40 + load }; };
const busy = (toil) => () => ({ s: Array.from({ length: 90 }, (_, n) => ({ item: 0, cut: 0, since: 9, guard: 0, toil: (t) => toil(t, n) })), from: 0, to: 88 });
const before = (x, y, z) => new THREE.Matrix4().makeTranslation(x, 1.54 + y, z);
const SCENES = {
  pistol: () => gun(ITEM.PISTOL, 90), rifle: () => gun(ITEM.RIFLE, 100), wheel: busy((t, n) => t.wheel(before(0, -0.5, 0.95), n * 0.03)), carry: busy((t) => t.carry(1, before(0, -0.85, 0.75))), bucket: busy((t) => t.bucket(new THREE.Vector3(0.2, -0.3, -0.6), new THREE.Euler())),
  fall: () => swing([CUT.FALL], 0, long(0) + 9), back: () => swing([CUT.FALL, CUT.BACK], STROKES[0].next, STROKES[0].next + long(1) + 9),
  cleave: () => swing([CUT.FALL, CUT.BACK, CUT.CLEAVE], 48, 48 + long(2) + 12), lunge: () => { const o = swing([CUT.LUNGE], -2, long(3) + 14); for (let n = 10; n < 41; n++) o.s[n].guard = Math.min(12, n - 9); return o; },
  chain: () => swing([CUT.FALL, CUT.BACK, CUT.CLEAVE], 0, 90), rest: () => swing([CUT.FALL], STROKES[0].next - 6, STROKES[0].next + 22),
  draw: () => { const s = []; for (let n = 0; n < 60; n++) s.push({ item: n < 6 ? 0 : ITEM.SWORD, cut: 0, since: 9, guard: 0 }); return { s, from: 6, to: 34 }; },
  sheathe: () => { const s = []; for (let n = 0; n < 60; n++) s.push({ item: n < 30 ? ITEM.SWORD : 0, cut: 0, since: 9, guard: 0 }); return { s, from: 29, to: 52 }; },
  guard: () => { const s = []; for (let n = 0; n < 80; n++) s.push({ item: ITEM.SWORD, cut: 0, since: 9, guard: n < 30 ? 0 : n < 56 ? Math.min(12, n - 29) : 0 }); return { s, from: 29, to: 68 }; },
};
for (const name of words.filter((w) => SCENES[w])) {
  const { s, from, to } = SCENES[name](), c = new Canvas(W * COLS, H * ROWS), pitch = -0.05;
  const camera = new THREE.PerspectiveCamera(74, W / H, 0.05, 100), scene = new THREE.Scene(), look = Number(words.find((w) => /^look\d+$/.test(w))?.slice(4) ?? 0), arms = new ArmsView(camera, look), body = new CrewMesh(look, new Proxy({}, { get: () => new Proxy({}, { get: () => ({ value: 0 }) }) }));
  scene.add(camera, body.group); scene.add(arms.trails.mesh);
  const quarter = new THREE.PerspectiveCamera(36, W / H, 0.05, 100); quarter.position.set(words.includes('side') ? -4.2 : -1.9, 1.7, words.includes('side') ? 0.4 : 3.7); quarter.lookAt(0, 1.05, 0.2);
  camera.position.set(0, 1.54, 0); camera.rotation.set(pitch, Math.PI, 0, 'YXZ');
  const end = Math.min(to ?? s.length - 1, s.length - 1), wants = Array.from({ length: 12 }, (_, i) => Math.round(from + (end - from) * i / 11));
  const view = { frame: 0, speed: 0, forward: 1, station: 0, grounded: true, ctl: 0, pitch, time: 0, y: 0, busy: 0, load: 0, charge: 0, blow: 9, aim: true };
  s.forEach((m, n) => {
    Object.assign(view, { item: m.item, cut: m.cut, swing: m.swing, guard: m.guard, time: n * DT, blow: m.since });
    arms.give(body, m.item);
    arms.toil.rest(); m.toil?.(arms.toil);
    arms.update(!third, m.item, m.since, m.charge ?? 0, m.cut, m.guard, false, 0, DT);
    body.animate(view, DT);
    scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    arms.trails.begin(); arms.trails.add(third ? body.fencer : arms.fencer, third ? body.place : arms.place); arms.trails.end();
    wants.forEach((w, i) => {
      if (w !== n) return;
      const x = (i % COLS) * W, y = Math.floor(i / COLS) * H, cam = third ? quarter : camera;
      c.sky(x, y, W, H, third ? 0.1 : Math.sin(pitch));
      body.mesh.skeleton.update(); cam.updateMatrixWorld(true);
      const see = []; (third ? body.group : camera).traverse((o) => { if (o.isMesh && shown(o)) see.push(o); });
      if (arms.trails.mesh.visible) see.push(arms.trails.mesh);
      // What is in our own hands has a lens of its own: see `focus` in hands.ts.
      for (const o of see) c.mesh(o, cam, x, y, W, H, undefined, third || o === arms.trails.mesh ? 1 : models.LENS.wide.value);
    });
  });
  const file = `${OUT}strip-${name}${third ? '-third' : ''}${words.includes('side') ? '-side' : ''}${look ? `-look${look}` : ''}.png`;
  c.save(file); console.log(file);
}
