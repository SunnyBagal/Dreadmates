import { Room, type Client } from '@colyseus/core';
import {
  ACE, heroOf, aceAt, aceGrand, aceOf, acePlay,
  DT, ebb, standAt, HEROES, ISLANDS, startsFor, hopAshore, rng,  AWAY, BAIL, BO, BODIES, BTN, HULL, canPlank, CUTTER, FOOD, PLANKS, HELM_SAIL, HOARD_AT, LAIR, HOME, HP, LOAD, LOOT, MEN, FRAME, MAX_CREW, PATCH_MS, PLAYER, STATION, Sea, TICK_RATE, WADE, approach, berthOf, clamp, DAY, whenHour, deckHeight, grabsHull, groundHeight,
  holeInReach, hullHalfWidth, inHaven, isClimbing, isleOn, openWater, placeOf, goalIsle, islandAt, islandInSight, landFloor, railTop, shipOfLevel, FOR_SALE, maySail, shipPose, isBucket, shipToWorld, stepPlayer, stepShip, stationById, worldToShip, wrapAngle,
  CHARGE, FOE_MEN, HOTSHOT, HANDS, PISTOL, RIFLE, RAIDER, momentOf, whirl, eddy, noTornado, tornadoAt, TORNADO, foeFrame, foeOf, SPY, bursting, freshAble, freshArms, hears, leftBehind, mayAble, onDeck, onFoe, onShip, seaBed, shove, waterY, worldY, type PlayerInput, type Pose, type ShipDef, type Vec3,
  MARK, RAIDER_SIZE, hides, sightNow,
} from '@dreadmates/shared';
import { Ables } from './ables.ts';
import { Arsenal } from './arsenal.ts';
import { codes } from './codes.ts';
import { Colours } from './colours.ts';
import { Castaways, nextBerth } from './castaway.ts';
import { RAID, Battle } from './battle.ts';
import { FOE, copyShip, freshShip, type Foe, type Sim } from './foe.ts';
import { Conductor } from './conductor.ts';
import { Crew, type Wants } from './crew.ts';
import { alight, carry, leap, overside, takeHold, type Hull } from './decks.ts';
import { Diving } from './diving.ts';
import { Guards } from './guards.ts';
import { Hands, sound } from './hands.ts';
import { Haul } from './haul.ts';
import { Riches } from './riches.ts';
import { Volcano } from './volcano.ts';
import { Weather } from './weather.ts';
import { Whirler, ringSpot } from './tornado.ts';
import { Lookout } from './lookout.ts';
import { Journal, type Entry } from './journal.ts';
import { Veil } from './veil.ts';
import { Blows } from './blows.ts';
import { Brains } from './brain/brains.ts';
import { Helmsman, MATE, berthNear, warp } from './pilot.ts';
import { Powder } from './powder.ts';
import { Raiders } from './raiders.ts';
import { InputSchema, type HoleSchema, MawSchema, TornadoSchema, PlayerSchema, ShipSchema, SwellSchema, FrontSchema, VoyageState } from './schema.ts';
import { Sharks } from './sharks.ts';
import { Ships } from './ships.ts';
import type { Targets } from './targets.ts';
import { Till } from './till.ts';
import { Grapnels } from './tricks.ts';

