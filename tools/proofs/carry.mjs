// Wish 1: whatever you carry, you see over it, and a chest is shut on your back and open where it stands.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/carry.mjs [good|far]
// On the quay of Penny Cay, with no ship beside it, for there F would climb aboard. A thing is put into the bearer's hands to begin with; from there on it is F and W: set down, lift, walk, set down. A friend stands 10 m ahead, then close by to look at the bearer. The script says what the server holds, the pictures are for eyes.
import { HERO, ISLANDS, LOOT } from '../../shared/src/index.ts';
import { crew } from '../crewplay.mjs';
const lines = process.argv[2] ? [process.argv[2]] : ['good', 'far'], q = ISLANDS[2].quay, side = ISLANDS[2].side, X = q.x - side * 1.7, Z = q.z - 6.5; let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${t}`); };
for (const line of lines) {
  const c = await crew([HERO.ROOK, HERO.GALE], { line, mates: 0, width: 1280, height: 720, dpr: 1 }), [a, b] = c.ps;
  const mine = () => a.evaluate(() => { const d = window.__dm, n = d.net(); return { load: d.self().load, held: [...n.voyage.loot].filter((l) => l.kind && l.by === n.slot + 1).length }; });
  /** F, and how long until our own page knows. */
  const press = async (full) => { const t = Date.now(); await a.keyboard.press('KeyF'); await a.waitForFunction((f) => !!window.__dm.self().load === f, full, { timeout: 4000 }).catch(() => {}); return Date.now() - t; };
  const stand = async (p, x, z, yaw, pitch = 0) => { await c.send(p, { land: [x, z] }); await p.waitForTimeout(500); await c.look(p, yaw, pitch); };
  for (const [name, kind] of Object.entries(LOOT)) {
    if (!kind || kind === LOOT.FRUIT) continue; // Fruit goes straight into the larder and is never in anybody's hands.
    await stand(a, X, Z, 0); await stand(b, X, Z + 10, Math.PI);
    await c.send(a, { hands: kind }); await a.waitForTimeout(700);
    const down = await press(false), laid = await mine();
    say(!laid.load && !laid.held, `${line} ${name}: F sets it down (${down} ms)`);
    await a.waitForTimeout(500); await c.shot(a, `${line}-${name}-1-standing`);
    await c.look(a, 0, -0.5); await a.waitForTimeout(200);
    const up = await press(true), got = await mine();
    say(got.load === kind && got.held === 1, `${line} ${name}: F lifts it (${up} ms)`);
    await c.look(a, 0); await a.waitForTimeout(700); await c.shot(a, `${line}-${name}-2-carried`);
    await a.keyboard.down('KeyW'); await a.waitForTimeout(500); await c.shot(a, `${line}-${name}-3-walking`); await a.keyboard.up('KeyW');
    await a.waitForTimeout(500);
    const at = await c.self(a);
    await stand(b, at.x + side * 1.1, at.z + 1.9, Math.atan2(-side * 1.1, -1.9), -0.2); await b.waitForTimeout(700); await c.shot(b, `${line}-${name}-4-friend-sees`);
    await c.look(a, 0, -0.3); await press(false); await b.waitForTimeout(700); await c.shot(b, `${line}-${name}-5-set-down`);
    say(!(await mine()).load, `${line} ${name}: set down again`);
    // Out of the way before the next.
    await press(true); await c.send(a, { land: [ISLANDS[2].x - 14, ISLANDS[2].z + 6] }); await a.waitForTimeout(500); await press(false);
  }
  say(!c.faults.length, `${line}: no complaint from either page ${c.faults.join(' | ')}`);
  await c.done();
}
console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
