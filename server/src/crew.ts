import { HEROES, MAX_CREW, STATION, cleanName, freshAble, freshArms, heroOf } from '@dreadmates/shared';
import { PlayerSchema, type VoyageState } from './schema.ts';

/** A number, if that is what came. `Number` itself throws at some of what a message can hold. */
const num = (v: unknown): number => (typeof v === 'number' ? v : NaN);

/** What a friend asks for as they come aboard. All of it may be missing or nonsense. */
export interface Wants { hero?: unknown; name?: unknown; team?: unknown }
/** What the room does for the crew. */
export interface CrewHooks {
  /** Put them on deck, fit to work. */
  board(p: PlayerSchema): void;
  /** They are going: take what they carry off them. */
  ashore(p: PlayerSchema): void;
  /** Somebody new in this place, or as another hero: nothing the last one had begun is theirs. */
  fresh(p: PlayerSchema): void;
}
/** Where a computer-run hero is kept in `players`. */
export const mateKey = (hero: number): string => `mate:${hero}`;

/**
 * Who is aboard. There are more heroes than places, and one of each hero to a crew. Friends come first; the places they leave go to
 * computer-run mates, in the order the captain asked for them. A friend who comes aboard a full ship takes the place of the last mate.
 */
export class Crew {
  /** Heroes the captain wants aboard whenever no friend plays them, in the order they were asked for. */
  private team = new Set<number>();
  /** Friends who have dropped off and may come back. A mate minds their body until then. */
  private away = new Set<string>();
  /** Whoever was captain when they dropped off. They get it back. */
  private was = '';
  private st: VoyageState;
  private hooks: CrewHooks;
  constructor(st: VoyageState, hooks: CrewHooks) { this.st = st; this.hooks = hooks; st.captain = 0; }

  join(id: string, o: Wants = {}): PlayerSchema {
    const first = this.friends() === 0;
    if (first) this.wanted(o.team);
    const ask = num(o.hero), taken = this.taken(), free = HEROES.filter((h) => !taken.has(h.id));
    // Someone nobody plays yet, rather than sending a mate home.
    const hero = (free.find((h) => h.id === ask) ?? free.find((h) => !this.team.has(h.id)) ?? free[0] ?? HEROES[0]).id;
    this.dismiss(hero); this.makeRoom();
    const p = this.enlist(id, hero, false);
    this.call(p, o.name);
    if (first || !this.captain) this.st.captain = p.slot + 1;
    this.muster();
    return p;
  }
  /** Gone for good. A mate takes over the hero if the captain wants one. */
  leave(id: string): void {
    const p = this.st.players.get(id);
    this.away.delete(id);
    if (this.was === id) this.was = '';
    if (!p) return;
    this.remove(id, p);
    if (this.st.captain === p.slot + 1) this.passOn();
    this.muster();
  }
  /** The connection was lost. Their body stays, minded by a mate, until they return or their time runs out. */
  drop(id: string): void {
    const p = this.st.players.get(id);
    if (!p) return;
    this.away.add(id);
    p.bot = true; p.held = 0;
    if (this.st.captain !== p.slot + 1) return;
    this.was = id;
    this.passOn();
  }
  back(id: string): void {
    const p = this.st.players.get(id);
    this.away.delete(id);
    if (!p) return;
    p.bot = false; p.held = 0;
    if (this.was === id || !this.captain) { this.was = ''; this.st.captain = p.slot + 1; }
  }

