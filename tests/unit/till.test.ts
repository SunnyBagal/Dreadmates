import { beforeEach, describe, expect, it } from 'vitest';
import { BRIG, BTN, GALLEON, maySail, shipOfLevel, COUNTER_AT, CUTTER, FOOD, FRAME, HP, LOOT, LOOT_SLOTS, PLANKS, STATION, TRADER, TRADER_AT, WARE, WARES, berthOf, floorAt, landFloor, worth, type Pose } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

let t: TestRoom, st: any;
const F = idle({ buttons: BTN.USE, yaw: TRADER_AT.yaw + Math.PI }), E = idle({ buttons: BTN.EAT });
/** Everything there is: what a purchase must move, and never make or lose. */
const books = () => ({ gold: st.gold, food: st.food, planks: st.planks, stock: [...st.stock], loot: st.loot.filter((a: any) => a.kind).length });
const buy = (id: string, ware: unknown) => t.room.till.buy(t.player(id), ware, t.room.pose as Pose);
const toCounter = (id: string, z = 0) => { const p = t.player(id); Object.assign(p, { frame: FRAME.LAND, station: 0, x: COUNTER_AT.x, z: COUNTER_AT.z + z, vx: 0, vy: 0, vz: 0, grounded: true }); p.y = landFloor(p.x, p.z, 9, 9); return p; };
const moor = (level = 1) => { const b = berthOf(TRADER, shipOfLevel(level).beam); t.cheat('a', { at: [b.x, b.z, 0], anchor: 1, speed: 0 }); };
const away = () => t.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0 });
const open = (level = 1) => { t = new TestRoom({ level }); st = t.room.state; t.join('a'); t.join('b'); moor(level); st.gold = 5000; toCounter('a', -0.6); toCounter('b', 0.6); t.sent.length = 0; };
beforeEach(() => open());

