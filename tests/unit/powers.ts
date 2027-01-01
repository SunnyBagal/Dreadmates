// What the raiders' heroes make of their powers: `node tests/unit/powers.ts [raids] [line] [hands]`, `FROM=1000` for seeds nobody has steered by. The raids and the lines are those of odds.ts, fought to their end.
// For each power: how often it is begun in a raid, how often stopped in the warning, and how often it came to something. What that means for each is in `DID`. `hands` splits the work over so many processes.
import { execFile } from 'node:child_process';
import { ACE, FRAME, GRANDS, HERO, PLAY, heroOf } from '@dreadmates/shared';
import { Aces } from '../../server/src/aces.ts';
import { TestRoom } from './room.ts';
import { LINES, odds, type Line } from './odds.ts';

interface Use { h: number; grand: boolean; t: number; far: number; mood: number; foe: number; stopped: boolean; on: number; /** What there was of it to be had as it went off, and what came of it since: see `DID`. */ had: number; got: number; /** Shots of hers out of her own smoke. */ own: number; hp: number }
interface Row { seed: number; won: boolean; fled: boolean; lost: boolean; why: string; s: number; held: boolean; uses: Use[] }
/** Did it come to anything? Balls that struck us, guns of ours loaded when they got wet, more shots of ours at one who was hidden than of hers out of it, way taken off us, holes shut, health given back (for an ultimate a man on his feet again, at the least), harm done to us by whoever came over, or harm by the wave or one of us washed into the sea. */
const DID: Record<number, (u: Use) => boolean> = {
  [HERO.EMBER]: (u) => u.got >= 1, [HERO.MARLOW]: (u) => u.got >= 1, [HERO.JUNO]: (u) => u.had >= 2, [HERO.SILK]: (u) => u.got > u.own, [HERO.SMOKE]: (u) => u.got > u.own, [HERO.GALE]: (u) => (u.grand ? u.got >= 1 : u.had > 4.5),
  [HERO.TULLY]: (u) => u.had >= (u.grand ? 4 : 2), [HERO.SAFFRON]: (u) => u.had >= (u.grand ? 55 : 60), [HERO.ROOK]: (u) => u.got >= 20, [HERO.NIX]: (u) => u.got >= 20,
};
/** Seconds after it goes off in which what follows is put down to it. */
const TELLS = 12;

function raid(line: Line, seed: number): Row {
  const uses: Use[] = [], open = new Map<object, Use>(), { step: was } = Aces.prototype, { step: turn } = TestRoom.prototype; let room: any, read = 0, held = false;
  TestRoom.prototype.step = function (this: TestRoom, ...a) { room = this; turn.apply(this, a); for (; read < this.sent.length; read++) {
    const { type, m } = this.sent[read], now = this.room.state.t, live = uses.filter((u) => u.on && now - u.on < TELLS);
    if (type === 'hit' && m.k === 'ship' && m.ship === 0) for (const u of live) if (u.h === HERO.EMBER || u.h === HERO.MARLOW && now - u.on < 4) u.got++;
    if (type === 'fire') for (const u of live) if ((u.h === HERO.SILK || u.h === HERO.SMOKE) && now - u.on < 5) { if (!m.ship) u.got++; else if (m.ship === u.foe + 1) u.own++; }
  }
  for (const p of this.room.state.players.values()) if (p.frame === FRAME.WATER) for (const u of uses) if (u.h === HERO.GALE && u.grand && u.on && this.room.state.t - u.on < TELLS && !u.got) u.got = 1;
  const hp = [...this.room.state.hp].reduce((n: number, x: any) => n + x, 0);
  for (const u of uses) if (u.on && this.room.state.t - u.on < TELLS) { if (hp < u.hp && (u.h === HERO.ROOK || u.h === HERO.NIX || u.h === HERO.GALE && u.grand)) u.got += u.hp - hp; u.hp = hp; } };
  Aces.prototype.step = function (this: any, ours, ...a) {
    const before = this.play, { foe, st } = this, crew = foe.crew, health = (): number => [0, 1, 2, 3].reduce((n, i) => n + (crew?.health(i) ?? 0) * 110, 0), hp = health(), holes = foe.hurts.open, speed = ours.speed, loaded = room?.room.battle.loaded.filter((x: number) => x < 2).length ?? 0;
    was.call(this, ours, ...a);
    if (before === PLAY.READY && this.play === PLAY.WARNING) { const u: Use = { h: this.hero, grand: this.grand, t: foe.fought, far: Math.hypot(foe.x - ours.x, foe.z - ours.z), mood: foe.captain.mood, foe: foe.id, stopped: true, on: 0, had: 0, got: 0, own: 0, hp: 0 }; uses.push(u); open.set(this, u); }
    const u = open.get(this);
    if (before === PLAY.WARNING && this.play !== PLAY.WARNING && u) {
      open.delete(this);
      // Stopped by a blow, `struck` has ended it between two steps, and we find it over already.
      if (crew?.up(ACE.men[this.which]) && (u.h === HERO.ROOK || u.h === HERO.NIX ? crew.fencers.men[ACE.men[this.which]].leap > 0 || u.grand : true)) { u.stopped = false; u.on = st.t; u.hp = [...st.hp].reduce((n: number, x: any) => n + x, 0); u.had = u.h === HERO.TULLY ? holes - foe.hurts.open : u.h === HERO.SAFFRON ? health() - hp : u.h === HERO.JUNO ? loaded : speed; }
    } else if (before === PLAY.READY && u && u.stopped && this.play === PLAY.READY) open.delete(this);
    if ((typeof this.has === 'number' ? this.has >= 0 : this.has) && foe.sailing && foe.fought > 20) held = true; if (this.grand) held = false;
  };
  try { const o = odds(line, seed); /* The room is done with us the moment we go down, and odds.ts calls that spared. */ if (room.room.sim.flood >= 1) { o.lost = true; o.why = ''; } return { seed, won: o.won || o.why === 'fled', fled: o.why === 'fled', lost: o.lost, why: o.why, s: o.seconds, held, uses }; } finally { Aces.prototype.step = was; TestRoom.prototype.step = turn; }
}
const split = (line: string, from: number, n: number): Promise<Row[]> => new Promise((done, fail) => execFile(process.execPath, [import.meta.filename, String(n), line, 'raw'], { env: { ...process.env, FROM: String(from) }, maxBuffer: 1e9 }, (e, out) => (e ? fail(e) : done(out.trim().split('\n').map((l) => JSON.parse(l) as Row)))));

