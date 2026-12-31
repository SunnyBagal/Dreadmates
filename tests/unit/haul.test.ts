import { beforeEach, describe, expect, it } from 'vitest';
import {
  BTN, CARGO, COUNTER_AT, CUTTER, DT, FOOD, FRAME, HOARD_AT, HOME, HP, LOAD, LOOT, LOOT_SLOTS, PIT, PLANKS, PRIZES, STATION, TIMBER, Sea, TIDE, TOIL, TRADER, TRADER_AT, berthOf, chestValue, digSite, groundHeight, landFloor, rng, shipPose, siteCount, stepPlayer, worth, type Pose,
} from '@dreadmates/shared';
import { freshShip } from '../../server/src/battle.ts';
import { BUSY, Haul } from '../../server/src/haul.ts';
import { InputSchema, PlayerSchema, VoyageState } from '../../server/src/schema.ts';

let st: VoyageState, haul: Haul, log: { type: string; m: any }[], pose: Pose, sea: Sea;
const ship = freshShip();
function crew(slot: number, o: Partial<PlayerSchema>): PlayerSchema {
  const p = new PlayerSchema();
  Object.assign(p, { slot, frame: FRAME.LAND, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0 }, o);
  st.players.set(`p${slot}`, p);
  return p;
}
const land = (p: PlayerSchema, x: number, z: number) => { p.frame = FRAME.LAND; p.x = x; p.z = z; p.y = landFloor(x, z, 9, 9); };
const press = (p: PlayerSchema) => { const h = haul.handyFor(p, pose, sea); haul.use(p, h, pose); return h.act; };
const hold = (ps: PlayerSchema[], buttons: number, seconds: number) => { for (let i = 0; i < seconds * 60; i++) { for (const p of ps) haul.work(p, buttons, i === 0 ? buttons : 0, pose, sea, DT); haul.step(ship, pose, DT); } };
const news = () => log.filter((l) => l.type === 'news').map((l) => l.m);

beforeEach(() => {
  st = new VoyageState(); log = [];
  for (let i = 0; i < 4; i++) st.hp.push(HP.full);
  haul = new Haul(st, CUTTER, (type, m) => log.push({ type, m }), rng(4));
  sea = new Sea().set(10, 0);
  Object.assign(ship, freshShip(), berthOf(HOME, CUTTER.beam));
  pose = shipPose(CUTTER, ship, 0, sea, { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 });
});

