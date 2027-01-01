import { Client, CloseCode, Predict, type Reconciler, type Room } from '@colyseus/sdk';
import { ebb, FOES, FOE_MEN, FRAME, BODIES, drag, momentOf, ride, whirl, eddy, PORT, ROOM, shipOfLevel, stepPlayer, type Afloat, type Arms, type Calling, type Drawing, type Flow, type Loot, type Maw, type Tornado, type PlayerInput, type PlayerState, type ShipDef, type ShipState, type Front, type Swell, type Work } from '@dreadmates/shared';
import { Pull } from './pull.ts';
import { C, M, RAID, S, Timeline } from './timeline.ts';

export type Mate = PlayerState & { slot: number; hero: number; name: string; bot: boolean };
type Crew = Mate;
interface Fencer { loose: boolean; x: number; y: number; z: number; yaw: number; armed: boolean; blows: number; cut: number; guard: boolean; plight: number; work: number; over: boolean; hp: number }
export interface Hole { x: number; y: number; z: number; open: boolean; mend: number; size: number }
/** `ship` and `fencers` are missing while she is too far off, or too well hidden by the dark, for us to be told of her. */
interface Raider { is: number; /** Taken, and sailed by us. */ ours?: boolean; ship?: ShipState; hull?: number; men: number; trick?: number; aces?: number; called?: string; fencers?: ArrayLike<Fencer> }
interface Voyage { t: number; storm: number; front?: Front; swell?: Swell; maw?: Maw; tornado?: Tornado; level: number; /** The ship waiting at the next pier, or 0. */ next?: number; captain: number; ship: ShipState; foes: ArrayLike<Raider>; holes: ArrayLike<Hole> & Iterable<Hole>; hull: number; repair: number; hp: ArrayLike<number>; mate: number; bound: number; /** Or the place on the chart he is bound for; both 0 for none. */ toX: number; toZ: number; busy: ArrayLike<number>; breath: ArrayLike<number>; loot: ArrayLike<Loot>; /** By island: see `richOf`. */ riches: ArrayLike<number>; flows: ArrayLike<Flow>; gold: number; food: number; planks: number; stock: ArrayLike<number>; fleet: number; voyage: number; site: number; lair: boolean; flag: string; players: Map<string, Crew> }
/** The enemy marked for the guns, plus one. */
interface Voyage { mark?: number; /** How near Bo is to bring us to her: one of NIGH. */ nigh?: number }
/** What the band plays. See `server/src/conductor.ts`. */
interface Voyage { /** Missing until we are near the black island. */ guards?: ArrayLike<Drawing> }
interface Voyage { tune: number; tuneAt: number; take: number; danger: number }
/** What the abilities have set up in the world and laid on the crew, and the ultimates. See `moves.ts` in the shared rules. */
interface Voyage { works: ArrayLike<Work>; boons: ArrayLike<number>; ults: ArrayLike<number>; /** By slot, for the mates: ORDER and HELM. */ told?: ArrayLike<number>; doing?: ArrayLike<number>; calling: Calling }
type Input = { data: PlayerInput; send(): number };

export interface JoinOptions { roomId: string | null; port?: number; seed?: number; storm?: number; /** Test pages only: 1 lets storms and tornadoes come by themselves though a seed is given. */ tempest?: number; level?: number; foe?: number; hour?: number; mates?: number; drawn?: number; start?: number; /** For tests: the voyage's clock already stands here, so the tide does too. */ t?: number; hero?: number; name?: string; team?: number[]; fleet?: number; /** Our own flag, for a ship that is only just setting out. */ flag?: string }

/**
 * The place we hold aboard, so that a reload or a lost connection brings us back to it. This tab remembers its own. A tab that is closed
 * leaves its place where the next one can find it: only then, so that two tabs open together are two players.
 */
const SEAT = 'dm-seat';
interface Seat { room: string; token: string }
const seat = {
  read(room: string): Seat | undefined {
    for (const s of [sessionStorage, localStorage]) try { const v = JSON.parse(s.getItem(SEAT) ?? 'null') as Seat | null; if (v?.room === room) return v; } catch { /* Private windows may refuse. */ }
    return undefined;
  },
  keep(v: Seat, closing = false): void { try { (closing ? localStorage : sessionStorage).setItem(SEAT, JSON.stringify(v)); } catch { /* As above. */ } },
  forget(): void { for (const s of [sessionStorage, localStorage]) try { s.removeItem(SEAT); } catch { /* As above. */ } },
};
/** Keep trying for as long as the server holds our place. */
const TRIES = 28;

/** Seconds of silence before we say so, and before we give the line up for dead and ask for a new one. The server gives up on us at about the same time. */
const HUSH = 1.5, DEAD = 9;

