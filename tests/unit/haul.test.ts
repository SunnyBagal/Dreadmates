import { beforeEach, describe, expect, it } from 'vitest';
import {
  BTN, CUTTER, DT, FOOD, FRAME, HOARD_AT, HOME, HP, LOOT, STATION, Sea, TOIL, TRADER_AT, berthOf, chestValue, digSite, groundHeight, landFloor, offer, rng, shipPose, stepPlayer, type Pose,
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
const press = (p: PlayerSchema) => { const h = haul.handyFor(p, pose, sea); haul.use(p, h); return h.act; };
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
    expect(news()).toEqual(['dug']);
    expect(a.load).toBe(0);
    a.yaw = Math.PI / 2; // Whichever way you were facing while you dug.
    expect(press(a)).toBe('lift');
    expect(a.load).toBe(LOOT.CHEST);
    expect(haul.chest.by).toBe(1);
    b.yaw = Math.PI / 2;
    expect(press(b)).not.toBe('lift'); // One pair of arms at a time.
  });

  it('sells for gold, or for less gold and food, and the next map marks another spot and a richer chest', () => {
    const p = crew(0, { yaw: TRADER_AT.yaw + Math.PI });
    const sell = (button: number) => { land(p, TRADER_AT.x + Math.sin(TRADER_AT.yaw) * 1.8, TRADER_AT.z + Math.cos(TRADER_AT.yaw) * 1.8); haul.chest.by = 1; haul.chest.deep = false; p.load = LOOT.CHEST; if (button === BTN.USE) press(p); else hold([p], button, 0.02); };
    const first = st.site;
    sell(BTN.USE);
    expect(st.gold).toBe(250); expect(st.food).toBe(FOOD.start); expect(p.load).toBe(0); expect(st.voyage).toBe(1);
    expect(st.site).not.toBe(first); expect(haul.chest.deep).toBe(true); expect(haul.chest.by).toBe(0);
    expect(log.find((l) => l.type === 'sold')!.m).toMatchObject({ gold: 250, kind: LOOT.CHEST });
    sell(BTN.EAT);
    expect(st.gold).toBe(250 + chestValue(1) - 100); expect(st.food).toBe(Math.min(FOOD.most, FOOD.start + 6)); expect(st.voyage).toBe(2);
    expect(offer(LOOT.CHEST, 2, false).gold).toBeGreaterThan(offer(LOOT.CHEST, 1, false).gold);
    // A full larder is not worth trading for.
    st.food = FOOD.most; const gold = st.gold;
    sell(BTN.EAT);
    expect(st.gold).toBe(gold); expect(p.load).toBe(LOOT.CHEST);
  });

  it('cannot be sold from anywhere but the trader', () => {
    const p = crew(0, {});
    land(p, HOME.x, HOME.z); haul.chest.by = 1; p.load = LOOT.CHEST;
    expect(press(p)).toBe('drop');
    expect(st.gold).toBe(0); expect(haul.chest.frame).toBe(FRAME.LAND); expect(haul.chest.y).toBeCloseTo(groundHeight(haul.chest.x, haul.chest.z), 3);
  });

  it('rests on the deck, goes down with the ship while crates float off, and can be raised again', () => {
    const p = crew(0, { frame: FRAME.SHIP, x: 0, y: CUTTER.deck, z: -2.6 });
    haul.chest.by = 1; haul.chest.deep = false; p.load = LOOT.CHEST;
    haul.step(ship, pose, DT);
    expect(haul.aboard).toBe(true);
    expect(press(p)).toBe('drop');
    expect(haul.chest.frame).toBe(FRAME.SHIP); expect(haul.chest.y).toBeCloseTo(CUTTER.deck, 5); expect(Math.abs(haul.chest.x)).toBeLessThan(CUTTER.beam);
    Object.assign(pose, { x: 0, z: 0 }); // Out at sea.
    haul.float(LOOT.CRATE, 5, 5);
    const crate = st.loot.find((a) => a.kind === LOOT.CRATE)!;
    Object.assign(crate, { frame: FRAME.SHIP, x: 0.5, y: CUTTER.deck, z: -2 });
    haul.founder(pose);
    expect(haul.chest).toMatchObject({ frame: FRAME.WATER, deep: true });
    expect(crate).toMatchObject({ frame: FRAME.WATER, deep: false });
    expect(news()).toContain('chest-sunk');
    // Swim over the bubbles and hold F.
    Object.assign(p, { frame: FRAME.WATER, x: haul.chest.x + 1, y: -1.2, z: haul.chest.z });
    Object.assign(pose, { x: 60, z: 0 }); crate.kind = LOOT.NONE;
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

describe('floating loot and food', () => {
  it('is hooked from the deck, but not from too far away', () => {
    const p = crew(0, { frame: FRAME.SHIP, x: 1.7, y: CUTTER.deck, z: 3.2, yaw: 0.9 });
    Object.assign(pose, { x: 0, z: 0 });
    haul.float(LOOT.CRATE, 7, 4);
    expect(press(p)).toBe('hook');
    expect(p.load).toBe(LOOT.CRATE);
    p.load = 0; st.loot.forEach((a) => { if (a.kind === LOOT.CRATE) { a.by = 0; a.frame = FRAME.WATER; a.x = 14; } });
    expect(press(p)).not.toBe('hook');
  });
  it('sinks at last if nobody wants it, and the sea never overfills', () => {
    for (let i = 0; i < 40; i++) haul.float(LOOT.CRATE, i * 3, 0);
    const afloat = () => st.loot.filter((a) => a.frame === FRAME.WATER && a.kind).length;
    expect(afloat()).toBeGreaterThan(4); expect(st.loot).toHaveLength(12); expect(haul.chest.kind).toBe(LOOT.CHEST);
    for (let i = 0; i < 260 * 10; i++) haul.step(ship, pose, 0.1);
    expect(afloat()).toBe(0);
  });
  it('fruit fills the larder, heals whoever eats it, and grows back', () => {
    const p = crew(0, {}), a = st.loot[1];
    expect(a.kind).toBe(LOOT.FRUIT);
    land(p, a.x + 0.4, a.z);
    st.food = 1;
    expect(press(p)).toBe('lift');
    expect(st.food).toBe(1 + FOOD.basket); expect(p.load).toBe(0); expect(a.kind).toBe(LOOT.NONE);
    st.hp[0] = 30;
    hold([p], BTN.EAT, 0.5);
    expect(st.hp[0]).toBe(30); expect(st.busy[0]).toBe(BUSY.EATING);
    hold([p], 0, FOOD.bite);
    expect(st.hp[0]).toBe(70); expect(st.food).toBe(FOOD.basket);
    // Nothing is wasted on someone who is well.
    st.hp[0] = HP.full;
    hold([p], BTN.EAT, 2);
    expect(st.food).toBe(FOOD.basket);
    for (let i = 0; i < 101 * 10; i++) haul.step(ship, pose, 0.1);
    expect(a.kind).toBe(LOOT.FRUIT);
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