if (process.argv[1]?.endsWith('powers.ts')) {
  process.env.LIMIT ??= '420';
  const n = Number(process.argv[2] ?? 24), from = Number(process.env.FROM ?? 0), all = [...(process.argv[3] ?? 'all').split(',')].flatMap((l) => (l === 'all' ? Object.keys(LINES) : [l]));
  if (process.argv[4] === 'raw') { for (let i = 1; i <= n; i++) console.log(JSON.stringify(raid(all[0] as unknown as Line, from + i))); process.exit(0); }
  const hands = Number(process.argv[4] ?? 3), rows: Row[] = [];
  for (const line of all) {
    const part = Math.ceil(n / hands), got = (await Promise.all(Array.from({ length: hands }, (_, i) => split(line, from + i * part, Math.min(part, n - i * part))))).flat(), c = (f: (r: Row) => boolean): number => got.filter(f).length, u = got.flatMap((r) => r.uses);
    rows.push(...got);
    console.log(`${line.padEnd(6)} won ${c((r) => r.won)}/${n} (ran ${c((r) => r.fled)}) lost ${c((r) => r.lost)} neither ${c((r) => !r.won && !r.lost)}${['time', 'haven', 'spared', 'gone'].map((w) => { const k = c((r) => !r.won && !r.lost && r.why === w); return k ? ` ${w} ${k}` : ''; }).join('')} | ${(got.reduce((s, r) => s + r.s, 0) / n).toFixed(0)} s, under 75 s and lost ${c((r) => r.lost && r.s < 75)} | powers ${(u.length / n).toFixed(1)}, to some good ${(u.filter((x) => !x.stopped && DID[x.h](x)).length / n).toFixed(1)}, ultimates ${(u.filter((x) => x.grand).length / n).toFixed(2)}, never called ${c((r) => r.held)}`);
  }
  const u = rows.flatMap((r) => r.uses);
  for (const grand of [false, true]) for (const h of Object.keys(DID).map(Number)) {
    if (grand && !GRANDS[h]) continue;
    const mine = u.filter((x) => x.h === h && x.grand === grand), went = mine.filter((x) => !x.stopped), pc = (k: number, of: number): string => `${Math.round(100 * k / Math.max(1, of))}%`.padStart(4);
    console.log(`${(heroOf(h)!.name + (grand ? ' X' : ' Q')).padEnd(14)} begun ${String(mine.length).padStart(4)}, stopped ${pc(mine.length - went.length, mine.length)}, of the rest to some good ${pc(went.filter((x) => DID[h](x)).length, went.length)} | had ${(went.reduce((n, x) => n + x.had, 0) / Math.max(1, went.length)).toFixed(1)} got ${(went.reduce((n, x) => n + x.got, 0) / Math.max(1, went.length)).toFixed(1)} | ${(mine.reduce((n, x) => n + x.far, 0) / Math.max(1, mine.length)).toFixed(0)} m off, ${(mine.reduce((n, x) => n + x.t, 0) / Math.max(1, mine.length)).toFixed(0)} s in, captain ${[0, 1, 2, 3, 4].map((m) => mine.filter((x) => x.mood === m).length).join('/')}`);
  }
  process.exit(0);
}
