import {
  CHOIR, GUN, HAVEN, HOTSHOT, MEN, ISLANDS, PRIZE, HELM_SAIL, STATION, approach, RAIDER, ROCKS, SKIP, VERB, WORLD_RADIUS, ballAt, callsigns, clamp, dealAces, inRock, launch, reloadOf, shipPose, shipToWorld, shipsApart, stepFlood, stepShip, sweepShip, worldToShip,
  FOES, FOE_MEN, type Pose, type Sea, type ShipDef, type Shot, type Vec3,
} from '@dreadmates/shared';
import { BOLD, WARMS, FOE, Foe, berthFoes, freshShip, type Sim } from './foe.ts';
import { solve, type Lay } from './mate.ts';
import { safeHeading, steer } from './pilot.ts';
import type { VoyageState } from './schema.ts';
import { Ruses } from './ruses.ts';
import type { Targets } from './targets.ts';
import { veiled } from './tricks.ts';
import { Timbers } from './timbers.ts';

export { FOE, Foe, freshShip, type Sim };

/** How the enemy fights: seconds between shots from one gun, how unsteady her gunners are sideways and up and down, in radians, against a ship that holds her course in a calm (see `AIM` for the rest), and how long a loaded gun waits for its neighbour. */
export const RAID = { reload: 1.55, /** how many times as long it takes them when the fight begins, and seconds of fighting until they have found their rhythm */ cold: 4.4, warms: WARMS, /** seconds of fighting after which she no longer holds her fire while she comes in to board */ bold: BOLD, /** and how much quicker still once she comes in to finish it */ fury: 1.5, hands: [0.3, 0.65, 0.88, 1], alone: 2.2, side: 0.08, up: 0.039, /** and the same for the hands a new crew meets in their very first raid, who are new to it too */ raw: { reload: 1.7, cold: 4, side: 0.1, up: 0.05 }, patience: 4, reach: 85, traverse: 0.5, damage: 0.0086, leak: 0.00095, /** seconds of open sea before the first raid, and after each before the next comes unasked: about one a voyage, since word of a chest brings one whatever the clock says. The fights are even, so more of them cost a player alone the ship too often */ wait: 75, again: 150, /** what a whole crew on its feet is worth beside a sound side, when it is asked who is worse off */ men: 0.4, /** chests one person must have sold before they come in pairs; two people or more need none. And how often they then do, by how many people are aboard: never the first raid of a voyage. One person alone meets two of them seldom, and never twice running: about one raid in seven */ pair: 1, two: [0, 0.17, 0.6, 0.7, 0.75], lost: 230, /** seconds they fight before it is asked who is worse off. If she is, she runs for good and throws her cargo over. If we are, she comes in for `ends` more to finish it, and then takes what we have and lets us go. And after which it is over whatever happens */ weary: 270, ends: 60, over: 340, /** seconds a ship with nobody left alive drifts before she counts as taken */ empty: 20, /** seconds we must have lain still in an island's water to have put in there */ berth: 4, /** and seconds she may take over it */ linger: 90,
  /** How hard she is, 1 being a fair match for one good hand and a mate: before the first chest is sold, so much more for each one, at most, so much less for the first of each voyage, so much harder by how many people are aboard, and each of a pair as a share of one alone. */ green: 0.8, chest: 0.1, hardest: 1.3, first: 0.1, /** but for those after the very first of all, who have less to make up for, this much more */ next: 0.04, crew: [1, 1, 1.12, 1.22, 1.3], /** how much better still her gunners are, and how much oftener her heroes have their powers, by how many people are aboard. Her timbers are no stouter for it */ skill: [1, 1.7, 4.6, 4.7, 4.2], /** and how much for two together and how many people they meet */ both: [0, 1, 1.4, 1.7, 1.35], /** and for the first of two against one person alone. She is no weaker than any other either, for the second hangs back */ leads: 1.6, /** chests sold before a captain may have a trick of his own, and how many of them then do */ wily: 2, trick: 0.6, each: 0.8, /** and how sound we may still be when she lets a crew go who have never sold a chest, and how deep in water */ mercy: 0.2, awash: 0.6 };

/** What spoils her gunners' aim, each as so much more unsteadiness on top of 1: the first broadside, sent to find the range; a ship that turns, or gains or loses way, as hard as `turn` in radians a second or `way` in metres a second squared, felt for about `lag` seconds; the worst of storms, over and above what her own rolling does to it; and a gunner hit in the last `RAIDERS.sore` seconds. */
export const AIM = { ranging: 5, broadside: 2, swerve: 1, turn: 0.16, way: 1.2, lag: 1.2, sea: 0.15, sore: 1, blind: 5 };
/** A click this many seconds before a gun is loaded still counts, and the wait is added to the next. The crew's own clocks run a little apart from ours. */
const EARLY = 0.12;

