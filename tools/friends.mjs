// Plays the built one-port game as two friends would, with real keys: alone at first, then a second by the ship's code, until a raider comes, T sends Bo after her, and both man the guns to the end.
//   node tools/friends.mjs http://localhost:8080 <folder for pictures>
// Nothing is cheated: it only reads where things are, and turns the head. The hands at the guns are the script's own. So it takes three to five minutes. Start the server as in docs/PLAYTEST.md.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
const at = process.argv[2] ?? 'http://localhost:8080', dir = process.argv[3] ?? '.shots/friends', faults = [], began = Date.now(); let bad = 0;
mkdirSync(dir, { recursive: true });
const say = (ok, what) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - began) / 1000)).padStart(4)} s  ${ok ? 'yes' : 'NO '}  ${what}`); };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
async function page(who) {
  const p = await (await browser.newContext({ viewport: { width: 1120, height: 630 } })).newPage();
  p.on('pageerror', (e) => faults.push(`${who}: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error') faults.push(`${who}: ${m.text()}`); });
  await p.goto(`${at}/?test=1&choose=1&dpr=0.75`); await p.waitForFunction(() => window.__dm?.ready() && !document.getElementById('board').disabled, null, { timeout: 30_000 });
  return p;
}
const shot = (p, name) => p.screenshot({ path: `${dir}/${name}.png` });
const look = (p) => p.evaluate(() => { const d = window.__dm, n = d.net(), v = n.voyage, me = d.self(), f = v.foes[0], s = f?.ship;
  return { code: n.room.roomId, hero: me.hero, level: v.level, crew: n.crewSize, x: v.ship.x, z: v.ship.z, heading: v.ship.heading, mark: v.mark, flood: v.ship.flood, foe: f?.is && s?.x !== undefined ? { x: s.x, z: s.z, far: Math.hypot(s.x - v.ship.x, s.z - v.ship.z), men: f.men } : undefined, cool: me.cool, frame: me.frame, correction: n.correction, ping: n.ping, hp: n.hp }; });
