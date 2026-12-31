// Wish 9: four rifle balls to the body or two to the head fell anybody aboard a raider. Real keys and the real mouse button; the script only turns the head.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/rifle.mjs [good|far]
import { HERO, STATION } from '../../shared/src/index.ts';
import { crew } from '../crewplay.mjs';
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${t}`); };
for (const line of process.argv[2] ? [process.argv[2]] : ['good', 'far']) {
  const c = await crew([HERO.GALE, HERO.NIX], { line, mates: 0 }), [a, b] = c.ps;
  await a.evaluate(() => {
    const D = window.__dm, n = D.net(), on = n.onBattle; window.balls = [];
    n.onBattle = (k, m) => { on(k, m); if (k === 'shot' && m.slot === n.slot) window.balls.push({ k: m.k, head: !!m.head }); };
    window.aim = (i, up) => { D.sway(0); clearInterval(window.tracking); window.tracking = setInterval(() => { const g = D.fight().foes[0].crew[i].group.matrixWorld.elements, f = D.memory[n.slot].feet, dx = g[12] - f.x, dy = g[13] + up - f.y - 1.54, dz = g[14] - f.z; D.controls.yaw = Math.atan2(dx, dz) - D.pose.heading; D.controls.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, 4); };
  });
  await a.keyboard.press('Digit4'); await a.mouse.move(480, 270);
  for (const [who, i] of [['their captain', 0], ['a hand', 1], ['a hero of theirs', 2]]) for (const [part, up, want] of [['body', 1.05, 4], ['head', 1.52, 2]]) {
    await c.send(a, { at: [0, 0, 0], anchor: 0, sail: 1, speed: 6, storm: 0, holdFire: true, place: [1.2, 1.5, -0.4], foe: { far: 30, bearing: 1.5, heading: 0 }, aces: [1, 2], loaded: true, whole: true }); await c.send(b, { station: STATION.HELM });
    await a.waitForTimeout(900); await a.evaluate(([i, up]) => { window.balls = []; window.aim(i, up); }, [i, up]); await a.waitForTimeout(500);
    const up1 = () => a.evaluate((i) => (window.__dm.net().voyage.foes[0].men >> i & 1) === 1, i); let shots = 0, felled = false, load = 0; const began = Date.now();
    while (!felled && shots < 9) {
      await a.mouse.down(); await a.mouse.up(); shots++; await a.waitForTimeout(line === 'far' ? 650 : 400); felled = !(await up1()); if (shots === 1 && part === 'head') await c.shot(a, `${line}-${who.replaceAll(' ', '-')}-${part}`);
      if (felled) break;
      const t = Date.now(); await a.keyboard.press('KeyR'); await a.waitForFunction(() => window.__dm.self().rifle === 1, null, { timeout: 6000 }).catch(() => {}); load = Date.now() - t; await a.waitForTimeout(150);
    }
    await a.waitForTimeout(300); const balls = await a.evaluate(() => window.balls), hit = balls.filter((o) => o.k === 'flesh'), right = hit.filter((o) => o.head === (part === 'head'));
    // A ball that struck the other part makes the count worthless, not the game wrong.
    const fair = right.length === hit.length;
    if (!fair) console.log(`?    ${line}: ${who}, ${part}: ${hit.length} balls struck, ${hit.filter((o) => o.head).length} of them the head, felled ${felled}: not a clean count`);
    else say(felled && hit.length === want, `${line}: ${who} ${felled ? 'fell' : 'STOOD'} after ${hit.length} balls to the ${part} (${shots} shots, ${((Date.now() - began) / 1000).toFixed(1)} s, one load ${load} ms), should be ${want}`);
  }
  say(!c.faults.length, `${line}: no complaint ${c.faults.join(' | ')}`); await c.done();
}
process.exit(bad ? 1 : 0);
