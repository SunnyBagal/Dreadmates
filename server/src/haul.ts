import {
  BASKETS, BTN, FOOD, FRAME, HP, LOOT, LOOT_SLOTS, MAX_CREW, STATION, TOIL, WADE, atTrader, bucketFree, canHold, digSite, floorAt, groundHeight, handy, hullHalfWidth, inHaven, inRock, landFloor, offer, setDown, shipToWorld, siteCount,
  type Handy, type Pose, type Sea, type ShipDef, type ShipState, type Vec3,
} from '@dreadmates/shared';
import { LootSchema, type PlayerSchema, type VoyageState } from './schema.ts';

/** What a crew member's hands are busy with. Shown to everyone. */
export const BUSY = { NONE: 0, DIGGING: 1, HAULING: 2, EATING: 3 } as const;
/** Seconds before fruit grows back, that flotsam stays afloat, and between finds on the open sea. */
const FRUIT_AGAIN = 100, AFLOAT = 240, FIND = 45;
/** The chest always has the first slot, then the fruit, then whatever is found floating. */
const FLOTSAM = 1 + BASKETS.length;

/** Everything the crew carry, dig up, haul in, eat and sell. The server alone moves loot, gold and food. */
export class Haul {
  private st: VoyageState;
  private def: ShipDef;
  private send: (type: string, m: unknown) => void;
  private random: () => number;
  /** Per slot: seconds until fruit is back, or until flotsam sinks. */
  private timer = new Float32Array(LOOT_SLOTS);
  private bite = new Float32Array(MAX_CREW);
  private find = FIND * 0.6;
  /** Slots being worked at this step, as bits. */
  private worked = 0;
  /** Has the chest been aboard on this voyage yet? The first time it leaves harbour, raiders hear of it. */
  aboard = false;
  private reach: Handy = { act: '', item: -1 };
  private w: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(st: VoyageState, def: ShipDef, send: (type: string, m: unknown) => void, random: () => number = Math.random) {
    this.st = st; this.def = def; this.send = send; this.random = random;
    for (let i = 0; i < LOOT_SLOTS; i++) { const a = new LootSchema(); a.kind = a.frame = a.x = a.y = a.z = a.yaw = a.by = a.work = 0; a.deep = false; st.loot.push(a); }
    for (let i = 0; i < MAX_CREW; i++) st.busy.push(BUSY.NONE);
    st.gold = 0; st.voyage = 0; st.food = FOOD.start;
    BASKETS.forEach((_, i) => this.grow(i));
    this.bury(Math.floor(random() * siteCount));
  }
  get chest(): LootSchema { return this.st.loot[0]; }

  /** A new map: a chest is waiting at one of the places it might be. */
  bury(site: number): void {
    const s = digSite(site), c = this.chest;
    this.st.site = site % siteCount;
    this.lay(c, LOOT.CHEST, FRAME.LAND, s.x, groundHeight(s.x, s.z), s.z, this.random() * 6.28);
    c.deep = true;
    this.aboard = false;
  }
  private grow(i: number): void { const b = BASKETS[i]; this.lay(this.st.loot[1 + i], LOOT.FRUIT, FRAME.LAND, b.x, groundHeight(b.x, b.z), b.z, i * 2); }
  private lay(a: LootSchema, kind: number, frame: number, x: number, y: number, z: number, yaw: number): void {
    a.kind = kind; a.frame = frame; a.x = x; a.y = y; a.z = z; a.yaw = yaw; a.by = 0; a.work = 0; a.deep = false;
  }
  /** Set something floating. If the sea is already full of loot, the oldest goes under. */
  float(kind: number, x: number, z: number): void {
    let slot = -1, old = Infinity;
    for (let i = FLOTSAM; i < LOOT_SLOTS; i++) {
      const a = this.st.loot[i];
      if (!a.kind) { slot = i; break; }
      if (a.frame === FRAME.WATER && !a.by && this.timer[i] < old) { old = this.timer[i]; slot = i; }
    }
    if (slot < 0) return;
    this.lay(this.st.loot[slot], kind, FRAME.WATER, x, 0, z, this.random() * 6.28);
    this.timer[slot] = AFLOAT;
  }