/** What a cannonball does to anything in `targets`, and how near it must pass. */
const BALL = { harm: 100, radius: 0.3 } as const;

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });

/** A ball in the air, how long it has been there, how many more times it can skip off the sea, whether it has, the crew slot who fired it, or -1, how hard it sets fire to a raider: 0 for cold iron, and whether nobody aboard her knew where it came from. */
export type Flying = Shot & { age: number; skips: number; hopped: boolean; by: number; heat: number; sly?: boolean };
const shotOf = ({ id, ship, gun, t, x, y, z, vx, vy, vz }: Flying): Shot => ({ id, ship, gun, t, x, y, z, vx, vy, vz });

/** Shots, holes, flooding and the raiders. The room owns the crew and their ship, and calls in here once a step. */
export class Battle {
  /** The raiders there can be. Ask `about` for those that are fighting us now. */
  readonly foes: readonly Foe[];
  /** Seconds until the next raid, or Infinity for none. */
  next = RAID.wait;
  /** Tests hold the enemy's fire. */
  holdFire = false;
  /** How hard our ship is to lead just now, 0 to 1, and how fast she was going a step ago. */
  private swerve = 0; private pace = 0;
  /** Our ship is close to an island. No raider turns up there. Those about already leave us only once we have put in: see `berthed`. */
  haven = false; private lain = 0;
  /** The whirlpool has our ship, so for this step her pumps throw nothing out. */
  swamped = false;
  /** At anchor, at a berth or lying still in an island's water. Sailing past one saves nobody. */
  get berthed(): boolean { return this.haven && this.lain >= RAID.berth; }
  /** One of them throws her cargo over. The room knows what she carries. */
  drops: (f: Foe) => void = () => {};
  /** She has beaten us. Whoever of ours is aboard her is put off, and she helps herself in our hold: what she took, one number a piece. */
  robs: (f: Foe) => number[] = () => [];
  /** What else our balls can strike, besides ships. The room fills it. */
  targets: Targets[] = [];
  /** Something stands between our side and this ball: it has been stopped, and has hurt nothing. */
  shield: (s: Shot, at: Vec3) => boolean = () => false;
  /** One that we sailed as our own goes down under those aboard her. */
  founders: (f: Foe) => void = () => {};
  /** Somebody may have this raider on a line. Called once a step, before she is laid on the waves. */
  tug: (f: Foe, dt: number) => void = () => {};
  /** The tornado may have hold of her. Called once she has been stepped, in place of anything else that would move her. */
  hoist: (f: Foe) => void = () => {};
  /** Something may throw her up out of the sea. Called when she has been laid on the waves. */
  toss: (f: Foe) => void = () => {};
  /** A ball that `slot` fired has gone home in a raider. */
  home(slot: number, f: Foe): void { for (const fn of this.homes) fn(slot, f); }
  /** Who wants to know of that, and who wants to know that one of our own guns has gone off, whoever touched it off (-1 for nobody). */
  readonly homes: ((slot: number, f: Foe) => void)[] = [];
  readonly fired: ((slot: number) => void)[] = [];
  /** Asked about every ball in the air, each step, before anything it might strike. `spent` ends it there. One that is `bent` goes on from there as `turned` has left it. */
  readonly wards: ((s: Flying, from: Vec3, to: Vec3) => 'spent' | 'bent' | undefined)[] = [];
  /** What the raiders are being fooled by. */
  readonly ruses: Ruses;
  /** A red-hot ball has come through our side here, in our ship's space. */
  singe: (at: Vec3) => void = () => {};
  private shots: Flying[] = [];
  private ids = 0;
  /** Tests pass a seeded one, so a fight is the same every time. */
  private random: () => number;
  private loaded: number[];
  private p = vec(); private q = vec(); private o = vec();
  private aim: Lay = { traverse: 0, lift: 0, range: 0 };
  private st: VoyageState;
  private def: ShipDef;
  private send: (type: string, m: unknown) => void;
  /** Someone near a blast, in our ship's own space. */
  private onBlast: (at: Vec3) => void;

