// Ten voyages, many times over, with a good crew and with a poor one: node tools/voyages.mjs [runs]
// HOARD=0.18 lets them try for the black island's hoard once a voyage, from the second on (FROM=1 for the first), with that chance of winning it: about 0.02 alone, 0.18 for two, 0.5 for three and 0.72 for four.
// ISLES=2 lets them pick over so many islands a voyage for the riches dealt there (0 unless told, as before round 7). Each search takes them SEARCH=150 seconds, and they find the same share of it as of the pit.
// LOT=<file> takes every raid from raids really fought in the game's own room (tools/proofs/raidlot.mjs writes them) in place of the chances in SKILL, for PEOPLE=1 to 4. How often they meet one is still supposed: MEETS=1.4 a voyage unless told.
// Loot, food, planks, prices and stocks are the server's own code and clock. How well a crew sails, fights and saves is what is supposed here, in SKILL.
import { readFileSync } from 'node:fs';
import { COUNTER_AT, CUTTER, FOOD, FRAME, HOARD_WORTH, HP, HULL, LOOT, PIT, PLANKS, RICHES, TRADER, WARE, WARES, berthOf, chestValue, landFloor, rng, worth } from '../shared/src/index.ts';
import { RAID, freshShip } from '../server/src/battle.ts';
import { Haul } from '../server/src/haul.ts';
import { PlayerSchema, ShipSchema, VoyageState } from '../server/src/schema.ts';
import { Till } from '../server/src/till.ts';