  /** Set something down ashore, in any free slot. Gives the slot, or -1 if there is none. It stays until someone takes it. */
  lodge(kind: number, x: number, z: number, yaw: number): number {
    for (let i = FLOTSAM; i < LOOT_SLOTS; i++) if (!this.st.loot[i].kind) { this.lay(this.st.loot[i], kind, FRAME.LAND, x, landFloor(x, z, 9, 9), z, yaw); return i; }
    return -1;
  }

  private bail = { flood: 0, free: true, thrown: false };
  /** When each slot last threw a bucketful. */
  readonly threw = new Float64Array(MAX_CREW).fill(-9);
  handyFor(p: PlayerSchema, pose: Pose, sea: Sea): Handy {
    this.bail.thrown = this.st.t - this.threw[p.slot] < 0.6;
    this.bail.flood = this.st.ship.flood; this.bail.free = bucketFree(this.st.players.values());
    return handy(this.def, pose, sea.height(p.x, p.z), p, p.yaw, this.st.loot, this.reach, this.bail);
  }
  carried(p: PlayerSchema): LootSchema | undefined { return p.load ? this.st.loot.find((a) => a.by === p.slot + 1) : undefined; }

  /** One press of F on loot. `h` is what is in reach. */
  use(p: PlayerSchema, h: Handy): void {
    if (h.act === 'drop') this.drop(p);
    else if (h.act === 'sell') this.sell(p, false);
    else if (h.act === 'lift' || h.act === 'hook') this.take(p, h.item);
  }
  private take(p: PlayerSchema, slot: number): void {
    const a = this.st.loot[slot];
    if (a.kind === LOOT.FRUIT) {
      if (this.st.food >= FOOD.most) return this.send('news', 'larder-full');
      this.st.food = Math.min(FOOD.most, this.st.food + FOOD.basket);
      a.kind = LOOT.NONE;
      if (slot < FLOTSAM) this.timer[slot] = FRUIT_AGAIN;
      return this.send('news', 'fruit');
    }
    a.by = p.slot + 1; a.deep = false; a.work = 0;
    p.load = a.kind;
  }
  /** Put it down here. In deep water a crate floats, but a full chest goes straight to the bottom. */
  drop(p: PlayerSchema): void {
    const a = this.carried(p);
    p.load = 0;
    if (!a) return;
    const d = this.def, yaw = p.yaw;
    if (p.frame === FRAME.SHIP) {
      const at = setDown(p, yaw, (x, z) => Math.abs(x) < hullHalfWidth(d, z) - 0.7 && Math.abs(floorAt(d, x, z, p.y) - p.y) < 0.3);
      const x = Math.max(-hullHalfWidth(d, at.z) + 0.6, Math.min(hullHalfWidth(d, at.z) - 0.6, at.x));
      this.lay(a, a.kind, FRAME.SHIP, x, Math.max(d.hold.floor, floorAt(d, x, at.z, p.y)), at.z, yaw);
      return;
    }
    const at = setDown(p, yaw, (x, z) => { const f = landFloor(x, z, p.y); return p.frame === FRAME.LAND && f > WADE.float && Math.abs(f - p.y) < 0.6; });
    this.into(a, at.x, at.z, p.frame === FRAME.LAND ? p.y : 0, yaw);
  }
  /** Leave something at a point in the world: on the ground if there is any, or in the sea. */
  private into(a: LootSchema, x: number, z: number, y: number, yaw: number): void {
    const f = landFloor(x, z, y);
    if (f > WADE.float) return this.lay(a, a.kind, FRAME.LAND, x, f, z, yaw);
    this.lay(a, a.kind, FRAME.WATER, x, 0, z, yaw);
    if (a.kind === LOOT.CHEST || a.kind === LOOT.HOARD) { a.deep = true; this.send('news', 'chest-sunk'); }
    else this.timer[this.st.loot.indexOf(a)] = AFLOAT;
  }

