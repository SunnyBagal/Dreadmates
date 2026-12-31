// Things that need more than one page, or a page that has been here before. Each part has rooms of its own, and all run at once.
//   flag: a flag made before round 7, with a badge no longer offered, still flies, and keeps its badge when only its name is changed
//   four: four friends in the choosing screen, two of them after the same pirate, and all of them go aboard
//   heard: what the lookout calls, and a scream, reach a second player over a far line
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/company.mjs [flag] [four] [heard] [comes]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { FLAG_BADGES, HERO, HEROES, readFlag } from '../../shared/src/index.ts';
import { crew, wait } from '../crewplay.mjs';
const { URL: BASE, PORT, OUT = '.shots/' } = process.env, asked = process.argv.slice(2), parts = asked.length ? asked : ['flag', 'four', 'heard', 'comes']; mkdirSync(OUT, { recursive: true }); let bad = 0;
const say = (part, ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${part}: ${t}`); return ok; };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const open = async (query, faults, before, size = { width: 1280, height: 720 }) => {
  const p = await (await browser.newContext({ viewport: size })).newPage(); if (before) await p.addInitScript(before[0], before[1]);
  p.on('pageerror', (e) => faults.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text().slice(0, 200)); });
  await p.goto(`${BASE}/?test=1&dpr=0.5&seed=5&storm=0&hour=11&port=${PORT}${query}`); await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60_000 }); return p;
};
/** Asks again until it is so, or gives the last answer. */
const until = async (f, ok, ms = 8000) => { const end = Date.now() + ms; let v = await f(); while (!ok(v) && Date.now() < end) { await wait(150); v = await f(); } return v; };

const flag = async () => {
  await Promise.all(['Crown', 'Key', 'Lantern', 'Moon and star', 'Bottle'].map(async (badge, i) => {
    // Written out by hand as round 6 wrote it, and not by today's code.
    const old = `1-${[11, 1, 5, 12, 8][i]}-8-1-5-${9 + [0, 4, 5, 6, 7][i]}-1-0-1:Old ${badge}`, faults = [];
    const p = await open('', faults, [(t) => { if (!localStorage.getItem('dm-flag')) localStorage.setItem('dm-flag', t); }, old]); await p.evaluate(() => window.__dm.board());
    const flying = () => p.evaluate(() => window.__dm.ship().flag.text), up = await until(flying, (t) => t === old);
    say('flag', up === old && FLAG_BADGES[readFlag(old)?.badge] === badge, `the old flag with the ${badge} flies again: ${up}`);
    await p.evaluate(() => { window.__dm.pause(); window.__dm.flagMaker.show(); }); await wait(700); await p.screenshot({ path: `${OUT}flag-${badge.replaceAll(' ', '-')}.png` });
    await p.getByLabel('Name on it').fill('Older still'); await p.getByRole('button', { name: 'Fly it', exact: true }).click();
    const now = readFlag(await until(flying, (t) => t !== old)); say('flag', now?.name === 'Older still' && FLAG_BADGES[now.badge] === badge, `renamed in today's flag maker it keeps its ${badge} (now ${FLAG_BADGES[now?.badge]}, "${now?.name}")`);
    say('flag', !faults.length, `${badge}: no complaint from the page ${faults.join(' | ')}`); await p.context().close();
  }));
};