describe('the chest', () => {
  it('is dug up by holding F, faster with a mate, and then lifted with a fresh press', () => {
    haul.bury(3);
    const s = digSite(3), a = crew(0, {}), b = crew(1, {});
    land(a, s.x + 1, s.z); land(b, s.x - 1, s.z);
    expect(haul.handyFor(a, pose, sea).act).toBe('dig');
    hold([a], BTN.USE, TOIL.dig * 0.4);
    expect(st.busy[0]).toBe(BUSY.DIGGING);
    expect(haul.chest.deep).toBe(true);
    hold([a, b], BTN.USE, TOIL.dig * 0.32);
    expect(haul.chest.deep).toBe(false);
    expect(news()).toEqual([`dug:${LOOT.CHEST}:2`]);
    expect(a.load).toBe(0);
    // It lies beside the pit, and there is more below: turn to it to lift it.
    expect(haul.handyFor(b, pose, sea).act).toBe('dig');
    a.yaw = Math.atan2(haul.chest.x - a.x, haul.chest.z - a.z);
    hold([a], 0, 0.05);
    expect(press(a)).toBe('lift');
    expect(a.load).toBe(LOOT.CHEST);
    expect(haul.chest.by).toBe(1);
    b.yaw = Math.atan2(haul.chest.x - b.x, haul.chest.z - b.z);
    expect(haul.handyFor(b, pose, sea).item).not.toBe(0); // One pair of arms at a time.
  });

  it('never takes the bailing bucket for loot: it is not sold, and leaves nothing behind when let go', () => {
    const p = crew(0, { yaw: TRADER_AT.yaw + Math.PI }), lying = () => [...st.loot].filter((a) => a.kind).length, before = lying();
    for (const load of [LOAD.BUCKET, LOAD.BUCKET_FULL]) {
      land(p, COUNTER_AT.x, COUNTER_AT.z); p.load = load; press(p);
      expect(worth(load, 3)).toBe(0);
      expect(st.gold).toBe(0); expect(lying()).toBe(before);
    }
  });
  it('sells for gold, and the next map marks another spot and a richer chest', () => {
    const p = crew(0, { yaw: TRADER_AT.yaw + Math.PI });
    const sell = () => { land(p, COUNTER_AT.x, COUNTER_AT.z); haul.chest.by = 1; haul.chest.deep = false; p.load = LOOT.CHEST; press(p); };
    const first = st.site;
    sell();
    expect(st.gold).toBe(250); expect(st.food).toBe(FOOD.start); expect(p.load).toBe(0); expect(st.voyage).toBe(1);
    expect(st.site).not.toBe(first); expect(haul.chest.deep).toBe(true); expect(haul.chest.by).toBe(0);
    expect(log.find((l) => l.type === 'sold')!.m).toMatchObject({ gold: 250, kind: LOOT.CHEST });
    sell();
    expect(st.gold).toBe(250 + chestValue(1)); expect(st.voyage).toBe(2);
    expect(worth(LOOT.CHEST, 2)).toBeGreaterThan(worth(LOOT.CHEST, 1));
  });

  it('goes over the counter first, and then one more press sells everything still aboard', () => {
    const p = crew(0, {});
    Object.assign(pose, berthOf(TRADER, CUTTER.beam));
    haul.stow([LOOT.BARREL, LOOT.BARREL, LOOT.COFFER, LOOT.POWDER]);
    land(p, COUNTER_AT.x, COUNTER_AT.z);
    Object.assign(haul.chest, { deep: false, frame: FRAME.SHIP, x: 0, y: CUTTER.deck, z: 2 });
    // He does not send for the great chest: that is yours to carry in.
    const rest = [LOOT.BARREL, LOOT.BARREL, LOOT.COFFER, LOOT.POWDER].reduce((n, k) => n + worth(k, 0), 0);
    expect(press(p)).toBe('sellall');
    expect(st.gold).toBe(rest); expect(haul.chest.kind).toBe(LOOT.CHEST);
    expect(log.at(-1)!.m).toMatchObject({ n: 4, gold: rest });
    expect(haul.handyFor(p, pose, sea).act).not.toBe('sellall');
    // A chest set down at the counter is lifted, not left out because there are barrels to sell.
    haul.stow([LOOT.BARREL]);
    Object.assign(haul.chest, { frame: FRAME.LAND, x: p.x + 1, y: p.y, z: p.z });
    expect(press(p)).toBe('lift'); expect(press(p)).toBe('sell');
    expect(st.gold).toBe(rest + 250); expect(press(p)).toBe('sellall'); expect(st.gold).toBe(rest + 250 + 70);
  });
  it('is not fetched from a ship that is still at sea', () => {
    const p = crew(0, {});
    haul.stow([LOOT.BARREL]);
    land(p, COUNTER_AT.x, COUNTER_AT.z);
    expect(haul.handyFor(p, pose, sea).act).not.toBe('sellall');
  });

  it('cannot be sold from anywhere but the trader', () => {
    const p = crew(0, {});
    land(p, HOME.x, HOME.z); haul.chest.by = 1; p.load = LOOT.CHEST;
    expect(press(p)).toBe('drop');
    expect(st.gold).toBe(0); expect(haul.chest.frame).toBe(FRAME.LAND); expect(haul.chest.y).toBeCloseTo(groundHeight(haul.chest.x, haul.chest.z), 3);
  });

  it('rests on the deck, goes down with the ship while barrels float off, and can be raised again', () => {
    const p = crew(0, { frame: FRAME.SHIP, x: 0, y: CUTTER.deck, z: -2.6 });
    haul.chest.by = 1; haul.chest.deep = false; p.load = LOOT.CHEST;
    haul.step(ship, pose, DT);
    expect(haul.aboard).toBe(true);
    expect(press(p)).toBe('drop');
    expect(haul.chest.frame).toBe(FRAME.SHIP); expect(haul.chest.y).toBeCloseTo(CUTTER.deck, 5); expect(Math.abs(haul.chest.x)).toBeLessThan(CUTTER.beam);
    Object.assign(pose, { x: 0, z: 0 }); // Out at sea.
    haul.float(LOOT.BARREL, 5, 5);
    const barrel = st.loot.find((a) => a.kind === LOOT.BARREL)!;
    Object.assign(barrel, { frame: FRAME.SHIP, x: 0.5, y: CUTTER.deck, z: -2 });
    haul.founder(pose);
    expect(haul.chest).toMatchObject({ frame: FRAME.WATER, deep: true });
    expect(barrel).toMatchObject({ frame: FRAME.WATER, deep: false });
    expect(news()).toContain('chest-sunk');
    // Swim over the bubbles and hold F.
    Object.assign(p, { frame: FRAME.WATER, x: haul.chest.x + 1, y: -1.2, z: haul.chest.z });
    Object.assign(pose, { x: 60, z: 0 }); barrel.kind = LOOT.NONE;
    expect(haul.handyFor(p, pose, sea).act).toBe('haul');
    hold([p], BTN.USE, TOIL.haul + 0.1);
    expect(p.load).toBe(LOOT.CHEST); expect(haul.chest.deep).toBe(false);
    // Let go of it in the water and it sinks again.
    expect(press(p)).toBe('drop');
    expect(haul.chest.deep).toBe(true);
  });

  it('is dropped by anyone knocked out', () => {
    const p = crew(0, { frame: FRAME.SHIP, x: 0, y: CUTTER.deck, z: -2.6 });
    haul.chest.by = 1; p.load = LOOT.CHEST; p.station = 50;
    haul.step(ship, pose, DT);
    expect(p.load).toBe(0); expect(haul.chest.by).toBe(0); expect(haul.chest.frame).toBe(FRAME.SHIP);
  });
});