  /** Change to another hero, if no friend has them. True if it was done. */
  pick(id: string, hero: unknown): boolean {
    const p = this.st.players.get(id), h = heroOf(num(hero));
    if (!p || p.bot || !h || p.hero === h.id || this.taken().has(h.id)) return false;
    this.dismiss(h.id);
    const own = p.name !== heroOf(p.hero)?.name;
    p.hero = h.id;
    // A new hero starts afresh, and lets go of whatever the last one was doing.
    if (p.station === STATION.ROPE) p.station = STATION.NONE;
    Object.assign(p, freshAble()); this.hooks.fresh(p);
    if (!own) p.name = h.name;
    this.muster();
    return true;
  }
  /** Take a name. Without one they go by their hero's. */
  rename(id: string, name: unknown): void { const p = this.st.players.get(id); if (p) this.call(p, name); }
  /** The captain chooses which free heroes come along. */
  hire(id: string, team: unknown): void {
    if (!this.commands(id)) return;
    this.wanted(team);
    for (const h of HEROES) if (!this.team.has(h.id)) this.dismiss(h.id);
    this.muster();
  }
  /** The captain hands the role to another friend. */
  handOver(id: string, slot: unknown): void {
    if (!this.commands(id)) return;
    for (const p of this.st.players.values()) if (p.slot === slot && !p.bot) { this.st.captain = p.slot + 1; this.was = ''; }
  }
  /** Is this the captain? */
  commands(id: string): boolean { const p = this.st.players.get(id); return !!p && !p.bot && this.st.captain === p.slot + 1; }
  /** Friends who hold a place, here or on their way back. */
  friends(): number { let n = 0; for (const [id, p] of this.st.players) if (!p.bot || this.away.has(id)) n++; return n; }

  /** Is any friend here right now? */
  get manned(): boolean { for (const p of this.st.players.values()) if (!p.bot) return true; return false; }
  private get captain(): boolean { for (const p of this.st.players.values()) if (p.slot + 1 === this.st.captain) return !p.bot; return false; }
  /** To whoever of those here has been aboard longest. With nobody here it stays where it is. */
  private passOn(): void {
    for (const p of this.st.players.values()) if (!p.bot) { this.st.captain = p.slot + 1; return; }
    if (this.friends() === 0) this.st.captain = 0;
  }
  private wanted(team: unknown): void {
    if (!Array.isArray(team)) return;
    this.team.clear();
    for (const h of team.slice(0, HEROES.length)) if (heroOf(num(h))) this.team.add(num(h));
  }
  /** Heroes played by a friend, or kept for one. */
  private taken(): Set<number> { const s = new Set<number>(); for (const [id, p] of this.st.players) if (!p.bot || this.away.has(id)) s.add(p.hero); return s; }
  private call(p: PlayerSchema, name: unknown): void { p.name = cleanName(name) || (heroOf(p.hero)?.name ?? ''); }
  /** Bring aboard every wanted mate whose hero is free. */
  private muster(): void {
    if (this.friends() === 0) { for (const h of HEROES) this.dismiss(h.id); return; }
    const here = new Set([...this.st.players.values()].map((p) => p.hero));
    for (const h of this.team) if (this.crew < MAX_CREW && !here.has(h)) this.enlist(mateKey(h), h, true);
  }
  /** Bodies in the crew's places. Bo has one of his own. */
  private get crew(): number { let n = 0; for (const p of this.st.players.values()) if (p.slot < MAX_CREW) n++; return n; }
  /** A friend is coming: the mate asked for last goes home if every place is taken. */
  private makeRoom(): void { for (const h of [...this.team].reverse()) { if (this.crew < MAX_CREW) return; this.dismiss(h); } }
  private dismiss(hero: number): void { const k = mateKey(hero), p = this.st.players.get(k); if (p) this.remove(k, p); }
  private remove(id: string, p: PlayerSchema): void { this.hooks.ashore(p); this.st.players.delete(id); }
  private enlist(id: string, hero: number, bot: boolean): PlayerSchema {
    const used = new Set([...this.st.players.values()].map((p) => p.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const p = new PlayerSchema();
    p.slot = slot; p.hero = hero; p.bot = bot; p.name = heroOf(hero)?.name ?? '';
    // Unset fields would reach other players as undefined.
    p.yaw = p.pitch = p.ctl = p.ctl2 = p.held = p.load = 0;
    Object.assign(p, freshArms(), freshAble());
    this.hooks.board(p);
    this.st.players.set(id, p);
    this.hooks.fresh(p);
    return p;
  }
}
