// Plays each hero's Q and ultimate in a real browser and pictures them: URL=... PORT=... SHOTS=<folder>/ node tools/ables.mjs [keg choir oak ...]
import { chromium } from '@playwright/test';
import { digSite } from '../shared/src/index.ts';
const TREASURE = digSite(0);
const base = process.env.URL, port = process.env.PORT, out = process.env.SHOTS;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const bad = new Set();
const open = async (q) => { const c = await browser.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) bad.add(m.text().slice(0, 500)); }); p.on('pageerror', (e) => bad.add(e.message + (e.stack ?? '').slice(0, 300))); await p.goto(`${base}/?test=1&dpr=1&port=${port}&${q}`); await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 40000 }); await p.evaluate(() => window.__dm.board()); return p; };
const send = (p, m) => p.evaluate((m) => window.__dm.net().room.send('test', m), m);
const me = (p) => p.evaluate(() => { const n = window.__dm.net(), s = n.self; return { x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), v: +Math.hypot(s.vx, s.vy, s.vz).toFixed(1), frame: s.frame, st: s.station, cool: s.cool, knack: s.knack, hook: s.hook, corr: +n.correction.toFixed(3) }; });
const look = (p, yaw, pitch) => p.evaluate(([y, q]) => { const c = window.__dm.controls; c.yaw = y; c.pitch = q; }, [yaw, pitch]);
const shot = async (p, n) => { await p.screenshot({ path: `${out}${n}.png` }); };
const log = (...a) => console.log(...a.map((x) => typeof x === 'object' ? JSON.stringify(x) : x));
/** A camera in the ship's own space, and back to our own eyes. */
const cam = (p, from, to, ship = true) => p.evaluate((c) => window.__dm.cam(c), from && { ship, from: { x: from[0], y: from[1], z: from[2] }, to: { x: to[0], y: to[1], z: to[2] } });
const wait = (p, ms) => p.waitForTimeout(ms);
/** Look straight at the raider: at her middle, `up` metres over her waterline and `along` towards her bow. */
const aim = (p, up = 2.4, along = 0) => p.evaluate(([up, along]) => { const d = window.__dm, f = d.fight().foes[0].pose, e = d.camera.position, c = d.controls, x = f.x + Math.sin(f.heading) * along - e.x, z = f.z + Math.cos(f.heading) * along - e.z; c.yaw = Math.atan2(x, z) - d.pose.heading; c.pitch = Math.atan2(up - e.y, Math.hypot(x, z)); }, [up, along]);
/** A camera beside the raider, in the world. */
const her = async (p, side, up, along, to = 2) => { const f = await p.evaluate(() => { const o = window.__dm.fight().foes[0].pose; return [o.x, o.z, o.heading]; }), s = Math.sin(f[2]), c = Math.cos(f[2]); await cam(p, [f[0] + c * side + s * along, up, f[1] - s * side + c * along], [f[0], to, f[1]], false); };
/** Out at sea with a raider lying off our left side. */
const sea = async (hero, far = 24, q = '') => { const p = await open(`seed=7&storm=0&${/hour=/.test(q) ? '' : 'hour=11&'}hero=${hero}&${q}`); await send(p, { at: [0, 0, 0], anchor: 1, holdFire: true, ...(far ? { foe: { far, bearing: 1.57, heading: 0 } } : {}) }); await wait(p, 700); return p; };
const works = (p) => p.evaluate(() => [...window.__dm.net().voyage.works].filter((w) => w.kind).map((w) => ({ kind: w.kind, frame: w.frame, x: +w.x.toFixed(2), y: +w.y.toFixed(2), z: +w.z.toFixed(2), yaw: w.yaw, n: w.n })));
const S = {
  async keg() {
    const p = await sea(2, 22); await send(p, { place: [1.2, 1.5, 0.6] }); await wait(p, 600); await aim(p, 3.4); await wait(p, 100);
    await p.keyboard.press('q'); await wait(p, 200); await shot(p, 'keg-fly'); await wait(p, 900); log('keg', await works(p)); await shot(p, 'keg-stuck');
    await her(p, -7, 6, -7); await wait(p, 500); await shot(p, 'keg-her'); await cam(p); 
    const q = await sea(2, 0); await send(q, { place: [0, 1.5, 1] }); await look(q, 0.1, -0.75); await wait(q, 500); await q.keyboard.press('q'); await wait(q, 1100); log('keg at home', await works(q)); await shot(q, 'keg-home');
    await q.evaluate(() => window.__dm.thirdPerson(true)); await cam(q, [-9, 6, 9], [0, 1.6, 1]); await wait(q, 4650); await shot(q, 'keg-bang'); await wait(q, 250); await shot(q, 'keg-after');
  },
  async choir() {
    const p = await sea(2, 60); await send(p, { place: [0.4, 1.5, 1], ult: 100 }); await look(p, 1.57, 0); await wait(p, 600); await p.keyboard.press('x'); await wait(p, 700); await shot(p, 'choir-call');
    await wait(p, 1700); await shot(p, 'choir-eyes'); await cam(p, [-9, 9, -16], [12, 2, 4]); for (let i = 0; i < 4; i++) { await wait(p, 350); await shot(p, `choir-${i}`); } log('choir', await works(p));
  },
  async oak() {
    for (const level of [1, 2, 3]) {
      const p = await sea(4, 0, `ship=${level}`), deck = [0, 1.5, 2.2, 2.5][level], big = [0, 1, 1.6, 2][level];
      await send(p, { place: [0.9, deck, 0.6] }); await look(p, 1.57, 0); await wait(p, 600); await p.keyboard.press('q'); await wait(p, 130); if (level === 1) await shot(p, 'oak-rise');
      await wait(p, 700); log('oak', level, await works(p)); await shot(p, `oak-${level}-eyes`);
      await cam(p, [13 * big, 5 * big, 9 * big], [0, 2 * big, 0]); await wait(p, 300); await shot(p, `oak-${level}-out`);
      await cam(p, [-2.5 * big, deck + 5 * big, -9 * big], [1, deck, 1]); await wait(p, 300); await shot(p, `oak-${level}-in`); await p.context().close();
    }
    const p = await sea(4, 0); await send(p, { land: [TREASURE.x, TREASURE.z] }); await look(p, 0.4, -0.1); await wait(p, 900); await p.keyboard.press('q'); await wait(p, 700); log('ashore', await works(p)); await p.evaluate(() => window.__dm.thirdPerson(true)); await wait(p, 300); await shot(p, 'oak-ashore');
  },
  async lines() {
    const p = await sea(1, 45); await send(p, { place: [1, 1.5, 0.6], ult: 100 }); await aim(p); await wait(p, 500); await p.keyboard.press('x'); await wait(p, 1500); await shot(p, 'lines-eyes'); await cam(p, [-3, 9, -13], [6, 1.5, 3]);
    for (let i = 0; i < 3; i++) { await wait(p, 900); await shot(p, `lines-${i}`); } log('lines', await works(p)); await wait(p, 4500); await shot(p, 'lines-chop'); log('lines', await works(p));
  },
  async gaff() {
    const p = await sea(1, 11); await send(p, { place: [1.2, 1.5, 0.6] }); await wait(p, 500);
    // Kept on the nearest of her men, as a hand would, while she sails by.
    await p.evaluate(() => { const d = window.__dm, f = d.fight().foes[0], o = d.camera.position.clone(), e = d.camera.position; const on = () => { let best = 99, at; for (const c of f.crew) { c.group.getWorldPosition(o); const far = o.distanceTo(e); if (c.group.visible && far < best) { best = far; at = o.clone(); } } if (at) { const x = at.x - e.x, z = at.z - e.z; d.controls.yaw = Math.atan2(x, z) - d.pose.heading; d.controls.pitch = Math.atan2(at.y + 0.9 - e.y, Math.hypot(x, z)); } requestAnimationFrame(on); }; on(); });
    await wait(p, 150); await shot(p, 'gaff-mark'); await p.keyboard.press('q'); await wait(p, 450); await shot(p, 'gaff-pull');
  },
  /** The whirlpool under a raider under way: from Nix's eyes, from beside, from high up, and as it is from inside the hole. Start the server with COLYSEUS_LATENCY=150 to see it from far off. */
  async maw() {
    const p = await sea(3, 45), tell = (n) => p.evaluate((n) => { const d = window.__dm, s = d.net().voyage, f = d.fight().foes[0].pose; return [n, 'age', +(s.t - s.maw.from).toFixed(1), 'off', +Math.hypot(f.x - s.maw.x, f.z - s.maw.z).toFixed(1), 'y', +f.y.toFixed(1), 'roll', +f.roll.toFixed(2), 'water', +s.foes[0].ship.flood.toFixed(2), 'corr', +d.net().correction.toFixed(3)].join(' '); }, n);
    const eye = async (side, up, back, n) => { const m = await p.evaluate(() => { const m = window.__dm.net().voyage.maw; return [m.x, m.z]; }); await cam(p, [m[0] + side, up, m[1] + back], [m[0], -4, m[1]], false); await wait(p, 250); await shot(p, n); log(await tell(n)); };
    await send(p, { place: [1, 1.5, 0.6], ult: 100 }); await aim(p); await wait(p, 500); await p.keyboard.press('x'); await wait(p, 2600); await shot(p, 'maw-opens'); log(await tell('opens')); await wait(p, 1800); await shot(p, 'maw-eyes'); log(await tell('eyes'));
    await eye(-30, 16, -22, 'maw-side'); await eye(-10, 55, -30, 'maw-high'); await eye(-9, 3, -12, 'maw-low'); await cam(p); await wait(p, 1800); await shot(p, 'maw-late'); log(await tell('late'));
    await eye(-34, 14, 10, 'maw-end'); for (let i = 0; i < 6; i++) { await wait(p, 600); await shot(p, `maw-end-${i}`); log(await tell(`end ${i}`)); }
  },
  async leap() {
    const p = await sea(3, 40); const at = await p.evaluate(() => { const o = window.__dm.fight().foes[0].pose; return [o.x + Math.sin(o.heading) * 3, o.z + Math.cos(o.heading) * 3]; }); await send(p, { water: [at[0] - 7, -9, at[1]] }); await wait(p, 300); await look(p, 1.57, 1.05); await p.keyboard.down('w'); await p.keyboard.press('q'); await wait(p, 700); await shot(p, 'leap-deep'); await her(p, -9, 6, -10);
    for (let i = 0; i < 4; i++) { await wait(p, 260); await shot(p, `leap-${i}`); } log('leap', await me(p));
  },
  async spared() {
    const p = await sea(4, 0); await send(p, { place: [0, 1.5, 1.6], ult: 100, breach: 4, flood: 0.92 }); await wait(p, 700); await cam(p, [-13, 6, 11], [0, 2, 0]); await wait(p, 200); await shot(p, 'spared-low'); await p.keyboard.press('x'); await wait(p, 900); await shot(p, 'spared-0'); await wait(p, 1500); await shot(p, 'spared-1');
    await cam(p); await wait(p, 300); await shot(p, 'spared-eyes'); await wait(p, 6200); log('spared', await works(p)); await shot(p, 'spared-due');
  },
  async gangway() {
    const p = await sea(1, 30), q = await open(`room=${new URL(p.url()).searchParams.get('room')}&hero=4`); await send(p, { place: [1, 1.5, 0.6], ult: 100 }); await send(q, { place: [0.5, 1.5, 2] }); await aim(p); await look(q, 1.57, 0); await cam(q, [-4, 8, -12], [3, 1.5, 2]); await wait(p, 500);
    await p.keyboard.press('x'); await wait(p, 3200); await q.keyboard.press('q'); for (let i = 0; i < 5; i++) { await wait(q, 260); await shot(q, `gangway-${i}`); }
  },
  /** Gale's wall by day and by night, and a fair wind in the sail. */
  async wind() {
    for (const hour of [11, 23]) {
      const p = await open(`seed=7&storm=0&hour=${hour}&hero=5`); await send(p, { at: [0, 0, 0], anchor: 1, hour, place: [1, 1.5, 0.6] }); await look(p, 1.57, 0); await wait(p, 700); await p.keyboard.press('q'); await wait(p, 900); await shot(p, `wind-eyes-${hour}`);
      await cam(p, [-4, 9, -14], [2, 2, 3]); await wait(p, 300); await shot(p, `wind-wall-${hour}`); await p.context().close();
    }
    const p = await sea(5, 0); await send(p, { place: [0, 1.5, -1] }); await look(p, 0, 0.2); await wait(p, 500); await p.keyboard.press('q'); await cam(p, [-12, 7, -10], [0, 4, 1]); await wait(p, 900); await shot(p, 'wind-sail');
  },
  /** A double beside whoever it is of: as a friend sees it, and as Silk does. */
  async doubles() {
    await Promise.all([1, 4, 8].map(async (hero) => {
      const p = await sea(6, 0), q = await open(`room=${new URL(p.url()).searchParams.get('room')}&hero=${hero}`);
      await send(p, { place: [-0.9, 1.5, 0.2] }); await send(q, { place: [0.9, 1.5, 0.2] }); await look(q, 1.2, 0); await look(p, 1.571, -0.2); await wait(p, 700); await shot(p, `double-${hero}-point`);
      await p.keyboard.press('q'); await wait(p, 120); await shot(p, `double-${hero}-press`); await wait(p, 700); await send(p, { place: [0.2, 1.5, -3.4] }); await wait(p, 900); log('double', hero, await works(p), await me(p));
      for (const [o, n] of [[p, 'silk'], [q, 'friend']]) { await o.evaluate(() => window.__dm.thirdPerson(true)); await cam(o, [0, 3.1, 4.6], [0, 2.4, 0]); await wait(o, 500); await shot(o, `double-${hero}-${n}`); }
    }));
  },
  /** One of her men, copied on to our deck, and one of Silk; then a cut at the first. */
  async raider() {
    const p = await sea(6, 13); await send(p, { place: [1.4, 1.5, 0.6] }); await wait(p, 500);
    // Kept on her nearest man, as a hand would, while she sails by.
    await p.evaluate(() => { const d = window.__dm, f = d.fight().foes[0], o = d.camera.position.clone(), e = d.camera.position, c = d.controls; window.follow = true; const on = () => { let best = 99, at; for (const m of f.crew) { m.group.getWorldPosition(o); const far = o.distanceTo(e); if (far < best) { best = far; at = o.clone(); } } if (at) { const x = at.x - e.x, y = at.y + 0.95 - e.y, z = at.z - e.z; c.yaw = Math.atan2(x, z) - d.pose.heading; c.pitch = Math.atan2(y, Math.hypot(x, z)); } if (window.follow) requestAnimationFrame(on); }; on(); });
    await wait(p, 300); await shot(p, 'raider-point'); await p.keyboard.press('q'); await wait(p, 600); await p.evaluate(() => { window.follow = false; }); await send(p, { place: [1.2, 1.5, -1.6] }); await look(p, 1.2, 1.2); await wait(p, 600); await p.keyboard.press('q'); await wait(p, 600); await send(p, { place: [-1.3, 1.5, -0.4] }); await wait(p, 500); log('raider', await works(p), await me(p));
    await p.evaluate(() => window.__dm.thirdPerson(true)); await cam(p, [-2.2, 3.4, 4.8], [0.8, 2.2, -0.6]); await wait(p, 400); await shot(p, 'raider-both');
    await send(p, { place: [1.35, 1.5, 1.9] }); await p.evaluate(() => { window.__dm.controls.item = 1; }); await look(p, Math.PI, -0.1); await wait(p, 700); await p.mouse.move(640, 360); await p.mouse.down(); await wait(p, 60); await p.mouse.up();
    for (let i = 0; i < 4; i++) { await wait(p, 130); await shot(p, `raider-cut-${i}`); } log('after the cut', await works(p));
  },
  /** Nix comes home over our side on a spout, and Rook swims into it and comes up after. */
  async spout() {
    const p = await sea(3, 0), q = await open(`room=${new URL(p.url()).searchParams.get('room')}&hero=1`); await send(p, { water: [14, -1.3, 1] }); await send(q, { water: [17, -1.3, 1] }); await p.evaluate(() => window.__dm.thirdPerson(true));
    for (const o of [p, q]) { await look(o, -1.571, 0); await cam(o, [9, 4, 11], [5, 2.4, 0.6]); } await wait(p, 500);
    await p.keyboard.down('w'); await p.keyboard.press('q'); await wait(p, 640); await p.keyboard.press('q'); await q.keyboard.down('w');
    for (let i = 0; i < 5; i++) { await wait(p, 110); await shot(p, `spout-${i}`); } await p.keyboard.up('w'); log('nix', await me(p));
    for (let i = 0; i < 12; i++) { await wait(p, 260); await shot(p, `spout-friend-${i}`); } await q.keyboard.up('w'); await wait(p, 700); log('rook', await me(q));
  },
  async stew() {
    const p = await sea(7, 0); await send(p, { place: [0, 1.5, -1.5] }); await look(p, 0, -0.4); await wait(p, 500); await p.keyboard.press('q'); await wait(p, 900); await shot(p, 'stew-pot'); await p.keyboard.press('q'); await wait(p, 1200); await shot(p, 'stew-spilt');
    await cam(p, [-5, 6, -4], [0, 1.5, 1]); await wait(p, 200); await shot(p, 'stew-above'); log('stew', await works(p));
  },
  async harpoon() {
    // Every able that is told, and when, since the page was opened.
    const hear = (p) => p.evaluate(() => { const a = window.__dm.abilities, real = a.told.bind(a); window.heard = []; a.told = (t, m) => { real(t, m); window.heard.push([Math.round(performance.now()), m.k, m.on ?? '']); }; });
    const heard = (p) => p.evaluate(() => window.heard);
    for (const n of [0, 1, 2, 3]) {
      const p = await sea(9, 14); await hear(p); await send(p, { place: [1.2, 1.5, 0.6] }); await wait(p, 600);
      // Where the head and shoulders of one of her men will be when it gets there, going by what we have seen her do. The rail hides the rest of him.
      await p.evaluate(async (n) => {
        const d = window.__dm, m = d.fight().foes[0].crew[n].group.matrixWorld.elements, x0 = m[12], z0 = m[14], t0 = performance.now(); await new Promise((k) => setTimeout(k, 250));
        const s = (performance.now() - t0) / 1000, e = d.camera.position, c = d.controls, vx = (m[12] - x0) / s, vz = (m[14] - z0) / s; let x = m[12] - e.x, z = m[14] - e.z; const y = m[13] + 1.5 - e.y, t = Math.hypot(x, z) / 38 + 0.02; x += vx * t; z += vz * t; const far = Math.hypot(x, z);
        c.yaw = Math.atan2(x, z) - d.pose.heading; c.pitch = Math.atan2(y, far) - 0.05 + 12 * far / (2 * 38 * 38);
      }, n);
      await p.keyboard.press('q'); if (!n) { await wait(p, 150); await shot(p, 'iron-fly'); } await wait(p, n ? 750 : 400); await shot(p, `iron-eyes-${n}`); log('iron', n, await works(p), await heard(p));
      // Close beside him, from the side we threw from.
      await p.evaluate((n) => { const o = window.__dm.fight().foes[0].crew[n].group.matrixWorld.elements, e = window.__dm.camera.position, x = e.x - o[12], z = e.z - o[14], far = Math.hypot(x, z); window.__dm.cam({ from: { x: o[12] + x / far * 3.4 + 1, y: o[13] + 3, z: o[14] + z / far * 3.4 + 1 }, to: { x: o[12], y: o[13] + 0.9, z: o[14] } }); }, n);
      await wait(p, 60); await shot(p, `iron-man-${n}`); await p.context().close();
    }
    const q = await sea(9, 20); await hear(q); await send(q, { place: [1.2, 1.5, 0.6] }); await wait(q, 500); await aim(q, 0.9, 3); await wait(q, 100); await q.keyboard.press('q'); await wait(q, 700); log('cask', await works(q)); await shot(q, 'cask-eyes'); await her(q, -15, 6, -8); await wait(q, 300); await shot(q, 'cask-side'); await wait(q, 5000); log('cask', await heard(q));
  },
  async whale() {
    const p = await sea(9, 42); await send(p, { place: [1.2, 1.5, 0.6], ult: 100 }); await aim(p); await wait(p, 500); await p.keyboard.press('x'); await wait(p, 2950); await shot(p, 'whale-boil');
    for (let i = 0; i < 9; i++) { await wait(p, 230); await shot(p, `whale-${i}`); } log('whale', await works(p), await p.evaluate(() => window.__dm.fight().foes[0].pose));
    await p.context().close(); const q = await sea(9, 42); await send(q, { place: [1.2, 1.5, 0.6], ult: 100 }); await aim(q); await wait(q, 500); await q.keyboard.press('x'); await her(q, 26, 7, -14, 3); await wait(q, 3150); for (let i = 0; i < 9; i++) { await shot(q, `whale-near-${i}`); await wait(q, 250); }
  },
  /** The great wave taken side on: us off our own rail; and a raider met by it before her captain can come round. */
  async surge() {
    for (const n of ['ours', 'her']) {
      const p = await sea(5, 45), beam = await p.evaluate(() => window.__dm.net().ship.beam), age = () => p.evaluate(() => { const s = window.__dm.net().voyage; return s.swell.from ? s.t - s.swell.from : -1; });
      await send(p, { place: [beam - 0.4, 1.5, 0.6], ult: 100 }); await aim(p); await wait(p, 500); await p.keyboard.press('x');
      if (n === 'her') { while (await age() < 5.2) await wait(p, 50); const dir = await p.evaluate(() => { const d = window.__dm; return d.net().voyage.swell.dir - d.pose.heading; }); await send(p, { foe: { far: 45, bearing: dir, heading: 0 } }); }
      for (let i = 0; i < 16; i++) { await wait(p, n === 'her' ? 60 : 330); if (n === 'her') await her(p, -11, 7, 9); const o = await p.evaluate(() => { const n = window.__dm.net(), s = n.voyage; return [s.foes[0].men & 15, s.foes[0].ship?.flood]; }); log(n, i, (await age()).toFixed(1), o, await me(p)); if (n === 'her' || i > 4) await shot(p, `surge-${n}-${i}`); }
      await p.context().close();
    }
  },
  /** On a raider's deck as the whale comes up under her: from our own eyes, and from beside her with her men reeling. */
  async dazed() {
    for (const n of ['eyes', 'beside']) {
      const p = await sea(9, 42); await send(p, { place: [1.2, 1.5, 0.6], ult: 100, mates: false }); await aim(p); await wait(p, 500); await p.keyboard.press('x'); await wait(p, 2500); await send(p, { aboard: [0, 1] }); await look(p, 0, -0.1);
      for (let i = 0; i < 14; i++) { await wait(p, 150); if (n === 'beside') await her(p, -8, 6, 6, 2.4); await shot(p, `dazed-${n}-${i}`); log('dazed', n, i, await me(p), await p.evaluate(() => { const s = window.__dm.net(); return [s.self.daze, [...s.voyage.foes[0].fencers].map((m) => m.plight), +s.voyage.foes[0].ship.flood.toFixed(2)]; })); }
      await p.context().close();
    }
  },
  /** The smoke bomb among her men by day and by night, from our deck, from beside her, and from inside it on her deck; and one at our own feet. */
  async bomb() {
    for (const hour of [11, 23]) {
      const p = await sea(10, 15, `hour=${hour}`); await send(p, { place: [1.2, 1.5, 0.6] }); await wait(p, 300); await aim(p, 2.2, 0.5); await wait(p, 40); await p.keyboard.press('q'); await wait(p, 250); await shot(p, `bomb-fly-${hour}`);
      await wait(p, 500); await shot(p, `bomb-burst-${hour}`); log('bomb', await works(p)); const w = (await works(p)).find((o) => o.kind === 17);
      if (w && w.frame !== 1000) { await send(p, { aboard: [w.x, w.z] }); await wait(p, 150); await shot(p, `bomb-in-${hour}`); await send(p, { aboard: [w.x, w.z - 4.5] }); await look(p, 0, -0.05); await wait(p, 100); await shot(p, `bomb-aboard-${hour}`); await her(p, -9, 6, 8); await wait(p, 60); await shot(p, `bomb-her-${hour}`); } await p.context().close();
    }
    const p = await sea(10, 30); await send(p, { place: [0, 1.5, 1] }); await look(p, 0.3, -1.2); await wait(p, 400); await p.keyboard.press('q'); await wait(p, 1300); await look(p, 1.57, 0); await wait(p, 100); await shot(p, 'bomb-own'); await p.evaluate(() => window.__dm.thirdPerson(true)); await cam(p, [-8, 5, 8], [0, 2, 0]); await wait(p, 200); await shot(p, 'bomb-hide');
  },
  /** The great fog by day and by night: rolling out, from our deck, from a raider's distance, with a gun going off in it, and at its end. */
  async fog() {
    for (const hour of [11, 18, 23]) {
      const p = await sea(10, 55, `hour=${hour}`); await send(p, { place: [1.2, 1.5, 0.6], ult: 100 }); await look(p, 1.57, 0); await wait(p, 500); await p.keyboard.press('x'); await wait(p, 1900); await shot(p, `fog-roll-${hour}`); await wait(p, 2000); await shot(p, `fog-eyes-${hour}`); await look(p, 0, 0.1); await wait(p, 200); await shot(p, `fog-bow-${hour}`);
      await cam(p, [62, 6, 20], [0, 7, 0]); await wait(p, 250); await shot(p, `fog-hers-${hour}`); await cam(p, [-70, 45, -70], [0, 5, 0]); await wait(p, 250); await shot(p, `fog-high-${hour}`);
      await cam(p, [62, 6, 20], [0, 7, 0]); await wait(p, 5200); await shot(p, `fog-late-${hour}`); await wait(p, 2700); await shot(p, `fog-thin-${hour}`); log('fog', await works(p)); await p.context().close();
    }
  },
  /** Face to face with one of her men while the supper burns: from her own eyes, from beside, and from a friend's. */
  async supper() {
    const p = await sea(7, 14); await send(p, { aboard: [0, 1.5], ult: 100 }); await wait(p, 500);
    await p.evaluate(() => { const d = window.__dm, on = () => { const o = d.net().voyage.foes[0].fencers?.[1], me = d.net().self; if (o) { d.controls.yaw = Math.atan2(o.x - me.x, o.z - me.z); d.controls.pitch = -0.08; } requestAnimationFrame(on); }; on(); });
    await p.keyboard.press('x'); await wait(p, 1500);
    for (let i = 0; i < 4; i++) { await wait(p, 200); await shot(p, `supper-eyes-${i}`); log('supper', await p.evaluate(() => [...window.__dm.net().voyage.foes[0].fencers].map((m) => m.plight))); }
    await p.evaluate(() => window.__dm.thirdPerson(true)); await wait(p, 300); await shot(p, 'supper-behind'); await her(p, -6, 5, 5); await wait(p, 300); await shot(p, 'supper-beside');
  },
  /** All her men at each other's throats, and a heart over every head. */
  async hearts() {
    const p = await sea(8, 22); await send(p, { place: [1, 1.5, 0.6], ult: 100 }); await aim(p); await wait(p, 500); await p.keyboard.press('q'); await wait(p, 200); await shot(p, 'heart'); await wait(p, 900); await p.keyboard.press('x'); await wait(p, 3200); await her(p, -8, 6, -4); await wait(p, 400); await shot(p, 'hearts'); log('hearts', await p.evaluate(() => [...window.__dm.net().voyage.foes[0].fencers].map((m) => m.plight)));
  },
};
await Promise.all((process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(S)).map((n) => S[n]().catch((e) => log(n, 'FAILED', e.message.slice(0, 300)))));
await browser.close(); if (bad.size) console.log([...bad].slice(0, 8).join('\n'));
