import { randomBytes } from 'node:crypto';
import { appendFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname } from 'node:path';

/** What a line of the log can be about. `tools/evening.mjs` reads them. */
export type Entry = 'begin' | 'join' | 'drop' | 'back' | 'leave' | 'hero' | 'ship' | 'q' | 'ult' | 'pair' | 'down' | 'sold' | 'bought' | 'news' | 'feel' | 'halt' | 'on' | 'end';
/** Only news that tells how a voyage goes. The rest is chatter. */
const NEWS = new Set(['foe-sighted', 'foe-sunk', 'foe-taken', 'foe-empty', 'foe-leaves', 'foe-flees', 'foe-spares', 'boarders', 'sunk', 'new-ship', 'lair-found', 'lair-quiet', 'chest-sunk']);
/** Bytes after which it writes no more, so nobody can fill the disk by opening and closing ships. */
const MOST = 50e6;
/** Lines one voyage may write. A long, busy evening needs about a thousand. */
const LINES = 5000;
/** Seconds a page must leave between two words on how it runs. */
const EASY = 20;
/** Halts one page may tell of in a voyage, and how many of them in one minute. */
const HALTS = 200, BUNCH = 10;
/** Seconds between two signs of life. If the machine itself goes down, this is how much of the evening is lost. */
const PULSE = 60;

/**
 * A quiet log on the server's own disk of how each voyage went: one line for each thing that happened, written at once, so that nothing is
 * lost if the machine goes down. Friends are A, B, C in the order they came. It never holds a name, an address, a room code or anything typed.
 * Written only when `DM_LOG` names a file.
 */
export class Journal {
  /** Told apart from other voyages by a number that means nothing. Never from `Math.random`: a throw of those dice would change every seeded fight after it. */
  private id = randomBytes(4).toString('hex');
  private began = Date.now();
  private who = new Map<string, string>();
  private beat = 0;
  private lines = 0;
  private felt = new Map<string, number>();
  private halts = new Map<string, number[]>();
  private write: ((line: string) => void) | undefined;
  constructor(write = toFile(process.env.DM_LOG)) { this.write = write; }

  note(e: Entry, more: object = {}): void {
    if (++this.lines > LINES && e !== 'end') return;
    // The first line tells the minute it began. The others count from there.
    this.write?.(JSON.stringify({ v: this.id, m: Math.round((Date.now() - this.began) / 600) / 100, e, ...more }));
  }
  begin(ship: number): void { this.began = Date.now(); this.note('begin', { at: `${new Date(this.began).toISOString().slice(0, 16)}Z`, ship }); }
  /** The letter a friend goes by here. */
  of(session: string): string {
    const n = this.who.size;
    return this.who.get(session) ?? (this.who.set(session, n < 26 ? String.fromCharCode(65 + n) : `F${n + 1}`), this.who.get(session)!);
  }
  friend(e: Entry, session: string, more: object = {}): void { if (this.write) this.note(e, { p: this.of(session), ...more }); }
  news(id: string): void { if (NEWS.has(id) || id.startsWith('dug:') || id.startsWith('foe-robs')) this.note('news', { id }); }
  /** Called each step with the time that passed while somebody was aboard. */
  step(dt: number, aboard: () => number): void { if (this.write && (this.beat += dt) >= PULSE) { this.beat = 0; this.note('on', { n: aboard() }); } }
  /** How the game runs on a friend's own machine, by the word of their page: numbers only, and only sound ones. */
  feel(session: string, m: unknown): void {
    if (!this.write || !m || typeof m !== 'object' || Date.now() - (this.felt.get(session) ?? 0) < EASY * 1000) return;
    this.felt.set(session, Date.now());
    const out = sound(m, FEEL);
    if (Object.keys(out).length) this.friend('feel', session, out);
  }
  /** A friend's picture stood still for a moment. `powers` is what was going on in both ships, by our own word and not the page's. */
  halt(session: string, m: unknown, powers: () => object): void {
    if (!this.write || !m || typeof m !== 'object') return;
    const told = this.halts.get(session) ?? [], out = sound(m, HALT), now = Date.now();
    if (!out.ms || told.length >= HALTS || now - (told.at(-BUNCH) ?? 0) < 60000) return;
    this.halts.set(session, [...told, now]);
    this.friend('halt', session, { ...out, ...powers() });
  }
}
/** Frame intervals (95 and 99 in a hundred are shorter), ping, share of full sharpness left, storm, and once: seconds from opening the page to the deck. */
const FEEL = [['p95', 1000], ['p99', 1000], ['ping', 10000], ['sharp', 1], ['storm', 1], ['start', 3600]] as const;
/** How long it stood still, how much of that was our own code, in milliseconds, seconds since the page was opened, and 1 if it had been hidden. */
const HALT = [['ms', 1e6], ['own', 1e6], ['open', 1e6], ['hid', 1]] as const;
/** Of what a page says, only the numbers we know, and only where they can be true. */
function sound(m: object, known: readonly (readonly [string, number])[]): Record<string, number> {
  const o = m as Record<string, unknown>, out: Record<string, number> = {};
  for (const [k, most] of known) { const v = o[k]; if (typeof v === 'number' && v >= 0 && v <= most) out[k] = Math.round(v * 10) / 10; }
  return out;
}

const files = new Map<string, ((line: string) => void) | undefined>();
/** One file for all rooms. If the disk will not have it, say so once and sail on without. */
function toFile(path: string | undefined): ((line: string) => void) | undefined {
  if (!path) return undefined;
  if (files.has(path)) return files.get(path);
  let size = 0, dead = false;
  const give = (e: unknown): void => { dead = true; console.error('No more voyage log:', (e as Error).message); };
  try { mkdirSync(dirname(path), { recursive: true }); size = statSync(path, { throwIfNoEntry: false })?.size ?? 0; } catch (e) { give(e); }
  const write = (line: string): void => {
    if (dead) return;
    if (size > MOST) return give(new Error('it is full'));
    // A handful of short lines a minute, so there is no need to queue them, and none is lost when the server stops.
    try { appendFileSync(path, `${line}\n`); size += line.length + 1; } catch (e) { give(e); }
  };
  files.set(path, write);
  return write;
}
