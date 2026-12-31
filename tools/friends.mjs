// Plays the built one-port game as two friends would, with real keys: alone at first, then a second by the ship's code, until a raider comes and T sends Bo after her.
//   node tools/friends.mjs http://localhost:8080 <folder for pictures>
// Nothing is cheated: it only reads where things are, and turns the head. So it takes about three minutes. Start the server as in docs/PLAYTEST.md.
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
const choose = async (p, hero) => { await p.click('#board'); await p.getByRole('button', { name: `Play as ${hero}` }).click(); await p.waitForTimeout(500); };
const aboard = async (p) => { await p.getByRole('button', { name: 'Go aboard' }).click(); await p.waitForTimeout(800); };
const q = async (p, who) => { const was = (await look(p)).cool; await p.keyboard.press('KeyQ'); await p.waitForTimeout(600); say((await look(p)).cool > was, `${who}'s Q came to something`); await shot(p, `${who}-q`); };
try {
  const a = await page('Marlow');
  await shot(a, 'title'); await choose(a, 'Marlow'); await shot(a, 'choosing');
  await a.getByRole('button', { name: 'Ships', exact: true }).click(); await a.waitForTimeout(400); await shot(a, 'ships');
  await aboard(a);
  let s = await look(a); say(s.level === 4, `a new crew sails the Sloop (ship ${s.level})`); say(s.hero === 9, `Marlow is aboard (pirate ${s.hero})`);
  await shot(a, 'deck');
  // Alone: out to sea, away from the pier and on.
  await face(a, 0, 0); await a.keyboard.press('KeyT');
  const from = s; await a.waitForTimeout(12_000); s = await look(a);
  say(Math.hypot(s.x - from.x, s.z - from.z) > 15, `T sent Bo to sea: ${Math.hypot(s.x - from.x, s.z - from.z).toFixed(0)} m in 12 s`);
  const b = await page('Wick');
  await b.fill('#join-code', ` ${s.code.toLowerCase().split('').join(' ')} `); await b.press('#join-code', 'Enter');
  await b.waitForFunction((c) => window.__dm?.ready() && window.__dm.net()?.room.roomId === c && !document.getElementById('board').disabled, s.code, { timeout: 30_000 });
  await choose(b, 'Wick'); await aboard(b);
  const t = await look(b); say(t.code === s.code && t.crew === 2 && t.hero === 10, `Wick came by the code ${s.code}, typed small and with spaces (crew ${t.crew}, pirate ${t.hero})`);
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
    s = await look(a); if (s.foe) { await face(a, s.foe.x, s.foe.z); await face(b, s.foe.x, s.foe.z); await a.waitForTimeout(200); await q(a, 'Marlow'); await q(b, 'Wick'); await a.waitForTimeout(4000); await shot(a, 'fight'); }
  }
  s = await look(b); console.log(`        line ${s.ping.toFixed(0)} ms, largest recent correction ${(s.correction * 100).toFixed(1)} cm, water aboard ${s.flood.toFixed(2)}`);
  say(!faults.length, `no errors on either page${faults.length ? `: ${[...new Set(faults)].join(' | ')}` : ''}`);
} catch (e) { say(false, e.message); } finally { await browser.close(); }
process.exitCode = bad ? 1 : 0;
