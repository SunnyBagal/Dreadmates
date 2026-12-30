import { describe, expect, it } from 'vitest';
import { CUTTER, FRAME, GLASS, ISLANDS, ITEM, LOOT, ROCKS, SPY, STATION, freshArms, spot, stepArms, wields, type PlayerInput, type PlayerState, type Spied } from '@dreadmates/shared';
import { FOE, berthFoes } from '../../server/src/foe.ts';
import { Lookout } from '../../server/src/lookout.ts';
import { LootSchema, PlayerSchema, VoyageState } from '../../server/src/schema.ts';

const thing = (what: number, id: number, x: number, z: number, r: number, y = 3): Spied => ({ what, id, x, y, z, r });
const east = { x: 1, y: 0, z: 0 }, eye = { x: 0, y: 3, z: 0 };

describe('what the spyglass is on', () => {
  it('is whatever lies in the middle, and the small thing rather than the big one behind it', () => {
    const list = [thing(SPY.ISLAND, 0, 180, 0, 50), thing(SPY.LOOT, 4, 60, 0.5, 0.6), thing(SPY.RAIDER, 0, 0, 80, 6)];
    expect(spot(eye, east, list, 3, 0.02)).toBe(1);
    expect(spot(eye, east, [list[0], list[2]], 2, 0.02)).toBe(0);
    expect(spot(eye, { x: 0, y: 0, z: -1 }, list, 3, 0.02)).toBe(-1);
  });
  it('cannot see through a rock', () => {
    const k = ROCKS[0], from = { x: k.x - k.r - 40, y: 3, z: k.z };
    expect(spot(from, east, [thing(SPY.LOOT, 1, k.x + k.r + 30, k.z, 0.6)], 1, 0.02)).toBe(-1);
    expect(spot(from, east, [thing(SPY.LOOT, 1, k.x - k.r - 10, k.z, 0.6)], 1, 0.04)).toBe(0);
  });
});

describe('the spyglass in hand', () => {
  it('comes up like any other thing in hand, and never at a gun, in the water or with full arms', () => {
    const p = { frame: FRAME.SHIP, station: STATION.NONE, load: 0, ...freshArms() } as unknown as PlayerState, i = { item: ITEM.GLASS, buttons: 0 } as PlayerInput;
    stepArms(p, i, 0);
    expect(wields(p)).toBe(ITEM.GLASS);
    expect(wields({ ...p, station: STATION.HELM })).toBe(ITEM.HANDS);
    expect(wields({ ...p, frame: FRAME.WATER })).toBe(ITEM.HANDS);
    expect(wields({ ...p, load: 1 })).toBe(ITEM.HANDS);
    const shots = [p.pistol, p.rifle];
    stepArms(p, { ...i, buttons: 4 }, 4);
    expect([p.pistol, p.rifle]).toEqual(shots);
  });
});

describe('pointing things out', () => {
  function crew() {
    const st = new VoyageState(), told: object[] = [], pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
    st.t = 10; berthFoes(st); st.foes[0].is = FOE.SAILING; st.foes[0].ship.x = 100; st.foes[0].ship.z = 0;
    const add = (id: string, slot: number, o: object) => { const p = new PlayerSchema(); Object.assign(p, { slot, frame: FRAME.SHIP, x: 0, y: CUTTER.deck, z: 0, station: 0, load: 0, held: 0, ...freshArms(), ...o }); st.players.set(id, p); st.hp[slot] = 100; return p; };
    const a = add('a', 0, { item: ITEM.GLASS }), b = add('b', 1, { frame: FRAME.WATER, x: 30 });
    for (const l of [{ kind: LOOT.BARREL, frame: FRAME.WATER, x: 40 }, { kind: LOOT.CHEST, frame: FRAME.LAND, deep: true }, { kind: LOOT.NONE }, { kind: LOOT.BARREL, frame: FRAME.SHIP }]) { const s = new LootSchema(); Object.assign(s, { frame: 0, x: 0, y: 0, z: 0, yaw: 0, by: 0, deep: false, work: 0, ...l }); st.loot.push(s); }
    return { st, a, b, told, look: new Lookout(st, pose, (_t, m) => told.push(m)) };
  }
  it('tells the whole crew what and which', () => {
    const { st, a, told, look } = crew();
    for (const [what, id] of [[SPY.RAIDER, 0], [SPY.LOOT, 0], [SPY.ISLAND, 0], [SPY.SWIMMER, 1]]) {
      // Home and the rest lie at different distances, all within its reach or not.
      const far = what === SPY.ISLAND && Math.hypot(ISLANDS[id].x, ISLANDS[id].z) > GLASS.far;
      expect(look.spy(a, { what, id })).toBe(!far);
      st.t += 1;
    }
    expect(told[0]).toEqual({ t: 10, slot: 0, what: SPY.RAIDER, id: 0 });
  });
  it('gives nothing away that cannot be seen, and takes no nonsense', () => {
    const { st, a, b, told, look } = crew();
    for (const m of [{ what: SPY.LOOT, id: 1 }, { what: SPY.LOOT, id: 2 }, { what: SPY.LOOT, id: 3 }, { what: SPY.LOOT, id: 99 }, { what: SPY.ISLAND, id: 77 }, { what: SPY.SWIMMER, id: 0 }, { what: SPY.SHARK, id: 0 }, { what: SPY.ROCK, id: 0 }, { what: 'x', id: 0 }, { what: 1, id: -1 }, { what: 1, id: 0.5 }, null, 7]) expect(look.spy(a, m)).toBe(false);
    st.foes[0].is = FOE.NONE;
    expect(look.spy(a, { what: SPY.RAIDER, id: 0 })).toBe(false);
    st.foes[0].is = FOE.SAILING;
    // Only with the glass up, and not by someone swimming.
    b.item = ITEM.GLASS; expect(look.spy(b, { what: SPY.RAIDER, id: 0 })).toBe(false);
    a.item = ITEM.HANDS; expect(look.spy(a, { what: SPY.RAIDER, id: 0 })).toBe(false);
    expect(told).toEqual([]);
  });
  it('takes a breath between marks', () => {
    const { st, a, look } = crew();
    expect(look.spy(a, { what: SPY.RAIDER, id: 0 })).toBe(true);
    expect(look.spy(a, { what: SPY.LOOT, id: 0 })).toBe(false);
    st.t += 0.6;
    expect(look.spy(a, { what: SPY.LOOT, id: 0 })).toBe(true);
  });
});
