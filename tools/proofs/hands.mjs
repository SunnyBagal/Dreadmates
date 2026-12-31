// The hands: on the wheel amidships, hard left and hard right, round a chest and on the rifle, as the bearer and a friend see them. Real keys turn the wheel; the pictures are for looking at.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/hands.mjs [good|far] [ship level: 4]
import { HERO, ITEM, LINEUP, LOOT, STATION, stationById } from '../../shared/src/index.ts';
import { crew, wait } from '../crewplay.mjs';
const line = process.argv[2] ?? 'good', level = Number(process.argv[3] ?? 4), d = LINEUP.find((s) => s.level === level), h = stationById(d, STATION.HELM), wheel = Math.atan2(h.prop.x - h.x, h.prop.z - h.z); let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${line} ${d.name}: ${t}`); return ok; };
const c = await crew([HERO.ROOK, HERO.GALE], { line, mates: 0, query: `&ship=${level}`, width: 1280, height: 720, dpr: 1 }), [a, b] = c.ps;
await c.send(a, { at: [0, 0, 0], anchor: 0, speed: 4, sail: 0.6, place: [h.x, h.y, h.z] }); await c.send(b, { place: [h.x + 1.5, h.y, h.z + 0.9] }); await wait(1000);
await c.look(b, Math.atan2(-1.5, -0.9), -0.3); await c.look(a, wheel, -0.35); await wait(300); await a.keyboard.press('KeyF'); await wait(900);
const turn = () => a.evaluate(() => ({ station: window.__dm.self().station, wheel: window.__dm.net().voyage.ship.wheel })), both = async (n) => { await c.shot(a, `${line}-${n}-mine`); await c.shot(b, `${line}-${n}-friend`); };
let s = await turn(); say(s.station === STATION.HELM, 'F takes the wheel'); await both('wheel-0');
const marks = {}; for (const [k, name] of [['KeyA', 'left'], ['KeyD', 'right']]) {
  await a.keyboard.down(k); await wait(700); await both(`wheel-${name}-on-the-way`); await wait(line === 'far' ? 4500 : 4000); s = await turn(); marks[name] = s.wheel; await both(`wheel-${name}`); await a.keyboard.up(k); await wait(200);
}
say(Math.sign(marks.left) === -Math.sign(marks.right) && Math.abs(marks.left) > 0.9 && Math.abs(marks.right) > 0.9, `A and D bring the wheel hard over: ${marks.left?.toFixed(2)} and ${marks.right?.toFixed(2)}`);
await a.keyboard.press('KeyF'); await wait(600);
// Amidships, away from the wheel, with the friend in front and to one side. Whoever is put in place lets go of what they carry, so the chest comes after.
await c.send(a, { place: [-1.3, d.deck, -0.6] }); await c.send(b, { place: [0.2, d.deck, 1.6] }); await wait(500); await c.look(b, Math.atan2(-1.5, -2.2), -0.25); await c.send(a, { hands: LOOT.CHEST }); await wait(500); say((await c.self(a)).load === LOOT.CHEST, 'the chest is in hand'); await c.look(a, 0, -0.1); await wait(900); await both('chest'); await c.look(a, 0, -0.6); await wait(250); await both('chest-looking-down');
await a.keyboard.down('KeyW'); await wait(250); await both('chest-walking'); await a.keyboard.up('KeyW'); await a.keyboard.press('KeyF'); await wait(700); say(!(await c.self(a)).load, 'F sets the chest down');
await a.keyboard.press(`Digit${ITEM.RIFLE + 1}`); await c.look(a, 0, 0); await wait(1200); const item = await a.evaluate(() => window.__dm.self().item ?? window.__dm.net().room.state.players.get(window.__dm.net().room.sessionId)?.item); say(item === ITEM.RIFLE, `the rifle is in hand (${item})`); await both('rifle');
await a.mouse.down(); await wait(120); await both('rifle-fired'); await a.mouse.up(); await wait(900); await both('rifle-loading');
say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done(); console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