/** The connection: sends inputs, predicts our own player, and feeds everyone else to the timeline. */
export class Net {
  readonly timeline = new Timeline();
  /** Where the crew start in a snapshot, for tests. */
  readonly crewAt = S.crew;
  readonly room: Room;
  readonly slot: number;
  readonly ship: ShipDef;
  onLost: () => void = () => {};
  /** The connection dropped and we are trying to get back, or it is back again. */
  onHold: (waiting: boolean) => void = () => {};
  /** We came back to a place we already held. */
  returned = false;
  /** The crew have another ship. `ship` already describes her. */
  onRefit: () => void = () => {};
  /** What the ships do to a swimmer, which the shared step cannot know. The server does the same after its own step. */
  adrift: (p: Crew) => void = () => {};
  /** Shots, hits and news, as they arrive. Draw them when the timeline reaches their moment. */
  onBattle: (type: string, m: any) => void = () => {};
  private predict: ReturnType<typeof Predict.get>;
  private me: Reconciler<Crew, PlayerInput>;
  private input: Input;
  private seenReconcile = 0;
  private pull = new Pull();
  private bySlot: (Crew | undefined)[] = Array(BODIES).fill(undefined);
  /** Largest recent correction to our own position, in metres. Fades over a few seconds. */
  correction = 0;

  /** Seconds since we heard anything, counted only while we are drawing: a page that was busy or hidden has not listened yet. */
  private silent = 0;
  /** Given the line up, or been told that it is gone: from there on the SDK sees to coming back. */
  private givenUp = false;
  /** Has the line gone quiet? */
  get hushed(): boolean { return this.silent > HUSH && !this.givenUp; }

  private constructor(room: Room) {
    this.room = room;
    const state = room.state as Voyage;
    const self = state.players.get(room.sessionId);
    if (!self) throw new Error('Joined, but the server did not give us a place on the ship');
    this.slot = self.slot;
    const ship = (this.ship = { ...shipOfLevel(state.level) });
    const input = room.input({ mode: 'reliable' });
    this.input = input as unknown as Input;
    this.predict = Predict.get(room);
    this.me = this.predict.reconciler(self as never, {
      input,
      step: (ctx, s, i) => { if (state.hp[self.slot] > 0) drag(this.pull.at((i as PlayerInput).seen ?? 0), s as Crew, ctx.dt); const wet = (s as Crew).frame === FRAME.WATER, low = wet || (s as Crew).frame === FRAME.LAND ? ebb((s as Crew).x, (s as Crew).z, (state as Voyage).t) : 0; stepPlayer(ship, s as Crew, i as PlayerInput, ctx.dt, low); if (low && (s as Crew).frame === FRAME.LAND && (s as Crew).y < -1) this.adrift(s as Crew); if ((s as Crew).frame === FRAME.WATER) { this.adrift(s as Crew); ride((state as Voyage).flows, s as Crew, ctx.dt); whirl((state as Voyage).maw, s as Crew, momentOf((i as PlayerInput).seen, (state as Voyage).t), ctx.dt); eddy((state as Voyage).tornado, s as Crew, momentOf((i as PlayerInput).seen, (state as Voyage).t), ctx.dt); } },
      smoothMs: 70,
      // Changing frame moves `frame` by 1000, so it cuts cleanly. The renderer glides it in world space.
      snap: 40,
      // Without this the SDK never fills in `lastCorrection`, and `correction` below would always read zero.
      // The tolerance only sets when it also prints a warning, which we never want.
      warnOnDivergence: 1e6,
    }) as unknown as Reconciler<Crew, PlayerInput>;
    room.onStateChange(() => this.record());
    for (const type of ['fire', 'hit', 'news', 'sold', 'bought', 'refused', 'bail', 'blast', 'felled', 'shot', 'cut', 'met', 'say', 'skip', 'hook', 'able', 'ult', 'pair', 'not-yet', 'spied', 'rock', 'bolt', 'broke']) room.onMessage(type, (m: any) => this.onBattle(type, m));
    room.reconnection.maxRetries = TRIES; room.reconnection.minUptime = 0; // Otherwise a line cut in the first moments aboard is never mended.
    room.onDrop(() => { this.givenUp = true; this.hold = this.keepSeat(); this.onHold(true); });
    room.onReconnect(() => { this.silent = 0; this.givenUp = false; this.keepSeat(); this.timeline.resync(); this.onHold(false); });
    room.onLeave(() => { seat.forget(); this.onLost(); });
    seat.forget(); this.keepSeat();
    addEventListener('pagehide', () => { if (!this.left) seat.keep(this.hold, true); });
    this.record();
  }

  private hold: Seat = { room: '', token: '' };
  private left = false;
  private keepSeat(): Seat { this.hold = { room: this.room.roomId, token: this.room.reconnectionToken }; seat.keep(this.hold); return this.hold; }