const four = async () => {
  const faults = [], sizes = [[1280, 720], [1440, 900], [1920, 1080], [1280, 720]], names = ['Wilhelmina Strawberry', 'Jo', 'Åsa Ñandú', 'mrs. W. W. Wigglesworth'], ps = [await open('&choose=1', faults, undefined, { width: 1280, height: 720 })];
  const room = await ps[0].evaluate(() => window.__dm.net().room.roomId);
  ps.push(...await Promise.all([1, 2, 3].map((i) => open(`&choose=1&room=${room}`, faults, undefined, { width: sizes[i][0], height: sizes[i][1] }))));
  for (const p of ps) await p.evaluate(() => { if (!window.__dm.chooser?.opened) window.__dm.choose(); });
  const nameOf = (id) => HEROES.find((h) => h.id === id).name, take = (p, id) => p.getByRole('button', { name: `Play as ${nameOf(id)}`, exact: true });
  const mine = (p) => p.evaluate(() => window.__dm.self().hero), people = (p) => p.evaluate(() => [...window.__dm.net().voyage.players.values()].filter((o) => o.slot !== 4 || !o.bot).map((o) => ({ slot: o.slot, hero: o.hero, name: o.name, bot: o.bot })).filter((o) => o.hero));
  console.log(`     four: they start as ${(await Promise.all(ps.map(mine))).map(nameOf).join(', ')}`);
  await Promise.all(ps.map((p, i) => p.getByLabel('Your name').fill(names[i])));
  // The second and the third click on the same pirate at the same moment, one that nobody has.
  const had = await Promise.all(ps.map(mine)), free = HEROES.filter((h) => !had.includes(h.id)).map((h) => h.id), want = free.includes(HERO.SMOKE) ? HERO.SMOKE : free[0];
  await Promise.all([ps[1], ps[2]].map((p) => take(p, want).click({ timeout: 5000 }).catch((e) => console.log(`     four: a click came too late: ${e.message.split('\n')[0]}`)))); await wait(900);
  const got = await Promise.all(ps.map(mine)); say('four', got.filter((h) => h === want).length === 1 && new Set(got).size === 4, `two ask for ${nameOf(want)} at once and one gets that pirate: ${got.map(nameOf).join(', ')}`);
  for (const [i, p] of ps.entries()) {
    const all = await until(() => people(p), (l) => l.length === 4 && l.every((o) => names.some((n) => n.startsWith(o.name.slice(0, 2))))), seats = await p.locator('.lineup li:not(.open-seat)').count(), size = (await p.locator('.crew-size').textContent())?.trim();
    const locked = await p.locator('.pirates .card.taken .take:disabled').count(); say('four', all.length === 4 && seats === 4 && locked === 3, `page ${i + 1} sees four people (${all.map((o) => o.name).join(', ')}), ${seats} seats taken, "${size}", three pirates not to be had (${locked})`);
    // What one must be able to press or read is on the screen, and no word runs out of its seat.
    const out = await p.evaluate(() => { const o = []; for (const e of document.querySelectorAll('.lineup li, .lineup b, .crew-size, .card:not([hidden]) .take')) { const r = e.getBoundingClientRect(); if (!r.width) continue; if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) o.push(`${e.className || e.tagName} off the screen`); } for (const b of document.querySelectorAll('.lineup li')) { const r = b.getBoundingClientRect(); for (const c of b.querySelectorAll('b, span, button')) { const q = c.getBoundingClientRect(); if (q.width && (q.right > r.right + 1.5 || q.left < r.left - 1.5)) o.push(`"${c.textContent}" runs out of its seat by ${(q.right - r.right).toFixed(0)} dots`); } } return o; });
    say('four', !out.length, `page ${i + 1}, ${sizes[i].join(' by ')}: everything in its place ${out.join(' | ')}`); await p.screenshot({ path: `${OUT}four-${i + 1}.png` });
  }
  await Promise.all(ps.map((p) => p.getByRole('button', { name: 'Go aboard' }).click())); await wait(1500);
  const deck = await Promise.all(ps.map((p) => p.evaluate(() => ({ hud: !document.getElementById('hud').hidden && document.getElementById('hud').offsetWidth > 0, frame: window.__dm.self().frame, hero: window.__dm.self().hero }))));
  say('four', deck.every((o) => o.hud && o.frame === 0) && new Set(deck.map((o) => o.hero)).size === 4, `all four are on deck as four pirates: ${deck.map((o) => nameOf(o.hero)).join(', ')}`); await Promise.all(ps.map((p, i) => p.screenshot({ path: `${OUT}four-deck-${i + 1}.png` })));
  say('four', !faults.length, `no complaint from the pages ${faults.join(' | ')}`); for (const p of ps) await p.context().close();
};