describe('the pit', () => {
  const dug = () => news().filter((n) => n.startsWith('dug:')).map((n) => Number(n.split(':')[2]));
  const alone = TOIL.dig + 2 * (TOIL.rest + TOIL.deeper);

  it('gives up three finds to one long hold of F, one at a time, with a breath between', () => {
    for (let site = 0; site < siteCount; site++) {
      log.length = 0;
      haul.bury(site);
      // Low water, or one of them would lie under the sea.
      st.t = TIDE.high + TIDE.fall;
      const s = digSite(site), p = crew(0, { yaw: -Math.PI / 2 });
      land(p, s.x + 1.2, s.z);
      hold([p], BTN.USE, TOIL.dig + 0.1);
      expect(news()).toEqual([`dug:${LOOT.CHEST}:2`]);
      // Nobody digs while they look at it.
      expect(st.busy[0]).toBe(BUSY.NONE); expect(st.loot[1].work).toBeLessThan(0);
      hold([p], BTN.USE, TOIL.rest + 0.3);
      expect(st.busy[0]).toBe(BUSY.DIGGING); expect(st.loot[1].work).toBeGreaterThan(0); expect(st.loot[2].work).toBe(0);
      hold([p], BTN.USE, alone - TOIL.dig - TOIL.rest);
      expect(dug()).toEqual([2, 1, 0]);
      expect(p.load).toBe(0);
      // All three lie apart, on dry ground, close enough to lift from where you stand or a step away.
      const finds = st.loot.slice(0, PIT);
      for (const a of finds) {
        expect(a.deep).toBe(false); expect(a.kind).toBeGreaterThan(0);
        expect(Math.hypot(a.x - s.x, a.z - s.z)).toBeLessThan(1.2); expect(a.y).toBeCloseTo(landFloor(a.x, a.z, a.y), 3);
        expect(Math.hypot(a.x - p.x, a.z - p.z)).toBeLessThan(2.2);
        for (const b of finds) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.9);
      }
      // And each can be lifted in turn.
      hold([p], 0, 0.05);
      for (const a of finds) { p.yaw = Math.atan2(a.x - p.x, a.z - p.z); expect(press(p)).toBe('lift'); expect(p.load).toBe(a.kind); a.kind = LOOT.NONE; a.by = 0; p.load = 0; }
    }
  });

  it('lets you lift the one you look at, even while standing on another', () => {
    haul.bury(0);
    const s = digSite(0), p = crew(0, {});
    st.loot.slice(0, PIT).forEach((a, i) => Object.assign(a, { deep: false, x: s.x + [1.1, -1.1, 0][i], z: s.z, y: groundHeight(s.x, s.z) }));
    land(p, s.x + 0.3, s.z);
    p.yaw = Math.PI / 2; expect(haul.handyFor(p, pose, sea).item).toBe(0);
    p.yaw = -Math.PI / 2; expect(haul.handyFor(p, pose, sea).item).toBe(1);
    p.yaw = 0; expect(haul.handyFor(p, pose, sea).item).toBe(2);
  });

  it('goes four times as fast with four digging, but the breath between finds is the same', () => {
    const dig = (n: number) => {
      log.length = 0;
      for (const a of st.loot.slice(0, PIT)) a.kind = LOOT.NONE;
      haul.bury(1);
      const s = digSite(1), ps = Array.from({ length: n }, (_, i) => { const g = i * 1.57, p = crew(i, { yaw: g + Math.PI }); land(p, s.x + Math.sin(g) * 1.3, s.z + Math.cos(g) * 1.3); return p; });
      let t = 0;
      while (dug().length < PIT && t < 30) { hold(ps, BTN.USE, 0.1); t += 0.1; }
      hold(ps, 0, 0.05);
      return t;
    };
    expect(dig(1)).toBeCloseTo(alone, 0);
    expect(dig(4)).toBeCloseTo((TOIL.dig + 2 * TOIL.deeper) / 4 + 2 * TOIL.rest, 0);
    expect(dug()).toEqual([2, 1, 0]);
  });

  it('keeps what you carry when the map moves on, and forgets what you never dug up', () => {
    const p = crew(0, {}), s = digSite(st.site);
    land(p, s.x + 1, s.z);
    Object.assign(st.loot[1], { deep: false, by: 1 }); p.load = st.loot[1].kind;
    haul.bury(st.site + 1);
    expect(haul.carried(p)!.kind).toBe(p.load);
    expect(st.loot.slice(0, PIT).every((a) => a.deep && a.by === 0)).toBe(true);
    expect(st.loot.filter((a) => a.kind && a.kind !== LOOT.FRUIT && a.kind !== LOOT.PLANKS)).toHaveLength(PIT + 1);
  });
});