  constructor(st: VoyageState, def: ShipDef, send: (type: string, m: unknown) => void, onBlast: (at: Vec3) => void, random: () => number = Math.random) {
    this.random = random;
    this.st = st; this.def = def; this.send = send; this.onBlast = onBlast;
    this.loaded = def.cannons.map(() => 0);
    this.timbers = new Timbers(st, def, random);
    berthFoes(st);
    this.ruses = new Ruses(st);
    this.foes = Array.from({ length: FOES }, (_, i) => new Foe(st, i, this.ruses));
    this.foes.forEach((f) => { f.aces.wets = (s) => { this.drown(s); }; f.aces.edge = (prey) => this.edge(f, prey); f.aces.loads = () => this.loaded.filter((n) => n < 1).length / this.loaded.length; f.aces.stage = f.tricks.stage = this.foes[0].aces.stage; });
  }
  /** Is any raider there at all, in whatever state? */
  get any(): boolean { return this.foes.some((f) => f.is !== FOE.NONE); }
  /** Is there one who keeps the next away? Not one that we have taken and sail ourselves. */
  private get busy(): boolean { return this.foes.some((f) => f.is !== FOE.NONE && !f.kept); }
  private fighting: Foe[] = [];
  /** The raiders fighting us now. The list is used again at the next call. */
  about(): readonly Foe[] { this.fighting.length = 0; if (!this.spared) for (const f of this.foes) if (f.sailing) this.fighting.push(f); return this.fighting; }
  /** The raider nearest to a point, of those `fit` to be asked about. */
  nearest(at: { x: number; z: number }, fit: (f: Foe) => boolean = (f) => f.is !== FOE.NONE): Foe | undefined {
    let best: Foe | undefined, near = Infinity;
    for (const f of this.foes) { if (!fit(f)) continue; const far = Math.hypot(f.x - at.x, f.z - at.z); if (far < near) { near = far; best = f; } }
    return best;
  }

  /** Is this gun loaded, or as good as? */
  ready(gun: number): boolean { return this.loaded[gun] <= EARLY; }
  /** Our own ship's side, and what is wrong with it. */
  readonly timbers: Timbers;
  get openHoles(): number { return this.timbers.open; }

  /** Fire one of the crew's guns, if it is loaded and the ship still floats. `lay` is as `layOf` gives it. True if it went off. */
  fire(gun: number, traverse: number, lay: number, pose: Pose, ship: Sim, skips = 0, by = -1): boolean {
    if (this.loaded[gun] > EARLY || ship.flood >= 1) return false;
    this.loaded[gun] += reloadOf(this.def.cannons[gun]);
    const s = this.shot(0, gun);
    s.skips = skips; s.by = by; s.sly = this.ruses.ambush?.();
    launch(this.def, pose, gun, traverse, lay, ship.speed, s);
    this.loose(s);
    for (const fn of this.fired) fn(by);
    return true;
  }
  /** A gun of ours goes off by itself, loaded or not, with a red-hot ball. Gives the ball's number. */
  sing(gun: number, traverse: number, lift: number, pose: Pose, ship: Sim, skips: number, by: number, heat: number): number {
    const s = this.shot(0, gun);
    s.skips = skips; s.by = by; s.heat = heat;
    launch(this.def, pose, gun, traverse, lift, ship.speed, s);
    this.loose(s);
    return s.id;
  }
  /** One of us fires a gun of hers, a ship we have taken. */
  fireHers(f: Foe, gun: number, traverse: number, lay: number, by: number): boolean {
    if (!f.ours || f.guns[gun] > EARLY || f.flood >= 1) return false;
    f.guns[gun] += reloadOf(RAIDER.cannons[gun]);
    const s = this.shot(f.id + 1, gun);
    s.by = by;
    launch(RAIDER, f.pose, gun, traverse, lay, f.speed, s);
    this.loose(s);
    return true;
  }
  private shot(ship: number, gun: number): Flying { return { id: ++this.ids, ship, gun, t: this.st.t, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, skips: 0, hopped: false, by: -1, heat: 0 }; }
  private loose(s: Flying): void {
    this.shots.push(s);
    this.send('fire', s.ship && s.heat ? { ...shotOf(s), hot: 1 } : shotOf(s));
  }

  /** So much more water in her, 1 being all she can take. */
  flooding(f: Foe, by: number): void { if (f.flood < 1) f.flood = Math.min(1, f.flood + by); }
  /** What has been laid on her, before she moves: how fast she still gathers way, and where she is dragged. */
  private suffer(f: Foe, dt: number): void {
    const k = f.plights, hold = k.on(0, VERB.HOLD), burn = k.on(0, VERB.BURN), a = this.st.foes[f.id].ship;
    k.step(dt);
    if (hold) { f.pace = 0; f.wheel -= f.wheel * hold; f.speed *= Math.exp(-12 * hold * dt); }
    if (burn) this.flooding(f, burn / 1000 * dt);
    if (k.drift(0, f.x, f.z, this.drag, 6)) { f.x += this.drag.x * dt; f.z += this.drag.z * dt; }
    const bits = k.bits(0);
    if (a.plight !== bits) a.plight = bits;
  }
  private drag = { x: 0, z: 0 };

  /** Gunpowder has gone up against a raider's side: a whole keg, or a share of one. */
  batter(f: Foe, share = 1): void { if (f.flood >= 1) return; for (let i = 0; i < Math.round(4 * share); i++) f.hurts.strike(f.side * RAIDER.beam, (i - 1.5) * 1.6, 1); f.flood = Math.min(1, f.flood + 0.4 * share); }

