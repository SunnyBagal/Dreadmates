// Is it smooth to be carried up by the tornado on a line of 150 ms, and what does the crew see after?
//   PORT=3105 CLIENT=5705 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/tornado.mjs [good|far|rough] [galleon|raider]
// `galleon`: the same in the largest ship. `raider`: it takes a raider, with one of us aboard her and the other looking on from our deck.
// Two friends stand on deck, one of them walking about. Every frame from the hold to ten seconds after the throw is written down on each page: where the eye is in the world, and where the ship is drawn.
// A jump is a frame in which the eye moves more than 0.35 m beyond what it was doing already, or turns with nobody touching the mouse.
import { HERO } from '../../shared/src/index.ts';
import { crew } from '../crewplay.mjs';
const what = process.argv[3] ?? '', raider = what === 'raider', galleon = what === 'galleon';
const lines = process.argv[2] ? [process.argv[2]] : ['far', 'rough']; let bad = 0; const marks = [];
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${t}`); };
/** From our deck: is she lifted and gone smoothly, are her men seen on her till then and not after, and what do the words say? */
async function onlooker(c, a, b, line) {
  await c.send(a, { anchor: 1, foe: { far: 60, bearing: 0, heading: 1.57 }, holdFire: true }); await a.waitForTimeout(700);
  await a.evaluate(() => { const d = window.__dm; d.controls.yaw = 0; d.controls.pitch = 0.1; });
  for (const p of c.ps) await p.evaluate(() => {
    const d = window.__dm, n = d.net(), log = window.log = [], f = d.fight().foes[0]; let was = '';
    window.words = [];
    const see = (at) => { const e = d.camera.position, s = f.pose, w = document.getElementById('news').textContent; if (w !== was) window.words.push(was = w);
      log.push({ at, held: n.voyage.tornado.held, is: n.voyage.foes[0].is, seen: f.seen, men: f.crew.filter((m) => m.group.visible).length, over: f.men.over.filter(Boolean).length, x: s.x, y: s.y, z: s.z, e: [e.x, e.y, e.z], frame: d.self().frame, hp: n.hp }); requestAnimationFrame(see); }; requestAnimationFrame(see);
  });
  await c.send(a, { tornado: 84 });
  await a.waitForFunction(() => window.__dm.net().voyage.tornado.held === 2, null, { timeout: 60000 });
  // Her men would kill whoever stands there for long, so our friend comes aboard as she is taken, and is made whole now and then.
  await c.send(b, { aboard: [0, 0] }); const mend = setInterval(() => c.send(b, { whole: true }).catch(() => {}), 400);
  await a.waitForTimeout(4500); await c.shot(a, `tornado-${line}-raider-1-held`);
  await a.waitForFunction(() => window.__dm.net().voyage.foes[0].is === 0, null, { timeout: 15000 }); clearInterval(mend);
  await a.waitForTimeout(500); await c.shot(a, `tornado-${line}-raider-2-broken`); await c.shot(b, `tornado-${line}-raider-2-thrown`);
  await a.waitForTimeout(3300); await c.shot(a, `tornado-${line}-raider-3-falling`);
  await a.waitForTimeout(6000);
  for (const [i, p] of c.ps.entries()) {
    const r = await p.evaluate((i) => {
      const l = window.log, s = l.findIndex((f) => f.held === 2), gone = l.findIndex((f, k) => k > s && !f.seen);
      let ship = 0, eye = 0, when = 0; const off = (f, g, h) => { const dt = f.at - g.at, du = g.at - h.at; return Math.hypot(...[0, 1, 2].map((k) => f.p[k] - g.p[k] - (g.p[k] - h.p[k]) / du * dt)); };
      for (let k = s + 2; k < l.length; k++) { const [f, g, h] = [l[k], l[k - 1], l[k - 2]]; if (f.at === g.at || g.at === h.at) continue;
        if (k < gone) ship = Math.max(ship, off(...[f, g, h].map((v) => ({ at: v.at, p: [v.x, v.y, v.z] })))); const o = off(...[f, g, h].map((v) => ({ at: v.at, p: v.e }))); if (o > eye && (!i || k > s + 90)) { eye = o; when = (f.at - l[s].at) / 1000; } }
      return { ship: +ship.toFixed(2), eye: +eye.toFixed(2), when: +when.toFixed(2), high: +Math.max(...l.slice(s, gone).map((f) => f.y)).toFixed(1), men: Math.min(...l.slice(s, gone).map((f) => f.men)), after: l.slice(gone).some((f) => f.seen), late: l.slice(gone).filter((f) => f.is === 0).length, words: window.words, end: { frame: l.at(-1).frame, hp: l.at(-1).hp } };
    }, i);
    say(r.high > 18 && r.ship < 0.35, `${line} ${i}: she is lifted smoothly, ${JSON.stringify(r)}`);
    say(!r.after, `${line} ${i}: once she has broken neither she nor her men are seen again`);
    say(r.eye < (i ? 1 : 0.35), `${line} ${i}: ${i ? 'aboard her and thrown' : 'looking on'}, the eye jumps by ${r.eye} m at ${r.when} s`);
    say(r.words.some((w) => /There goes the raider/.test(w)) && !r.words.some((w, k) => /There goes/.test(r.words[k - 1] ?? '') && /going down/.test(w)), `${line} ${i}: the words are the tornado's`);
    say(r.end.hp > 0 && (i ? r.end.frame === 1000 : r.end.frame === 0), `${line} ${i}: alive with ${r.end.hp}, in frame ${r.end.frame}`);
  }
  say(!c.faults.length, `${line}: no complaint from either page ${c.faults.join(' | ')}`); await c.done();
}
for (const line of lines) {
  const c = await crew([HERO.ROOK, HERO.GALE], { line, width: 1280, height: 720, dpr: 1, query: galleon ? '&ship=4' : '' }), [a, b] = c.ps;
  await c.send(a, { at: [-120, 480, 0], anchor: 0, sail: 0, speed: 0, storm: 1 }); await a.waitForTimeout(1500);
  if (raider) { await onlooker(c, a, b, line); continue; }
  if (galleon) await c.send(a, { stow: [1, 5, 5, 3, 3] }); else { await c.send(a, { place: [1, 1.5, -2], stow: [1, 5, 5, 3, 3] }); await c.send(b, { place: [-1, 1.5, 1] }); }
  await a.waitForTimeout(1200);
  for (const p of c.ps) await p.evaluate(() => {
    const d = window.__dm, log = window.log = [], n = d.net();
    const see = (at) => { const e = d.camera.position, q = d.camera.quaternion; log.push({ at, x: e.x, y: e.y, z: e.z, q: [q.x, q.y, q.z, q.w], held: n.voyage.tornado.held, me: [n.value('x'), n.value('y'), n.value('z')], ship: [d.pose.x, d.pose.y, d.pose.z], shown: d.ship().group?.visible ?? d.parts().ship?.visible, fix: n.correction, t: n.voyage.t, frame: d.self().frame, hp: n.hp }); requestAnimationFrame(see); }; requestAnimationFrame(see);
  });
  await c.send(a, { tornado: 55 });
  await a.waitForFunction(() => window.__dm.net().voyage.tornado.held === 1, null, { timeout: 60000 });
  await b.keyboard.down('KeyW'); await b.waitForTimeout(700); await b.keyboard.up('KeyW');
  await a.waitForTimeout(3500); await c.shot(a, `tornado-${line}${what && `-${what}`}-1-held`);
  await a.waitForFunction(() => window.__dm.self().frame === 1000, null, { timeout: 15000 });
  await a.waitForTimeout(700); await c.shot(a, `tornado-${line}${what && `-${what}`}-2-thrown`); const panel = await a.evaluate(() => document.body.textContent.replace(/\s+/g, ' '));
  await a.waitForTimeout(2300); await c.shot(a, `tornado-${line}${what && `-${what}`}-3-falling`);
  await a.waitForTimeout(5000); await c.shot(a, `tornado-${line}${what && `-${what}`}-4-after`);
  const words = await a.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  say(/next ship is here/i.test(panel), `${line}: the panel speaks of the next ship`); say(/(Sunken|Floating) (small )?(chest|silver)/i.test(words), `${line}: the compass leads to a chest: ${words.match(/(Sunken|Floating) [a-z ]+\d+ m/i)?.[0]}`);
  for (const [i, p] of c.ps.entries()) {
    const r = await p.evaluate(() => {
      const l = window.log, s = l.findIndex((f) => f.held === 1), out = l.findIndex((f, k) => k > s && f.frame === 1000);
      const part = (from, to) => { let jump = 0, when = 0, worst = 0, twist = 0, fast = 0, slow = 0, n = 0; for (let k = Math.max(3, from); k < to; k++) {
        const f = l[k], g = l[k - 1], h = l[k - 2], dt = (f.at - g.at) / 1000, du = (g.at - h.at) / 1000; if (dt <= 0 || du <= 0) continue; n++; slow = Math.max(slow, dt * 1000);
        const v = [(g.x - h.x) / du, (g.y - h.y) / du, (g.z - h.z) / du], off = Math.hypot(f.x - g.x - v[0] * dt, f.y - g.y - v[1] * dt, f.z - g.z - v[2] * dt);
        if (off > jump) { jump = off; worst = k; when = (f.at - l[s].at) / 1000; } fast = Math.max(fast, Math.hypot(f.x - g.x, f.y - g.y, f.z - g.z) / dt);
        twist = Math.max(twist, 2 * Math.acos(Math.min(1, Math.abs(f.q[0] * g.q[0] + f.q[1] * g.q[1] + f.q[2] * g.q[2] + f.q[3] * g.q[3]))) * 57.3); }
        return { n, jump: +jump.toFixed(2), when: +when.toFixed(2), twist: +twist.toFixed(1), fast: +fast.toFixed(1), slow: +slow.toFixed(0), about: jump < 0.35 ? undefined : l.slice(worst - 4, worst + 5).map((f, i, all) => i ? { ms: +(f.at - all[i - 1].at).toFixed(1), eye: ['x', 'y', 'z'].map((c) => +(f[c] - all[i - 1][c]).toFixed(2)).join(' '), me: f.me.map((v, c) => +(v - all[i - 1].me[c]).toFixed(2)).join(' '), ship: f.ship.map((v, c) => +(v - all[i - 1].ship[c]).toFixed(2)).join(' '), fix: +f.fix.toFixed(2), t: +(f.t - all[i - 1].t).toFixed(3), frame: f.frame } : 0).slice(1) }; };
      return { up: part(s, out), thrown: part(out + 1, l.length), moment: part(out - 1, out + 2), high: Math.max(...l.slice(s, out).map((f) => f.y)), fell: l.slice(out - 3, out + 60).filter((f) => f.shown && f.ship[1] < 5 && Math.hypot(f.ship[0] - l[out - 3].ship[0], f.ship[2] - l[out - 3].ship[2]) < 25).length, end: l.at(-1) };
    });
    for (const k of ['up', 'thrown', 'moment']) { if (r[k].about) marks.push(`     ${line} ${i} ${k}, the frames about it (what each moved by):\n` + r[k].about.map((f) => '       ' + JSON.stringify(f)).join('\n')); delete r[k].about; }
    say(r.up.jump < 0.35 && r.up.twist < 6, `${line} ${i}: carried up, worst frame ${JSON.stringify(r.up)}, eye ${r.high.toFixed(0)} m high`);
    say(r.thrown.jump < 0.35, `${line} ${i}: in the air and the water, worst frame ${JSON.stringify(r.thrown)}`);
    say(r.moment.jump < 1, `${line} ${i}: the moment of the break ${JSON.stringify(r.moment)}`);
    say(r.fell === 0, `${line} ${i}: she is not seen back on the sea, ${r.fell} frames`);
    say(r.end.hp > 0 && r.end.frame === 1000, `${line} ${i}: alive with ${r.end.hp} and swimming`);
  }
  for (const m of marks.splice(0)) console.log(m);
  say(!c.faults.length, `${line}: no complaint from either page ${c.faults.join(' | ')}`);
  await c.done();
}
console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