describe('floating loot and food', () => {
  it('is hooked from the deck, but not from too far away', () => {
    const p = crew(0, { frame: FRAME.SHIP, x: 1.7, y: CUTTER.deck, z: 3.2, yaw: 0.9 });
    Object.assign(pose, { x: 0, z: 0 });
    haul.float(LOOT.BARREL, 7, 4);
    expect(press(p)).toBe('hook');
    expect(p.load).toBe(LOOT.BARREL);
    p.load = 0; st.loot.forEach((a) => { if (a.kind === LOOT.BARREL) { a.by = 0; a.frame = FRAME.WATER; a.x = 14; } });
    expect(press(p)).not.toBe('hook');
  });
  it('bobs up round a sunk raider: always a barrel, now and then a chest, and never too much for the sea', () => {
    const seen = new Map<number, number>();
    for (let i = 0; i < 60; i++) {
      for (const a of st.loot) if (a.frame === FRAME.WATER) a.kind = LOOT.NONE;
      haul.spill(0, 0);
      const cargo = st.loot.filter((a) => a.kind && a.frame === FRAME.WATER);
      expect(cargo.filter((a) => a.kind === LOOT.BARREL).length).toBeGreaterThanOrEqual(1); expect(cargo.length).toBeLessThanOrEqual(CARGO.length);
      for (const a of cargo) { expect(a.deep).toBe(false); expect(Math.hypot(a.x, a.z)).toBeLessThan(10); }
      for (const k of new Set(cargo.map((a) => a.kind))) seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    expect(seen.get(LOOT.COFFER)!).toBeGreaterThan(2); expect(seen.get(LOOT.COFFER)!).toBeLessThan(25);
  });
  it('a sunk raider is worth about two barrels, and one taken about twice that', () => {
    const gold = (table: typeof CARGO) => table.reduce((n, [kind, chance]) => n + worth(kind, 0) * chance, 0);
    expect(gold(CARGO)).toBeGreaterThan(100); expect(gold(CARGO)).toBeLessThan(150);
    expect(gold(PRIZES) / gold(CARGO)).toBeGreaterThan(1.8); expect(gold(PRIZES) / gold(CARGO)).toBeLessThan(2.3);
    // And that is what lies in her hold.
    let got = 0; const n = 200;
    for (let i = 0; i < n; i++) { for (const a of st.loot) if (a !== haul.chest) a.kind = LOOT.NONE; haul.lade(0); for (const a of st.loot) if (a !== haul.chest && a.kind) got += worth(a.kind, 0) / n; haul.forget(0, pose); }
    expect(got / gold(PRIZES)).toBeGreaterThan(0.85); expect(got / gold(PRIZES)).toBeLessThan(1.15);
  });
  it('stows a whole voyage of finds on deck without piling them on one spot', () => {
    const p = crew(0, { frame: FRAME.SHIP, x: 0, y: CUTTER.deck, z: -2.2 });
    Object.assign(pose, { x: 0, z: 0 });
    for (let i = 0; i < 9; i++) {
      p.x = (i % 3 - 1) * 0.5; p.z = -2.4 + Math.floor(i / 3) * 0.7; p.yaw = i;
      haul.float(LOOT.BARREL, 90, 90);
      const a = st.loot.find((o) => o.kind === LOOT.BARREL && o.x === 90)!;
      a.by = 1; p.load = LOOT.BARREL; haul.drop(p);
    }
    const lie = st.loot.filter((a) => a.kind === LOOT.BARREL && a.frame === FRAME.SHIP);
    expect(lie).toHaveLength(9);
    for (const a of lie) for (const b of lie) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.38);
  });
  it('sinks at last if nobody wants it, and the sea never overfills', () => {
    for (let i = 0; i < 40; i++) haul.float(LOOT.BARREL, i * 3, 0);
    const afloat = () => st.loot.filter((a) => a.frame === FRAME.WATER && a.kind).length;
    expect(afloat()).toBeGreaterThan(4); expect(st.loot).toHaveLength(LOOT_SLOTS); expect(haul.chest.kind).toBe(LOOT.CHEST);
    for (let i = 0; i < 260 * 10; i++) haul.step(ship, pose, 0.1);
    expect(afloat()).toBe(0);
  });
  it('fruit fills the larder, heals whoever eats it, and grows back', () => {
    const p = crew(0, {}), a = st.loot[PIT];
    expect(a.kind).toBe(LOOT.FRUIT);
    land(p, a.x + 0.4, a.z);
    st.food = 1;
    expect(press(p)).toBe('lift');
    expect(st.food).toBe(1 + FOOD.basket); expect(p.load).toBe(0); expect(a.kind).toBe(LOOT.NONE);
    st.hp[0] = 30;
    hold([p], BTN.EAT, 0.5);
    expect(st.hp[0]).toBe(30); expect(st.busy[0]).toBe(BUSY.EATING);
    hold([p], 0, FOOD.bite);
    expect(st.hp[0]).toBe(30 + FOOD.heal); expect(st.food).toBe(FOOD.basket);
    // Nothing is wasted on someone who is well.
    st.hp[0] = HP.full;
    hold([p], BTN.EAT, 2);
    expect(st.food).toBe(FOOD.basket);
    for (let i = 0; i < (FOOD.again + 1) * 10; i++) haul.step(ship, pose, 0.1);
    expect(a.kind).toBe(LOOT.FRUIT);
  });
});