  /** Open a hole in our own ship. */
  breach(x: number, z: number, size?: number): void { this.timbers.breach(x, z, size); }
  patchAll(): void { this.timbers.renew(); }
  /** Another ship for the crew, with the old one's hurts. */
  carry(was: ShipDef['hold']): void { this.timbers.carry(was); }

  step(ours: Sim, pose: Pose, sea: Sea, dt: number): void {
    for (let i = 0; i < this.loaded.length; i++) this.loaded[i] = Math.max(0, this.loaded[i] - dt);
    const wet = ours.flood + (ours.flood < 1 ? this.timbers.gush : 0), next = stepFlood(wet, this.timbers.leaking, dt, this.def.roomy);
    ours.flood = this.swamped ? Math.max(wet, next) : next; this.swamped = false;
    this.timbers.gush = 0;
    if (ours.flood >= 1) this.sore = true;
    this.lain = !this.haven ? 0 : ours.anchor > 0.6 ? RAID.berth : ours.speed < 1.5 ? this.lain + dt : 0;

    if (!this.busy) {
      // They only come for a ship that is out sailing.
      if (ours.anchor < 0.6 && ours.flood < 1 && !this.haven) this.next -= dt;
      if (this.next <= 0 && !this.haven) this.raid(this.foes.find((f) => f.kept) ?? ours);
    }
    if (this.any) {
      this.mood(ours);
      for (const f of this.foes) if (f.is !== FOE.NONE) this.sail(f, ours, pose, sea, dt);
      const [a, b] = this.foes;
      if (a.is && b.is && a.flood < 1 && b.flood < 1) shipsApart(RAIDER, a, RAIDER, b);
    }
    this.fly(ours, pose, sea, dt);
    const now = Math.min(1, Math.abs(ours.turn) / AIM.turn + Math.abs(ours.speed - this.pace) / dt / AIM.way); this.pace = ours.speed;
    this.swerve += (now - this.swerve) * Math.min(1, dt / AIM.lag);
  }

  /** One step of one raider. */
  private sail(f: Foe, ours: Sim, pose: Pose, sea: Sea, dt: number): void {
    const { st } = this;
    const prey = this.prey(f, ours);
    if (f.ours && f.is === FOE.TAKEN) this.handled(f, dt); else this.command(f, prey, prey === ours ? pose : (prey as Foe).pose, dt);
    f.tricks.step(ours, this.def, pose, this.spared || f.fled || ours.flood >= 1, this.send, dt);
    f.aces.step(ours, this.def, pose, this.spared || f.fled || ours.flood >= 1 || this.holdFire, this.send, dt, prey);
    this.withdraw(f, prey, dt);
    this.suffer(f, dt);
    f.flood = f.flood < 1 ? Math.min(1, f.flood + (f.is === FOE.TAKEN && !f.kept ? 0 : f.hurts.leaking * RAID.leak * dt)) : stepFlood(f.flood, 1, dt);
    stepShip(RAIDER, f, st.t, st.storm, dt);
    if (f.flood < 1 && ours.flood < 1) shipsApart(this.def, ours, RAIDER, f);
    this.tug(f, dt); this.hoist(f);
    shipPose(RAIDER, f, f.turn, sea, f.pose);
    this.toss(f);
    // Kept, her own pumps keep her dry, or nearly. Given up, she has as long as any other.
    if (f.kept) { f.held = 0; if (f.flood < 1) f.flood = Math.max(0, f.flood - PRIZE.pump * dt); }
    else if (f.is === FOE.TAKEN && (f.held += dt) > PRIZE.rest) f.flood = Math.min(1, f.flood + PRIZE.fill * dt);
    if (f.flood >= 1 && f.is !== FOE.SINKING) { if (f.is === FOE.SAILING) this.send('news', 'foe-sunk'); const mine = f.ours; f.is = FOE.SINKING; f.ours = f.kept = false; if (mine) this.founders(f); }
    if (f.flood >= 2) this.gone(f, RAID.again);
  }