describe('buying', () => {
  it('takes the price, one from his shelf, and puts it where it belongs', () => {
    expect(buy('a', WARE.FRUIT)).toEqual({ to: 'larder' });
    expect(st.food).toBe(FOOD.start + 1); expect(st.gold).toBe(5000 - WARES[WARE.FRUIT].gold); expect(st.stock[WARE.FRUIT]).toBe(WARES[WARE.FRUIT].stock - 1);
    expect(buy('a', WARE.PLANKS)).toEqual({ to: 'store' });
    expect(st.planks).toBe(PLANKS.start + PLANKS.bundle);
    expect(buy('a', WARE.POWDER)).toEqual({ to: 'deck' });
    const keg = st.loot.find((a: any) => a.kind === LOOT.POWDER && a.frame === FRAME.SHIP);
    expect(floorAt(CUTTER, keg.x, keg.z, CUTTER.deck)).toBeCloseTo(CUTTER.deck, 5);
    expect(st.gold).toBe(5000 - WARES[0].gold - WARES[1].gold - WARES[2].gold);
    expect(t.sent.filter((m) => m.type === 'bought').map((m) => m.m.to)).toEqual(['larder', 'store', 'deck']);
  });
  it('puts it in your arms when the ship is elsewhere, and refuses full arms without taking gold', () => {
    away();
    expect(buy('a', WARE.PLANKS)).toEqual({ to: 'arms' });
    expect(t.player('a').load).toBe(LOOT.PLANKS); expect(t.room.haul.carried(t.player('a')).by).toBe(1);
    const was = books();
    for (const w of [WARE.PLANKS, WARE.POWDER]) expect(buy('a', w)).toEqual({ no: 'arms' });
    expect(books()).toEqual(was);
    // Fruit needs no arms.
    expect(buy('a', WARE.FRUIT)).toEqual({ to: 'larder' });
  });
  it('works with full arms when his lads can carry it aboard', () => {
    t.room.haul.give(t.player('a'), LOOT.BARREL);
    expect(buy('a', WARE.POWDER)).toEqual({ to: 'deck' }); expect(buy('a', WARE.PLANKS)).toEqual({ to: 'store' });
    expect(t.player('a').load).toBe(LOOT.BARREL);
  });
  it('says no, and changes nothing, when there is no gold, no room, none left, or nobody at the counter', () => {
    const no = (ware: number, why: string) => { const was = books(); expect(buy('a', ware)).toEqual({ no: why }); expect(books()).toEqual(was); };
    st.gold = WARES[0].gold - 1; no(WARE.FRUIT, 'poor'); no(WARE.SHIP, 'poor'); st.gold = 5000;
    st.food = FOOD.most; no(WARE.FRUIT, 'larder');
    st.planks = PLANKS.most - 1; no(WARE.PLANKS, 'store');
    st.stock[WARE.POWDER] = 0; no(WARE.POWDER, 'gone');
    const p = t.player('a'); st.food = 0;
    p.x = TRADER.x + 20; no(WARE.FRUIT, 'far'); toCounter('a');
    st.hp[p.slot] = 0; no(WARE.FRUIT, 'far'); st.hp[p.slot] = HP.full;
    p.station = STATION.DOWN; no(WARE.FRUIT, 'far'); toCounter('a');
    p.frame = FRAME.SHIP; no(WARE.FRUIT, 'far'); toCounter('a');
    for (const rubbish of [NaN, -1, 1.5, 99, '0', null, undefined, {}, [0]]) { const was = books(); expect(buy('a', rubbish)).toBeUndefined(); expect(books()).toEqual(was); }
  });
  it('never finds the sea or the deck too full to be fair: he keeps the goods and you keep the gold', () => {
    // Every slot taken by something on dry land.
    for (let i = 0; i < LOOT_SLOTS; i++) if (!st.loot[i].kind) t.room.haul.lodge(LOOT.BARREL, TRADER.x + 22, TRADER.z + i * 0.1, 0);
    const was = books(); expect(buy('a', WARE.POWDER)).toEqual({ no: 'deck' }); away(); expect(buy('a', WARE.POWDER)).toEqual({ no: 'arms' }); expect(books()).toEqual(was);
  });
  it.each([[1, CUTTER], [2, BRIG], [3, GALLEON]])('sets kegs down apart and clear of the work on ship %i', (level, d) => {
    open(level);
    for (let i = 0; i < 6; i++) { st.stock[WARE.POWDER] = 2; expect(buy('a', WARE.POWDER)).toEqual({ to: 'deck' }); }
    const kegs = st.loot.filter((a: any) => a.kind === LOOT.POWDER && a.frame === FRAME.SHIP);
    expect(kegs).toHaveLength(6);
    for (const k of kegs) { for (const s of d.stations) if (Math.abs(s.y - d.deck) < 0.5) expect(Math.hypot(s.x - k.x, s.z - k.z)).toBeGreaterThan(0.99); for (const o of kegs) if (o !== k) expect(Math.hypot(o.x - k.x, o.z - k.z)).toBeGreaterThan(0.69); }
  });
});

describe('two at the counter', () => {
  it('who both want the last one: the first to ask has it, and the other keeps their gold', () => {
    st.stock[WARE.PLANKS] = 1;
    expect(buy('b', WARE.PLANKS)).toEqual({ to: 'store' });
    const was = books();
    expect(buy('a', WARE.PLANKS)).toEqual({ no: 'gone' }); expect(books()).toEqual(was);
  });
  it('cannot spend the same gold twice', () => {
    st.gold = WARES[WARE.POWDER].gold + 10;
    expect(buy('a', WARE.POWDER)).toEqual({ to: 'deck' }); expect(buy('b', WARE.POWDER)).toEqual({ no: 'poor' });
    expect(st.gold).toBe(10);
  });
  it('one sells while the other buys: both are paid out right', () => {
    st.gold = 0;
    t.room.haul.give(t.player('a'), LOOT.BARREL);
    expect(buy('b', WARE.FRUIT)).toEqual({ no: 'poor' });
    t.step({ a: F });
    expect(st.gold).toBe(worth(LOOT.BARREL, 0));
    expect(buy('b', WARE.FRUIT)).toEqual({ to: 'larder' });
    expect(st.gold).toBe(worth(LOOT.BARREL, 0) - WARES[WARE.FRUIT].gold);
  });
  it('leaving with bought goods in the arms leaves them there for the other', () => {
    away(); buy('a', WARE.POWDER); t.leave('a');
    const keg = st.loot.find((a: any) => a.kind === LOOT.POWDER && !a.deep);
    expect(keg).toMatchObject({ by: 0, frame: FRAME.LAND }); expect(Math.hypot(keg.x - COUNTER_AT.x, keg.z - COUNTER_AT.z)).toBeLessThan(2);
  });
  it('walking off before the answer comes costs nothing', () => { t.player('a').x += 6; const was = books(); expect(buy('a', WARE.FRUIT)).toEqual({ no: 'far' }); expect(books()).toEqual(was); });
});

