import { BODIES, CHARGE, MOVES, PAIRS, SAYS, STATION, heroOf, mayAble } from '@dreadmates/shared';
import type { Fight } from './fight.ts';
import type { GuardsView } from './guards.ts';
import type { Net } from './net.ts';
import { S } from './timeline.ts';

/** Seconds it must have been calm before anything is said, from one piece to the next, and how long one must have stood there to count as read. */
const CALM = 2.5, GAP = 6, READ = 3;
/** A guardian this near, in metres, is no time for reading. */
const NEAR = 60;

/** Something worth saying: what it is remembered by, and the words. */
export interface Piece { id: string; text: string }
/** What there is to say about one of a hero's keys, in the words of the list of keys. */
export function keyWords(hero: number, key: 'Q' | 'X'): Piece | undefined {
  const m = MOVES[hero], tips = SAYS[hero];
  if (!m || !tips) return undefined;
  const move = key === 'Q' ? m.q : m.ult;
  return { id: `${key}${hero}`, text: `${key}  ${move.name}${/[!?]$/.test(move.name) ? '' : '.'} ${key === 'Q' ? tips.q : tips.ult}` };
}

/** What we could do together with each friend aboard, by their heroes, in the words of the list of keys. */
export function pairWords(mine: number, friends: readonly number[]): Piece[] {
  return PAIRS.filter(({ heroes: [a, b] }) => (a === mine && friends.includes(b)) || (b === mine && friends.includes(a)))
    .map((p) => ({ id: `+${p.id}`, text: `${p.heroes.map((h) => heroOf(h)!.name).join(' and ')}: ${p.word} ${p.line}` }));
}

/** Says things once, one after another, and only in a calm moment. What is swept away by other news before it could be read is said again. */
export class Once {
  private calm = 0; private wait = 0;
  private now: Piece | undefined; private stood = 0;
  private known: (id: string) => boolean; private learn: (id: string) => void;
  constructor(known: (id: string) => boolean, learn: (id: string) => void) { this.known = known; this.learn = learn; }
  /** Once a frame. `shown` is what stands in the place for news. Gives what is to be put there now, if anything. */
  step(quiet: boolean, shown: string, pieces: () => readonly (Piece | undefined)[], dt: number): Piece | undefined {
    if (this.now) {
      if (shown === this.now.text) { if ((this.stood += dt) < READ) return undefined; this.learn(this.now.id); }
      this.now = undefined; this.wait = GAP;
    }
    this.wait -= dt;
    this.calm = quiet && !shown ? this.calm + dt : 0;
    if (this.calm < CALM || this.wait > 0) return undefined;
    this.now = pieces().find((p) => p && !this.known(p.id)); this.stood = 0;
    // Nothing to say: no need to look again every frame.
    if (!this.now) this.wait = 0.5;
    return this.now;
  }
}

const KEYS = 'dm-taught';
/** A list of words kept in the browser. Private windows may refuse, and then it lasts as long as the page. */
function kept(where: () => Storage, key: string): { has(id: string): boolean; add(id: string): void } {
  let all: string[] = [];
  try { all = (where().getItem(key) ?? '').split(' ').filter(Boolean); } catch { /* As above. */ }
  return { has: (id) => all.includes(id), add: (id) => { all.push(id); try { where().setItem(key, all.join(' ')); } catch { /* As above. */ } } };
}

/** The heroes of the people aboard with us. Mates do not count. */
function friends(net: Net): number[] {
  const all: number[] = [];
  for (let i = 0; i < BODIES; i++) { const o = i === net.slot ? undefined : net.mateAt(i); if (o && !o.bot && o.hero) all.push(o.hero); }
  return all;
}

/** What a new player's Q and X do, each the first time it can be used in peace, and once a voyage what we can do together with a friend. */
export class Advice {
  private taught = kept(() => localStorage, KEYS);
  /** Pairs told of on this voyage: a page loaded again is still the same one. */
  private told: ReturnType<typeof kept> | undefined;
  private once = new Once((id) => this.list(id).has(id), (id) => this.list(id).add(id));
  private list(id: string): ReturnType<typeof kept> { return id[0] === '+' ? this.told! : this.taught; }
  /** `free` is false behind a panel, or while a shout or the like is up. */
  update(net: Net, fight: Fight, guards: GuardsView, feet: { x: number; z: number }, free: boolean, dt: number): void {
    this.told ??= kept(() => sessionStorage, `dm-pairs-${net.room.roomId}`);
    const T = net.timeline.now, me = net.self;
    const quiet = free && !net.hushed && net.hp > 0 && me.station !== STATION.DOWN && T[S.flood] < 0.05 && !fight.foes.some((f) => f.is(T) !== 0) && !guards.master.up && !guards.hulks.some((h) => Math.hypot(h.x - feet.x, h.z - feet.z) < NEAR);
    const p = this.once.step(quiet, fight.news, () => [mayAble(me) ? keyWords(me.hero, 'Q') : undefined, (net.voyage.ults[net.slot] ?? 0) >= CHARGE.full ? keyWords(me.hero, 'X') : undefined, ...pairWords(me.hero ?? 0, friends(net))], dt);
    if (p) fight.advise(p.text);
  }
}