  /** They give up on a ship in harbour, and are done with one they have sunk. */
  private mood(ours: Sim): void {
    if (!this.foes.some((f) => f.sailing)) return;
    const { berthed } = this;
    if (berthed && !this.leaving) this.send('news', 'foe-leaves');
    this.leaving = berthed;
    if (ours.flood >= 1) this.done = true;
    else if (!this.done && !this.begged && this.st.voyage === 0 && this.st.hull < RAID.mercy && ours.flood > RAID.awash) { this.done = true; this.send('news', 'foe-spares'); }
  }
  /** One that has given us up sails off, and is forgotten once she is well away. */
  private withdraw(f: Foe, ours: Sim, dt: number): void {
    // While the tornado has her she goes nowhere.
    if (!f.sailing || this.st.tornado?.held === f.id + 2) return;
    const far = Math.hypot(f.x - ours.x, f.z - ours.z);
    // Nobody fights for ever. Once it has begun the time runs on, however far apart two crippled ships have drifted.
    if (far < RAID.lost || f.fought > 0) f.fought += dt;
    if (!f.fled && !this.spared && f.fought > RAID.weary) {
      const late = f.fought > RAID.over, among = f.boarded || !!f.crew?.aboard;
      if (!f.judged && !among) { f.judged = true; f.last = !f.raw && far < RAID.lost && this.better(f, ours); if (f.last) this.send('news', 'foe-last'); else this.runs(f, far); }
      // Swords settle it where men stand on each other's decks, but not for ever.
      else if (late || f.last && !among && f.fought > RAID.weary + RAID.ends) this.over(f, ours, far);
    }
    // She runs, but with us still on her deck: she gets nowhere, and strikes in the end.
    if (f.fled && f.boarded && !this.done && f.fought > RAID.over) this.strike(f);
    f.away = this.spared || f.fled || far > RAID.lost * 1.6 ? f.away + dt : 0;
    // Not with some of us still aboard.
    if (f.away && !f.boarded && (f.away > RAID.linger || far > RAID.lost && (this.spared || f.fled))) this.gone(f, RAID.again);
  }
  /** Whom she has already lost gets nothing for keeping away from her. */
  private runs(f: Foe, far: number): void { f.fled = true; f.last = false; if (far < RAID.lost) { this.send('news', 'foe-flees'); this.drops(f); } else this.send('news', 'foe-slips'); }
  /** Has she more left than we have: of her side, dry below, and of hands on their feet? */
  private better(f: Foe, ours: Sim): boolean { return this.edge(f, ours) > 0; }
  /** By how much. */
  private edge(f: Foe, ours: Sim): number {
    let all = 0, up = 0, hers = 0; for (const p of this.st.players?.values() ?? []) { all++; if (this.st.hp[p.slot] > 0) up++; }
    for (let i = 0; i < FOE_MEN; i++) if (f.crew?.up(i)) hers++;
    return f.hurts.hull - f.flood + RAID.men * hers / FOE_MEN - (ours instanceof Foe ? ours.hurts.hull : this.st.hull) + ours.flood - RAID.men * up / Math.max(1, all);
  }
  /** Time is up. */
  private over(f: Foe, ours: Sim, far: number): void {
    if (f.raw || far >= RAID.lost || !this.better(f, ours)) { if (f.boarded) this.strike(f); else this.runs(f, far); return; }
    f.last = false; f.fled = this.done = true; this.send('news', ['foe-robs', ...this.robs(f)].join(':'));
  }
  private leaving = false;
  /** Our ship is lost, and their work is done. */
  private done = false; private begged = false;
  /** They had let us go, and we come after them: then it is a fight again, and they are not merciful twice. */
  provoke(): void { if (this.done) { this.done = false; this.begged = true; } }
  /** They leave us alone, and we them: in harbour, or once they have sunk a ship. */
  get spared(): boolean { return this.berthed || this.done; }

  /** `empty`: not because we stand on her deck, but because nobody is left in her. */
  strike(f: Foe, empty = false): void { f.is = FOE.TAKEN; f.held = 0; this.send('news', empty ? 'foe-empty' : 'foe-taken'); }
  /** One of us has a hand on her, and she is beaten: she is ours to sail. Her holes are stopped for good, and the next raid is counted from now, as if she were gone. */
  claim(f: Foe): void {
    if (f.ours || f.is !== FOE.TAKEN) return;
    f.ours = f.kept = true; f.haulTo = undefined; f.braced = false; f.guns.fill(0);
    for (const h of f.hurts.holes) h.open = false;
    if (!this.busy) this.next = RAID.again;
    this.send('news', 'foe-ours');
  }
  /** Her wheel, her sail and her anchor in our hands, as on our own ship. Nobody of the mates sees to them for us here. */
  private handled(f: Foe, dt: number): void {
    let aboard = false, steered = false, trimmed = false;
    for (const p of this.st.players?.values() ?? []) if (p.frame === f.frame && !p.bot && this.st.hp[p.slot] > 0) { aboard = true; steered ||= p.station === STATION.HELM; trimmed ||= p.station === STATION.SAIL; }
    f.kept = aboard;
    for (let g = 0; g < f.guns.length; g++) f.guns[g] = Math.max(0, f.guns[g] - dt);
    if (!steered) { f.pace = 0; f.wheel = approach(f.wheel, 0, dt); }
    else if (f.pace <= 0.5) f.braced = false;
    else if (!f.braced && f.anchor > 0.5 && f.haulTo === undefined) f.haulTo = 0;
    if (f.haulTo !== undefined) { f.anchor = approach(f.anchor, f.haulTo, 4 * dt); if (f.anchor === f.haulTo) f.haulTo = undefined; }
    if (!aboard) f.sail = approach(f.sail, 0, 0.3 * dt);
    else if (!trimmed && f.anchor < 0.6) { if (f.pace > 0.1) f.sail = approach(f.sail, 1, HELM_SAIL.out * dt); else if (f.pace < -0.1) f.sail = approach(f.sail, 0, HELM_SAIL.in * dt); }
  }
  /** Whom this raider is after: our ship, or the one we have taken if we sail her and she is the nearer. */
  private prey(f: Foe, ours: Sim): Sim {
    let best = ours, near = ours.flood < 1 ? Math.hypot(ours.x - f.x, ours.z - f.z) : Infinity;
    for (const o of this.foes) if (o !== f && o.kept && o.flood < 1) { const far = Math.hypot(o.x - f.x, o.z - f.z); if (far < near) { near = far; best = o; } }
    return best;
  }
  /** She is out of it. The next raid is counted from when the last of them is. */
  gone(f: Foe, wait: number): void { f.is = FOE.NONE; f.ours = f.kept = false; if (!this.busy) this.next = wait; }