const heard = async () => {
  const one = async (side, bearing) => {
    const c = await crew([HERO.ROOK, HERO.JUNO], { line: 'far', query: '&ship=2' }), [a, b] = c.ps;
    for (const p of c.ps) { await p.mouse.click(400, 300); await p.evaluate(() => { window.told = []; const go = () => { const v = window.__dm.audio.voices; if (!v) return setTimeout(go, 100); const f = v.say.bind(v); v.say = (who, l, at, foe) => { const ok = f(who, l, at, foe); window.told.push({ who, line: l, ok, near: !at, foe: !!foe, at: Date.now() }); return ok; }; }; go(); window.boxes = []; const box = document.getElementById('lookout'); new MutationObserver(() => { if (!box.hidden && window.boxes.at(-1)?.text !== box.textContent) window.boxes.push({ text: box.textContent, side: box.dataset.side, at: Date.now() }); }).observe(box, { attributes: true, childList: true, subtree: true, characterData: true }); }); }
    // A first word for each mouth only sends for the file.
    await wait(1500); for (const p of c.ps) await p.evaluate(() => { for (const w of [0, 1, 8]) for (const l of ['ult', 'left', 'right', 'ahead', 'behind']) window.__dm.audio.voices.say(w, l, { x: 5000, y: 0, z: 0 }); }); await wait(4000);
    await c.send(a, { at: [-120, 480, 0], anchor: 1, sail: 0, speed: 0 }); /* Whatever is called about the new place itself, land or a cask, is over by then. */ await wait(9000); for (const p of c.ps) await p.evaluate(() => { window.told.length = window.boxes.length = 0; });
    await c.send(a, { foe: { far: 70, bearing, heading: 0 }, holdFire: true }); await wait(4500);
    const [x, y] = await Promise.all(c.ps.map((p) => p.evaluate(() => ({ told: window.told.filter((o) => /left|right|ahead|behind/.test(o.line)), box: window.boxes.at(-1) }))));
    say('heard', x.told.length === 1 && y.told.length === 1 && x.told[0].line === side && y.told[0].line === side && x.told[0].who === y.told[0].who && x.told[0].ok && y.told[0].ok, `a raider ${side}: the captain hears ${JSON.stringify(x.told.map((o) => [o.who, o.line, o.ok]))}, the friend ${JSON.stringify(y.told.map((o) => [o.who, o.line, o.ok]))}, ${Math.abs((x.told[0]?.at ?? 0) - (y.told[0]?.at ?? 0))} ms apart`);
    say('heard', !!x.box && x.box.text === y.box?.text && x.box.side === y.box.side, `and both read "${x.box?.text}" / "${y.box?.text}"`);
    if (side === 'left') {
      // The captain screams. The friend, some metres off, must hear it.
      await c.send(a, { ult: 100 }); await wait(700); for (const p of c.ps) await p.evaluate(() => { window.told.length = 0; }); await a.keyboard.press('KeyX', { delay: 80 }); await wait(2500);
      const [m, f] = await Promise.all(c.ps.map((p) => p.evaluate(() => window.told.filter((o) => o.line === 'ult')))); say('heard', m.some((o) => o.ok && o.who === 1) && f.some((o) => o.ok && o.who === 1 && !o.near), `Rook's scream: the captain ${JSON.stringify(m.map((o) => [o.who, o.ok]))}, the friend ${JSON.stringify(f.map((o) => [o.who, o.ok, o.near ? 'in the head' : 'from where Rook stands']))}, the friend reads "${(await c.heard(b)).join(' / ')}"`); await c.shot(b, 'heard-scream');
    }
    say('heard', !c.faults.length, `${side}: no complaint from the pages ${c.faults.join(' | ')}`); await c.done();
  };
  await Promise.all([one('left', 1.57), one('right', -1.57)]); await Promise.all([one('ahead', 0), one('behind', Math.PI)]);
};
// A raider who comes by herself, in four rooms at once: is she called once, and the same to both?
const comes = async () => { await Promise.all([1, 2, 3, 4].map(async (n) => {
  const c = await crew([HERO.ROOK, HERO.JUNO], { line: 'far', seed: n, query: '&ship=2' }), [a] = c.ps;
  for (const p of c.ps) { await p.mouse.click(400, 300); await p.evaluate(() => { window.told = []; const go = () => { const v = window.__dm.audio.voices; if (!v) return setTimeout(go, 100); const f = v.say.bind(v); v.say = (who, l, at, foe) => { const ok = f(who, l, at, foe); window.told.push({ who, line: l, ok, at: Date.now() }); return ok; }; }; go(); }); }
  await c.send(a, { at: [-120, 480, n], anchor: 0, sail: 1, speed: 6 }); await wait(9000); for (const p of c.ps) await p.evaluate(() => { window.told.length = 0; }); await c.send(a, { next: 0, holdFire: true }); await wait(12_000);
  const got = await Promise.all(c.ps.map((p) => p.evaluate(() => { const t = window.told.filter((o) => /left|right|ahead|behind|two/.test(o.line)); return t.map((o) => `${o.line}${o.ok ? '' : ' (mouth busy)'} +${o.at - t[0].at} ms`); })));
  say('comes', got.every((l) => l.filter((t) => !t.startsWith('two')).length === 1) && got[0][0]?.split(' ')[0] === got[1][0]?.split(' ')[0], `room ${n}: the captain is told ${got[0].join(', ') || 'nothing'}; the friend ${got[1].join(', ') || 'nothing'}`); await c.done();
})); };
await Promise.all(parts.map((k) => ({ flag, four, heard, comes })[k]().catch((e) => say(k, false, `broke off: ${e.message.split('\n').slice(0, 3).join(' ')}`))));
await browser.close(); console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