describe('what F and E do at the counter', () => {
  const act = (id = 'a') => t.room.haul.handyFor(t.player(id), t.room.pose, t.room.sea).act;
  it('F sells whatever there is to sell, and only then opens the list', () => {
    t.room.haul.stow([LOOT.BARREL]); t.room.haul.give(t.player('a'), LOOT.COFFER);
    expect(act()).toBe('sell'); t.step({ a: F }); t.step();
    expect(act()).toBe('sellall'); t.step({ a: F }); t.step();
    expect(act()).toBe('trade'); const was = books(); t.step({ a: F }); expect(books()).toEqual(was);
  });
  it('he never takes back what he sold, from your arms or your deck, nor your spare planks', () => {
    buy('a', WARE.POWDER); t.room.haul.stow([LOOT.PLANKS]);
    expect(act()).toBe('trade');
    away(); buy('a', WARE.POWDER); expect(act()).toBe('drop');
    const gold = st.gold; t.step({ a: F }); t.step(); expect(t.player('a').load).toBe(0); expect(st.gold).toBe(gold);
    // Picked up again it is still his, and still not for sale.
    expect(act()).toBe('lift'); t.step({ a: F }); t.step(); expect(act()).toBe('drop');
  });
  it('planks you found can be sold by hand', () => { st.gold = 0; t.room.haul.give(t.player('a'), LOOT.PLANKS); expect(act()).toBe('sell'); t.step({ a: F }); expect(st.gold).toBe(worth(LOOT.PLANKS, 0)); });
  it('E does not eat there, and does a step away', () => {
    st.hp[0] = 50; t.run(2, { a: E }); expect(st.food).toBe(FOOD.start); expect(st.hp[0]).toBe(50);
    t.player('a').x += 5; t.step(); t.run(2, { a: E }); expect(st.food).toBe(FOOD.start - 1); expect(st.hp[0]).toBe(50 + FOOD.heal);
  });
});

describe('his shelves', () => {
  it('fill again one at a time, never past what he keeps', () => {
    const w = WARES[WARE.FRUIT];
    st.stock[WARE.FRUIT] = 0; t.room.till.step(0.1);
    for (let i = 0; i < w.again * 10 - 20; i++) t.room.till.step(0.1);
    expect(st.stock[WARE.FRUIT]).toBe(0);
    for (let i = 0; i < 40; i++) t.room.till.step(0.1);
    expect(st.stock[WARE.FRUIT]).toBe(1);
    for (let i = 0; i < w.again * 100; i++) t.room.till.step(0.1);
    expect(st.stock[WARE.FRUIT]).toBe(w.stock);
  });
  it('are priced so that nothing bought can be sold on for more', () => { for (const w of WARES) if (w.kind) expect(w.gold).toBeGreaterThan(worth(w.kind, 0)); });
});

