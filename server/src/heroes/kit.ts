import type { PlayerInput, Pose, Sea, ShipDef, Swell, Vec3 } from '@dreadmates/shared';
import type { Glimpse } from '../arsenal.ts';
import type { Battle, Sim } from '../battle.ts';
import type { Hull } from '../decks.ts';
import type { Guards } from '../guards.ts';
import type { Haul } from '../haul.ts';
import type { HoleSchema, PlayerSchema, VoyageState, WorkSchema } from '../schema.ts';
import type { Targets } from '../targets.ts';

/** What the room lends to the abilities. */
export interface AbleWorld {
  st: VoyageState; def: ShipDef; sim: Sim; pose: Pose; sea: Sea; battle: Battle; haul: Haul; guards: Guards;
  /** Everything that can be struck. A hero may add to it, once, when made. */
  targets: Targets[];
  /** Tell everyone. Put the moment in it as `t`. */
  tell(type: string, m: unknown): void;
  /** The world as they saw it when they pressed: a hook goes to what was under their crosshair, however long the word was on its way. */
  glimpse(p: PlayerSchema, i: PlayerInput): Glimpse;
  /** How a raider lay so many steps ago, for a throw that takes its time: it flies through the world its thrower saw. */
  lain(foe: number, ago: number): Pose;
  /** Close a hole for good. */
  seal(hole: HoleSchema): void;
  /** Haul a swimmer in on a line for so many seconds. */
  line(p: PlayerSchema, seconds: number): void;
  /** The ship this space belongs to, ours or hers. */
  hull(frame: number): Hull | undefined;
  /** Is she there, and not going down? */
  afloat(h: Hull): boolean;
  /** Who wants to know that somebody's own blade or ball has found something: `id` in that list. */
  hot: ((slot: number, list: Targets, id: number) => void)[];
  /** The great wave somebody is shouting for: `from` is the moment it will rise, or 0. Whoever has our wheel hears the shout, and acts on it. */
  due: Swell;
  /** Hurt one of the crew. */
  hurt(p: PlayerSchema, by: number): void;
  /** Help up one who is down. */
  raise(p: PlayerSchema): void;
}

/** Something an ability has found: `id` in `list`, its middle in the world, and how far off. */
export interface Found { list: Targets; id: number; at: Vec3; far: number }

/** Everything a hero's own file works with. */
export interface Kit extends AbleWorld {
  /** Set something up in the world for everyone to see, for so many seconds. Nothing if there is no room for more. It goes by itself when its time is up. */
  put(w: { kind: number; slot: number; frame: number; x: number; y: number; z: number; seconds: number; yaw?: number; n?: number }): WorkSchema | undefined;
  /** Take it away before its time. */
  clear(w: WorkSchema): void;
  /** The first standing work of this kind, or of this kind by this slot. */
  work(kind: number, slot?: number): WorkSchema | undefined;
  /** Lay something on one of the crew for so long: a bit of BOON. 0 seconds takes it off. */
  boon(slot: number, bit: number, seconds: number): void;
  has(slot: number, bit: number): boolean;
  who(slot: number): PlayerSchema | undefined;
  /** Someone's feet, in the world. */
  where(p: PlayerSchema, out: Vec3): Vec3;
  /** Their eyes in the world, and the way they look. */
  sight(p: PlayerSchema, i: PlayerInput, eye: Vec3, dir: Vec3): void;
  /** What they are looking at, within so many radians of the crosshair and so many metres. `kinds` are bits of KIND. */
  aim(p: PlayerSchema, i: PlayerInput, cone: number, far: number, kinds?: number): Found | undefined;
  /** Everything within so far of a point. The same `Found` is used again for the next. */
  near(at: Vec3, r: number, fn: (f: Found) => void, kinds?: number, ago?: number): void;
  /** Two heroes have done something together. Everyone sees the word, now and then, and both ultimates fill. `id` is one of PAIRS. */
  pair(id: string, a: number, b: number, at?: Vec3): void;
  /** Fill somebody's ultimate by so many points. */
  charge(slot: number, points: number): void;
  /** They have done so much harm to an enemy, which fills it too. */
  harm(slot: number, damage: number): void;
  /** A blast among our own: whoever is within `reach` of it is hurt, less the further off, and thrown at so many metres a second. */
  thump(at: Vec3, reach: number, harm: number, out: number): void;
  /** The ultimate that is running now is over before its time. */
  end(slot: number, /** How much of it they keep, 0 to 1. */ kept?: number): void;
}

/** One hero on the server: a class in a file of its own, made once for a voyage with the kit. */
export interface HeroPart {
  /** Q was pressed with a charge ready, and the shared step has done its part. True if it came to something here, which costs the charge. */
  press?(p: PlayerSchema, i: PlayerInput): boolean;
  /** Q was pressed with every charge spent, as in the shared step's `again`. */
  again?(p: PlayerSchema, i: PlayerInput): boolean;
  /** Can the ultimate be called now? A reason why not (a few words, shown to whoever pressed), and it stays full. */
  may?(p: PlayerSchema, i: PlayerInput): string | undefined;
  /** X was pressed and the shout has gone out: for whatever must be settled then, such as where they were looking. */
  call?(p: PlayerSchema, i: PlayerInput): void;
  /** Each input of theirs, for an ultimate that follows where they look. */
  hear?(p: PlayerSchema, i: PlayerInput): void;
  /** The warning has run out. It takes hold. */
  ult(p: PlayerSchema): void;
  /** Its time is up, or it was ended. */
  over?(slot: number): void;
  /** Once a step, whether anybody plays this hero or not. */
  step?(dt: number): void;
  /** They went into another space, were put somewhere, or fell. */
  moved?(p: PlayerSchema): void;
}