  private sell(p: PlayerSchema, forFood: boolean): void {
    const a = this.carried(p), st = this.st;
    if (!a || !atTrader(p.x, p.z)) return;
    const kind = a.kind, deal = offer(kind, st.voyage, forFood);
    if (forFood && st.food >= FOOD.most) return this.send('news', 'larder-full');
    st.gold += deal.gold;
    st.food = Math.min(FOOD.most, st.food + deal.food);
    p.load = 0;
    a.kind = LOOT.NONE; a.by = 0;
    this.send('sold', { t: st.t, kind, ...deal });
    if (kind !== LOOT.CHEST) return;
    st.voyage++;
    // Never the same place twice running.
    this.bury(st.site + 1 + Math.floor(this.random() * (siteCount - 1)));
  }

  /** Called for every input: held keys, and the E key. */
  work(p: PlayerSchema, buttons: number, fresh: number, pose: Pose, sea: Sea, dt: number): void {
    const st = this.st, s = p.slot;
    let busy: number = BUSY.NONE;
    if (buttons & BTN.USE && !p.load && st.hp[s] > 0 && p.station === STATION.NONE) {
      const h = this.handyFor(p, pose, sea);
      if (h.act === 'dig' || h.act === 'haul') {
        const a = st.loot[h.item], digging = h.act === 'dig';
        busy = digging ? BUSY.DIGGING : BUSY.HAULING;
        this.worked |= 1 << h.item;
        a.work += dt / (digging ? TOIL.dig : TOIL.haul);
        if (a.work >= 1) {
          if (digging) { a.deep = false; a.work = 0; a.y = groundHeight(a.x, a.z); this.send('news', 'dug'); }
          else { this.take(p, h.item); this.send('news', 'raised'); }
        }
      }
    }
    if (fresh & BTN.EAT && st.hp[s] > 0) {
      if (p.load && p.frame === FRAME.LAND && atTrader(p.x, p.z)) this.sell(p, true);
      else if (st.food > 0 && st.hp[s] < HP.full && this.bite[s] <= 0 && p.station === STATION.NONE) this.bite[s] = FOOD.bite;
    }
    if (this.bite[s] > 0) {
      busy = BUSY.EATING;
      if (p.station !== STATION.NONE || st.hp[s] <= 0) this.bite[s] = 0;
      else if ((this.bite[s] -= dt) <= 0 && st.food > 0) { st.food--; st.hp[s] = Math.min(HP.full, st.hp[s] + FOOD.heal); }
    }
    if (st.busy[s] !== busy) st.busy[s] = busy;
  }

  /** Once a step, after everyone has moved. */
  step(ship: ShipState, pose: Pose, dt: number): void {
    const st = this.st;
    for (const p of st.players.values()) if (p.load && !canHold(p)) this.drop(p);
    for (let i = 0; i < LOOT_SLOTS; i++) {
      const a = st.loot[i];
      // Half-dug sand slides back while nobody is at it.
      if (a.deep && a.work > 0 && !(this.worked >> i & 1)) a.work = Math.max(0, a.work - dt * 0.03);
      if (i > 0 && this.timer[i] > 0 && (!a.kind || (a.frame === FRAME.WATER && !a.by)) && (this.timer[i] -= dt) <= 0) {
        if (i < FLOTSAM) this.grow(i - 1); else a.kind = LOOT.NONE;
      }
    }
    this.worked = 0;
    for (const p of st.players.values()) if (p.load === LOOT.CHEST && p.frame === FRAME.SHIP) this.aboard = true;

    // Now and then something worth a detour drifts by, ahead of a ship under way.
    if (ship.speed < 3 || ship.flood >= 1 || inHaven(ship.x, ship.z) || (this.find -= dt) > 0) return;
    this.find = FIND * (0.8 + this.random() * 0.6);
    const yaw = ship.heading + (this.random() - 0.5) * 0.35, far = 110 + this.random() * 40;
    const x = ship.x + Math.sin(yaw) * far, z = ship.z + Math.cos(yaw) * far;
    if (inHaven(x, z) || inRock({ x, y: 0, z })) return;
    this.float(this.random() < 0.6 ? LOOT.CRATE : LOOT.FRUIT, x, z);
  }

  /** The ship is going under. Crates float off her; the full chest goes down with her. */
  founder(pose: Pose): void {
    for (const a of this.st.loot) {
      if (!a.kind || a.by || a.frame !== FRAME.SHIP) continue;
      const w = shipToWorld(pose, a.x, a.y, a.z, this.w);
      this.into(a, w.x, w.z, 0, a.yaw + pose.heading);
    }
  }
}
