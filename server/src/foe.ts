import { FOES, foeFrame, type Pose, type ShipState } from '@dreadmates/shared';
import { Aces } from './aces.ts';
import { Captain, MOOD } from './captain.ts';
import { Tricks } from './tricks.ts';
import { Hurts } from './hurts.ts';
import { Plights } from './plights.ts';
import type { Raiders } from './raiders.ts';
import { Ruses } from './ruses.ts';
import { FoeSchema, ManSchema, ShipSchema, type VoyageState } from './schema.ts';

export type Sim = ShipState & { turn: number };
export const freshShip = (): Sim => ({ x: 0, z: 0, heading: 0, speed: 0, flood: 0, wheel: 0, sail: 0, trim: 0, anchor: 1, pace: 0, turn: 0 });
/** What a raider is about: `state.foes[i].is`. */
export const FOE = { NONE: 0, SAILING: 1, SINKING: 2, /** Her crew are down and her colours are struck. She is ours, and will not float for long. */ TAKEN: 3 } as const;

/** Seconds of fighting until a raider's crew have found their rhythm. */
export const WARMS = 150;
/** Seconds of fighting after which she no longer holds her fire while she comes in to board. */
export const BOLD = 130;
/** How good those who will be better than most are when it begins: worse than most, so that nobody is sunk before the fight has got going. */
export const OPENS = 0.4;

/** One raider: her hull as the server sails her, and all that is hers alone. There are always `FOES` of them, and most of the time they are nowhere. */
export class Foe implements Sim {
  x = 0; z = 0; heading = 0; speed = 0; flood = 0; wheel = 0; sail = 0; trim = 0; anchor = 1; pace = 0; turn = 0;
  /** Which of them she is, and the space her deck is. */
  readonly id: number; readonly frame: number;
  readonly pose: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
  readonly captain: Captain;
  /** What he can do that others cannot. */
  readonly tricks: Tricks;
  /** The heroes her men play. */
  readonly aces: Aces;
  /** Her men. The room gives her them; in a fight between bare ships there are none. */
  crew: Raiders | undefined;
  /** Her side, and what is wrong with it. */
  readonly hurts = new Hurts();
  /** Going round in Nix's whirlpool: nobody can mend her. */
  spun = false;
  /** What the heroes are doing to her. */
  readonly plights = new Plights(1);
  /** How good her gunners and how stout her side: 1 is a fair match for one good hand and a mate. The battle says when she turns up. */
  hard = 1;
  /** How much better than that her gunners alone are, and how much oftener her heroes have their powers. */
  skill = 1;
  /** As much of it as they have found by now: it comes with the fight, as the rhythm of their guns does, slowly at first. */
  get wit(): number { return this.skill > 1 ? OPENS + (this.skill - OPENS) * Math.min(1, this.fought / WARMS) ** 1.5 : 1; }
  /** She came with another against one person alone, and hangs back until that one is beaten or some time has gone. */
  shy = false;
  /** New hands, whom a new crew meets first: they shoot and mend as anybody would. All others know their trade. */
  raw = false;
  season(raw: boolean): void { this.raw = this.hurts.raw = raw; this.hurts.renew(); }
  guns = [0, 0, 0, 0];
  /** Which side of us she lies, how many shots she has fired, seconds since she struck, and seconds since she gave us up. */
  side = 1; /** Seconds left in which the rest of a broadside may follow its first gun, and until the next of them. */ salvo = 0; gap = 0; volleys = 0; held = 0; away = 0; /** Seconds she has fought us, and whether she has had enough and runs for good. */ fought = 0; fled = false; /** She has more left than we have, and comes in to end it. */ last = false; /** It has been settled who is the worse off. */ judged = false; /** Seconds with nobody left alive aboard. */ empty = 0;
  /** What her crew are being fooled by. */
  readonly ruses: Ruses;
  private st: VoyageState;
  constructor(st: VoyageState, id: number, ruses = new Ruses(st)) { this.st = st; this.ruses = ruses; this.id = id; this.frame = foeFrame(id); this.captain = new Captain(st); this.tricks = new Tricks(st, this); this.aces = new Aces(st, this); }

  get is(): number { return this.st.foes[this.id].is; }
  set is(v: number) { this.st.foes[this.id].is = v; }
  /** Taken, and sailed by us. See `Battle.claim`. */
  get ours(): boolean { return this.st.foes[this.id].ours; }
  set ours(v: boolean) { this.st.foes[this.id].ours = v; }
  /** Ours, and one of us alive aboard her. Left alone she fills like any other we have beaten. */
  kept = false;
  /** Where her anchor is on its way to, as for our own. And let go with the helmsman still asking for speed, it holds until he asks afresh. */
  haulTo: number | undefined; braced = false;
  get men(): number { return this.st.foes[this.id].men; }
  set men(v: number) { this.st.foes[this.id].men = v; }
  get sailing(): boolean { return this.is === FOE.SAILING; }
  /** Is there a deck to stand on: hers still, or ours, and not going down? */
  get boardable(): boolean { return this.flood < 1 && (this.is === FOE.SAILING || this.is === FOE.TAKEN); }
  /** Some of ours are fighting on her deck. Her captain has let go of the wheel, and nobody minds her guns. */
  boarded = false;
  /** Seconds for which none of her guns will fire, whatever is to blame. And is nobody at all minding her: a deck full of monkeys, say? */
  gag = 0; adrift = false;
  /** Every man of hers is at the guns, with more ships about her than she can count: nobody mends her. */
  alarm = false;
  /** Coming in to board she holds her fire: it is our ship she wants. Not late in a fight, nor when she comes to finish it: then she fires until the first of her men is over, or her line holds us. */
  get holds(): boolean { return this.captain.mood === MOOD.BOARD && (this.raw || !this.last && this.fought < BOLD || !!this.crew?.aboard || this.boarded || this.tricks.hooked); }
  /** A new ship, out of the yard. */
  fit(at: Partial<Sim>): void {
    Object.assign(this, freshShip(), at);
    this.hurts.renew(); this.captain.reset(); this.volleys = this.held = this.away = this.fought = this.empty = 0; this.fled = this.last = this.judged = this.shy = false; this.gag = 0; this.boarded = this.adrift = this.alarm = false; this.spun = false; this.plights.clear(); this.ours = this.kept = this.braced = false; this.haulTo = undefined;
    this.guns = [3, 5, 4, 6];
  }
}

/** The raiders' places in the state, both empty. */
export function berthFoes(st: VoyageState): void {
  while (st.foes.length < FOES) {
    const f = new FoeSchema();
    f.is = f.men = f.trick = f.aces = 0; f.ours = false; f.hull = 1; f.called = ''; f.ship = new ShipSchema();
    copyShip(f.ship, freshShip());
    st.foes.push(f);
  }
}
/** What everyone is told of a ship, from the one the server sails. */
export function copyShip(a: ShipSchema, b: Sim): void {
  a.x = b.x; a.z = b.z; a.heading = b.heading; a.speed = b.speed; a.flood = b.flood;
  a.wheel = b.wheel; a.sail = b.sail; a.trim = b.trim; a.anchor = b.anchor; a.pace = b.pace; a.plight ??= 0;
}
/** Places in the state for her men. */
export function manFoe(f: FoeSchema, posts: number): void {
  f.fencers.clear();
  for (let i = 0; i < posts; i++) { const m = new ManSchema(); Object.assign(m, { loose: false, x: 0, y: 0, z: 0, yaw: 0, armed: false, blows: 0, cut: 0, guard: false, work: 0, over: false, hp: 100, plight: 0 }); f.fencers.push(m); }
}