describe('the Galleon', () => {
  it('is bought once, for everyone, and is not for sale to a crew that has her', () => {
    const ours = () => maySail(st.fleet, GALLEON.level);
    expect(ours()).toBe(false);
    expect(buy('a', WARE.SHIP)).toEqual({ to: 'berth' });
    expect(ours()).toBe(true); expect(st.gold).toBe(5000 - WARES[WARE.SHIP].gold);
    const was = books(); expect(buy('b', WARE.SHIP)).toEqual({ no: 'owned' }); expect(books()).toEqual(was);
    open(3); expect(ours()).toBe(true);
  });
  it('comes round to the pier at once if the ship lies there, with everything aboard, and otherwise waits to be chosen', () => {
    st.planks = 3; t.room.haul.deliver(LOOT.BARREL);
    buy('a', WARE.SHIP);
    expect(st.level).toBe(3); expect(st.planks).toBe(3);
    const aboard = st.loot.filter((a: any) => a.kind === LOOT.BARREL && a.frame === FRAME.SHIP);
    expect(aboard).toHaveLength(1); expect(aboard[0].kept).toBe(true);
    expect(floorAt(GALLEON, aboard[0].x, aboard[0].z, aboard[0].y + 0.3)).toBeCloseTo(aboard[0].y, 1);
    expect(t.player('a').frame).toBe(FRAME.LAND);
    open(); away(); buy('a', WARE.SHIP);
    expect(st.level).toBe(1); expect(maySail(st.fleet, 3)).toBe(true);
  });
  it('is remembered from an earlier voyage only when the room is told so plainly', () => {
    for (const [fleet, owned] of [[8, true], [0, false], ['8', false], [undefined, false], [-1, false]]) expect(maySail((new TestRoom({ fleet }).room.state as any).fleet, GALLEON.level)).toBe(owned);
  });
});

describe('changing ships at a pier', () => {
  const order = (level: unknown) => t.room.pickShip('a', level);
  it('gives a crew without a coin the Cutter and the Brig, and not the Galleon', () => {
    st.gold = 0;
    order(2); expect(st.level).toBe(2);
    order(3); expect(st.level).toBe(2);
    for (const odd of ['1', 0, 9, null, 1.5]) { order(odd); expect(st.level).toBe(2); }
    order(1); expect(st.level).toBe(1);
    st.fleet = 8; order(3); expect(st.level).toBe(3);
  });
  const SLOOP = 4, news = () => t.sent.filter((m) => m.type === 'news').map((m) => m.m.id);
  it('gives them the Sloop from any other, and any other from her', () => {
    for (const level of [1, 4, 2, 4]) { order(level); expect(st.level).toBe(level); expect(st.next).toBe(0); }
  });
  it('has her wait at the next pier when she is asked for at sea, at anchor or under way', () => {
    for (const anchor of [1, 0]) {
      open(1); t.cheat('a', { at: [0, 0, 0], anchor }); order(SLOOP);
      expect(st.level).toBe(1); expect(st.next).toBe(SLOOP);
      t.run(1); expect(st.level).toBe(1);
      const home = berthOf(TRADER, CUTTER.beam);
      t.cheat('a', { at: [home.x, home.z, 0], anchor: 1, speed: 0 }); t.run(0.1);
      expect(st.level).toBe(SLOOP); expect(st.next).toBe(0); expect(news()).toContain('exchanged');
    }
  });
  it('calls that off when they ask for the ship they have, and listens to nobody but the captain', () => {
    open(1); t.join('b'); t.cheat('a', { at: [0, 0, 0], anchor: 1 });
    t.room.pickShip('b', SLOOP); expect(st.next).toBe(0);
    order(3); expect(st.next).toBe(0);
    order(SLOOP); expect(st.next).toBe(SLOOP); order(1); expect(st.next).toBe(0);
  });
  it('sends her in place of one that is lost', () => {
    open(1); t.cheat('a', { at: [0, 0, 0], anchor: 0 }); order(SLOOP);
    t.cheat('a', { flood: 1.99 }); t.run(3);
    expect(st.level).toBe(SLOOP); expect(st.next).toBe(0); expect(st.hull).toBe(1); expect(st.ship.flood).toBeLessThan(0.1); expect(news()).toContain('new-ship');
  });
});