describe('planks', () => {
  const aboard = (slot = 0) => crew(slot, { frame: FRAME.SHIP, x: 0, y: CUTTER.deck, z: -2.2 });
  it('are hooked from the deck, and one press anywhere aboard puts them in the store', () => {
    const p = crew(0, { frame: FRAME.SHIP, x: 1.7, y: CUTTER.deck, z: 3.2, yaw: 0.9 });
    Object.assign(pose, { x: 0, z: 0 });
    expect(st.planks).toBe(PLANKS.start);
    haul.float(LOOT.PLANKS, 7, 4);
    expect(press(p)).toBe('hook'); expect(p.load).toBe(LOOT.PLANKS);
    expect(press(p)).toBe('stow'); expect(p.load).toBe(0);
    expect(st.planks).toBe(PLANKS.start + PLANKS.bundle); expect(news()).toContain('stowed');
    expect(st.loot.some((a) => a.kind === LOOT.PLANKS && (a.by || a.frame === FRAME.SHIP))).toBe(false);
  });
  it('fill the store and no more: a bundle too many is only put down, to be stowed when there is room', () => {
    const p = aboard();
    st.planks = PLANKS.most;
    haul.give(p, LOOT.PLANKS);
    expect(press(p)).toBe('drop'); expect(st.planks).toBe(PLANKS.most);
    st.planks -= 1; expect(press(p)).toBe('lift'); expect(press(p)).toBe('drop');
    st.planks -= 1; expect(press(p)).toBe('lift'); expect(press(p)).toBe('stow'); expect(st.planks).toBe(PLANKS.most);
  });
  it('lie beside the old wrecks, and wash up there again a good while after someone takes them', () => {
    for (const t of TIMBER) {
      const p = crew(0, {}), here = () => st.loot.filter((a) => a.kind === LOOT.PLANKS && !a.by && Math.hypot(a.x - t.x, a.z - t.z) < 0.1);
      land(p, t.x + 0.5, t.z);
      expect(here()).toHaveLength(1);
      expect(p.y).toBeGreaterThan(0.4); // Dry, and nothing in the way.
      expect(press(p)).toBe('lift'); expect(p.load).toBe(LOOT.PLANKS); expect(here()).toHaveLength(0);
      // Carried off and put down elsewhere, it stays there, and the next one still comes.
      land(p, t.x + 6, t.z); expect(press(p)).toBe('drop');
      for (let i = 0; i < (PLANKS.again - 5) * 10; i++) haul.step(ship, pose, 0.1);
      expect(here()).toHaveLength(0);
      for (let i = 0; i < 60; i++) haul.step(ship, pose, 0.1);
      expect(here()).toHaveLength(1);
      expect(st.loot.filter((a) => a.kind === LOOT.PLANKS && Math.hypot(a.x - t.x, a.z - t.z) < 9)).toHaveLength(2);
    }
  });
  it('go down with the ship, all but one bundle, and a new ship brings a few', () => {
    Object.assign(pose, { x: 0, z: 0 });
    const afloat = () => st.loot.filter((a) => a.kind === LOOT.PLANKS && a.frame === FRAME.WATER).length;
    st.planks = PLANKS.most;
    for (let i = 0; i < 30; i++) haul.founder(pose);
    expect(st.planks).toBe(0); expect(afloat()).toBe(1);
    haul.fitOut(); expect(st.planks).toBe(PLANKS.start);
  });
});

describe('knocked out', () => {
  // The room hands over schema objects, not plain ones, and those cannot be spread.
  it.each([['ashore', FRAME.LAND], ['on deck', FRAME.SHIP]])('lies still %s, somewhere that exists, whatever keys are held', (_, frame) => {
    const p = new PlayerSchema(), i = new InputSchema() as InstanceType<typeof InputSchema>;
    Object.assign(p, { frame, station: STATION.DOWN, x: 0, z: 0, y: frame === FRAME.SHIP ? CUTTER.deck : 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, held: 0, load: 0, grounded: true, ctl: 0, ctl2: 0 });
    if (frame === FRAME.LAND) { p.x = HOARD_AT.x; p.z = HOARD_AT.z; p.y = groundHeight(p.x, p.z); }
    const { x, z } = p;
    i.mz = 1; i.mx = 1; i.yaw = 1; i.pitch = 0.2; i.buttons = BTN.JUMP;
    for (let n = 0; n < 120; n++) stepPlayer(CUTTER, p, i, 1 / 60);
    expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(0.3);
    expect(Number.isFinite(p.y)).toBe(true);
    expect(p.yaw).toBeCloseTo(1, 2);
  });
});