  /** People aboard, without the mates the machine plays: 1 to 4. */
  get people(): number { let n = 0; for (const p of this.st.players?.values() ?? []) if (!p.bot) n++; return clamp(n, 1, 4); }
  /** Whether they may hunt in a pair: never the first of a voyage, nor while one person alone has yet to sell a chest. */
  get pairs(): boolean { const v = this.st.voyage ?? 0; return this.met > 0 && this.voyage === v && (v >= RAID.pair || this.people > 1) && !(this.people === 1 && this.sore); }
  /** One person alone has just had two of them, or has lost a ship since the last raid: the next is one ship. */
  private sore = false;
  /** A raid begins: one of them, or two from either side. */
  private raid(ours: Sim): void {
    // While we sail one that we took, there is a place for one more.
    const at = this.foes.find((f) => f.is === FOE.NONE)!.id;
    const two = this.pairs && !this.any && this.random() < RAID.two[this.people], bearing = ours.heading + (this.random() - 0.5) * 2.4;
    this.sore = two;
    this.arrive(ours, 210, bearing, at, two);
    this.man(this.foes[at], []);
    if (!two) return;
    this.arrive(ours, 230, bearing + 0.7, 1);
    // Two against one person: the second has new hands, and lets the other go first.
    if (this.people === 1) { this.foes[1].shy = true; this.foes[1].season(true); }
    this.man(this.foes[1], this.foes[0].aces.heroes);
    for (const f of this.foes) { const leads = this.people === 1 && !f.shy; if (!leads) f.hard *= RAID.each; f.skill = f.shy ? 1 : leads ? RAID.leads : RAID.both[this.people]; }
  }

  /** Four heroes go aboard her, none that anybody in our crew plays. */
  private man(f: Foe, taken: readonly number[]): void { f.aces.deal(dealAces([...(this.st.players?.values() ?? [])].map((p) => p.hero), taken, this.random), this.maiden || f.shy); }

  /** How hard the next is: by the chests we have sold, whether she is the first since the last of them, and how many people are aboard to meet her. */
  hardness(voyage: number, first: boolean): number { return (Math.min(RAID.hardest, RAID.green + RAID.chest * voyage + (voyage || first ? 0 : RAID.next)) - (first ? RAID.first : 0)) * RAID.crew[this.people]; }
  /** Raiders met since the last chest was sold, and how many had been sold then. */
  private met = 0; private voyage = -1;
  /** Is this the very first raid a new crew ever meets? */
  private get maiden(): boolean { return this.voyage === 0 && this.met <= 1; }

  /** Turn up over the horizon, clear of the rocks. */
  arrive(ours: Sim, far = 210, bearing = ours.heading + (this.random() - 0.5) * 2.4, id = 0, quiet = false): void {
    let x = 0, z = 0;
    for (let i = 0; i < 12; i++) {
      x = ours.x + Math.sin(bearing + i * 0.5) * far; z = ours.z + Math.cos(bearing + i * 0.5) * far;
      if (Math.hypot(x, z) < WORLD_RADIUS - 40 && !ROCKS.some((r) => Math.hypot(r.x - x, r.z - z) < r.r + 25) && !ISLANDS.some((i) => Math.hypot(i.x - x, i.z - z) < i.r + HAVEN + 25)) break;
    }
    const f = this.foes[id], first = id === 0 || this.foes[0].kept;
    if (!this.busy) this.leaving = this.done = this.begged = false;
    f.fit({ x, z, heading: Math.atan2(ours.x - x, ours.z - z), anchor: 0, sail: 1, speed: 6, pace: 1 });
    f.is = FOE.SAILING; f.men = MEN.all;
    f.crew?.muster(); f.aces.deal([]);
    this.st.foes[id].called = callsigns(FOE_MEN, [...[...(this.st.players?.values() ?? [])].map((p) => p.name), ...this.foes.flatMap((o) => (o !== f && o.is ? this.st.foes[o.id].called.split(' ') : []))], Math.random).join(' ');
    this.next = Infinity;
    if (first) { this.met = this.voyage === (this.st.voyage ?? 0) ? this.met + 1 : 1; this.voyage = this.st.voyage ?? 0; }
    f.hard = this.hardness(this.voyage, this.met <= 1); f.skill = this.maiden ? 1 : RAID.skill[this.people]; f.season(this.maiden);
    // Never the first of a voyage, and never both of a pair.
    f.tricks.deal(first && this.voyage >= RAID.wily && this.met > 1 && this.random() < RAID.trick ? 1 + Math.floor(this.random() * 3) : 0);
    if (!quiet) this.send('news', 'foe-sighted');
  }

