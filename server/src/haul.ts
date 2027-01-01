import {
  PIT, TIDE, ebb, standAt, fetchable, haulage, toilOf,
  CARGO, GOODS, LEFT_BELOW, PRIZES, RAIDER, foeFrame, deckHeight, holdHalfWidth, DRIFT, PLANKS, TIMBER, roomForPlanks,
  BASKETS, BTN, FOOD, FRAME, HP, LOOT, seaBed, LOOT_SLOTS, BODIES, STATION, TOIL, WADE, atTrader, bucketFree, canHold, digSite, gullbone, SPOILS, floorAt, groundHeight, handy, hullHalfWidth, inHaven, foeOf, inRock, landFloor, onSprit, worth, shipToWorld, siteCount,
  type Handy, type Pose, type Sea, type ShipDef, type ShipState, type Vec3,
} from '@dreadmates/shared';
import { berths, between, clear, isBig, nearest, rowsOf, type Berth } from './stowage.ts';
import { FOE } from './foe.ts';
import { LootSchema, type PlayerSchema, type VoyageState } from './schema.ts';

/** What a crew member's hands are busy with. Shown to everyone. */
export const BUSY = { NONE: 0, DIGGING: 1, HAULING: 2, EATING: 3, /** Has asked to be back aboard, and waits for the next ship. */ LEAVING: 4 } as const;
/** Seconds that flotsam stays afloat, and between finds on the open sea. */
const AFLOAT = 240, FIND = 45;
/** Seconds a small chest can be raised from the sea bed before the sand has it. The great chest waits for ever. */
const SUNK = 900;
/** Metres from the middle of a prize at which her cargo floats. */
const RAIDER_CLEAR = 5;
/** Metres from the pit at which finds are set down. */
const ASIDE = 1.1;
/** Metres a second at which an idol's bearer lands hard enough to break it: a drop of about 2.8 metres, further than from any deck to its pier. */
const BREAKS = 10.5;
const sinks = (kind: number): boolean => kind === LOOT.CHEST || kind === LOOT.COFFER || kind === LOOT.HOARD || kind === LOOT.SILVER || kind === LOOT.PEARLS || kind === LOOT.RELIC || kind === LOOT.OPAL;
/** Metres in front of you at which something is set down, and from which a mate can put it in the place he means it for. */
const AHEAD = 0.85, ARM = 1.5;
/** What raiders take from us: goods, and no treasure. */
const COMMON: readonly number[] = [LOOT.BARREL, LOOT.POWDER, LOOT.PLANKS, LOOT.FRUIT, LOOT.RUM, LOOT.SPICE];
/** Places where something is always found again after a while. */
const PLOTS = [...BASKETS.map((b) => ({ ...b, kind: LOOT.FRUIT, again: FOOD.again })), ...TIMBER.map((b) => ({ ...b, kind: LOOT.PLANKS, again: PLANKS.again }))];
/** The pit comes first, with the chest on top, then the plots, then everything else. */
const FLOTSAM = PIT + PLOTS.length;