const PEOPLE = Number(process.env.PEOPLE ?? 1), LOT = process.env.LOT ? readFileSync(process.env.LOT, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((o) => o.people === PEOPLE) : undefined;
/** Below this a crew would rather not meet another raider. */
const WORN = 0.7;
export const SKILL = {
  // raids: how many a voyage. win: raiders beaten, and take: the share of those taken and not sunk. From the third chest on they often come in pairs. holes and wounds: in one fight, for the whole crew. hook: share of what floats that is brought aboard. finds: share of the pit under the chest that is carried home. lost: chance of losing the ship in a fight she comes out of whole; up to four times that as the hull goes. raise: sunk chests got back.
  good: { raids: 1.4, win: 0.8, take: 0.25, holes: [2, 6], wounds: [0, 60], hook: 0.75, finds: 0.95, lost: 0.03, raise: 0.9 },
  poor: { raids: 1.4, win: 0.35, take: 0.1, holes: [3, 8], wounds: [30, 130], hook: 0.35, finds: 0.6, lost: 0.16, raise: 0.6 },
};

/** One crew's ten voyages. Gives a line for each. */
export function crew(kind, seed, voyages = 10) {
  const k = process.env.MEETS ? { ...SKILL[kind], raids: Number(process.env.MEETS) } : SKILL[kind], r = rng(seed), st = new VoyageState(), sent = [];
  st.t = 0; st.level = 1; st.ship = new ShipSchema(); st.ship.flood = 0; st.hp.push(HP.full);
  const haul = new Haul(st, CUTTER, (type, m) => sent.push({ type, m }), r), till = new Till(st, haul, { send() {}, refit() {} });
  const p = new PlayerSchema(); Object.assign(p, { slot: 0, frame: FRAME.LAND, x: COUNTER_AT.x, z: COUNTER_AT.z, y: landFloor(COUNTER_AT.x, COUNTER_AT.z, 9, 9), vx: 0, vy: 0, vz: 0, station: 0, load: 0, yaw: 0, grounded: true, held: 0 });
  st.players.set('a', p);
  const ship = freshShip(), sea = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, pier = { ...sea, ...berthOf(TRADER, CUTTER.beam) }, lines = [];
  const luck = rng(seed + 7777), lot = rng(seed + 555), isles = Number(process.env.ISLES ?? 0);
  const draw = rng(seed + 9191); let met = 0, sore = false; const ends = {}; let hull = 1, hurt = 0, spent = 0, great = 0, day;
  const between = ([a, b]) => a + r() * (b - a);
  /** Bring what floats aboard, or as much of it as this crew manages. */
  const gather = () => {
    for (const a of st.loot) {
      if (a === haul.chest || a.frame !== FRAME.WATER || a.by || a.deep || !a.kind) continue;
      if (r() > k.hook) { a.kind = LOOT.NONE; continue; }
      if (a.kind === LOOT.FRUIT) { if (st.food < FOOD.most) st.food++; a.kind = LOOT.NONE; day.fruit++; }
      else if (a.kind === LOOT.PLANKS) { day.found += PLANKS.bundle; if (st.planks + PLANKS.bundle <= PLANKS.most) { st.planks += PLANKS.bundle; a.kind = LOOT.NONE; } else a.frame = FRAME.SHIP; }
      else a.frame = FRAME.SHIP;
    }
  };
  /** Nail on what there is, and eat while badly hurt. A spare bundle on deck goes into the store when there is room. */
  const tend = () => {
    while (hull < 0.86 && st.planks > 0) { hull = Math.min(1, hull + HULL.plank); st.planks--; day.used++; const spare = st.loot.find((a) => a.kind === LOOT.PLANKS && a.frame === FRAME.SHIP); if (spare && st.planks + PLANKS.bundle <= PLANKS.most) { spare.kind = LOOT.NONE; st.planks += PLANKS.bundle; } }
    while (hurt >= 40 && st.food > 0) { hurt -= FOOD.heal; st.food--; day.eaten++; }
    if (hurt >= 40) day.hungry = true;
    if (hull < WORN) day.worn = true;
  };
  const pass = (seconds, speed) => { ship.speed = speed; for (let t = 0; t < seconds; t += 0.25) { haul.step(ship, sea, 0.25); till.step(0.25); st.t += 0.25; if (speed) gather(); } };
  /** Our ship goes down with all aboard her. Says whether the chest was got back. */
  const founder = (chest) => {
    for (const a of st.loot) if (a.frame === FRAME.SHIP) { a.frame = FRAME.WATER; haul.founder(sea); }
    st.planks = 0; haul.fitOut(); hull = 1; hurt = 0; day.sunk++;
    pass(60, 0);
    for (const a of st.loot) if (a.frame === FRAME.WATER && a !== haul.chest) a.kind = LOOT.NONE;
    return !chest || r() < k.raise;
  };
  /** One raid as it was really fought. It was fought from a whole ship, so what it took from her comes off what is left of ours, and a ship that has less than that goes down. */
  const drawn = (chest) => {
    // As the server has it: never two for the first of a voyage, nor for one person who has sold nothing, nor for one alone whose last raid was two or cost the ship.
    const pair = met > 0 && (st.voyage >= RAID.pair || PEOPLE > 1) && !(PEOPLE === 1 && sore) && draw() < RAID.two[PEOPLE], sort = !st.voyage && !met ? 'first' : pair ? 'pair' : 'next', of = LOT.filter((o) => o.kind === sort), o = of[Math.floor(draw() * of.length)]; met++; sore = pair || o.end === 'our ship lost';
    pass(o.seconds, 0); ends[o.end] = (ends[o.end] ?? 0) + 1; hurt += between(k.wounds); if (hurt > HP.full * 1.5) hurt = 40;
    if (o.end !== 'our ship lost') hull -= 1 - o.hull;
    if (o.end === 'our ship lost' || hull <= 0.02) return founder(chest);
    // Bo and the mates patch as they fight, and those planks are gone too.
    st.planks = Math.max(0, st.planks - Math.max(0, PLANKS.start - o.planks));
    if (o.end === 'robbed') haul.robbed(); if (o.end === 'fled') { haul.spill(0, 0); gather(); }
    for (let n = o.sank; n > 0; n--) { haul.spill(0, 0); gather(); }
    for (let n = o.took; n > 0; n--) { haul.lade(0); haul.yield(0); for (const a of st.loot) if (a.kind && a.frame === FRAME.FOE) a.frame = FRAME.SHIP; haul.forget(0, sea); gather(); }
    return true;
  };
  const fight = (chest) => {
    day.raids++; if (LOT) return drawn(chest);
    pass(45, 0);
    // Each hole wears her by its size. Patched with a plank aboard, it gives a little back.
    for (let i = Math.round(between(k.holes)); i > 0; i--) hull -= HULL.hole * between([HULL.least, HULL.most]) * (st.planks > 0 ? 1 - HULL.patched : 1);
    hurt += between(k.wounds);
    if (hurt > HP.full * 1.5) hurt = 40; // Somebody was knocked out, and woke up whole.
    if (r() < k.lost * (1 + (1 - Math.max(0, hull)) * 3) || hull <= 0.05) {
      return founder(chest);
    }
    for (let n = st.voyage >= RAID.pair && r() < RAID.two[1] ? 2 : 1; n > 0; n--) if (r() < k.win) { if (r() < k.take) { haul.lade(0); haul.yield(0); for (const a of st.loot) if (a.kind && a.frame === FRAME.FOE) a.frame = FRAME.SHIP; haul.forget(0, sea); } else haul.spill(0, 0); gather(); }
    return true;
  };
  for (let v = 1; v <= voyages; v++) {
    met = 0; day = { v, raids: 0, sunk: 0, rich: 0, from: st.t, found: 0, used: 0, fruit: 0, eaten: 0, hungry: false, worn: false, bought: [0, 0, 0] };
    const before = st.gold; spent = 0;
    // Out, with a raid now and then. Dig, and pick the island over for fruit and planks.
    pass(70, 9); if (r() < k.raids - 1) fight(false); tend();
    pass(90, 0);
    let home = true;
    for (let i = 0; i < PIT; i++) { const a = st.loot[i]; if (i && r() > k.finds) { a.kind = LOOT.NONE; continue; } a.deep = false; a.frame = FRAME.SHIP; a.work = 0; }
    for (let i = PIT; i < PIT + 5; i++) if (st.loot[i].kind === LOOT.FRUIT && r() < k.finds && st.food < FOOD.most) { haul.use(p, { act: 'lift', item: i }, sea); day.fruit++; }
    if (r() < 0.4 * k.finds && st.planks + PLANKS.bundle <= PLANKS.most) { const i = st.loot.findIndex((a, n) => n >= PIT && a.kind === LOOT.PLANKS && a.frame === FRAME.LAND); if (i >= 0) { haul.use(p, { act: 'lift', item: i }, sea); const a = haul.carried(p); a.kind = LOOT.NONE; a.by = 0; p.load = 0; st.planks += PLANKS.bundle; day.found += PLANKS.bundle; } }
    // Every island they search has something else, as the server deals it. It lies aboard from then on, and can be lost with her.
    const pack = RICHES.slice();
    for (let i = 0; i < isles; i++) {
      const { kind, least, most } = pack.splice(Math.floor(lot() * pack.length), 1)[0];
      pass(Number(process.env.SEARCH ?? 150), 0);
      for (let n = least + Math.floor(lot() * (most - least + 1)); n > 0; n--) if (lot() < k.finds) { const a = st.loot.findLast((o) => !o.kind); if (a) { a.kind = kind; a.frame = FRAME.SHIP; a.by = 0; a.deep = false; a.work = 0; day.rich++; } }
    }
    // Word of the chest is out.
    pass(20, 9); if (r() < 0.95) home = fight(true); tend(); pass(60, 9); tend();
    // At the counter: the chest, then everything else.
    const count = st.voyage;
    if (home) { haul.chest.frame = FRAME.LAND; haul.chest.by = 1; p.load = LOOT.CHEST; haul.use(p, haul.handyFor(p, pier, { height: () => 0 }), pier); }
    else { haul.bury(st.site + 1); day.chestLost = true; }
    if (st.voyage !== count + (home ? 1 : 0)) throw new Error(`${kind} ${seed}, voyage ${v}: the chest was ${home ? 'brought home and not sold' : 'lost and sold'}`);
    const h = haul.handyFor(p, pier, { height: () => 0 }); if (h.act === 'sellall') haul.use(p, h, pier);
    if (v >= Number(process.env.FROM ?? 2) && luck() < Number(process.env.HOARD ?? 0)) st.gold += worth(LOOT.HOARD, count);
    day.income = st.gold - before; day.minutes = (st.t - day.from) / 60;
    day.unsold = st.loot.filter((a) => RICHES.some((o) => o.kind === a.kind)).length;
    // Mend first, then eat, then save. A crew puts off the Brig while either store is empty.
    const buy = (ware) => { const got = till.buy(p, ware, pier); if (got && 'to' in got) { spent += WARES[ware].gold; if (day.bought[ware] !== undefined) day.bought[ware]++; tend(); return true; } return false; };
    tend();
    while (st.planks < 4 && buy(WARE.PLANKS)); while (st.food < 3 && buy(WARE.FRUIT));
    if (hull < WORN) day.worn = true;
    if (!great && buy(WARE.SHIP)) great = v;
    pass(40, 0);
    lines.push({ ...day, spent, gold: st.gold, food: st.food, planks: st.planks, hull: Math.max(0, hull), hurt: Math.min(99, hurt), great });
  }
  return { lines, great, ends };
}

const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const mean = (a) => a.reduce((n, x) => n + x, 0) / a.length;
/** Many crews of one kind, voyage by voyage. */
export function runs(kind, n = 200) {
  const all = Array.from({ length: n }, (_, i) => crew(kind, i + 1));
  return { great: all.map((c) => c.great), ends: all.reduce((n, c) => { for (const [e, m] of Object.entries(c.ends)) n[e] = (n[e] ?? 0) + m; return n; }, {}), voyages: all[0].lines.map((_, v) => all.map((c) => c.lines[v])) };
}

if (process.argv[1]?.endsWith('voyages.mjs')) {
  const n = Number(process.argv[2] ?? 200);
  console.log(`Chest ${chestValue(0)} rising by ${chestValue(1) - chestValue(0)}, hoard ${HOARD_WORTH} chests, barrel ${worth(LOOT.BARREL, 0)}, small chest ${worth(LOOT.COFFER, 0)}, keg ${worth(LOOT.POWDER, 0)}, planks ${worth(LOOT.PLANKS, 0)}`);
  for (const w of WARES) console.log(`Sells ${w.name} for ${w.gold}, keeps ${w.stock}${w.again ? `, one more every ${w.again} s` : ''}`);
  for (const kind of ['good', 'poor']) {
    const { great, voyages, ends } = runs(kind, n);
    console.log(`\n${kind} crew, ${n} runs. Middle values; planks and fruit bought are averages.\nvoyage  earned  spent  purse  planks  used  bought  fruit  eaten  bought  hull  worn  hurt, no food  ships lost`);
    for (const d of voyages) console.log([String(d[0].v).padStart(6), mid(d.map((x) => x.income)), mid(d.map((x) => x.spent)), mid(d.map((x) => x.gold)), mid(d.map((x) => x.planks)), mean(d.map((x) => x.used)).toFixed(1), (mean(d.map((x) => x.bought[1])) * PLANKS.bundle).toFixed(1), mid(d.map((x) => x.food)), mean(d.map((x) => x.eaten)).toFixed(1), mean(d.map((x) => x.bought[0])).toFixed(1), `${Math.round(mid(d.map((x) => x.hull)) * 100)}%`, `${Math.round(mean(d.map((x) => +x.worn)) * 100)}%`, `${Math.round(mean(d.map((x) => +x.hungry)) * 100)}%`, mean(d.map((x) => x.sunk)).toFixed(2)].map((s, i) => String(s).padStart([6, 7, 6, 6, 7, 5, 7, 6, 6, 7, 5, 5, 14, 11][i])).join(' '));
    const had = great.filter(Boolean); console.log(`The Galleon: ${Math.round(had.length / n * 100)}% of crews within ten voyages${had.length ? `, the middle one on voyage ${mid(had)}` : ''}`);
    const all = voyages.flat(); console.log(`Riches: ${mean(all.map((x) => x.rich)).toFixed(1)} brought aboard a voyage, ${mean(all.map((x) => x.unsold)).toFixed(1)} left unsold. ${mean(all.map((x) => x.income)).toFixed(0)} gold a voyage, ${(all.reduce((n, x) => n + x.income, 0) / all.reduce((n, x) => n + x.minutes, 0)).toFixed(0)} a minute as this crew's clock goes, ${mean(all.map((x) => x.minutes)).toFixed(0)} minutes long. Chest lost in ${(mean(all.map((x) => +!!x.chestLost)) * 100).toFixed(0)}%, ship in ${(mean(all.map((x) => +(x.sunk > 0))) * 100).toFixed(0)}%${LOT ? `. Raids: ${JSON.stringify(ends)}` : ''}`);
  }
}