/** Turns the head towards a place on the sea. */
const face = (p, x, z) => p.evaluate(([x, z]) => { const d = window.__dm, s = d.net().voyage.ship, me = d.self(), on = me.frame === 0, c = Math.cos(s.heading), k = Math.sin(s.heading), X = on ? s.x + me.x * c + me.z * k : me.x, Z = on ? s.z - me.x * k + me.z * c : me.z; d.controls.yaw = Math.atan2(x - X, z - Z) - (on ? s.heading : 0); d.controls.pitch = 0; }, [x, z]);
/** On foot across our deck, as anybody walks: eyes on the place, W held. */
const walk = async (p, x, z) => {
  const gap = () => p.evaluate(([x, z]) => { const d = window.__dm, me = d.self(); d.controls.yaw = Math.atan2(x - me.x, z - me.z); return Math.hypot(x - me.x, z - me.z); }, [x, z]);
  await gap(); await p.keyboard.down('KeyW');
  for (let i = 0; i < 80 && await gap() > 0.45; i++) await p.waitForTimeout(40);
  await p.keyboard.up('KeyW');
};
/** To the gun on the raider's side: 1 is left, -1 right. True once they hold it. */
const man = async (p, side) => {
  for (let tries = 0; tries < 3; tries++) {
    const g = await p.evaluate((side) => { const d = window.__dm, n = d.net(), i = n.ship.cannons.findIndex((c) => c.side === side), s = n.ship.stations.find((o) => o.id === 10 + i); return { x: s.x, z: s.z, id: s.id }; }, side);
    await walk(p, g.x, g.z); await p.evaluate((side) => { window.__dm.controls.yaw = side * Math.PI / 2; window.__dm.controls.pitch = -0.1; }, side);
    await p.waitForTimeout(250); await p.keyboard.press('KeyF'); await p.waitForTimeout(700);
    if (await p.evaluate((id) => window.__dm.self().station === id, g.id)) return true;
  }
  return false;
};
/** A fair gunner, not a perfect one: judges her distance and her way, with a hand that wanders, and fires while she bears. */
const gunner = (p) => p.evaluate(() => {
  const d = window.__dm, f = d.fight(), turn = (v) => Math.atan2(Math.sin(v), Math.cos(v)); let ex = 0, ey = 0, next = 0, down = false;
  window.fired = 0;
  setInterval(() => {
    const n = d.net(), T = n.timeline.now, on = n.self.station - 10, gun = n.ship.cannons[on], foe = f.foes[0].pose, now = performance.now(), press = (to) => { if (to !== down) { down = to; window.dispatchEvent(new MouseEvent(to ? 'mousedown' : 'mouseup', { button: 0 })); } };
    if (!gun || T[12] !== 1) return press(false);
    if (now > next) { next = now + 300 + Math.random() * 500; ex = (Math.random() - 0.5) * 0.09; ey = (Math.random() - 0.5) * 0.04; }
    const vx = Math.sin(T[15]) * T[16] - Math.sin(T[4]) * T[5], vz = Math.cos(T[15]) * T[16] - Math.cos(T[4]) * T[5]; let dx = foe.x - d.pose.x, dz = foe.z - d.pose.z; const time = Math.hypot(dx, dz) / 75;
    dx += vx * time; dz += vz * time;
    const far = Math.max(4, Math.hypot(dx, dz) - 2.4), yaw = turn(Math.atan2(dx, dz) - d.pose.heading), bears = far < 110 && Math.abs(turn(yaw - gun.side * Math.PI / 2)) < 0.6;
    if (bears) { d.controls.yaw = yaw + ex; d.controls.pitch = Math.atan((foe.y + 1.2 - (d.pose.y + 2.1) + 10 * (far / 75) ** 2) / far) + ey; }
    press(bears);
  }, 40);
});
const choose = async (p, hero) => { await p.click('#board'); await p.getByRole('button', { name: `Play as ${hero}` }).click(); await p.waitForTimeout(500); };
const aboard = async (p) => { await p.getByRole('button', { name: 'Go aboard' }).click(); await p.waitForTimeout(800); };
const q = async (p, who) => { const was = (await look(p)).cool; await p.keyboard.press('KeyQ'); await p.waitForTimeout(600); say((await look(p)).cool > was, `${who}'s Q came to something`); await shot(p, `${who}-q`); };
try {
  const a = await page('Marlow');
  await shot(a, 'title'); await choose(a, 'Harrow'); await shot(a, 'choosing');
  await a.getByRole('button', { name: 'Ships', exact: true }).click(); await a.waitForTimeout(400); await shot(a, 'ships');
  await aboard(a);
  let s = await look(a); say(s.level === 4, `a new crew sails the Sloop (ship ${s.level})`); say(s.hero === 9, `Marlow is aboard (pirate ${s.hero})`);
  await shot(a, 'deck');
  // Alone: out to sea, away from the pier and on.
  await face(a, 0, 0); await a.keyboard.press('KeyT');
  const from = s; await a.waitForTimeout(12_000); s = await look(a);
  say(Math.hypot(s.x - from.x, s.z - from.z) > 15, `T sent Bo to sea: ${Math.hypot(s.x - from.x, s.z - from.z).toFixed(0)} m in 12 s`);
  const b = await page('Smoke');
  await b.fill('#join-code', ` ${s.code.toLowerCase().split('').join(' ')} `); await b.press('#join-code', 'Enter');
  await b.waitForFunction((c) => window.__dm?.ready() && window.__dm.net()?.room.roomId === c && !document.getElementById('board').disabled, s.code, { timeout: 30_000 });
  await choose(b, 'Smoke'); await aboard(b);
  const t = await look(b); say(t.code === s.code && t.crew === 2 && t.hero === 10, `Smoke came by the code ${s.code}, typed small and with spaces (crew ${t.crew}, pirate ${t.hero})`);
  await b.keyboard.down('KeyW'); await b.waitForTimeout(700); await b.keyboard.up('KeyW');
  await a.keyboard.down('KeyE'); await a.waitForTimeout(700); await shot(a, 'orders'); await a.keyboard.up('KeyE');
  let foe; const wait = Date.now();
  while (!foe && Date.now() - wait < 130_000) { await a.waitForTimeout(500); foe = (await look(a)).foe; }
  say(!!foe, foe ? `a raider came in sight at ${foe.far.toFixed(0)} m` : 'no raider came in 130 s');
  if (foe) {
    // As soon as she can be marked at all.
    let tries = 0; do { foe = (await look(a)).foe; if (foe) { await face(a, foe.x, foe.z); await a.waitForTimeout(100); await a.keyboard.press('KeyT'); } await a.waitForTimeout(1500); s = await look(a); } while (!s.mark && ++tries < 12);
    say(!!s.mark, `T marked her, at try ${tries + 1} and ${s.foe?.far.toFixed(0)} m`); await shot(a, 'marked');
    const start = s.foe?.far; let least = start;
    for (let i = 0; i < 30 && least > 45; i++) { await a.waitForTimeout(1000); s = await look(a); if (!s.foe) break; least = Math.min(least, s.foe.far); }
    say(least < 60 || least < start * 0.6, `Bo closed from ${start?.toFixed(0)} to ${least?.toFixed(0)} m`);
    s = await look(a); if (s.foe) { await face(a, s.foe.x, s.foe.z); await face(b, s.foe.x, s.foe.z); await a.waitForTimeout(200); await q(a, 'Marlow'); await q(b, 'Smoke'); await shot(a, 'fight');
      // To the guns, one on each side, and Bo steers. It ends when she is gone, or we are.
      const news = await b.evaluateHandle(() => { const l = []; const was = window.__dm.net().onBattle; window.__dm.net().onBattle = (t, m) => { if (t === 'news') l.push(m.id); if (t === 'hit' && m.k === 'ship') l.push(m.ship ? 'hit-her' : 'hit-us'); was(t, m); }; return l; });
      const [left, right] = [await man(a, 1), await man(b, -1)]; say(left && right, `Marlow walked to the left gun and Smoke to the right (${left}, ${right})`);
      await gunner(a); await gunner(b); await shot(a, 'gun');
      const ENDS = ['foe-sunk', 'foe-taken', 'foe-leaves', 'foe-spares', 'sunk'], from = Date.now(); let end, jump = 0, low = 100;
      while (!end && Date.now() - from < 150_000) { await a.waitForTimeout(500); end = (await news.jsonValue()).find((n) => ENDS.includes(n)); for (const p of [a, b]) { const l = await look(p); jump = Math.max(jump, l.correction); low = Math.min(low, l.hp); } }
      await a.waitForTimeout(700); await shot(a, 'end-Marlow'); await shot(b, 'end-Smoke');
      const all = await news.jsonValue(), n = (k) => all.filter((o) => o === k).length;
      say(!!end, `the fight ${end ? `ended in ${((Date.now() - from) / 1000).toFixed(0)} s: ${end}` : 'had no end in 150 s'}. We hit her ${n('hit-her')} times, she hit us ${n('hit-us')}, least health ${low}, largest correction ${(jump * 100).toFixed(1)} cm`);
      console.log(`        news: ${all.filter((o) => !o.startsWith('hit')).join(', ')}`); }
  }
  s = await look(b); console.log(`        line ${s.ping.toFixed(0)} ms, largest recent correction ${(s.correction * 100).toFixed(1)} cm, water aboard ${s.flood.toFixed(2)}`);
  say(!faults.length, `no errors on either page${faults.length ? `: ${[...new Set(faults)].join(' | ')}` : ''}`);
} catch (e) { say(false, e.message); } finally { await browser.close(); }
process.exitCode = bad ? 1 : 0;
