import { FRAME, ORDER, STATION, type Handy, type PlayerInput, type Pose, type Sea, type ShipDef, type Thrown, type Vec3 } from '@dreadmates/shared';
import type { Battle, Sim } from '../battle.ts';
import type { Haul } from '../haul.ts';
import type { Helmsman } from '../pilot.ts';
import type { PlayerSchema, VoyageState } from '../schema.ts';
import type { Targets } from '../targets.ts';
import { Body } from './body.ts';
import type { Brains } from './brains.ts';
import type { Net } from './way.ts';

/** What the brain may know and touch. It is the room, seen from inside a head. */
export interface World {
  st: VoyageState; def: ShipDef; sim: Sim; pose: Pose; sea: Sea;
  battle: Battle; haul: Haul; helm: Helmsman; targets: readonly Targets[];
  /** What the mountain has thrown and is not yet down. */
  rocks: readonly Thrown[];
  tell(type: string, m: unknown): void;
  /** Hold a line to a swimmer this step: they are drawn to the ship, and up her side. */
  line(p: PlayerSchema): void;
  /** Why this one's ultimate cannot be called now, if it cannot. */
  why(p: PlayerSchema, i: PlayerInput): string | undefined;
  /** Get somebody who was knocked down on their feet where they lie. */
  raise(p: PlayerSchema): void;
}

/** How a job stands after a step at it. */
export const GOING = 0, DONE = 1, FAIL = 2;
export interface Job {
  id: number; name: string;
  /** Offer whatever is worth doing, each with what it is about and how much it matters. About 100 is life and death, 50 a fight, 30 loot, 5 passing the time. */
  seek(b: Brains, m: Mind, offer: (at: number, score: number) => void): void;
  act(b: Brains, m: Mind, dt: number): number;
  /** What Bo always did, brain or no brain. */
  old?: boolean;
  /** Several may do it at once. Otherwise one mate to each thing. */
  shared?: boolean;
  /** Ends with something in his arms, which he keeps hold of: carrying it is the next thing. */
  fills?: boolean;
  /** Can be done with loot in the arms. Otherwise it is set down first. */
  laden?: boolean;
  /** The station it holds on to, if any. */
  station?(at: number): number;
}

/** One mate's head: what he is doing, what he has given up on, what he was told. */
export class Mind {
  p!: PlayerSchema;
  /** Minding the body of a friend who has dropped off: he keeps it safe, and touches nothing that is theirs. */
  kept = false;
  readonly body = new Body();
  job: Job | undefined;
  at = -1;
  /** Seconds at this job, and a counter and a clock for the job's own use. */
  age = 0; step = 0; timer = 0;
  /** What he told us he was doing last, so he does not say it twice. */
  said = 0;
  order: number = ORDER.NONE; by = -1; told = 0; /** He was told by name, and not as one of all. */ named = false; /** Told to save the ship: he turns from mending to bailing and back until she is dry and tight. */ saving = false; /** Where he was told to stay. */ readonly post = { frame: 0, x: 0, y: 0, z: 0 };
  /** Something somebody pointed at with T: which slot it lies in, what it is and who asked. `held` once he has it in his arms; it is his errand until it is stowed. */
  readonly bring = { item: -1, kind: 0, by: -1, held: false };
  think = 0;
  /** Seconds since something hit him. */
  hurt = 9; hp = 100;
  /** When he last lay knocked down. */
  fell = -99;
  /** Rests between shots, and his unsteady hand. */
  wait = 0; shakeX = 0; shakeY = 0;
  /** What he is looking at while he has nothing to do. */
  readonly gaze = { x: 0, y: 0, z: 0, left: 0, pitch: 0, yaw: 0 };
  /** Where he means to set down what he carries. */
  readonly berth = { x: 0, y: 0, z: 0, any: false };
  /** Where he stands about. */
  readonly idle = { x: 0, y: 0, z: 0, left: 0 };
  /** The nearest dry spot to somewhere off the shore, as last worked out. */
  readonly beach: { net: Net | undefined; x: number; z: number; at: number } = { net: undefined, x: 0, z: 0, at: -1 };
  /** Which blows he has seen coming, by guardian. */
  readonly wits: ({ id: number; at: number; sees: boolean } | undefined)[] = [];
  /** The way out of a blow he has settled on, and until when. */
  readonly way = { x: 0, z: 0, jump: false, any: false, until: 0 };
  /** Seconds left of stepping out of somebody's way, and which way. */
  yield = -2; yx = 0; yz = 0;
  /** The person who wanted the gun he was at, and when. */
  bumped = -1; bumpedAt = -9;
  /** Until when he waits for the anchor to answer his press. */
  tugged = -9;
  /** Until when his own hook is bringing something in. */
  towing = -9;
  /** Not before then does she look again for somewhere to throw a keg. */
  lobbing = -9;
  /** The shark he has his eye on, and whether he saw this rush coming. */
  shark = -1; brave = 0;
  /** A power somebody has called for: which, where they were looking, who, and until when he will try. */
  readonly call = { what: 0, x: 0, y: 0, z: 0, by: -1, until: 0 };
  private sulks = new Map<number, number>();
  private h: Handy | undefined;
  stale = true;

  key(job: Job, at: number): number { return job.id * 256 + at + 1; }
  /** Let something be for a while: it cannot be reached, or not now. */
  sulk(job: Job, at: number, until: number): void { this.sulks.set(this.key(job, at), until); }
  sulking(job: Job, at: number, now: number): boolean { const t = this.sulks.get(this.key(job, at)); if (t === undefined) return false; if (t > now) return true; this.sulks.delete(this.key(job, at)); return false; }
  begin(job: Job | undefined, at: number): void {
    this.job = job; this.at = at; this.age = 0; this.step = 0; this.timer = 0;
    this.body.fresh();
  }
  /** What F would do for him here and now. Worked out at most once a step. */
  handy(b: Brains): Handy { if (this.stale || !this.h) { this.h = b.world.haul.handyFor(this.p, b.world.pose, b.world.sea); this.stale = false; } return this.h; }
  get aboard(): boolean { return this.p.frame === FRAME.SHIP; }
  get down(): boolean { return this.p.station === STATION.DOWN; }
}
export const flat = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
export const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