/** Everything the crew carry, dig up, haul in, eat and sell. The server alone moves loot, gold and food. */
export class Haul {
  private st: VoyageState;
  private def: ShipDef;
  private send: (type: string, m: unknown) => void;
  private random: () => number;
  /** Somebody has set treasure down on our own deck that was never there before. */
  onTreasure: (slot: number) => void = () => {};
  private counted = new Uint8Array(LOOT_SLOTS);
  /** Per slot: seconds until fruit is back, or until flotsam sinks. */
  private timer = new Float32Array(LOOT_SLOTS);
  private bite = new Float32Array(BODIES);
  private find = FIND * 0.6;
  /** Who has not let go of F since they began to dig. */
  private digging: boolean[] = Array(BODIES).fill(false);
  /** Which slots are being worked at in this step. */
  private worked = new Uint8Array(LOOT_SLOTS);
  /** Has the chest been aboard on this voyage yet? The first time it leaves harbour, raiders hear of it. */
  aboard = false;
  /** The raiders' decks, by number: what is let go of aboard one lies there until she goes down. */
  hers: readonly { def: ShipDef; pose: Pose }[] = [];
  private reach: Handy = { act: '', item: -1 };
  private w: Vec3 = { x: 0, y: 0, z: 0 };
  /** Where our ship lies. */
  private at: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };

  constructor(st: VoyageState, def: ShipDef, send: (type: string, m: unknown) => void, random: () => number = Math.random) {
    this.st = st; this.def = def; this.send = send; this.random = random;
    for (let i = 0; i < LOOT_SLOTS; i++) { const a = new LootSchema(); a.kind = a.frame = a.x = a.y = a.z = a.yaw = a.by = a.work = 0; a.deep = a.kept = false; st.loot.push(a); }
    for (let i = 0; i < BODIES; i++) st.busy.push(BUSY.NONE);
    st.gold = 0; st.voyage = 0; st.food = FOOD.start;
    this.fitOut();
    PLOTS.forEach((_, i) => this.grow(i));
    this.bury(Math.floor(random() * gullbone));
  }
  /** A ship new from the yard has a few planks in her store. */
  fitOut(): void { this.st.planks = PLANKS.start; }
  get chest(): LootSchema { return this.st.loot[0]; }

  /** A new map: a chest is waiting at one of the places it might be, with two more finds under it. */
  bury(site: number): void {
    const s = digSite(site);
    this.st.site = site % siteCount;
    for (let i = 0; i < PIT; i++) {
      const a = this.st.loot[i];
      // Finds from the last map that are still about keep their place in the world. What was never dug up is lost.
      if (i > 0 && a.kind && !(a.deep && a.frame === FRAME.LAND) && this.shift(i) < 0) continue;
      this.lay(a, i ? this.below() : LOOT.CHEST, FRAME.LAND, s.x, groundHeight(s.x, s.z), s.z, this.random() * 6.28);
      a.deep = true;
    }
    this.aboard = false;
  }
  /** Is this a voyage whose maps may lead to any island? Otherwise they all lead to Gullbone Isle. */
  drawn = false;
  /** A new map has been bought with the last chest. */
  onMap: () => void = () => {};
  /** Never the same place twice running, and on a voyage that is drawn afresh never the same island. `not` is an island it is not to be on. */
  nextSite(not = digSite(this.st.site).isle.id): number {
    if (!this.drawn) return (this.st.site + 1 + Math.floor(this.random() * (gullbone - 1))) % gullbone;
    // The islands first and then the place on it, so that one with many places does not come up more often.
    const isles = [...new Set(Array.from({ length: siteCount }, (_, i) => digSite(i).isle.id))].filter((id) => id !== not), isle = isles[Math.floor(this.random() * isles.length)];
    const sites = Array.from({ length: siteCount }, (_, i) => i).filter((i) => digSite(i).isle.id === isle);
    return sites[Math.floor(this.random() * sites.length)];
  }
  /** Before anybody is aboard: a voyage that is drawn afresh, beginning at `isle`. */
  redraw(isle: number, random: () => number): void { this.drawn = true; this.random = random; this.bury(this.nextSite(isle)); }
  /** What might lie under the chest. */
  private below(): number { const r = this.random(); return r < 0.5 ? LOOT.BARREL : r < 0.9 ? LOOT.COFFER : LOOT.POWDER; }
  /** Move something to a slot of its own, wherever it is. Gives that slot, or -1 if there is none to be had. */
  private shift(i: number): number {
    const a = this.st.loot[i], to = this.free();
    if (to < 0) return -1;
    const b = this.st.loot[to], { by, deep, work, kept } = a;
    this.lay(b, a.kind, a.frame, a.x, a.y, a.z, a.yaw);
    b.by = by; b.deep = deep; b.work = work; b.kept = kept;
    this.timer[to] = this.timer[i];
    return to;
  }
  private grow(i: number): void { const b = PLOTS[i], a = this.st.loot[PIT + i]; a.kind = LOOT.NONE; const at = this.room(FRAME.LAND, b.kind, b.x, b.z, a, false, groundHeight(b.x, b.z), 0); this.lay(a, b.kind, FRAME.LAND, at.x, groundHeight(at.x, at.z), at.z, i * 2); }
  /** The clear spot nearest to a point ashore or in the sea, for no two things ever lie in one place. */
  private room(frame: number, kind: number, x: number, z: number, but?: LootSchema, deep = false, y = 9, reach = 9): { x: number; z: number } {
    const dry = frame === FRAME.LAND, f = landFloor(x, z, y, reach);
    return nearest(x, z, 8, (u, v) => { const g = landFloor(u, v, y, reach); return (dry ? g > Math.min(WADE.float, f - 0.3) && Math.abs(g - f) < 0.6 : g <= WADE.float) && clear(this.st.loot, frame, kind, u, 0, v, but, deep); }) ?? { x, z };
  }
  private lay(a: LootSchema, kind: number, frame: number, x: number, y: number, z: number, yaw: number): void {
    a.kind = kind; a.frame = frame; a.x = x; a.y = y; a.z = z; a.yaw = yaw; a.by = 0; a.work = 0; a.deep = a.kept = false;
  }
  /** Put down again somewhere else. It is still the same thing. */
  private rest(a: LootSchema, frame: number, x: number, y: number, z: number, yaw: number): void { const { kept } = a; this.lay(a, a.kind, frame, x, y, z, yaw); a.kept = kept; }
  /** An empty slot, or that of whatever has been adrift longest. -1 if everything is spoken for. */
  private free(): number {
    let slot = -1, old = Infinity;
    for (let i = FLOTSAM; i < LOOT_SLOTS; i++) {
      const a = this.st.loot[i];
      if (!a.kind) { slot = i; break; }
      if (a.frame === FRAME.WATER && !a.by && this.timer[i] < old) { old = this.timer[i]; slot = i; }
    }
    return slot;
  }
  /** Set something floating. If the sea is already full of loot, the oldest goes under. */
  float(kind: number, x: number, z: number): void {
    const slot = this.free();
    if (slot < 0) return;
    const at = this.room(FRAME.WATER, kind, x, z, this.st.loot[slot]);
    this.lay(this.st.loot[slot], kind, FRAME.WATER, at.x, 0, at.z, this.random() * 6.28);
    this.timer[slot] = AFLOAT;
  }

  /** Lay something heavy on the sea bed, for a diver to find. It waits for ever. Gives the slot, or -1 if there is none. */
  sink(kind: number, x: number, z: number, yaw: number): number {
    const slot = this.free();
    if (slot < 0) return -1;
    const at = this.room(FRAME.WATER, kind, x, z, this.st.loot[slot], true);
    this.lay(this.st.loot[slot], kind, FRAME.WATER, at.x, seaBed(at.x, at.z), at.z, yaw);
    this.st.loot[slot].deep = true;
    this.timer[slot] = Infinity;
    return slot;
  }
  /** Set something down ashore, in any free slot. Gives the slot, or -1 if there is none. It stays until someone takes it. */
  lodge(kind: number, x: number, z: number, yaw: number): number {
    for (let i = FLOTSAM; i < LOOT_SLOTS; i++) if (!this.st.loot[i].kind) { const at = this.room(FRAME.LAND, kind, x, z, undefined, false, standAt(x, z), 0.7); this.lay(this.st.loot[i], kind, FRAME.LAND, at.x, standAt(at.x, at.z), at.z, yaw); return i; }
    return -1;
  }
  /** A beaten raider's cargo, from the `CARGO` table. It bobs up in a ring round her, to be hooked as you sail through. */
  spill(x: number, z: number, told = true): void {
    const r = this.random, cargo = CARGO.filter(([, chance]) => r() < chance).map(([kind]) => kind);
    const from = r() * 6.28;
    cargo.forEach((kind, i) => { const g = from + (i / cargo.length) * 6.28, far = 5 + r() * 4; this.float(kind, x + Math.sin(g) * far, z + Math.cos(g) * far); });
    if (told) this.send('news', 'cargo');
  }

  /** Something bought, put in someone's arms. False if there is no room in the world for it. */
  hand(p: PlayerSchema, kind: number): boolean {
    const slot = p.load ? -1 : this.free();
    if (slot < 0) return false;
    const a = this.st.loot[slot];
    this.lay(a, kind, p.frame, p.x, p.y, p.z, p.yaw);
    a.by = p.slot + 1; a.kept = true; p.load = kind;
    return true;
  }
  /** Something bought, set down on deck out of everyone's way, or below if the deck is full. False if there is nowhere clear. */
  deliver(kind: number): boolean {
    const at = this.berth(kind, true), slot = at ? this.free() : -1;
    if (!at || slot < 0) return false;
    this.lay(this.st.loot[slot], kind, FRAME.SHIP, at.x, at.y, at.z, 0);
    this.st.loot[slot].kept = true;
    return true;
  }
  /** Where each of us means to set down what they carry. Nobody else is sent there meanwhile. */
  private meant: (Berth | undefined)[] = Array(BODIES).fill(undefined);
  /** The next place in the rows for something of this kind, and `slot` has it until they let go of what they carry. Undefined if she is full. `above` asks for the deck first. */
  berth(kind: number, above: boolean, slot = -1): Berth | undefined {
    const taken = (b: Berth): boolean => this.meant.some((o, i) => {
      if (!o || i === slot) return false;
      const theirs = this.st.loot.find((a) => a.by === i + 1);
      return !!theirs && Math.abs(o.y - b.y) < 0.8 && Math.hypot(o.x - b.x, o.z - b.z) < between(kind, theirs.kind);
    });
    let at: Berth | undefined;
    // He keeps to the place he has chosen for as long as it is free.
    const was = this.meant[slot];
    if (was && was.below === !above && clear(this.st.loot, FRAME.SHIP, kind, was.x, was.y, was.z)) at = was;
    else for (const b of berths(this.def, above)) if (clear(this.st.loot, FRAME.SHIP, kind, b.x, b.y, b.z) && !taken(b)) { at = b; break; }
    if (slot >= 0) this.meant[slot] = at;
    return at;
  }

  /** Which slots hold what a raider brought with her, and nobody has yet lifted. */
  private stowed = new Uint8Array(LOOT_SLOTS);
  /** Which raiders have had their goods laid out below. */
  private laid = [false, false];
  /** One of us has set foot on her: her goods, from the `PRIZES` table, lie in her hold. Nobody lifts them while any of her crew stands. */
  lade(id: number): void {
    if (this.laid[id]) return;
    this.laid[id] = true;
    let berth = 1;
    for (const [kind, chance] of PRIZES) {
      if (this.random() >= chance) continue;
      const slot = this.free(), at = kind === LOOT.COFFER ? GOODS[0] : GOODS[berth++];
      if (slot < 0 || !at) continue;
      const a = this.st.loot[slot];
      this.lay(a, kind, foeFrame(id), at.x, RAIDER.hold.floor, at.z, kind === LOOT.COFFER ? Math.PI / 2 : this.random() * 6.28);
      a.deep = true; this.stowed[slot] = 1;
    }
  }
  /** Her crew are beaten, and what is below is ours to carry. */
  yield(id: number): void { this.lade(id); for (const a of this.st.loot) if (a.kind && a.frame === foeFrame(id)) a.deep = false; }
  /** She goes down. Of her own goods half float up, or the usual cargo if nobody was ever aboard her. What we set down on her goes over the side. Not `told` when she only runs: the word for cargo says that she is going down. */
  lose(id: number, pose: Pose, told = true): void {
    if (!this.laid[id]) return this.spill(pose.x, pose.z, told);
    this.laid[id] = false;
    let up = false;
    this.st.loot.forEach((a, i) => {
      if (!a.kind || a.by || a.frame !== foeFrame(id)) return;
      if (!this.stowed[i]) { const w = shipToWorld(pose, a.x, a.y, a.z, this.w); return this.into(a, w.x, w.z, 0, a.yaw + pose.heading); }
      this.stowed[i] = 0;
      if (this.random() >= LEFT_BELOW) { a.kind = LOOT.NONE; return; }
      const g = this.random() * 6.28, far = RAIDER_CLEAR + this.random() * 3;
      this.lay(a, a.kind, FRAME.WATER, pose.x + Math.sin(g) * far, 0, pose.z + Math.cos(g) * far, a.yaw); this.timer[i] = AFLOAT; up = true;
    });
    if (up && told) this.send('news', 'cargo');
  }
  /** Raiders have beaten us, and take half of the common goods in our ship, the odd one left to us. Nothing that somebody holds, and no treasure. Gives what they took. */
  robbed(): number[] {
    const { loot } = this.st, all = [...loot.keys()].filter((i) => { const a = loot[i]; return COMMON.includes(a.kind) && !a.by && a.frame === FRAME.SHIP; });
    return all.slice(0, Math.floor(all.length / 2)).map((i) => { const { kind } = loot[i]; loot[i].kind = LOOT.NONE; this.stowed[i] = 0; return kind; });
  }
  /** She has got away with all that was in her, or is on her way down. What we have set down on her goes over the side, also what we let go of while she sinks. */
  forget(id: number, pose: Pose): void {
    this.laid[id] = false;
    this.st.loot.forEach((a, i) => {
      if (!a.kind || a.by || a.frame !== foeFrame(id)) return;
      if (this.stowed[i]) { a.kind = LOOT.NONE; this.stowed[i] = 0; return; }
      const w = shipToWorld(pose, a.x, a.y, a.z, this.w); this.into(a, w.x, w.z, 0, a.yaw + pose.heading);
    });
  }

  /** For tests: something to carry. */
  give(p: PlayerSchema, kind: number): void { this.drop(p); const slot = this.free(); if (slot < 0) return; const a = this.st.loot[slot]; this.lay(a, kind, p.frame, p.x, p.y, p.z, 0); a.by = p.slot + 1; p.load = kind; }
  /** For tests: put these aboard, along the deck or on a lower floor. */
  stow(kinds: number[], y: number = this.def.deck, z = -2.9): void {
    kinds.forEach((kind, i) => { const slot = this.free(); if (slot >= 0) this.lay(this.st.loot[slot], kind, FRAME.SHIP, (i % 3 - 1) * 0.8, y, z + Math.floor(i / 3) * 0.8, i); });
  }

  /** For tests: all the map's finds are dug up and stand on deck, a step apart, the chest first. */
  raise(z = -2.2): void {
    const x = [0.9, 0, -0.9];
    for (let i = 0; i < PIT; i++) { const a = this.st.loot[i]; if (a.kind && !a.by) this.lay(a, a.kind, FRAME.SHIP, x[i], this.def.deck, z, 0); }
  }

  /** Another ship: what lay loose aboard is stowed in her as the mates would do it. */
  reload(): void {
    const aboard = this.st.loot.filter((a) => a.kind && !a.by && a.frame === FRAME.SHIP), kinds = aboard.map((a) => a.kind);
    this.meant.fill(undefined);
    for (const a of aboard) a.kind = LOOT.NONE;
    aboard.forEach((a, i) => {
      const at = this.berth(kinds[i], isBig(kinds[i])) ?? rowsOf(this.def).hold[0];
      a.kind = kinds[i]; a.x = at.x; a.y = at.y; a.z = at.z;
    });
  }

  private bail = { flood: 0, free: true, thrown: false };
  /** When each slot last threw a bucketful. */
  readonly threw = new Float64Array(BODIES).fill(-9);
  handyFor(p: PlayerSchema, pose: Pose, sea: Sea): Handy {
    this.bail.thrown = this.st.t - this.threw[p.slot] < 0.6;
    this.bail.flood = this.st.ship.flood; this.bail.free = bucketFree(this.st.players.values());
    return handy(this.def, pose, sea.height(p.x, p.z), p, p.yaw, this.st.loot, this.reach, this.bail, this.digging[p.slot], roomForPlanks(this.st.planks), !p.bot && this.st.foes[foeOf(p.frame)]?.is === FOE.TAKEN);
  }
  carried(p: PlayerSchema): LootSchema | undefined { return p.load ? this.st.loot.find((a) => a.by === p.slot + 1) : undefined; }

  /** One press of F on loot. `h` is what is in reach. Gives what there is to tell whoever pressed, if it could not be done. */
  use(p: PlayerSchema, h: Handy, pose: Pose): string | undefined {
    if (h.act === 'drop') return this.drop(p, p.bot) ? undefined : p.frame === FRAME.SHIP && !this.berth(p.load, false) ? 'ship-full' : 'no-room';
    if (h.act === 'sell') this.sell(p);
    else if (h.act === 'sellall') this.sellAll(pose);
    else if (h.act === 'stow') this.shelve(p);
    else if (h.act === 'lift' || h.act === 'hook') this.take(p, h.item);
    return undefined;
  }
  /** Planks in the arms go into the ship's store. */
  private shelve(p: PlayerSchema): void {
    const a = this.carried(p), st = this.st;
    if (!a || a.kind !== LOOT.PLANKS || !roomForPlanks(st.planks)) return;
    st.planks += PLANKS.bundle;
    a.kind = LOOT.NONE; a.by = 0; p.load = 0;
    this.send('news', 'stowed');
  }
  take(p: PlayerSchema, slot: number): void {
    let a = this.st.loot[slot];
    if (a.kind === LOOT.FRUIT) {
      if (this.st.food >= FOOD.most) return this.send('news', 'larder-full');
      this.st.food = Math.min(FOOD.most, this.st.food + FOOD.basket);
      a.kind = LOOT.NONE;
      if (slot < FLOTSAM) this.timer[slot] = PLOTS[slot - PIT].again;
      return this.send('news', 'fruit');
    }
    // The plot is left empty, to fill again. What came from it is now loot like any other.
    if (slot >= PIT && slot < FLOTSAM) {
      const to = this.shift(slot);
      if (to < 0) return;
      a.kind = LOOT.NONE; this.timer[slot] = PLOTS[slot - PIT].again;
      a = this.st.loot[to];
    }
    this.stowed[this.st.loot.indexOf(a)] = 0;
    a.by = p.slot + 1; a.deep = false; a.work = 0;
    p.load = a.kind;
  }
  /**
   * Put it down here, or at the nearest clear spot. In deep water a barrel floats, but a chest goes straight to the bottom.
   * With no room within a few steps they keep hold of it, and it gives false, unless they `must` let go: then it goes wherever there is room, and over the side of a ship that is full.
   */
  drop(p: PlayerSchema, must = true): boolean {
    const a = this.carried(p), yaw = p.yaw, d = p.frame === FRAME.SHIP ? this.def : this.hers[foeOf(p.frame)]?.def, ahead = { x: p.x + Math.sin(yaw) * AHEAD, z: p.z + Math.cos(yaw) * AHEAD };
    if (!a) { p.load = 0; return true; }
    // An idol does not survive its bearer being struck down.
    if (a.kind === LOOT.RELIC && this.st.hp[p.slot] <= 0) { p.load = 0; this.meant[p.slot] = undefined; this.ruin(a, 'relic-broken'); return true; }
    if (d) {
      // Nothing lies still on a bowsprit: it goes back on the deck behind, as if they stood there.
      const back = onSprit(d, p) ? { frame: p.frame, slot: p.slot, x: 0, y: deckHeight(d, d.bow - 1.6), z: d.bow - 1.6 } : undefined;
      const at = this.setDown(back ?? p, a.kind, d, back ?? ahead, must), meant = this.meant[p.slot];
      if (!at && !must) return false;
      p.load = 0; this.meant[p.slot] = undefined;
      if (!at) { const w = shipToWorld(p.frame === FRAME.SHIP ? this.at : this.hers[foeOf(p.frame)].pose, (p.x < 0 ? -1 : 1) * (hullHalfWidth(d, p.z) + 1.5), 0, p.z, this.w); this.into(a, w.x, w.z, 0, yaw); return true; }
      // In a row planks lie along the ship.
      this.rest(a, p.frame, at.x, at.y, at.z, meant && a.kind === LOOT.PLANKS ? Math.PI / 2 : yaw);
      const n = this.st.loot.indexOf(a);
      if (p.frame === FRAME.SHIP && (a.kind === LOOT.CHEST || a.kind === LOOT.COFFER || a.kind === LOOT.HOARD || a.kind === LOOT.OPAL) && !this.counted[n]) { this.counted[n] = 1; this.onTreasure(p.slot); }
      return true;
    }
    p.load = 0; this.meant[p.slot] = undefined;
    this.into(a, ahead.x, ahead.z, p.frame === FRAME.LAND ? p.y : 0, yaw, p);
    return true;
  }
  private ruin(a: LootSchema, news: string): void { a.kind = LOOT.NONE; a.by = 0; this.send('news', news); }
  /** How long each has been in the sea with a sack of spice, and how fast each was falling at the last step. */
  private wet = new Float32Array(BODIES); private falling = new Float32Array(BODIES);
  /** What has to be carried with care: spice in the sea, and an idol down a long drop. */
  private careful(p: PlayerSchema, dt: number): void {
    const s = p.slot, fell = this.falling[s];
    this.falling[s] = p.grounded ? 0 : p.vy;
    if (p.load !== LOOT.SPICE) this.wet[s] = 0;
    else if (p.frame === FRAME.WATER) {
      if (!this.wet[s]) this.send('news', 'spice-wet');
      if ((this.wet[s] += dt) > SPOILS) { const a = this.carried(p); p.load = 0; this.wet[s] = 0; if (a) this.ruin(a, 'spice-gone'); }
    }
    if (p.load === LOOT.RELIC && p.grounded && fell < -BREAKS) { const a = this.carried(p); p.load = 0; if (a) this.ruin(a, 'relic-broken'); }
  }
  /** Where on a deck it comes to rest: where they mean it to go if that is within reach, in the row beside them, a step in front, or as near to that as there is room. */
  private setDown(p: Vec3 & { frame: number; slot: number }, kind: number, d: ShipDef, ahead: { x: number; z: number }, must: boolean): Vec3 | undefined {
    const { loot } = this.st, ours = p.frame === FRAME.SHIP, below = p.y < d.deck - 0.6, meant = ours ? this.meant[p.slot] : undefined, free = (b: Vec3): boolean => clear(loot, p.frame, kind, b.x, b.y, b.z);
    const near = (b: Vec3, r: number, from: { x: number; z: number } = ahead): boolean => Math.abs(b.y - p.y) < 0.8 && Math.hypot(b.x - from.x, b.z - from.z) < r;
    if (meant && near(meant, ARM, p) && free(meant)) return meant;
    if (ours && below) { let best: Berth | undefined, least = 0.6; for (const b of rowsOf(d).hold) { const far = Math.hypot(b.x - ahead.x, b.z - ahead.z); if (far < least && near(b, 0.6) && free(b)) { least = far; best = b; } } if (best) return best; }
    const wide = (z: number): number => (below ? holdHalfWidth(d, z, p.y + 0.1) - 0.4 : hullHalfWidth(d, z) - 0.7);
    const at = nearest(ahead.x, ahead.z, must ? 8 : 3, (x, z) => { const y = floorAt(d, x, z, p.y); return Math.abs(x) < wide(z) && Math.abs(y - p.y) < 0.3 && clear(loot, p.frame, kind, x, y, z); });
    if (at) return Object.assign(this.w, { x: at.x, y: Math.max(d.hold.floor, floorAt(d, at.x, at.z, p.y)), z: at.z });
    if (must && ours) for (const b of berths(d, !below)) if (free(b)) return b;
    return undefined;
  }
  /** Leave something at a point in the world: on the ground if there is any, or in the sea. Someone who puts it down where they cannot reach the point has it at their feet. */
  private into(a: LootSchema, x: number, z: number, y: number, yaw: number, by?: PlayerSchema): void {
    if (by?.frame === FRAME.LAND) { const g = landFloor(x, z, by.y); if (!(g > WADE.float - ebb(x, z, this.st.t) && Math.abs(g - by.y) < 0.6)) { x = by.x; z = by.z; } }
    const f = landFloor(x, z, y), land = f > WADE.float - ebb(x, z, this.st.t), sunk = !land && sinks(a.kind), at = this.room(land ? FRAME.LAND : FRAME.WATER, a.kind, x, z, a, sunk, y, 0.7);
    ({ x, z } = at);
    if (land) return this.rest(a, FRAME.LAND, x, landFloor(x, z, y), z, yaw);
    this.rest(a, FRAME.WATER, x, sunk ? seaBed(x, z) : 0, z, yaw);
    if (sunk) { a.deep = true; this.send('news', a.kind === LOOT.CHEST ? 'chest-sunk' : a.kind === LOOT.HOARD ? 'hoard-sunk' : a.kind === LOOT.COFFER ? 'coffer-sunk' : `sunk:${a.kind}`); }
    this.timer[this.st.loot.indexOf(a)] = a.deep ? SUNK : a.kind === LOOT.SPICE ? SPOILS : AFLOAT;
  }

  /** He sends his lads down the pier for the rest. */
  private sellAll(pose: Pose): void {
    const st = this.st, { n, gold } = haulage(st.loot, pose, st.voyage, this.bill);
    if (!n) return;
    for (const a of st.loot) if (fetchable(a, pose)) a.kind = LOOT.NONE;
    st.gold += gold;
    this.send('sold', { t: st.t, kind: LOOT.NONE, n, gold });
  }
  private bill = { n: 0, gold: 0 };
  private sell(p: PlayerSchema): void {
    const a = this.carried(p), st = this.st;
    if (!a || a.kept || !atTrader(p.x, p.z)) return;
    const kind = a.kind, gold = worth(kind, st.voyage);
    st.gold += gold;
    p.load = 0;
    a.kind = LOOT.NONE; a.by = 0;
    if (kind !== LOOT.CHEST) return this.send('sold', { t: st.t, kind, gold });
    st.voyage++;
    this.bury(this.nextSite());
    this.send('sold', { t: st.t, kind, gold, to: digSite(st.site).isle.id });
    this.onMap();
  }

  /** A find comes up. It is set beside the pit, out of the way of whoever is digging, and the next one is uncovered. The last stays where it lay. */
  private unearth(slot: number): void {
    const loot = this.st.loot, a = loot[slot], pit = digSite(this.st.site);
    let left = 0;
    for (let i = slot + 1; i < PIT; i++) if (loot[i].deep && loot[i].frame === FRAME.LAND) { if (!left++) loot[i].work = -1; }
    if (left) {
      // Tried from the first digger's side: ahead and to the right, ahead and to the left, then anywhere clear.
      let away = 0, best = -9;
      for (const p of this.st.players.values()) if (this.digging[p.slot] && p.frame === FRAME.LAND) { away = Math.atan2(pit.x - p.x, pit.z - p.z); break; }
      for (const turn of [-1.2, 1.2, -2, 2, 0, 3.1]) {
        const x = pit.x + Math.sin(away + turn) * ASIDE, z = pit.z + Math.cos(away + turn) * ASIDE;
        let room = Math.abs(landFloor(x, z, a.y) - a.y) > 0.6 ? -1 : 1.05;
        for (const p of this.st.players.values()) if (p.frame === FRAME.LAND) room = Math.min(room, Math.hypot(p.x - x, p.z - z));
        for (let i = 0; i < loot.length; i++) if (i !== slot && loot[i].kind && !loot[i].by && !loot[i].deep && loot[i].frame === FRAME.LAND) room = Math.min(room, Math.hypot(loot[i].x - x, loot[i].z - z));
        if (room > best + 1e-6) { best = room; a.x = x; a.z = z; }
      }
    }
    const at = this.room(FRAME.LAND, a.kind, a.x, a.z, a, false, a.y, 0.7);
    a.x = at.x; a.z = at.z; a.deep = false; a.work = 0; a.y = landFloor(a.x, a.z, a.y);
    this.send('news', `dug:${a.kind}:${left}`);
  }

  /** Called for every input: held keys, and the E key. */
  work(p: PlayerSchema, buttons: number, fresh: number, pose: Pose, sea: Sea, dt: number, leaving = false): void {
    const st = this.st, s = p.slot;
    let busy: number = leaving ? BUSY.LEAVING : BUSY.NONE;
    if (!(buttons & BTN.USE)) this.digging[s] = false;
    if (buttons & BTN.USE && !leaving && !p.load && st.hp[s] > 0 && p.station === STATION.NONE) {
      const h = this.handyFor(p, pose, sea);
      if (h.act === 'dig' || h.act === 'haul') {
        const a = st.loot[h.item], digging = h.act === 'dig';
        if (digging) this.digging[s] = true;
        // Something has just come up: down spades and look.
        if (a.work >= 0) {
          busy = digging ? BUSY.DIGGING : BUSY.HAULING;
          this.worked[h.item] = 1;
          a.work += dt / (digging ? toilOf(h.item) : TOIL.haul);
        }
        if (a.work >= 1) {
          if (digging) this.unearth(h.item);
          else { this.take(p, h.item); this.send('news', 'raised'); }
        }
      }
    }
    if (fresh & BTN.EAT && st.hp[s] > 0) {
      if (st.food > 0 && st.hp[s] < HP.full && this.bite[s] <= 0 && p.station === STATION.NONE) this.bite[s] = FOOD.bite;
    }
    if (this.bite[s] > 0) {
      busy = BUSY.EATING;
      if (p.station !== STATION.NONE || st.hp[s] <= 0) this.bite[s] = 0;
      else if ((this.bite[s] -= dt) <= 0 && st.food > 0) { st.food--; st.hp[s] = Math.min(HP.full, st.hp[s] + FOOD.heal); }
    }
    if (st.busy[s] !== busy) st.busy[s] = busy;
  }

  private ashoreIn = 0;
  /** Where the sea falls, what floated comes to lie on the sand. When it comes back it lifts whatever is made of wood. */
  private tide(dt: number): void {
    if ((this.ashoreIn -= dt) > 0) return;
    this.ashoreIn = 0.25;
    for (const a of this.st.loot) {
      if (!a.kind || a.by || a.deep || (a.frame !== FRAME.LAND && a.frame !== FRAME.WATER) || Math.hypot(a.x - TIDE.x, a.z - TIDE.z) > TIDE.gone) continue;
      const low = ebb(a.x, a.z, this.st.t), f = standAt(a.x, a.z);
      if (a.frame === FRAME.WATER) { if (f > WADE.stand - low) this.rest(a, FRAME.LAND, a.x, f, a.z, a.yaw); }
      else if (!sinks(a.kind) && a.kind !== LOOT.FRUIT && f < WADE.float - low && !this.riches?.(a)) { this.rest(a, FRAME.WATER, a.x, 0, a.z, a.yaw); this.timer[this.st.loot.indexOf(a)] = a.kind === LOOT.SPICE ? SPOILS : AFLOAT; }
    }
  }
  /** Is this still lying where the voyage hid it? The sea leaves that alone. */
  riches?: (a: LootSchema) => boolean;

  /** Once a step, after everyone has moved. */
  step(ship: ShipState, pose: Pose, dt: number): void {
    const st = this.st; this.at = pose;
    for (const p of st.players.values()) { if (p.load && !canHold(p)) this.drop(p); this.careful(p, dt); }
    for (let i = 0; i < LOOT_SLOTS; i++) {
      const a = st.loot[i];
      if (!a.kind || a.deep) this.counted[i] = 0;
      // Half-dug sand slides back while nobody is at it.
      if (a.deep && a.work < 0) a.work = Math.min(0, a.work + dt / TOIL.rest);
      if (a.deep && a.work > 0 && !this.worked[i]) a.work = Math.max(0, a.work - dt * 0.03);
      if (i > 0 && this.timer[i] > 0 && (!a.kind || (a.frame === FRAME.WATER && !a.by)) && (this.timer[i] -= dt) <= 0) {
        if (i >= PIT && i < FLOTSAM) this.grow(i - PIT); else a.kind = LOOT.NONE;
      }
    }
    this.worked.fill(0); this.tide(dt);
    for (const p of st.players.values()) if (p.load === LOOT.CHEST && p.frame === FRAME.SHIP) this.aboard = true;

    // Now and then something worth a detour drifts by, ahead of a ship under way.
    if (ship.speed < 3 || ship.flood >= 1 || inHaven(ship.x, ship.z) || (this.find -= dt) > 0) return;
    this.find = FIND * (0.8 + this.random() * 0.6);
    const yaw = ship.heading + (this.random() - 0.5) * 0.35, far = 110 + this.random() * 40;
    const x = ship.x + Math.sin(yaw) * far, z = ship.z + Math.cos(yaw) * far;
    if (inHaven(x, z) || inRock({ x, y: 0, z })) return;
    let roll = this.random() * DRIFT.reduce((n, [, share]) => n + share, 0);
    this.float((DRIFT.find(([, share]) => (roll -= share) < 0) ?? DRIFT[0])[0], x, z);
  }

  /** She is in pieces in the air: all that was in her comes down wherever `to` says, what floats on the water and what sinks on the bed under it. `id` is a raider's number, or undefined for our ship. Gives the slots. */
  scatter(id: number | undefined, pose: Pose, to: () => { x: number; z: number }): number[] {
    const { loot } = this.st, was = loot.map((a) => a.kind > 0 && a.frame === FRAME.WATER), fell: number[] = [];
    if (id === undefined) this.founder(pose); else { this.lose(id, pose); this.forget(id, pose); }
    loot.forEach((a, i) => {
      if (!a.kind || a.by || a.frame !== FRAME.WATER || was[i]) return;
      const p = to(), at = this.room(FRAME.WATER, a.kind, p.x, p.z, a, a.deep);
      a.x = at.x; a.z = at.z; if (a.deep) a.y = seaBed(a.x, a.z);
      fell.push(i);
    });
    return fell;
  }
  /** The ship is going under. Barrels float off her; chests go down with her. Of the planks in her store, one bundle is saved. Called for as long as she sinks. */
  founder(pose: Pose): void {
    if (this.st.planks >= PLANKS.bundle) this.float(LOOT.PLANKS, pose.x + Math.cos(pose.heading) * 5, pose.z - Math.sin(pose.heading) * 5);
    this.st.planks = 0;
    for (const a of this.st.loot) {
      if (!a.kind || a.by || a.frame !== FRAME.SHIP) continue;
      const w = shipToWorld(pose, a.x, a.y, a.z, this.w);
      this.into(a, w.x, w.z, 0, a.yaw + pose.heading);
    }
  }
}