const finite = (v: unknown, lo: number, hi: number, or: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : or;

/** Eyes above the feet, for telling whether the water has closed over somebody. */
const HEAD = 1.5;
/** Seconds before raiders find a ship that has left harbour with a chest aboard. */
const GREED = 9;
/** Metres from which something can be pointed out to a mate. A little further than the page allows, for everybody moves. */
const POINTS = 60;
/** How far to one side of a raider T still means her, in radians. */
const NEARLY = 0.25;

export class VoyageRoom extends Room<{ state: VoyageState; input: InputSchema }> {
  maxClients = MAX_CREW;
  /** Sixty inputs a second, and room for all that a dying connection saved up before it was given up on. Anyone past this is put off the ship. */
  maxMessagesPerSecond = 900;
  patchRate = PATCH_MS;
  state = new VoyageState();
  inputs = this.defineInput(InputSchema, {
    bufferMaxSize: 64,
    sanitize: { mx: [-1, 1], mz: [-1, 1], hands: [0, HANDS.all] },
  });

  /** This room's own copy. Everything that needs the ship holds on to it, so `refit` can change it for all of them at once. */
  private ship: ShipDef = { ...CUTTER };
  /** Heroes, names, places, the captain and the mates. */
  readonly crew = new Crew(this.state, {
    board: (p) => { p.frame = FRAME.SHIP; this.placeOnDeck(p); this.state.hp[p.slot] = HP.full; this.downed[p.slot] = 0; this.diving.fresh(p.slot); this.castaways.fresh(p.slot); },
    ashore: (p) => { this.haul.drop(p); this.state.busy[p.slot] = 0; },
    fresh: (p) => this.ables.fresh(p.slot),
  });
  private sea = new Sea();
  private pose: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
  /** Full-precision ship. The synced copy is written from it each step. */
  private sim: Sim = freshShip();
  private battle!: Battle;
  private haul!: Haul;
  /** The decks there are to stand on: our own, and the raiders' by number. */
  private ours!: Hull; private hers!: Hull[];
  private till!: Till;
  private diving!: Diving;
  private sharks!: Sharks;
  private guards!: Guards;
  /** Everything a blade, a ball or a blast can hurt. */
  readonly targets: Targets[] = [];
  private arsenal!: Arsenal;
  private veil!: Veil;
  private hands = new Hands();
  private powder!: Powder;
  /** Raiders may come. Off in tests, until one asks for them. */
  private raids = true;
  private tempted = false;
  private bo = new Helmsman();
  /** What Bo and the heroes nobody plays are thinking. */
  private brains!: Brains;
  private ables!: Ables;
  /** Who is left behind when the ship goes down, and what they are doing about it. */
  private castaways = new Castaways();
  /** Seconds left on the floor, by slot. */
  private downed = new Float32Array(BODIES);
  /** Where each slot last asked to go, in the frame they are in, and whether they held Space: a swimmer who wants up is let up. */
  private wish = new Float32Array(BODIES * 3);
  /** Seconds before someone who has just left the ship can take hold of her again. Until their client hears of it, their inputs still point the way the ship does. */
  private loose = new Float32Array(BODIES);
  /** Seconds a line thrown to each swimmer still holds. */
  private lines = new Float32Array(BODIES);
  private band = new Conductor();
  /** How this voyage goes, for whoever runs a playtest. */
  readonly journal = new Journal();
  private dice: () => number = Math.random;
  private stormTarget = 0;
  /** Set by tests to sail on with nobody at the wheel, keeping the wheel where it is. */
  private testPace = 0;
  /** What lies about the islands, on a voyage that is drawn afresh. */
  private riches: Riches | undefined;
  private volcano!: Volcano;
  private weather!: Weather; private whirler!: Whirler;
  private v: Vec3 = { x: 0, y: 0, z: 0 };
  private w: Vec3 = { x: 0, y: 0, z: 0 };

  onCreate(options: { t?: number; storm?: number; seed?: number; level?: number; foe?: number; hour?: number; fleet?: number; mates?: number; flag?: string; /** 1 draws the start, the map and what the islands hold afresh, as every real voyage does. */ drawn?: number; /** Which of `startsFor` to begin at. */ /** 1 lets storms come by themselves, as on every real voyage. */ tempest?: number; start?: number } = {}): void {
    this.roomId = codes.give(() => this.locked);
    // A seed settles where in the wind and wave pattern a voyage starts, and every throw of the dice in its fights.
    if (options.seed !== undefined) this.dice = rng(finite(options.seed, 0, 1e6, 0) + 1);
    // Left to itself, every voyage sets out in the morning.
    this.state.t = finite(options.t, 0, 1e6, options.seed === undefined ? Math.floor(Math.random() * 5) * DAY + Math.random() * 40 : (finite(options.seed, 0, 1e6, 0) * 7.3) % 3600);
    if (options.hour !== undefined) this.state.t = whenHour(finite(options.hour, 0, 24, 8), this.state.t);
    Object.assign(this.ship, shipOfLevel(finite(options.level, 1, 9, 1)));
    this.state.level = this.ship.level; this.state.next = 0;
    this.state.ship = new ShipSchema();
    this.stormTarget = finite(options.storm, 0, 1, 0);
    this.state.storm = this.stormTarget;
    this.state.front = Object.assign(new FrontSchema(), { from: 0, dir: 0, holds: 0 });
    this.state.mark = this.state.nigh = 0;
    this.state.swell = this.sea.swell = this.bo.swell = Object.assign(new SwellSchema(), { from: 0, x: 0, z: 0, dir: 0 });
    this.state.maw = this.sea.maw = this.bo.maw = Object.assign(new MawSchema(), { from: 0, x: 0, z: 0 });
    this.state.tornado = this.sea.tornado = this.bo.tornado = Object.assign(new TornadoSchema(), noTornado());
    this.state.mate = MATE.WAITING;
    for (let i = 0; i < BODIES; i++) { this.state.hp.push(HP.full); this.state.told.push(0); this.state.doing.push(0); }
    const colours = new Colours(this.state, this.crew, options.flag);
    this.onMessage('flag', (c, v: unknown) => colours.hoist(c.sessionId, v));
    this.state.tune = this.state.tuneAt = this.state.take = this.state.danger = 0;
    this.battle = new Battle(this.state, this.ship, (type, m) => this.tell(type, m), (at) => this.blast(at), this.dice);
    this.haul = new Haul(this.state, this.ship, (type, m) => this.tell(type, m));
    this.battle.drops = (f) => { this.haul.lose(f.id, f.pose, false); }; this.battle.robs = (f) => { this.putOff(f); return this.haul.robbed(); };
    this.battle.founders = (f) => this.sunkUnder(f);
    this.ours = { frame: FRAME.SHIP, def: this.ship, pose: this.pose, sim: this.sim }; this.hers = this.battle.foes.map((f) => ({ frame: f.frame, def: RAIDER, pose: f.pose, sim: f }));
    this.haul.hers = this.hers;
    this.till = new Till(this.state, this.haul, { send: (type, m) => this.tell(type, m), refit: () => { if (this.sim.anchor > 0.6 && berthNear(this.ship, this.sim)) this.refit(FOR_SALE, true); } });
    this.state.fleet = finite(options.fleet, 0, 255, 0) | 1 << this.ship.level; // Earned on an earlier voyage, by the word of the captain's own browser.
    this.powder = new Powder({
      st: this.state, def: this.ship, pose: this.pose, sea: this.sea, targets: this.targets,
      foe: (id) => { const f = this.battle.foes[id]; return f.is === FOE.SAILING || f.is === FOE.TAKEN ? { def: RAIDER, pose: f.pose } : undefined; },
      holeOurs: (x, z) => this.battle.breach(x, z, HULL.blast), holeFoe: (id) => this.battle.batter(this.battle.foes[id]), hurt: (p, by) => this.hurt(p, by), send: (type, m) => this.tell(type, m),
    });
    this.targets.push(this.powder);
    for (const f of this.battle.foes) this.targets.push((f.crew = new Raiders(this.state, this.ship, f, this.battle.foes, (type, m) => this.tell(type, m), (p, by) => this.hurt(p, by), this.dice, (p, b) => this.blows.add(p, b, this.state.t))));
    this.targets.push(new Grapnels(this.battle.foes, (ago) => (ago ? this.arsenal.lay(ago) : this.pose), (type, m) => this.tell(type, m)));
    this.battle.singe = (at) => { for (const p of this.state.players.values()) if (p.frame === FRAME.SHIP && Math.hypot(p.x - at.x, p.y + 0.9 - at.y, p.z - at.z) < HOTSHOT.reach) this.hurt(p, HOTSHOT.singe); };
    this.battle.targets = this.targets;
    this.guards = new Guards(this.state, (p, by) => this.hurt(p as PlayerSchema, by), (type, m) => this.tell(type, m), this.dice, (p, b, ago) => this.blows.add(p, b, this.state.t - ago / 60));
    this.guards.ruses = this.battle.ruses;
    this.targets.push(this.guards);
    this.state.lair = false; for (const _ of ISLANDS) this.state.riches.push(0);
    this.layHoard();
    this.diving = new Diving(this.state, this.haul, (p, by) => this.hurt(p, by));
    this.sharks = new Sharks(this.state, (p, by) => this.hurt(p, by), (x, z) => this.sea.height(x, z), (p) => { const h = this.hullOf(p.frame); return h ? shipToWorld(h.pose, p.x, p.y, p.z, this.w) : p; });
    this.targets.push(this.sharks);
    this.targets.push(new Ships(this.battle, (x, z) => this.sea.height(x, z)));
    this.arsenal = new Arsenal(this.ship, this.battle.foes, this.targets, (type, m) => this.tell(type, m), (slot, damage) => this.ables.ults.charge(slot, damage / CHARGE.harm));
    this.haul.onTreasure = (slot) => this.ables.ults.charge(slot, CHARGE.treasure);
    this.battle.homes.push((slot) => this.ables.ults.charge(slot, CHARGE.ball));
    this.state.bound = 0;
    this.weather = new Weather(this.state, this.ship, (p, by) => this.hurt(p, by), (type, m) => this.tell(type, m), this.dice);
    this.whirler = new Whirler({ st: this.state, sim: this.sim, battle: this.battle, random: this.dice, send: (type, m) => this.tell(type, m), wreck: (f, x, z) => this.wreck(f, x, z) });
    this.battle.hoist = (f) => this.whirler.carry(f);
    // Storms come by themselves, except where a test or a link has said what weather it wants.
    if (options.tempest === undefined ? options.storm === undefined && options.seed === undefined && process.env.DM_TEST !== '1' : options.tempest === 1) { this.weather.begin(); this.whirler.natural = true; }
    this.volcano = new Volcano(this.state, this.haul, (p, by) => this.hurt(p, by), (type, m) => this.tell(type, m), this.dice);
    this.haul.onMap = () => { this.volcano.renew(); this.riches?.deal(); };
    this.brains = new Brains({
      st: this.state, def: this.ship, sim: this.sim, pose: this.pose, sea: this.sea, battle: this.battle, haul: this.haul, helm: this.bo, targets: this.targets, rocks: this.volcano.air,
      tell: (type, m) => this.tell(type, m), line: (p) => { this.lines[p.slot] = 0.4; }, raise: (p) => this.raise(p), why: (p, i) => this.ables.ults.why(p, i),
    });
    this.ables = new Ables({ due: this.bo.due,
      st: this.state, def: this.ship, sim: this.sim, pose: this.pose, sea: this.sea, battle: this.battle, haul: this.haul, guards: this.guards, targets: this.targets,
      hurt: (p, by) => this.hurt(p, by), raise: (p) => this.raise(p), tell: (type, m) => this.tell(type, m), seal: (h) => { this.battle.timbers.seal(h); this.dry(); }, line: (p, s) => { this.lines[p.slot] = s; }, glimpse: (p, i) => this.arsenal.glimpse(p, i, this.state.t - DT, this.sea), lain: (f, ago) => this.arsenal.lain(f, ago), hull: (f) => this.hullOf(f), hot: this.arsenal.found, afloat: (h) => this.afloat(h),
    }, (p, why) => { for (const [id, o] of this.state.players) if (o === p) this.clients.find((c) => c.sessionId === id)?.send('not-yet', { why }); });
    // In tests of other things he keeps to the wheel, the anchor and the guns, unless they ask for the whole of him.
    this.brains.free = options.mates === undefined ? process.env.DM_TEST !== '1' : finite(options.mates, 0, 1, 1) > 0;
    this.enlist();
    // The voyage begins alongside the pier at home, or wherever the draw says. Tests of other things all begin the same way.
    Object.assign(this.sim, berthOf(HOME, this.ship.beam));
    if (options.drawn === undefined ? options.seed === undefined && process.env.DM_TEST !== '1' : options.drawn === 1) {
      const luck = options.seed === undefined ? Math.random : rng(finite(options.seed, 0, 1e6, 0) + 77), starts = startsFor(this.ship.beam), draw = Math.floor(luck() * starts.length), { isle, ...at } = starts[Math.floor(finite(options.start, 0, starts.length - 1, draw))];
      Object.assign(this.sim, at);
      this.haul.redraw(isle, luck);
      this.riches = new Riches(this.state, this.haul, (type, m) => this.tell(type, m), luck);
    }
    // Tests call the enemy when they want her.
    if (process.env.DM_TEST === '1' || options.foe === 0) { this.raids = false; this.battle.next = Infinity; }
    this.syncShip();
    this.veil = new Veil(this.state, this.ship, this.pose);
    if (process.env.DM_TEST === '1') this.onMessage('weather', (_c, v: unknown) => { this.stormTarget = finite(v, 0, 1, this.stormTarget); });
    // Brains.order knows which orders there are. A limit here once turned every newer one into another.
    this.onMessage('crew', (c, m: unknown) => {
      const p = this.state.players.get(c.sessionId), o = (m ?? {}) as Record<string, unknown>;
      if (p) this.brains.order(p, Math.floor(finite(o.order, 0, 99, 0)), Math.floor(finite(o.who, -1, BO, -1)), finite(o.yaw, -10, 10, p.yaw), finite(o.pitch, -1.6, 1.6, 0));
    });
    // T on something lying about, near enough to have been looked at.
    this.onMessage('bring', (c, item: unknown) => {
      const p = this.state.players.get(c.sessionId), a = typeof item === 'number' ? this.state.loot[item] : undefined;
      if (!p || !a || this.state.hp[p.slot] <= 0) return;
      const at = this.brains.at(a, { x: 0, y: 0, z: 0 }), me = this.brains.at(p, { x: 0, y: 0, z: 0 });
      if (Math.hypot(at.x - me.x, at.z - me.z) < POINTS) this.brains.bring(p, item as number);
    });
    this.onMessage('mark', (c, id: unknown) => {
      const p = this.state.players.get(c.sessionId);
      if (p && this.state.hp[p.slot] > 0 && typeof id === 'number' && this.veil.knows(c, { what: SPY.RAIDER, id })) this.brains.mark(id, p.slot);
    });
    this.onMessage('order', (c, v: unknown) => {
      const p = this.state.players.get(c.sessionId);
      if (v === 'stop') { this.bo.stop(this.raiding); this.brains.sailed('stop'); }
      else if (p && typeof v === 'number' && Number.isFinite(v)) this.order(p, wrapAngle(v));
    });
    this.onMessage('sail', (c, m: unknown) => { this.plot(c.sessionId, m); });
    const lookout = new Lookout(this.state, this.pose, (type, m) => { this.veil.spied(m as { t: number; what: number; id: number }); this.tell(type, m); });
    this.onMessage('spy', (c, m: unknown) => { const p = this.state.players.get(c.sessionId); if (p && this.veil.knows(c, m)) lookout.spy(p, m); });
    this.onMessage('buy', (c, ware: unknown) => { const p = this.state.players.get(c.sessionId), done = p && this.till.buy(p, ware, this.pose); if (done && 'no' in done) c.send('refused', { ware, no: done.no }); });
    this.onMessage('hero', (c, v: unknown) => { if (this.crew.pick(c.sessionId, v)) this.journal.friend('hero', c.sessionId, { hero: this.state.players.get(c.sessionId)!.hero }); });
    this.onMessage('feel', (c, m: unknown) => this.journal.feel(c.sessionId, m));
    this.onMessage('halt', (c, m: unknown) => this.journal.halt(c.sessionId, m, () => this.powers()));
    this.onMessage('name', (c, v: unknown) => this.crew.rename(c.sessionId, v));
    this.onMessage('team', (c, v: unknown) => this.crew.hire(c.sessionId, v));
    this.onMessage('captain', (c, v: unknown) => this.crew.handOver(c.sessionId, v));
    // Another ship is had where she lies tied up, and only at the captain's word.
    this.onMessage('ship', (c, v: unknown) => { this.pickShip(c.sessionId, v); });
    if (process.env.DM_TEST === '1') this.onMessage('test', (c, m: unknown) => this.testCommand(c, (m ?? {}) as Record<string, unknown>));
    this.journal.begin(this.ship.level);
    this.setFixedTimestep((ctx) => this.step(ctx.dt), TICK_RATE);
  }

  /** Bo signs on. He has a body like anybody's, and a place after the crew's. */
  private enlist(): void {
    const p = new PlayerSchema();
    p.slot = BO; p.bot = true; p.name = 'Bo'; p.hero = 0;
    p.yaw = p.pitch = p.ctl = p.ctl2 = p.held = p.load = 0;
    Object.assign(p, freshArms(), freshAble());
    this.state.players.set('bo', p);
    this.toWheel(p);
  }
  private toWheel(p: PlayerSchema): void {
    this.placeOnDeck(p);
    const h = stationById(this.ship, STATION.HELM)!;
    p.x = h.x; p.y = h.y; p.z = h.z; p.station = STATION.HELM; p.ctl = this.sim.wheel; p.ctl2 = 0;
  }

  onJoin(client: Client, options?: Wants): void { this.hands.fresh(this.crew.join(client.sessionId, options).slot); this.journal.friend('join', client.sessionId, { hero: this.state.players.get(client.sessionId)!.hero }); this.veil.look(this.clients, this.stormTarget); }
  /** Colyseus calls this instead of `onLeave` when nobody said goodbye. It keeps the seat, and calls `onLeave` if they never return.
   * That also comes back as a failed promise, as does someone cut off before they were quite aboard. Left unheard, either would stop the whole server. */
  onDrop(client: Client): void { this.journal.friend('drop', client.sessionId); this.crew.drop(client.sessionId); this.allowReconnection(client, AWAY).catch(() => {}); }
  onReconnect(client: Client): void { this.journal.friend('back', client.sessionId); this.crew.back(client.sessionId); const p = this.state.players.get(client.sessionId); if (p) this.hands.fresh(p.slot); }
  onLeave(client: Client): void { this.journal.friend('leave', client.sessionId); const p = this.state.players.get(client.sessionId); if (p) this.blows.forget(p); this.crew.leave(client.sessionId); if (p) this.brains.forget(p.slot); }

  onDispose(): void { codes.free(this.roomId); this.journal.note('end', { gold: this.state.gold, chests: this.state.voyage }); }
  /** A friend's own doings, for the log. What the mates do is not in it. */
  private jot(e: Entry, slot: number, more: object = {}): void { for (const [id, p] of this.state.players) if (p.slot === slot && !p.bot) this.journal.friend(e, id, { hero: p.hero, ...more }); }


  /** For the log: the hero whose ultimate is called or on, the works that stand (see `WORK`), and each raider's hero who is at a power, with 1 after him if it is the great one. */
  private powers(): object {
    const { calling, works, foes } = this.state;
    return { ult: calling.hero, works: [...works].filter((w) => w.kind).map((w) => w.kind), foes: [...foes].filter((f) => acePlay(f.aces)).map((f) => [aceOf(f.aces, aceAt(f.aces)), Number(aceGrand(f.aces))]) };
  }

  private faults = 0;
  /** Something went wrong in here. Say so, and sail on: otherwise one bad step would take every other crew's room down with it. */
  onUncaughtException(e: Error, where: string): void { if (this.faults++ < 5 || this.faults % 3600 === 0) console.error(`Fault ${this.faults} in ${where}, room ${this.roomId}:`, e); }
  onBeforePatch(): void { this.veil.look(this.clients, this.stormTarget); }

  /** The captain asks for another ship, one they may sail. At a pier she is theirs at once. Anywhere else she waits for them at the next, and asking for the one they have calls it off. */
  private pickShip(id: string, level: unknown): void { if (this.crew.commands(id) && maySail(this.state.fleet, level)) { this.state.next = level === this.ship.level ? 0 : level as number; this.exchange(false); } }
  /** The ship that waits for them, once ours lies at a pier. Those who did not just ask for her are told. */
  private exchange(tell: boolean): void {
    const { next } = this.state, s = this.sim;
    if (!next || s.anchor < 0.6 || s.flood >= 1 || !berthNear(this.ship, s)) return;
    this.refit(next);
    if (tell) this.tell('news', 'exchanged');
  }
  /** Give the crew another ship where this one lies. Those aboard, what is in the hold, and the damage go with them, unless she is `fresh` from the builder. */
  refit(level: number, fresh = false): void {
    const to = shipOfLevel(level), s = this.sim, was = this.ship.hold;
    if (to.level === this.ship.level) return;
    const isle = berthNear(this.ship, s);
    Object.assign(this.ship, to);
    this.state.level = to.level; this.state.next = 0;
    this.journal.note('ship', { ship: to.level });
    if (isle) { const { x, z } = berthOf(isle, to.beam); Object.assign(s, { x, z, speed: 0 }); }
    if (fresh) { this.battle.patchAll(); s.flood = 0; } else this.battle.carry(was);
    this.bo.rest(s); this.brains.moved(); this.toWheel(this.state.players.get('bo')!);
    this.haul.reload();
    for (const p of this.state.players.values()) if (p.frame === FRAME.SHIP) { const load = p.load; p.load = 0; this.placeOnDeck(p); p.load = load; }
    shipPose(this.ship, s, 0, this.sea, this.pose);
    this.syncShip();
  }

  /** Is there a raider about, or any of us aboard one? Then an order to the helm is also one to let her be. */
  private get raiding(): boolean { return this.battle.foes.some((f) => f.sailing || [...this.state.players.values()].some((p) => p.frame === f.frame)); }

  /** Bo goes the way he is shown. Shown an island, he takes her there and lays her alongside. Called from ashore, he brings her to you. */
  private order(p: PlayerSchema, yaw: number): void {
    const raid = this.raiding, deck = this.hullOf(p.frame), w = deck ? shipToWorld(deck.pose, p.x, p.y, p.z, this.w) : p;
    const at = this.sim.anchor > 0.6 ? berthNear(this.ship, this.sim, 4) : undefined;
    const isle = p.frame === FRAME.LAND ? islandAt(p.x, p.z) : islandInSight(w.x, w.z, yaw, goalIsle(this.state.loot, this.state.site), at);
    // Nearly at a raider is meant for her. Taken for a course it would send him past her, and off.
    const e = p.frame === FRAME.LAND ? undefined : this.nearly(w, yaw, isle ? NEARLY / 2 : NEARLY);
    if (e) return this.brains.mark(e.id, p.slot);
    if (!isle) { this.brains.sailed('sail'); return this.bo.sail(yaw, raid); }
    // Already there.
    if (isle === at) return this.brains.sailed('here');
    this.brains.sailed('sail');
    this.bo.go(isle, raid);
  }

  /** The captain has put a finger on the chart. On an island: dock there. On the water: sail to that place and stop. */
  private plot(id: string, m: unknown): void {
    const at = placeOf(m);
    if (!at || !this.crew.commands(id)) return;
    const { x, z } = at;
    const raid = this.raiding, isle = isleOn(x, z), s = this.sim;
    if (s.anchor > 0.6 && isle && berthNear(this.ship, s, 4) === isle) return this.brains.sailed('here');
    this.brains.sailed('sail');
    if (isle) return this.bo.go(isle, raid);
    const to = openWater(x, z, at);
    this.bo.make(to.x, to.z, raid);
  }

  /** The raider in plain sight nearest to the way somebody looks, if she is within `slack` of it. */
  private nearly(from: { x: number; z: number }, yaw: number, slack: number): Foe | undefined {
    const st = this.state, sight = sightNow(st.t, st.storm) + RAIDER_SIZE, eye = { x: from.x, y: this.ship.deck + 2, z: from.z };
    let best: Foe | undefined;
    for (const f of this.battle.foes) {
      if (!f.sailing) continue;
      const dx = f.x - from.x, dz = f.z - from.z, far = Math.hypot(dx, dz), off = Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw));
      if (off >= slack || far > sight || far < 1 || hides(eye, { x: dx / far, y: (f.pose.y + RAIDER.deck + 7 - eye.y) / far, z: dz / far }, far - MARK.half - 5)) continue;
      slack = off; best = f;
    }
    return best;
  }

  /** Only wired up when the server runs with DM_TEST=1: jumps straight to a situation worth testing. */
  private testCommand(client: Client, m: Record<string, unknown>): void {
    const p = this.state.players.get(client.sessionId), s = this.sim;
    if (!p) return;
    s.sail = finite(m.sail, 0, 1, s.sail);
    if (m.pace !== undefined) this.testPace = finite(m.pace, -1, 1, 0);
    s.speed = finite(m.speed, 0, 12, s.speed);
    if (m.anchor !== undefined) { s.anchor = finite(m.anchor, 0, 1, s.anchor); this.haulTo = undefined; }
    s.trim = finite(m.trim, -1, 1, s.trim);
    s.wheel = finite(m.wheel, -1, 1, s.wheel);
    if (typeof m.hour === 'number') this.state.t = whenHour(finite(m.hour, 0, 24, 8), this.state.t);
    if (typeof m.storm === 'number') this.state.storm = this.stormTarget = finite(m.storm, 0, 1, 0);
    s.flood = finite(m.flood, 0, 2, s.flood);
    // The great wave, running this many radians off her heading.
    if (Array.isArray(m.maw)) Object.assign(this.state.maw, { from: this.state.t, x: finite(m.maw[0], -999, 999, 0), z: finite(m.maw[1], -999, 999, 0) });
    if (typeof m.swell === 'number') Object.assign(this.state.swell, { from: this.state.t, x: s.x, z: s.z, dir: s.heading + finite(m.swell, -4, 4, 0) });
    if (typeof m.holdFire === 'boolean') this.battle.holdFire = m.holdFire;
    if (Array.isArray(m.at)) { s.x = Number(m.at[0]); s.z = Number(m.at[1]); s.heading = Number(m.at[2] ?? s.heading); s.turn = 0; shipPose(this.ship, s, 0, this.sea, this.pose); this.bo.rest(s); }
    // `holed` opens so many holes in the first raider, on the side we lie.
    if (m.holed) { const f = this.battle.foes[0], l = worldToShip(f.pose, this.sim.x, 0, this.sim.z, this.v); for (let i = 0; i < finite(m.holed, 0, 10, 0); i++) f.hurts.strike(Math.sign(l.x) * RAIDER.beam, i * 1.1 - 2, 1); }
    // `foe` is the first raider, `foe2` the second.
    for (const [id, o] of [m.foe, m.foe2].entries()) if (o) {
      const f = o as Record<string, unknown>, foe = this.battle.foes[id];
      this.battle.arrive(s, finite(f.far, 20, 600, 210), s.heading + finite(f.bearing, -4, 4, 0), id); foe.heading = s.heading + finite(f.heading, -4, 4, Math.PI); foe.flood = finite(f.flood, 0, 2, 0); if (f.trick !== undefined) foe.tricks.deal(finite(f.trick, 0, 3, 0)); this.syncShip();
    }
    // `bloody` takes so much from one of the first raider's plain hands.
    if (m.bloody) this.battle.foes[0].crew?.strike(1, finite(m.bloody, 0, 99, 0), 0, 0, -1, true, false);
    // `aces` puts these heroes aboard the first raider, `aces2` aboard the second.
    for (const [id, o] of [m.aces, m.aces2].entries()) if (Array.isArray(o)) this.battle.foes[id].aces.deal(o.map(Number).filter((h) => heroOf(h)).slice(0, ACE.men.length));
    // And `grand` lets them call their ultimate as soon as there is cause.
    if (m.grand) for (const f of this.battle.foes) f.aces.hasten();
    // `sinkPrize` lets the sea into the first raider, all at once.
    if (m.sinkPrize) this.battle.foes[0].flood = 1;
    if (m.trick) { const { tricks } = this.battle.foes[0]; tricks.deal(finite(m.trick, 1, 3, 1)); tricks.now = true; }
    if (m.site !== undefined) this.haul.bury(finite(m.site, 0, 20, 0));
    if (m.hands) { const c = this.haul.chest; if (m.hands === 1) { this.haul.drop(p); c.by = p.slot + 1; c.deep = false; p.load = LOOT.CHEST; } else this.haul.give(p, Number(m.hands)); }
    if (Array.isArray(m.stow)) this.haul.stow(m.stow.map(Number), ...(Array.isArray(m.under) ? m.under.map(Number) : []));
    if (m.raised) this.haul.raise();
    // A keg against the raider's side, and lit.
    if (m.mine) { const f = this.battle.foes[0], off = RAIDER.beam + 1.6; this.haul.float(LOOT.POWDER, f.x + Math.cos(f.heading) * off, f.z - Math.sin(f.heading) * off); this.powder.jolt(f.pose, 12); }
    if (m.spark) this.clock.setTimeout(() => this.powder.jolt(this.pose, 1e4), finite(m.spark, 0, 20, 0) * 1000);
    if (m.bucket !== undefined) p.load = m.bucket === 2 ? LOAD.BUCKET_FULL : m.bucket === 1 ? LOAD.BUCKET : LOAD.NONE;
    if (Array.isArray(m.afloat)) this.haul.float(Number(m.afloat[0]), Number(m.afloat[1]), Number(m.afloat[2]));
    if (Array.isArray(m.land)) { p.station = STATION.NONE; p.frame = FRAME.LAND; p.x = Number(m.land[0]); p.z = Number(m.land[1]); p.y = standAt(p.x, p.z); p.vx = p.vy = p.vz = 0; p.grounded = true; }
    // A storm that arrives in so many seconds, or a bolt for our mast.
    if (typeof m.front === 'number') this.weather.call(finite(m.front, 0, 600, 0));
    if (m.bolt) this.weather.aim();
    if (typeof m.tornado === 'number') this.whirler.call(finite(m.tornado, 0, 600, 200));
    if (m.volcano) this.volcano.rouse();
    if (m.guards === 'wake') this.guards.rouse();
    if (m.shark !== undefined) { this.sharks.calm = m.shark === false; if (m.shark) this.sharks.come(p, Number(m.shark)); }
    if (m.guards && typeof m.guards === 'object') this.guards.demand(p, m.guards);
    if (m.guards === 'sleep') this.guards.revive();
    if (m.hull !== undefined) this.state.hull = finite(m.hull, 0, 1, 1);
    if (m.food !== undefined) this.state.food = finite(m.food, 0, FOOD.most, FOOD.start);
    // So many chests sold already: raiders are as hard as they would then be.
    if (m.voyage !== undefined) this.state.voyage = finite(m.voyage, 0, 20, 0);
    if (m.gold !== undefined) this.state.gold = finite(m.gold, 0, 1e6, 0);
    if (Array.isArray(m.stock)) m.stock.forEach((n, i) => { if (i < this.state.stock.length) this.state.stock[i] = finite(n, 0, 9, 0); });
    if (m.planks !== undefined) this.state.planks = finite(m.planks, 0, PLANKS.most, PLANKS.start);
    if (m.next !== undefined) { this.raids = true; this.battle.next = finite(m.next, 0, 1e6, 0); }
    if (m.breach) for (let i = 0; i < finite(m.breach, 0, 12, 1); i++) this.battle.breach(i % 2 ? -1 : 1, -3 + i * 1.4);
    if (m.mates !== undefined) this.brains.free = !!m.mates;
    if (m.loaded) { p.pistol = PISTOL.holds; p.rifle = RIFLE.holds; p.charge = p.wait = 0; }
    if (m.hurt) this.hurt(p, finite(m.hurt, 0, 100, 0));
    if (m.whole) this.state.hp[p.slot] = HP.full;
    const station = finite(m.station, 0, 30, 0);
    if (station) { p.station = station; p.ctl = station === STATION.HELM ? s.wheel : station === STATION.SAIL ? s.sail : 0; p.ctl2 = station === STATION.HELM ? s.pace : s.trim; }
    if (Array.isArray(m.place)) { const load = isBucket(p.load) ? p.load : LOAD.NONE; this.placeOnDeck(p); p.load = load; p.x = Number(m.place[0]); p.y = Number(m.place[1]); p.z = Number(m.place[2]); }
    if (Array.isArray(m.water)) { const [x, y, z] = m.water.map(Number); p.station = STATION.NONE; p.frame = FRAME.WATER; p.x = x; p.z = z; p.y = Math.max(y, seaBed(x, z)); p.vx = p.vy = p.vz = 0; p.grounded = false; this.diving.fresh(p.slot); }
    if (Array.isArray(m.aboard) && this.battle.foes[m.aboard[2] ? 1 : 0].is) { p.station = STATION.NONE; p.frame = foeFrame(m.aboard[2] ? 1 : 0); p.x = Number(m.aboard[0]); p.z = Number(m.aboard[1]); p.y = m.aboard[3] === undefined ? deckHeight(RAIDER, p.z) : Number(m.aboard[3]); p.vx = p.vy = p.vz = 0; p.grounded = true; }
    if (m.hero !== undefined) p.hero = finite(m.hero, 0, HEROES.length, p.hero);
    if (m.ult !== undefined) this.ables.ults.set(p.slot, finite(m.ult, 0, 100, 100));
    if (m.fell) for (const f of this.battle.foes) if (f.sailing) for (let i = 0; i < FOE_MEN; i++) f.crew!.strike(i, 1e3);
    if (m.swim) { const w = shipToWorld(this.pose, m.over === undefined ? 9 : this.ship.beam + 2.4, 0, finite(m.over, -20, 20, 0), this.w); p.frame = FRAME.WATER; p.x = w.x; p.y = PLAYER.float; p.z = w.z; p.station = STATION.NONE; }
  }

  private placeOnDeck(p: PlayerSchema): void {
    if (p.load) this.haul.drop(p);
    this.ables.moved(p);
    const s = this.ship.spawns[p.slot % this.ship.spawns.length];
    p.frame = FRAME.SHIP;
    p.x = s.x; p.y = this.ship.deck; p.z = s.z;
    p.vx = p.vy = p.vz = 0;
    p.grounded = true;
    p.station = STATION.NONE;
  }

  /** The real clock, in milliseconds. */
  private wall = (): number => performance.now();
  /** Seconds stepped, or skipped, since the room opened, and when that was by the real clock. */
  private ran = 0;
  private opened = NaN;
  /** After a hold-up the framework makes up five steps and drops the rest. */
  private keepTime(dt: number): void {
    const now = this.wall() / 1000;
    if (Number.isNaN(this.opened)) this.opened = now - this.ran;
    this.ran += dt;
    const behind = now - this.opened - this.ran;
    if (behind > 0.1) { this.hands.missed(Math.ceil(behind / dt)); this.opened += behind; }
  }

  private step(dt: number): void {
    const st = this.state;
    this.keepTime(dt);
    // Nobody is here, though somebody may be on their way back. The voyage waits for them.
    if (!this.crew.manned) return;
    st.t += dt;
    this.journal.step(dt, () => this.crew.friends());
    this.stormTarget = this.weather.step() ?? this.stormTarget;
    st.storm = approach(st.storm, this.stormTarget, dt / 25);
    this.sea.set(st.t, st.storm);

    this.castaways.wait(dt);
    this.bo.frozen = this.testPace !== 0;
    this.brains.begin(dt);
    for (const [id, p] of st.players) {
      let n = 0;
      if (p.bot) { for (const input of this.brains.hands(p, dt)) { this.act(p, input, dt); if (++n >= 4) break; } }
      else {
        // Normally one input per tick. Late ones may catch up, but nobody gets more than their share.
        const line = this.inputs.get(id), most = this.hands.most(p.slot, line.size);
        if (most) for (const input of line) { this.act(p, sound(input), dt); if (++n >= most) break; }
        const still = this.hands.used(p, n);
        if (still) { this.guards.drag(p, dt); stepPlayer(this.ship, p, still, dt, ebb(p.x, p.z, st.t)); whirl(st.maw, p, momentOf(still.seen, st.t), dt); eddy(st.tornado, p, momentOf(still.seen, st.t), dt); }
      }
      if (!p.bot || !this.bo.frozen) this.applyStation(p);
    }
    this.helm(dt);
    this.whirler.step(dt);
    stepShip(this.ship, this.sim, st.t, st.storm, dt); this.whirler.carry(this.sim);
    shipPose(this.ship, this.sim, this.sim.turn, this.sea, this.pose);
    const haven = inHaven(this.sim.x, this.sim.z), { foes } = this.battle, was = foes.map((f) => f.is);
    this.battle.haven = haven;
    // Word of a chest travels fast.
    if (!this.haul.aboard) this.tempted = false;
    else if (!this.tempted && !haven) { this.tempted = true; if (this.raids) this.battle.next = Math.min(this.battle.next, GREED); }
    this.battle.step(this.sim, this.pose, this.sea, dt);
    for (const f of foes) {
      if (f.is === FOE.SINKING && was[f.id] !== FOE.SINKING) { if (!f.fled) this.haul.lose(f.id, f.pose); else this.haul.forget(f.id, f.pose); } else if (f.is === FOE.NONE || f.is === FOE.SINKING) this.haul.forget(f.id, f.pose);
      f.crew!.step(f.is !== FOE.NONE, !f.sailing || f.fled || this.battle.spared || this.battle.holdFire || this.sim.flood >= 1, this.pose, this.sea, dt);
      this.board(f, dt);
    }
    this.arsenal.record(this.pose);
    this.haul.step(this.sim, this.pose, dt); this.riches?.step(dt); this.volcano.step(dt);
    this.till.step(dt); this.exchange(true);
    this.diving.step(dt);
    this.sharks.step(dt);
    this.powder.step(dt);
    this.blows.step(st.t, (p) => st.hp[p.slot] > 0);
    this.ables.step(dt);
    this.battle.timbers.step(dt);
    this.watch(dt);
    if (this.sim.flood < 1) { this.recover(dt); this.lost = false; }
    this.whirler.breaks();
    if (this.sim.flood >= 1) this.goDown();
    this.syncShip();
    this.band.step(st, dt);
    for (const p of st.players.values()) { this.haulIn(p, dt); const was = p.frame; this.changeFrame(p, dt); if (p.frame !== was) this.ables.moved(p); if (p.frame !== FRAME.SHIP && isBucket(p.load)) p.load = LOAD.NONE; }
  }

  /** Is anybody of ours on this one's deck? Once none of hers is left standing to dispute it, she strikes. */
  private board(f: Foe, dt: number): void {
    const { fencers } = f.crew!;
    f.boarded = f.is !== FOE.NONE && fencers.boarded;
    if (f.boarded && f.sailing) this.haul.lade(f.id);
    f.empty = f.sailing && f.crew!.deserted ? f.empty + dt : 0;
    // Nobody left alive in her: she is ours, at once if one of us is there to see it, and before long if not.
    if (!f.sailing || f.men & MEN.all || !fencers.landed && f.empty < RAID.empty) return;
    this.battle.strike(f, !fencers.landed);
    this.haul.yield(f.id);
  }

  /** One step of one player's hands and feet, whoever moves them. */
  private act(p: PlayerSchema, input: PlayerInput, dt: number): void {
    const st = this.state, pressed = input.buttons & ~p.held, fresh = (pressed & BTN.USE) !== 0;
    const was = p.station, blows = p.blows, heard = pressed & BTN.ABILITY && st.hp[p.slot] > 0 && hears(p), ready = heard && mayAble(p), { cool } = p;
    this.castaways.hear(p.slot, input);
    if (pressed & (BTN.JUMP | BTN.DIVE) && this.sim.flood >= 1 && st.hp[p.slot] > 0) this.swimOut(p);
    this.guards.saw(p.slot, input.seen); this.guards.drag(p, dt);
    stepPlayer(this.ship, p, input, dt, p.frame === FRAME.LAND || p.frame === FRAME.WATER ? ebb(p.x, p.z, st.t) : 0); whirl(st.maw, p, momentOf(p.bot ? undefined : input.seen, st.t), dt); eddy(st.tornado, p, momentOf(p.bot ? undefined : input.seen, st.t), dt);
    if (ready) { this.ables.press(p, input); /* A hook that catches nothing costs nothing, and is no use of it. */ if (p.cool > cool) this.jot('q', p.slot); } else if (heard) this.ables.again(p, input);
    this.ables.hear(p, input, ((input.hands ?? 0) & HANDS.ULT) !== 0);
    if (st.hp[p.slot] > 0) { if (p.blows !== blows) this.arsenal.blow(p, input, st.t - dt, this.sea); this.arsenal.swing(p, input, st.t - dt, this.sea); }
    this.blows.saw(p, input.seen);
    const s = Math.sin(input.yaw), c = Math.cos(input.yaw), i = p.slot * 3;
    this.wish[i] = s * input.mz - c * input.mx; this.wish[i + 1] = c * input.mz + s * input.mx; this.wish[i + 2] = input.buttons & BTN.DIVE ? -1 : input.buttons & BTN.JUMP;
    // The anchor's lever is at the helmsman's elbow: one key, and he keeps the wheel.
    if (!p.bot && pressed & BTN.DIVE && was === STATION.HELM && p.station === STATION.HELM) this.haulAnchor(p);
    const hole = p.station === STATION.NONE && p.frame === FRAME.SHIP && input.buttons & BTN.MEND ? holeInReach(st.holes, p) : undefined;
    if (hole) this.mend(hole, dt, p.slot);
    else if (input.buttons & BTN.MEND && canPlank(this.ship, p, st.hull, st.planks) && this.battle.timbers.plank(p.x, p.z, dt)) { this.ables.ults.charge(p.slot, CHARGE.plank); this.tell('news', st.hull < 1 ? 'planked' : 'sound'); }
    if ((fresh || (pressed & BTN.FIRE && p.load === LOAD.BUCKET_FULL)) && was === STATION.NONE) this.use(p);
    this.haul.work(p, input.buttons, pressed, this.pose, this.sea, dt, this.castaways.returns(p.slot));
    const gun = p.station - STATION.CANNON;
    if (onFoe(p.frame)) { if (input.buttons & BTN.FIRE && RAIDER.cannons[gun]) this.battle.fireHers(this.battle.foes[foeOf(p.frame)], gun, p.ctl, p.ctl2, p.slot); }
    else if (input.buttons & BTN.FIRE && this.ship.cannons[gun]) this.battle.fire(gun, p.ctl, p.ctl2, this.pose, this.sim, 0, p.slot);
  }

  /** The black island: what guards it, and whether its hoard still lies there. */
  private watch(dt: number): void {
    const s = this.sim;
    if (!this.state.lair && Math.hypot(s.x - LAIR.x, s.z - LAIR.z) < LAIR.r + 75) { this.state.lair = true; this.tell('news', 'lair-found'); }
    let there = false, any = false;
    for (const a of this.state.loot) if (a.kind === LOOT.HOARD) { any = true; if (!a.by && a.frame === FRAME.LAND && Math.hypot(a.x - HOARD_AT.x, a.z - HOARD_AT.z) < 1) there = true; }
    this.guards.step(dt, there, any, this.layHoard);
    // Dropped on the way down to the beach, and nobody left to mind it: they carry it home again.
    if (!there && this.guards.settled) for (const a of this.state.loot) if (a.kind === LOOT.HOARD && !a.by && a.frame === FRAME.LAND && Math.hypot(a.x - LAIR.x, a.z - LAIR.z) < LAIR.r * 1.2) { a.x = HOARD_AT.x; a.z = HOARD_AT.z; a.y = landFloor(a.x, a.z, 9, 9); a.yaw = HOARD_AT.yaw; }
  }
  private layHoard = (): boolean => this.haul.lodge(LOOT.HOARD, HOARD_AT.x, HOARD_AT.z, HOARD_AT.yaw) >= 0;
  /** What the log keeps of all that is told. */
  private log(type: string, m: any): void {
    if (type === 'news') this.journal.news(m);
    else if (type === 'ult' && m.k === 'on') this.jot('ult', m.slot);
    else if (type === 'pair') this.journal.note('pair', { id: m.id });
    else if (type === 'sold') this.journal.note('sold', { kind: m.kind, n: m.n ?? 1, gold: m.gold });
    else if (type === 'bought') this.journal.note('bought', { ware: m.ware });
  }
  /** News for one player only. */
  private whisper(to: PlayerSchema, news: string): void { for (const [id, p] of this.state.players) if (p === to) this.clients.find((c) => c.sessionId === id)?.send('news', { t: this.state.t, id: news }); }
  /** News carries its moment, so it is never told before what it is about can be seen. */
  private tell(type: string, m: unknown): void {
    this.log(type, m);
    if (type === 'fire' && (m as { ship: number }).ship) this.veil.flash((m as { ship: number }).ship - 1);
    // Where it stands, for whoever calls it: the word is here before the sight of it.
    if (m === 'tornado-seen') return this.broadcast(type, { t: this.state.t, id: m, x: this.state.tornado.x, z: this.state.tornado.z });
    if (m !== 'foe-sighted') return this.broadcast(type, type === 'news' ? { t: this.state.t, id: m } : m);
    // Which way to look, in eighths of a turn from the bow. She may still be too far off in the dark to be sent.
    const about = this.battle.foes.filter((f) => f.sailing), s = this.sim, f = about.length > 1 ? { x: (about[0].x + about[1].x) / 2, z: (about[0].z + about[1].z) / 2 } : about[0], to = wrapAngle(Math.atan2(f.x - s.x, f.z - s.z) - s.heading);
    this.broadcast(type, { t: this.state.t, id: m, to: (Math.round(to / (Math.PI / 4)) + 8) % 8, n: about.length });
  }
  private mend(h: HoleSchema, dt: number, slot: number): void { if (this.battle.timbers.patch(h, dt)) { this.ables.ults.charge(slot, CHARGE.patch); this.dry(); } }
  /** That was one hole closed. Was it the last? */
  private dry(): void {
    if (this.battle.timbers.open === 0) this.tell('news', this.sim.flood < BAIL.tide ? 'tight' : 'tight-full');
  }

  /** A ball has come aboard. Anyone close to it is hurt and thrown. */
  private blast(at: Vec3): void {
    this.powder.jolt(shipToWorld(this.pose, at.x, at.y, at.z, this.w), 1.9);
    this.battle.ruses.jolt(FRAME.SHIP, at, HP.radius);
    for (const p of this.state.players.values()) {
      if (p.frame !== FRAME.SHIP) continue;
      const dx = p.x - at.x, dz = p.z - at.z, far = Math.hypot(dx, p.y + 0.9 - at.y, dz);
      if (far > HP.radius) continue;
      if (p.station === STATION.NONE) { const k = 5 / Math.max(0.5, Math.hypot(dx, dz)); p.vx += dx * k; p.vz += dz * k; p.vy = 3; p.grounded = false; }
      this.hurt(p, HP.blast);
    }
  }
  private hurt(p: PlayerSchema, by: number): void {
    const hp = this.state.hp, s = p.slot;
    if (hp[s] <= 0 || (by = this.ables.soften(p, by)) <= 0) return;
    hp[s] = Math.max(0, hp[s] - by);
    if (hp[s] > 0) return;
    this.jot('down', s);
    this.downed[s] = HP.down; this.castaways.fresh(s);
    // Whatever they carried stays where they fell, and they wake on the ship.
    p.station = STATION.DOWN;
    if (onDeck(p.frame)) p.vx = p.vz = 0;
  }
  /** Knocked out for a few seconds, then back on deck and fit to fight. Anyone left behind who asked to come back does so at once. While there is no ship to wake on, everyone waits. */
  private recover(dt: number): void {
    for (const p of this.state.players.values()) {
      if (this.state.hp[p.slot] > 0) {
        // Whoever has got aboard by themselves in the meantime is not moved.
        if (this.castaways.returns(p.slot)) { if (onDeck(p.frame)) this.castaways.fresh(p.slot); else this.home(p); }
        continue;
      }
      p.station = STATION.DOWN;
      if ((this.downed[p.slot] -= dt) > 0) continue;
      this.wake(p);
    }
  }
  /** Back on the deck of our own ship, never of one we have taken, no fitter than they were. What they carried stays where they let go of it. */
  private home(p: PlayerSchema): void { this.diving.fresh(p.slot); this.castaways.fresh(p.slot); this.placeOnDeck(p); }
  /** One we had taken has gone down: whoever of us was aboard her is back on our own ship. With ours under water too they swim, and wake on the next. */
  private sunkUnder(f: Foe): void {
    if (this.sim.flood >= 1) return;
    for (const p of this.state.players.values()) if (!p.bot && p.frame === f.frame && this.state.hp[p.slot] > 0) { this.whisper(p, 'prize-sunk'); this.home(p); }
  }
  /** On deck, rested and with a full breath, wherever they were. */
  private wake(p: PlayerSchema): void {
    this.state.hp[p.slot] = HP.full;
    this.downed[p.slot] = 0;
    this.diving.fresh(p.slot); this.castaways.fresh(p.slot);
    this.placeOnDeck(p);
  }
  /** The tornado has broken a ship. Her people are thrown clear, alive but hurt, and her cargo comes down in a ring about the place. */
  private wreck(f: Foe | undefined, x: number, z: number): void {
    const st = this.state, from = f ? this.hullOf(f.frame)! : this.ours, frame = f ? f.frame : FRAME.SHIP, { pose } = from;
    let n = 0;
    for (const p of st.players.values()) {
      if (p.frame !== frame) continue;
      if (p.load) this.haul.drop(p);
      // The mates wake on the next ship, as they do whenever ours is lost. So does whoever was knocked out already.
      if (!f && (p.bot || st.hp[p.slot] <= 0)) continue;
      const w = shipToWorld(pose, p.x, p.y, p.z, this.w), m = tornadoAt(st.tornado, st.t, this.ring), g = Math.atan2(w.x - m.x, w.z - m.z) + (n++ % 2 ? 1 : -1) * (0.15 + this.dice() * 0.35);
      this.goSwimming(p, from, w, w.y - this.sea.height(w.x, w.z));
      p.vx = Math.sin(g) * 9; p.vz = Math.cos(g) * 9; p.vy = 3.5;
      this.ables.moved(p); this.castaways.fresh(p.slot);
      const hp = st.hp[p.slot], by = Math.min(TORNADO.harm, hp - TORNADO.leaves);
      if (hp > 0 && by > 0) this.hurt(p, by);
    }
    const fell = this.haul.scatter(f?.id, pose, () => ringSpot(x, z, this.dice, this.ring));
    this.tell('broke', { t: st.t, ship: f ? f.id + 1 : 0, x, y: pose.y, z, fell });
    if (f) { f.flood = 2; this.tell('news', 'tornado-broke-foe'); return; }
    this.lost = true; this.sim.flood = 2;
    this.tell('news', 'tornado-broke');
  }
  private ring = { x: 0, z: 0 };
  /**
   * The ship is lost, and goes under with whoever stays aboard. Anyone may swim out as soon as their head is under, or go
   * over the side before that. When she is gone the next one is waiting somewhere else, and `Castaways` says who wakes on her.
   */
  private goDown(): void {
    const s = this.sim, crew = this.state.players;
    if (!this.lost) { this.lost = true; this.tell('news', 'sunk'); }
    s.pace = 0; s.sail = Math.max(0, s.sail - 0.005);
    if (s.flood > 1.35) this.haul.founder(this.pose);
    if (s.flood < 2) return;
    this.lost = false;
    const stay: PlayerSchema[] = [], wake: PlayerSchema[] = [];
    for (const p of crew.values()) (this.castaways.wakes(p, this.state.hp[p.slot]) ? wake : stay).push(p);
    // What they carried is lost where they were, not taken along.
    for (const p of wake) if (p.load) this.haul.drop(p);
    this.haul.founder(this.pose);
    const at = stay.map((p) => (onFoe(p.frame) ? this.battle.foes[foeOf(p.frame)] : { x: p.x, z: p.z }));
    Object.assign(s, freshShip(), nextBerth(s, at, [...this.battle.foes.filter((f) => f.is !== FOE.NONE), ...(this.state.tornado.from ? [tornadoAt(this.state.tornado, this.state.t, { x: 0, z: 0 })] : [])], Math.random), { anchor: 0 });
    this.haulTo = undefined;
    this.battle.patchAll();
    this.haul.fitOut();
    if (this.state.next) this.refit(this.state.next);
    this.bo.rest(s);
    shipPose(this.ship, s, 0, this.sea, this.pose);
    for (const p of wake) this.wake(p);
    const bo = crew.get('bo');
    if (bo) this.toWheel(bo);
    // Swimmers he goes to by himself. Someone ashore he comes to as if they had called him.
    const ashore = stay.find((p) => p.frame === FRAME.LAND), isle = ashore && islandAt(ashore.x, ashore.z);
    if (isle && !stay.some((p) => p.frame === FRAME.WATER)) this.bo.go(isle, true);
    this.tell('news', 'new-ship');
  }
  /** Out of a ship that is going under, from wherever they are in her. She no longer holds anybody in. */
  private swimOut(p: PlayerSchema): void {
    if (!onShip(p.frame)) return;
    const w = shipToWorld(this.pose, p.x, p.y, p.z, this.w), level = this.sea.height(w.x, w.z);
    if (w.y + HEAD > level) return;
    p.frame = FRAME.WATER; p.station = STATION.NONE;
    p.x = w.x; p.y = waterY(Math.max(w.y, seaBed(w.x, w.z)), level); p.z = w.z;
    p.vx = p.vz = 0; p.vy = 1; p.grounded = false;
    if (isBucket(p.load)) p.load = LOAD.NONE;
    this.diving.fresh(p.slot); this.ables.moved(p);
  }
  /** She sails off with nobody of ours: over her rail with them, on the side where our ship lies, and clear of her planks. */
  private putOff(f: Foe): void {
    const hers = this.hullOf(f.frame); if (!hers) return;
    const side = Math.sign(worldToShip(f.pose, this.pose.x, 0, this.pose.z, this.v).x) || 1;
    for (const p of this.state.players.values()) if (p.frame === f.frame) { const w = shipToWorld(f.pose, side * (hullHalfWidth(hers.def, p.z) + 1.5), 0, p.z, this.w); this.goSwimming(p, hers, w, waterY(0, 0)); }
  }
  private lost = false;
  /** Blows aimed at the crew, held until each has seen theirs. */
  private blows = new Blows((p, by) => this.hurt(p, by), (p) => this.hullOf(p.frame)?.pose.heading ?? 0,
    (p, b, how) => { if (how) this.broadcast('met', { t: this.state.t, slot: p.slot, how, heavy: !!b.heavy }); });

  private use(p: PlayerSchema): void {
    const h = this.haul.handyFor(p, this.pose, this.sea);
    if (h.act === 'climb') {
      const l = this.toShip(p), at = h.ladder!;
      p.frame = FRAME.SHIP;
      p.x = l.x; p.y = l.y; p.z = l.z;
      p.vx = p.vy = p.vz = 0;
      p.station = at.id;
      return;
    }
    if (h.act === 'ashore') {
      return hopAshore(this.pose, p, h.ladder!.side);
    }
    if (h.act === 'rescue') return this.castaways.arm(p.slot);
    // Afloat, what they let go of would be the next thing within reach: so they go back at once. Ashore it lies where it is put, and walking off comes first.
    if (h.act === 'drop' && p.frame === FRAME.WATER && leftBehind(p.frame, Math.hypot(p.x - this.pose.x, p.z - this.pose.z), this.sim.flood)) this.castaways.arm(p.slot);
    if (h.act === 'bucket' || h.act === 'fill' || h.act === 'throw' || h.act === 'hang') return this.bail(p, h.act);
    if (h.act !== 'station') { const no = this.haul.use(p, h, this.pose); if (no) this.whisper(p, no); return; }
    const s = h.station!, hers = onFoe(p.frame) ? this.battle.foes[foeOf(p.frame)] : undefined;
    if (hers) this.battle.claim(hers);
    // The anchor is one press, up or down, and nobody stays at it.
    if (s.id === STATION.CAPSTAN) {
      // A mate's press does what he came for and nothing else: one that crosses a person's must not undo it.
      if (p.bot) this.weigh(this.bo.landing(this.ship, this.sim) ? 1 : 0); else this.haulAnchor(p);
      return;
    }
    if (!isClimbing(s.id)) for (const o of this.state.players.values()) if (o.station === s.id && o !== p && o.frame === p.frame) {
      // A mate makes room for a person.
      if (!o.bot || p.bot) return;
      o.station = STATION.NONE;
      this.brains.bumped(o, p);
    }
    if (isBucket(p.load)) p.load = LOAD.NONE;
    p.station = s.id;
    const ship = hers ?? this.sim;
    p.ctl = s.id === STATION.HELM ? ship.wheel : ship.sail;
    p.ctl2 = s.id === STATION.HELM ? 0 : ship.trim;
  }

  /** One press on the bucket: off its hook, full, over the side, or back again. */
  private bail(p: PlayerSchema, act: 'bucket' | 'fill' | 'throw' | 'hang'): void {
    p.load = act === 'hang' ? LOAD.NONE : act === 'fill' ? LOAD.BUCKET_FULL : LOAD.BUCKET;
    if (act !== 'throw') return;
    this.haul.threw[p.slot] = this.state.t;
    // Bailing a dry ship is no help to anybody.
    if (this.sim.flood > 0.05 && this.sim.flood < 1) this.ables.ults.charge(p.slot, CHARGE.bucket);
    if (this.sim.flood < 1) this.sim.flood = Math.max(0, this.sim.flood - BAIL.bucket / this.ship.roomy);
    this.broadcast('bail', { t: this.state.t, slot: p.slot, x: p.x, y: p.y, z: p.z, yaw: p.yaw });
  }

  private applyStation(p: PlayerSchema): void {
    const s = onFoe(p.frame) ? this.battle.foes[foeOf(p.frame)] : this.sim;
    if (p.station === STATION.HELM) { s.wheel = p.ctl; s.pace = p.ctl2; }
    else if (p.station === STATION.SAIL) {
      s.sail = p.ctl; s.trim = p.ctl2;
    }
  }

  /** Where the anchor is on its way to, 0 up or 1 down, or undefined when it is there. */
  private haulTo: number | undefined;
  private weigh(to: number): void { if (this.sim.flood < 1) this.haulTo = to; }
  /** A person's own press. Once they have raised it, it stays up: whoever was bringing her in for the night leaves off. */
  private haulAnchor(p: PlayerSchema): void {
    if (onFoe(p.frame)) { const f = this.battle.foes[foeOf(p.frame)], up = (f.haulTo ?? f.anchor) > 0.5; f.braced = !up; f.haulTo = up ? 0 : 1; return; }
    const up = (this.haulTo ?? this.sim.anchor) > 0.5;
    if (up && this.bo.arriving(this.ship, this.sim)) this.bo.rest(this.sim);
    this.braced = !up;
    this.weigh(up ? 0 : 1);
  }
  /** Let go with the helmsman still asking for speed: it holds until he asks afresh. */
  private braced = false;
  /** Up or down in the blink of an eye. */
  private anchor(dt: number): void {
    if (this.haulTo === undefined) return;
    this.sim.anchor = approach(this.sim.anchor, this.haulTo, 4 * dt);
    if (this.sim.anchor === this.haulTo) this.haulTo = undefined;
  }

  /** Speeding up lets the sail out and braking takes it in, unless a mate has the sail. With nobody at the wheel, Bo takes it. */
  private helm(dt: number): void {
    const s = this.sim;
    this.anchor(dt);
    let steered = false, person = false, trimmed = false;
    for (const p of this.state.players.values()) {
      if (!onShip(p.frame)) continue;
      if (p.station === STATION.HELM) {
        steered = true; person ||= !p.bot;
        // Asked to sail with the anchor down, up it comes by itself.
        if (s.pace <= 0.5) this.braced = false;
        if (!p.bot && s.pace > 0.5 && !this.braced && s.anchor > 0.5 && this.haulTo === undefined) this.weigh(0);
      }
      else if (p.station === STATION.SAIL) trimmed = true;
    }
    this.state.mate = this.brains.doing >= 0 && s.flood < 1 ? this.brains.doing : s.flood < 1 ? this.brains.shown() : MATE.WAITING;
    if (person) this.bo.rest(s);
    else if (s.flood >= 1) { /* nobody steers a wreck */ }
    else if (this.testPace) { s.pace = this.testPace; this.bo.rest(s); }
    else if (!steered) {
      // With nobody at the wheel she runs on by herself, or is hauled in beside a pier.
      // A mate who leaves it in a fight lashes the wheel first, so she keeps her way and her course while the sea ahead is clear.
      if (!(this.brains.free && this.brains.foe && this.bo.duelling && s.anchor < 0.02 && this.brains.clearAhead(7))) s.pace = 0;
      // Below for a moment, and she we are after lies behind us: he takes the way off her first, or she sails on the wrong way.
      const { prey } = this.brains;
      if (this.brains.chasing && s.speed > 0.5 && Math.abs(wrapAngle(Math.atan2(prey!.x - s.x, prey!.z - s.z) - s.heading)) > 1.2) s.pace = -1;
      s.wheel = approach(s.wheel, 0, dt);
      if (this.bo.told === 'go' && this.bo.docking(this.ship, s, dt, false)) this.state.mate = MATE.MOORING;
    }
    this.state.bound = this.bo.bound ? this.bo.bound.id + 1 : 0;
    const { place } = this.bo; this.state.toX = place ? Math.round(place.x) || 1 : 0; this.state.toZ = place ? Math.round(place.z) : 0;
    // Anchor dropped close to a berth: she is hauled the rest of the way in.
    if (s.anchor > 0.6 && !this.bo.bound && s.speed < 3 && s.flood < 1) { const isle = berthNear(this.ship, s); if (isle) warp(this.ship, s, isle, dt); }
    if (!trimmed && s.anchor < 0.6) {
      if (s.pace > 0.1) s.sail = approach(s.sail, 1, HELM_SAIL.out * dt);
      else if (s.pace < -0.1) s.sail = approach(s.sail, 0, HELM_SAIL.in * dt);
    }
  }

  /** Anyone in the water, or wading, who comes up against the hull and wants to go up takes hold of it. The climb itself is in the shared step. */
  private grab(p: PlayerSchema): boolean {
    const i = p.slot * 3;
    if (this.loose[p.slot] > 0 || this.wish[i + 2] < 0 || (p.frame === FRAME.LAND && p.y > 0.2) || this.state.hp[p.slot] <= 0) return false;
    for (const h of this.decks) if (this.afloat(h) && takeHold(p, h, this.toShip(p, h.pose), this.wish[i], this.wish[i + 1], this.wish[i + 2] > 0)) return true;
    return false;
  }
  /** A line has been thrown to them: hauled in hand over hand, and then up her side like anybody who takes hold of it. */
  private haulIn(p: PlayerSchema, dt: number): void {
    if (!(this.lines[p.slot] > 0) || p.frame !== FRAME.WATER) return;
    this.lines[p.slot] -= dt;
    if (this.sim.flood >= 1) return;
    const l = this.toShip(p), side = l.x < 0 ? -1 : 1, z = clamp(l.z, this.ship.stern + 1.5, this.ship.bow - 3), x = side * hullHalfWidth(this.ship, z);
    if (grabsHull(this.ship, l, -side, 0, true)) {
      p.frame = FRAME.SHIP; p.x = l.x; p.y = l.y; p.z = l.z; p.vx = p.vy = p.vz = 0; p.grounded = false;
      // Someone out cold is laid on the deck. Anyone else climbs.
      if (this.state.hp[p.slot] <= 0) { this.placeOnDeck(p); p.station = STATION.DOWN; } else p.station = STATION.CLIMB_HULL;
      return;
    }
    const w = shipToWorld(this.pose, x, l.y, z, this.w), dx = w.x - p.x, dz = w.z - p.z, far = Math.hypot(dx, dz) || 1, by = Math.min(far, 0.055);
    p.x += dx / far * by; p.z += dz / far * by;
    if (p.y < PLAYER.float) p.y += Math.min(0.03, PLAYER.float - p.y);
  }
  /** Helped up where they fell, not as fit as after a rest aboard. */
  private raise(p: PlayerSchema): void {
    if (this.state.hp[p.slot] > 0) return;
    this.state.hp[p.slot] = HP.full / 2; this.downed[p.slot] = 0;
    p.station = STATION.NONE;
  }

  private toShip(p: PlayerSchema, pose = this.pose): Vec3 {
    return worldToShip(pose, p.x, p.frame === FRAME.WATER ? worldY(p.y, this.sea.height(p.x, p.z)) : p.y, p.z, this.v);
  }
  private hullOf(frame: number): Hull | undefined { return onShip(frame) ? this.ours : this.hers[foeOf(frame)]; }
  /** Every deck there could be. */
  private get decks(): Hull[] { return this.all ??= [this.ours, ...this.hers]; }
  private all: Hull[] | undefined;
  /** Is she there, and not going down? */
  private afloat(h: Hull): boolean { return h.sim.flood < 1 && (h === this.ours || (h.sim as Foe).boardable); }

  /** Only the server moves someone between the two ships, the water and the shore. */
  private changeFrame(p: PlayerSchema, dt: number): void {
    const d = this.ship, from = this.hullOf(p.frame);
    // On Rook's rope they are nobody's until it lets go, unless what it hangs from goes down.
    if (p.station === STATION.ROPE && (!from || this.afloat(from) || from === this.ours)) return;
    if (from) {
      // The raider goes down, or is gone, from under whoever is aboard her: once they are chest deep they are swimming.
      const hers = from !== this.ours, sinks = hers && !this.afloat(from);
      if (isClimbing(p.station) && !sinks) return;
      const out = overside(from.def, p);
      if (!out && !sinks) return;
      const w = shipToWorld(from.pose, p.x, p.y, p.z, this.w), y = waterY(w.y, this.sea.height(w.x, w.z));
      if (sinks && (y < -0.9 || (from.sim as Foe).is === FOE.NONE)) return this.goSwimming(p, from, w, y);
      if (!out) return;
      if (this.state.hp[p.slot] > 0) for (const other of this.decks) if (other !== from && this.afloat(other) && leap(p, from, other, w)) return;
      // Over a pier or the shallows they come down on land. Otherwise they are swimming once they are wet.
      const land = landFloor(w.x, w.z, w.y) > WADE.float - ebb(w.x, w.z, this.sea.t);
      if (!land && (p.y > railTop(from.def, p.z) || y > 0.1)) return;
      this.goSwimming(p, from, w, land ? w.y : y, land);
      return;
    }
    this.loose[p.slot] -= dt;
    if (this.breach(p) || (!(p.vy > 1 && (this.ables.flung(p.slot) || (bursting(p) && p.y > -0.6))) && this.grab(p))) return;
    const low = ebb(p.x, p.z, this.sea.t);
    if (p.frame === FRAME.LAND) {
      if (p.y < -0.9 - low && landFloor(p.x, p.z, p.y) < WADE.float - low) { p.frame = FRAME.WATER; p.y = waterY(p.y, this.sea.height(p.x, p.z)); p.grounded = false; return; }
      // On a flat the sea has left you can walk right up to a ship that lies there, but not through her.
      if (low && p.y < -1) for (const h of this.decks) if (this.afloat(h)) shove(h.def, h.pose, h.sim.speed, p, 0);
      if (this.sim.flood >= 1 || p.vy > 0 || p.grounded) return;
      const l = this.toShip(p);
      if (l.z < d.stern + 0.4 || l.z > d.bow - 0.8 || Math.abs(l.x) > hullHalfWidth(d, l.z) - 0.25 || l.y < deckHeight(d, l.z) - 0.6) return;
      p.frame = FRAME.SHIP;
      p.x = l.x; p.y = l.y; p.z = l.z;
      carry(p, undefined, this.ours);
      return;
    }
    if (groundHeight(p.x, p.z) > WADE.stand - low) { p.frame = FRAME.LAND; p.y = worldY(p.y, this.sea.height(p.x, p.z)); return; }
    // Nobody is swum through by a hull, ours or hers. A foundering one lets them be.
    const level = this.sea.height(p.x, p.z);
    for (const h of this.decks) if (this.afloat(h) && !((bursting(p) || this.ables.flung(p.slot)) && p.y > h.def.deck - 0.5)) shove(h.def, h.pose, h.sim.speed, p, level);
  }
  /** Nix, or whoever Nix's spout has thrown, comes out of the sea so fast that the rail is no matter, and lands on whichever deck is there. */
  private breach(p: PlayerSchema): boolean {
    if (p.frame !== FRAME.WATER || !(bursting(p) || this.ables.flung(p.slot)) || p.y < -0.2 || this.state.hp[p.slot] <= 0) return false;
    for (const h of this.decks) if (this.afloat(h) && alight(p, h, this.toShip(p, h.pose))) return true;
    return false;
  }
  /** Off a deck and into the water, or onto the ground under it, with the way they had. */
  private goSwimming(p: PlayerSchema, from: Hull, w: Vec3, y: number, land = false): void {
    p.frame = land ? FRAME.LAND : FRAME.WATER;
    p.x = w.x; p.y = y; p.z = w.z;
    carry(p, from, undefined);
    this.loose[p.slot] = 0.5;
    if (p.station !== STATION.DOWN) p.station = STATION.NONE;
    p.grounded = false;
  }

  private syncShip(): void {
    copyShip(this.state.ship, this.sim);
    for (const f of this.battle.foes) if (f.is) { const o = this.state.foes[f.id]; copyShip(o.ship, f); if (o.hull !== f.hurts.hull) o.hull = f.hurts.hull; }
  }
}
