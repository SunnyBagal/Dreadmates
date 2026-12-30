import { Client, Predict, type Reconciler, type Room } from '@colyseus/sdk';
import { FRAME, MAX_CREW, PORT, ROOM, shipOfLevel, stepPlayer, type Arms, type Loot, type PlayerInput, type PlayerState, type ShipDef, type ShipState } from '@dreadmates/shared';
import { C, S, Timeline } from './timeline.ts';

type Crew = PlayerState & { slot: number };
export interface Hole { x: number; y: number; z: number; open: boolean; mend: number }
interface Voyage { t: number; storm: number; level: number; ship: ShipState; foe: number; /** Missing while she is too far off, or too well hidden by the dark, for us to be told of her. */ enemy?: ShipState; men: number; holes: ArrayLike<Hole>; hull: number; hp: ArrayLike<number>; mate: number; bo: { x: number; y: number; z: number; yaw: number; station: number; ctl: number; ctl2: number }; bound: number; busy: ArrayLike<number>; breath: ArrayLike<number>; loot: ArrayLike<Loot>; gold: number; food: number; planks: number; voyage: number; site: number; lair: boolean; players: Map<string, Crew> }
type Input = { data: PlayerInput; send(): number };

export interface JoinOptions { roomId: string | null; port?: number; seed?: number; storm?: number; level?: number; foe?: number; hour?: number }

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
  /** What the ships do to a swimmer, which the shared step cannot know. The server does the same after its own step. */
  adrift: (p: Crew) => void = () => {};
  /** Shots, hits and news, as they arrive. Draw them when the timeline reaches their moment. */
  onBattle: (type: string, m: any) => void = () => {};
  private predict: ReturnType<typeof Predict.get>;
  private me: Reconciler<Crew, PlayerInput>;
  private input: Input;
  private seenReconcile = 0;
  private bySlot: (Crew | undefined)[] = Array(MAX_CREW).fill(undefined);
  /** Largest recent correction to our own position, in metres. Fades over a few seconds. */
  correction = 0;

  /** Seconds since we heard anything, counted only while we are drawing: a page that was busy or hidden has not listened yet. */
  private silent = 0;
  private givenUp = false;
  /** Has the line gone quiet? */
  get hushed(): boolean { return this.silent > HUSH; }

  private constructor(room: Room) {
    this.room = room;
    const state = room.state as Voyage;
    const self = state.players.get(room.sessionId);
    if (!self) throw new Error('Joined, but the server did not give us a place on the ship');
    this.slot = self.slot;
    const ship = (this.ship = shipOfLevel(state.level));
    const input = room.input({ mode: 'reliable' });
    this.input = input as unknown as Input;
    this.predict = Predict.get(room);
    this.me = this.predict.reconciler(self as never, {
      input,
      step: (ctx, s, i) => { stepPlayer(ship, s as Crew, i as PlayerInput, ctx.dt); if ((s as Crew).frame === FRAME.WATER) this.adrift(s as Crew); },
      smoothMs: 70,
      // Changing frame moves `frame` by 1000, so it cuts cleanly. The renderer glides it in world space.
      snap: 40,
      // Without this the SDK never fills in `lastCorrection`, and `correction` below would always read zero.
      // The tolerance only sets when it also prints a warning, which we never want.
      warnOnDivergence: 1e6,
    }) as unknown as Reconciler<Crew, PlayerInput>;
    room.onStateChange(() => this.record());
    for (const type of ['fire', 'hit', 'news', 'sold', 'bail', 'blast', 'shot', 'cut']) room.onMessage(type, (m: any) => this.onBattle(type, m));
    room.onLeave(() => this.onLost());
    this.record();
  }

  static async join(o: JoinOptions): Promise<Net> {
    const secure = location.protocol === 'https:';
    const client = new Client(`${secure ? 'https' : 'http'}://${location.hostname}:${o.port ?? PORT}`);
    const options = { seed: o.seed, storm: o.storm, level: o.level, foe: o.foe, hour: o.hour };
    const room = o.roomId ? await client.joinById(o.roomId, options) : await client.create(ROOM, options);
    await new Promise<void>((resolve) => {
      const ready = () => (room.state as Voyage)?.players?.get(room.sessionId);
      if (ready()) return resolve();
      room.onStateChange(() => { if (ready()) resolve(); });
    });
    return new Net(room);
  }

  private record(): void {
    const v = this.room.state as Voyage, o = this.timeline.next, s = v.ship;
    o[S.t] = v.t; o[S.storm] = v.storm;
    o[S.x] = s.x; o[S.z] = s.z; o[S.heading] = s.heading; o[S.speed] = s.speed; o[S.flood] = s.flood;
    o[S.wheel] = s.wheel; o[S.sail] = s.sail; o[S.trim] = s.trim; o[S.anchor] = s.anchor; o[S.pace] = s.pace;
    const e = v.enemy;
    o[S.foe] = e ? v.foe ?? 0 : 0;
    if (e && v.foe) { o[S.fx] = e.x; o[S.fz] = e.z; o[S.fheading] = e.heading; o[S.fspeed] = e.speed; o[S.fflood] = e.flood; o[S.fwheel] = e.wheel; o[S.fsail] = e.sail; o[S.ftrim] = e.trim; }
    const m = v.bo;
    o[S.bx] = m.x; o[S.by] = m.y; o[S.bz] = m.z; o[S.byaw] = m.yaw; o[S.bstation] = m.station; o[S.bctl] = m.ctl; o[S.bctl2] = m.ctl2;
    for (let i = 0; i < MAX_CREW; i++) o[S.crew + i * C.size] = 0;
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
    // A dead line is never closed by itself: browsers can wait many minutes. Close it, and whoever looks after coming back takes over.
    if (this.silent > DEAD && !this.givenUp) { this.givenUp = true; this.room.connection.close(); }
    this.timeline.update(now / 1000, dt);
  }

  /** Our own predicted player. Read positions through `value` so they are smooth between steps. */
  get self(): Crew { return this.me.state; }
  value(f: 'x' | 'y' | 'z' | 'ctl' | 'ctl2'): number { return this.me.value(f); }
  get ping(): number { return this.room.clock.smoothedRtt(); }
  /** Tell the helmsman where to go, or to stop. */
  order(o: number | 'stop'): void { this.room.send('order', o); }
  get mate(): number { return (this.room.state as Voyage).mate ?? 0; }
  /** Our breath, 0 to 1. */
  get breath(): number { return ((this.room.state as Voyage).breath[this.slot] ?? 100) / 100; }
  get hp(): number { return (this.room.state as Voyage).hp[this.slot] ?? 100; }
  get holes(): ArrayLike<Hole> { return (this.room.state as Voyage).holes; }
  /** Everything about the voyage that needs no smoothing: loot, the purse, the larder and the map. */
  get voyage(): Voyage { return this.room.state as Voyage; }
  /** Someone's weapons, by crew slot: no smoothing needed. */
  armsOf(slot: number): Partial<Arms> | undefined { return this.bySlot[slot]; }
  get crewSize(): number { return (this.room.state as Voyage).players.size; }
  /** Step off for good. Not the same as losing the connection. */
  async leave(): Promise<void> { this.onLost = () => {}; await this.room.leave(); }
  weather(v: number): void { this.room.send('weather', v); }
}