  /** Where the server is. A built page is handed out by the game server itself, so it is where the page came from, unless it was built to stand elsewhere: then `VITE_SERVER` says. While developing they are two. */
  private static at(port?: number): string { return !port && import.meta.env.VITE_SERVER ? import.meta.env.VITE_SERVER : `${location.protocol}//${port ? `${location.hostname}:${port}` : import.meta.env.DEV ? `${location.hostname}:${PORT}` : location.host}`; }
  /** How the ship with this code stands. Throws when the server does not answer. */
  static async ask(code: string, port?: number): Promise<Afloat> {
    const r = await fetch(`${Net.at(port)}/ship/${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(6000) });
    return (await r.json() as { is: Afloat }).is;
  }

  static async join(o: JoinOptions): Promise<Net> {
    const client = new Client(Net.at(o.port));
    const options = { seed: o.seed, storm: o.storm, tempest: o.tempest, level: o.level, foe: o.foe, hour: o.hour, mates: o.mates, drawn: o.drawn, start: o.start, t: o.t, hero: o.hero, name: o.name, team: o.team, fleet: o.fleet, flag: o.flag };
    const held = o.roomId ? seat.read(o.roomId) : undefined;
    const old = held && await client.reconnect(held.token).catch(() => undefined);
    const room = old ?? (o.roomId ? await client.joinById(o.roomId, options) : await client.create(ROOM, options));
    await new Promise<void>((resolve) => {
      const ready = () => (room.state as Voyage)?.players?.get(room.sessionId);
      if (ready()) return resolve();
      room.onStateChange(() => { if (ready()) resolve(); });
    });
    const net = new Net(room);
    net.returned = old !== undefined;
    return net;
  }

  private record(): void {
    const v = this.room.state as Voyage, o = this.timeline.next, s = v.ship;
    if (v.level !== this.ship.level) { Object.assign(this.ship, shipOfLevel(v.level)); this.onRefit(); }
    o[S.t] = v.t; o[S.storm] = v.storm; this.pull.record(v.t, v.guards);
    o[S.x] = s.x; o[S.z] = s.z; o[S.heading] = s.heading; o[S.speed] = s.speed; o[S.flood] = s.flood;
    o[S.wheel] = s.wheel; o[S.sail] = s.sail; o[S.trim] = s.trim; o[S.anchor] = s.anchor; o[S.pace] = s.pace;
    for (let i = 0; i < FOES; i++) {
      // Before we were ever told of her she is there, but with nothing filled in.
      const f = v.foes?.[i], e = f?.ship?.x === undefined ? undefined : f.ship, n = i * RAID;
      o[S.foe + n] = e ? f!.is ?? 0 : 0;
      if (e && f!.is) { o[S.fx + n] = e.x; o[S.fz + n] = e.z; o[S.fheading + n] = e.heading; o[S.fspeed + n] = e.speed; o[S.fflood + n] = e.flood; o[S.fwheel + n] = e.wheel; o[S.fsail + n] = e.sail; o[S.ftrim + n] = e.trim; }
    }
    for (let i = 0; i < M.count; i++) {
      const f = v.foes?.[Math.floor(i / FOE_MEN)]?.fencers?.[i % FOE_MEN], at = M.at + i * M.size;
      if (!f) { o[at] = 0; continue; }
      o[at + M.loose] = f.loose ? 1 : 0; o[at + M.x] = f.x; o[at + M.y] = f.y; o[at + M.z] = f.z; o[at + M.yaw] = f.yaw;
      o[at + M.armed] = f.armed ? 1 : 0; o[at + M.blows] = f.blows; o[at + M.cut] = f.cut; o[at + M.guard] = f.guard ? 1 : 0; o[at + M.work] = f.work; o[at + M.over] = f.over ? 1 : 0;
    }
    for (let i = 0; i < BODIES; i++) o[S.crew + i * C.size] = 0;
    this.bySlot.fill(undefined);
    v.players.forEach((p) => {
      this.bySlot[p.slot] = p;
      const at = S.crew + p.slot * C.size;
      o[at + C.on] = 1; o[at + C.frame] = p.frame;
      o[at + C.x] = p.x; o[at + C.y] = p.y; o[at + C.z] = p.z;
      o[at + C.yaw] = p.yaw; o[at + C.pitch] = p.pitch;
      o[at + C.station] = p.station; o[at + C.ctl] = p.ctl; o[at + C.ctl2] = p.ctl2;
      o[at + C.grounded] = p.grounded ? 1 : 0;
      o[at + C.load] = p.load;
      o[at + C.vx] = p.vx; o[at + C.vz] = p.vz;
    });
    this.timeline.commit(performance.now() / 1000);
    this.silent = 0; this.givenUp = false;
  }

  /** Once per frame: send one input per fixed step, then move the timeline on. */
  update(now: number, dt: number, fill: (i: PlayerInput) => void): void {
    const due = this.predict.tick(now);
    for (let n = 0; n < due; n++) {
      fill(this.input.data);
      this.input.send();
    }
    if (this.me.reconcileSeq !== this.seenReconcile) {
      this.seenReconcile = this.me.reconcileSeq;
      const c = this.me.lastCorrection;
      if (Math.abs(c.frame ?? 0) < 1) this.correction = Math.max(this.correction, Math.hypot(c.x ?? 0, c.y ?? 0, c.z ?? 0));
    }
    this.correction *= Math.exp(-dt * 0.8);
    this.silent += dt;
    // A dead line is never closed by itself: browsers can wait many minutes. This code makes the SDK treat it as a drop at once, and start coming back.
    if (this.silent > DEAD && !this.givenUp) { this.givenUp = true; this.room.connection.close(CloseCode.MAY_TRY_RECONNECT); }
    this.timeline.update(now / 1000);
  }

  /** Our own predicted player. Read positions through `value` so they are smooth between steps. */
  get self(): Crew { return this.me.state; }
  value(f: 'x' | 'y' | 'z' | 'ctl' | 'ctl2'): number { return this.me.value(f); }
  get ping(): number { return this.room.clock.smoothedRtt(); }
  /** Tell the helmsman where to go, or to stop. */
  /** The captain points at a place on the chart. */
  plot(x: number, z: number): void { this.room.send('sail', { x, z }); }
  order(o: number | 'stop'): void { this.room.send('order', o); }
  /** Mark an enemy for every gun the mates have. */
  markFoe(id: number): void { this.room.send('mark', id); }
  /** T on something lying about: a mate is to bring it aboard. */
  bring(item: number): void { this.room.send('bring', item); }
  /** Ask the trader for one of WARES. He answers with 'bought' or 'refused'. */
  buy(ware: number): void { this.room.send('buy', ware); }
  get mate(): number { return (this.room.state as Voyage).mate ?? 0; }
  /** Our breath, 0 to 1. */
  get breath(): number { return ((this.room.state as Voyage).breath[this.slot] ?? 100) / 100; }
  get hp(): number { return (this.room.state as Voyage).hp[this.slot] ?? 100; }
  get holes(): ArrayLike<Hole> & Iterable<Hole> { return (this.room.state as Voyage).holes; }
  /** Everything about the voyage that needs no smoothing: loot, the purse, the larder and the map. */
  get voyage(): Voyage { return this.room.state as Voyage; }
  /** Whoever has a crew slot. */
  mateAt(slot: number): Mate | undefined { return this.bySlot[slot]; }
  /** Are we the captain? */
  get captain(): boolean { return this.voyage.captain === this.slot + 1; }
  pickHero(hero: number): void { this.room.send('hero', hero); }
  rename(name: string): void { this.room.send('name', name); }
  /** The captain's choices: which free heroes come along, the ship, and who is captain next. */
  hire(team: number[]): void { this.room.send('team', team); }
  pickShip(level: number): void { this.room.send('ship', level); }
  handOver(slot: number): void { this.room.send('captain', slot); }
  /** Someone's weapons, by crew slot: no smoothing needed. */
  armsOf(slot: number): Partial<Arms> | undefined { return this.bySlot[slot]; }
  /** The flag this crew flies, as text for `readFlag`. */
  get flag(): string { return this.voyage.flag ?? ''; }
  /** Ask for another flag. Only the captain's word counts, and the server decides. */
  hoist(flag: string): void { this.room.send('flag', flag); }
  /** How many people are aboard, not counting those the server plays. */
  get crewSize(): number { let n = 0; for (const p of this.bySlot) if (p && !p.bot) n++; return n; }
  /** Does the server play whoever has this slot? And what are they called? */
  isBot(slot: number): boolean { return this.bySlot[slot]?.bot === true; }
  nameOf(slot: number): string { return this.bySlot[slot]?.name || ''; }
  heroOf(slot: number): number { return this.bySlot[slot]?.hero ?? 0; }
  /** Tell the mates to do something: one of ORDER, to one slot or to all of them (-1). `yaw` and `pitch` are where we look in the world, for a power that is aimed. */
  tell(order: number, who = -1, yaw?: number, pitch?: number): void { this.room.send('crew', { order, who, yaw, pitch }); }
  /** Step off for good. Not the same as losing the connection. */
  async leave(): Promise<void> { this.left = true; seat.forget(); this.onLost = () => {}; await this.room.leave(); }
  weather(v: number): void { this.room.send('weather', v); }
}