  /** The enemy captain: close in, lie alongside at gun range, keep off the rocks, and fire when it bears. */
  private command(f: Foe, ours: Sim, pose: Pose, dt: number): void {
    const dx = ours.x - f.x, dz = ours.z - f.z, far = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
    f.gag = Math.max(0, f.gag - dt);
    // Nobody at her wheel: she falls off and loses her way.
    if (!f.sailing || f.boarded || f.adrift || f.crew && !f.crew.steered) { f.pace = 0; f.sail = Math.max(f.sailing ? 0.15 : 0, f.sail - dt * 0.3); f.wheel -= f.wheel * Math.min(1, dt * 2); return; }
    if (f.fled) f.captain.flee(f, ours, dt); else if (ours.flood < 1 && !this.spared) this.captain(f, ours, dt);
    else { f.pace = 1; steer(f, safeHeading(RAIDER, f, to + Math.PI, HAVEN), dt); } // Her work is done.

    // Her guns are served by the men at the rail. One short, or two, and they are slow.
    const hands = f.crew ? RAID.hands[f.crew.hands] : 1, { cannons } = RAIDER;
    f.salvo = Math.max(0, f.salvo - dt); f.gap = Math.max(0, f.gap - dt);
    for (let g = 0; g < f.guns.length; g++) f.guns[g] -= dt * hands;
    if (far >= RAID.reach || ours.flood >= 1 || this.holdFire || this.spared || f.fled || f.gag || f.tricks.heating || f.gap > 0 || f.holds) return;
    for (let g = 0; g < f.guns.length; g++) {
      if (f.guns[g] > 0 || !this.bears(f, g, ours, pose)) continue;
      // They wait for one another and go off together, one just behind the next. Nobody waits for ever.
      if (!f.salvo && f.guns[g] > -RAID.patience && cannons.some((c, i) => i !== g && c.side === cannons[g].side && (f.guns[i] > 0 || !this.bears(f, i, ours, pose)))) continue;
      this.lay(f, g, ours, pose);
      const { reload, cold } = f.raw ? RAID.raw : RAID;
      f.guns[g] = reload * (1 + (cold - 1) * Math.max(0, 1 - f.fought / RAID.warms)) / (f.last ? RAID.fury : 1) / (f.hard * f.wit) * (0.9 + this.random() * 0.25); f.salvo = 1; f.gap = 0.16;
      return;
    }
  }
  private captain(f: Foe, ours: Sim, dt: number): void { f.captain.step(f, ours, ours instanceof Foe ? RAIDER : this.def, this.foes[1 - f.id], dt); }

  /** Can this gun be brought on to us from where she lies, or on to where her gunners think we are? Leaves how in `aim`. */
  private bears(f: Foe, gun: number, ours: Sim, pose: Pose): boolean {
    const at = (ours instanceof Foe ? undefined : this.ruses.seeming?.(f, pose)) ?? ours;
    const a = solve(RAIDER, f.pose, gun, f.speed, at.x, at.z, pose.y + 1.1, Math.sin(at.heading) * at.speed, Math.cos(at.heading) * at.speed, this.aim);
    return Math.abs(a.traverse) <= RAID.traverse && a.range <= RAID.reach;
  }
  /** Aim where we will be when the ball gets there, with a gunner's unsteady hand. */
  private lay(f: Foe, gun: number, ours: Sim, pose: Pose): void {
    if (!this.bears(f, gun, ours, pose)) return;
    const a = this.aim;
    // A captain with nobody left to serve the guns has to do it all, and it shows.
    const wild = veiled(f) - 1 + (f.crew && !f.crew.hands ? RAID.alone : 1) + (f.volleys++ < AIM.broadside ? AIM.ranging : 0) + AIM.swerve * (f.aces.leads ? 0 : this.swerve) + AIM.sea * this.st.storm + (f.crew?.sore ? AIM.sore : 0) + AIM.blind * f.plights.on(0, VERB.BLIND);
    const shake = () => (this.random() + this.random() + this.random() - 1.5) * wild;
    const { side, up } = f.raw ? RAID.raw : RAID;
    const s = this.shot(f.id + 1, gun);
    if (f.tricks.ball()) s.heat = 1;
    launch(RAIDER, f.pose, gun, a.traverse + shake() / (f.hard * f.wit) * side, clamp(a.lift + shake() / (f.hard * f.wit) * up, GUN.low, GUN.high), f.speed, s);
    this.loose(s);
  }

