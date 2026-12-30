import { FOR_SALE, FRAME, FOOD, PLANKS, STATION, WARE, WARES, atPier, atTrader, deal, type Bought, type Buyer, type Pose, type Refusal } from '@dreadmates/shared';
import type { Haul } from './haul.ts';
import type { PlayerSchema, VoyageState } from './schema.ts';

/** What the room does for the trader. */
export interface Counter {
  send(type: string, m: unknown): void;
  /** Bring the ship they have bought round to where the ship lies. */
  refit(): void;
}

/**
 * The trader's side of the counter. A purchase is one step: it is checked, paid for and handed over, or nothing happens at all.
 * Orders are taken one at a time as they arrive, so of two people who want the last one, whoever's word came first has it, and nobody pays for nothing.
 */
export class Till {
  /** Seconds until one more of each thing comes in. */
  private wait = WARES.map((w) => w.again);
  private st: VoyageState; private haul: Haul; private room: Counter;
  private buyer: Buyer = { gold: 0, food: 0, planks: 0, stock: [], fleet: 0, moored: false, full: false };
  constructor(st: VoyageState, haul: Haul, room: Counter) {
    this.st = st; this.haul = haul; this.room = room;
    for (const w of WARES) st.stock.push(w.stock);
    st.fleet = 0;
  }

  /** Someone asks for one of `ware`. Gives where it went, or why not. The purse is the crew's, and so is what it buys. */
  buy(p: PlayerSchema, ware: unknown, pose: Pose): { to: Bought } | { no: Refusal } | undefined {
    if (typeof ware !== 'number' || !WARES[ware]) return undefined;
    const st = this.st, b = this.buyer, w = WARES[ware];
    if (st.hp[p.slot] <= 0 || p.station !== STATION.NONE || p.frame !== FRAME.LAND || !atTrader(p.x, p.z)) return { no: 'far' };
    b.gold = st.gold; b.food = st.food; b.planks = st.planks; b.stock = st.stock; b.fleet = st.fleet; b.full = p.load > 0;
    b.moored = st.ship.flood < 1 && atPier(pose);
    const done = deal(ware, b);
    if ('no' in done) return done;
    // The only two that can still fail do so before any gold changes hands.
    if (done.to === 'arms' && !this.haul.hand(p, w.kind)) return { no: 'arms' };
    if (done.to === 'deck' && !this.haul.deliver(w.kind)) return { no: 'deck' };
    st.gold -= w.gold;
    if (ware !== WARE.SHIP) st.stock[ware]--;
    if (done.to === 'larder') st.food = Math.min(FOOD.most, st.food + 1);
    if (done.to === 'store') st.planks += PLANKS.bundle;
    if (ware === WARE.SHIP) { st.fleet |= 1 << FOR_SALE; if (b.moored) this.room.refit(); }
    this.room.send('bought', { t: st.t, slot: p.slot, ware, gold: w.gold, to: done.to });
    return done;
  }

  /** Once a step: his shelves fill again, slowly. */
  step(dt: number): void {
    const stock = this.st.stock;
    WARES.forEach((w, i) => {
      if (!w.again || stock[i] >= w.stock) { this.wait[i] = w.again; return; }
      if ((this.wait[i] -= dt) <= 0) { stock[i]++; this.wait[i] = w.again; }
    });
  }
}