  /** Begin a ball's flight again from here, at the speed it has now, so that whatever turns it aside has only to change that. */
  turned(s: Flying, at: Vec3): void { s.vy -= GUN.gravity * s.age; s.t += s.age; s.age = 0; s.x = at.x; s.y = at.y; s.z = at.z; }
  /** Wet powder: none of our guns can go off for so long. */
  drown(seconds: number): void { for (let i = 0; i < this.loaded.length; i++) this.loaded[i] = Math.max(this.loaded[i], seconds); }

  /** Off the water and on. From here it is a new shot with the old one's number. */
  private skip(s: Flying, p: Vec3, sea: Sea): void {
    const vy = s.vy - GUN.gravity * s.age;
    s.t = s.t + s.age; s.age = 0; s.skips--; s.hopped = true;
    s.x = p.x; s.z = p.z; s.y = sea.height(p.x, p.z) + 0.05;
    s.vx *= SKIP.keep; s.vz *= SKIP.keep; s.vy = clamp(-vy * SKIP.bounce, SKIP.low, SKIP.high);
    this.send('skip', shotOf(s));
  }
  /** Has the sea stopped this ball? The age at which it went in, or -1. */
  private sunk(s: Flying, p: Vec3, sea: Sea, from: number, to: number): number {
    if (p.y >= sea.height(p.x, p.z)) return -1;
    let lo = from, hi = to;
    for (let i = 0; i < 5; i++) { const mid = (lo + hi) / 2, q = ballAt(s, mid, this.o); if (q.y < sea.height(q.x, q.z)) hi = mid; else lo = mid; }
    return hi;
  }

  private fly(ours: Sim, pose: Pose, sea: Sea, dt: number): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], from = s.age, to = (s.age += dt), p = ballAt(s, to, this.p);
      let k = '', t = to, at = p, ship = -1;
      if (this.wards.length) { ballAt(s, from, this.o); let bent = false; for (const ward of this.wards) if (!k && !bent) { const how = ward(s, this.o, p); if (how === 'spent') k = 'smoke'; bent = how === 'bent'; } if (bent) { this.send('skip', { ...shotOf(s), bent }); continue; } }
      if (!k && s.ship && s.by < 0 && ours.flood < 1.3) { const h = sweepShip(this.def, pose, s, from, to, this.q); if (h >= 0) { k = 'ship'; ship = 0; t = h; at = this.q; if (this.shield(s, at)) { k = 'wall'; ship = -1; shipToWorld(pose, at.x, at.y, at.z, at); } } }
      // A raider in the way of another's guns is hit like anybody.
      if (!k) for (const f of this.foes) if (f.is !== FOE.NONE && s.ship !== f.id + 1) { const h = sweepShip(RAIDER, f.pose, s, from, to, this.q); if (h >= 0) { k = 'ship'; ship = f.id + 1; t = h; at = this.q; break; } }
      if (!k) {
        ballAt(s, from, this.o);
        for (const g of this.targets) { const h = g.sweep(this.o, p, BALL.radius); if (h) { k = 'flesh'; g.strike(h.id, BALL.harm, s.vx * 0.05, s.vz * 0.05, -1); break; } }
      }
      if (!k && inRock(p)) k = 'rock';
      if (!k) { const w = this.sunk(s, p, sea, from, to); if (w >= 0) { ballAt(s, w, p); if (s.skips > 0) { s.age = w; this.skip(s, p, sea); continue; } k = 'sea'; t = w; } }
      if (!k && to < 9) continue;
      this.shots.splice(i, 1);
      this.send('hit', { id: s.id, t: s.t + t, k: k || 'sea', ship, x: at.x, y: at.y, z: at.z });
      if (ship === 0) { this.breach(at.x, at.z); this.onBlast(at); if (s.ship && s.heat) { this.breach(at.x, at.z + 0.9, HOTSHOT.hole); this.singe(at); } }
      // A ball that came skipping strikes at the waterline, where it hurts. So does one that nobody saw coming. A red-hot one sears its own hole half shut.
      const f = this.foes[ship - 1], n = (s.heat ? CHOIR.bite : s.hopped || s.sly ? 2 : 1) / (f?.hard ?? 1);
      if (f && f.flood < 1) { worldToShip(f.pose, at.x, at.y, at.z, this.o); f.flood = Math.min(1, f.flood + RAID.damage * n + f.hurts.strike(this.o.x, this.o.z, n)); if (s.by >= 0) this.home(s.by, f); if (s.sly) this.send('news', 'surprise'); if (s.heat) f.plights.lay(0, VERB.BURN, s.heat, 4, at); }
    }
  }
}
