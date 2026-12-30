import { RATE, rng, type Rng } from './synth.ts';

/** Every stretch of music starts this long before its first beat, so a player may come in a hair early. */
export const LEAD = 0.12;
/** And rings on this long after its last one, over the start of the next. That is why no join is ever a cut. */
export const TAIL = 2.4;

export interface Note { at: number; len: number; midi: number }
const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Reads a tune written the way fiddlers write them down (ABC): letters, `'` and `,` for octaves, `^ _ =`, and lengths such as `2`, `/` or `3/2`. `sharps` lists the letters the key raises, `flats` those it lowers. */
export function tune(abc: string, sharps = '', flats = ''): Note[] {
  const out: Note[] = [];
  let at = 0;
  for (const m of abc.matchAll(/([_^=]?)([A-Ga-gz])([',]*)(\d*)(\/?)(\d*)/g)) {
    const [, mark, letter, oct, a, slash, b] = m, up = letter.toUpperCase(), len = (a ? Number(a) : 1) / (slash ? Number(b || 2) : 1);
    if (letter !== 'z') {
      const bend = mark === '^' ? 1 : mark === '_' ? -1 : mark === '=' ? 0 : sharps.includes(up) ? 1 : flats.includes(up) ? -1 : 0;
      out.push({ at, len, midi: 60 + STEP[up] + bend + (letter === up ? 0 : 12) + [...oct].reduce((s, c) => s + (c === "'" ? 12 : -12), 0) });
    }
    at += len;
  }
  return out;
}
/** Length of a written tune, rests included. */
export const lengthOf = (abc: string): number => { let n = 0; for (const [, a, slash, b] of abc.matchAll(/[A-Ga-gz][',]*(\d*)(\/?)(\d*)/g)) n += (a ? Number(a) : 1) / (slash ? Number(b || 2) : 1); return n; };

/** Pitches of a chord by name, as steps above C: "Dm", "C", "A7". */
export function chord(name: string): number[] {
  const root = STEP[name[0]] + (name[1] === 'b' ? -1 : 0), minor = name.includes('m');
  return [root, root + (minor ? 3 : 4), root + 7, ...(name.includes('7') ? [root + 10] : [])].map((n) => (n + 12) % 12);
}
/** The chord note nearest to `midi` on one side of it: +1 above, -1 below. */
export function beside(midi: number, notes: readonly number[], side: 1 | -1, atLeast = 3): number { for (let k = atLeast; k < 13; k++) if (notes.includes((midi + side * k + 120) % 12)) return midi + side * k; return midi; }

/** One layer of a stretch of music, in stereo, with the air it is heard in. */
interface Stem { l: Float32Array; r: Float32Array; wet: Float32Array }

/** Lays notes into a stretch of music. Times are in beats from its start. */
export class Band {
  readonly stems: Stem[];
  readonly r: Rng;
  /** Seconds of a beat, bent for a lilt. */
  private when: (beat: number) => number;
  constructor(seconds: number, layers: number, seed: number, when: (beat: number) => number) {
    const n = Math.ceil((LEAD + seconds + TAIL) * RATE);
    this.stems = Array.from({ length: layers }, () => ({ l: new Float32Array(n), r: new Float32Array(n), wet: new Float32Array(n) }));
    this.r = rng(seed); this.when = when;
  }
  seconds(from: number, beats: number): number { return this.when(from + beats) - this.when(from); }
  /** A little early or late, a little louder or softer: `loose` is the usual slip, in seconds. */
  lay(note: Float32Array, beat: number, gain: number, pan = 0, air = 0.2, layer = 0, loose = 0.007): void {
    const s = this.stems[layer], slip = (this.r() + this.r() - 1) * loose, at = Math.max(0, Math.round((LEAD + this.when(beat) + slip) * RATE));
    const g = gain * (0.9 + this.r() * 0.2), a = ((pan + 1) * Math.PI) / 4, gl = g * Math.cos(a), gr = g * Math.sin(a), gw = g * air, n = Math.min(note.length, s.l.length - at);
    for (let i = 0; i < n; i++) { const x = note[i]; s.l[at + i] += x * gl; s.r[at + i] += x * gr; s.wet[at + i] += x * gw; }
  }
  /** Adds the air round the players: wood close by, then open sky. Short, so nothing sounds like a church. */
  finish(gain: number): Stem[] {
    for (const s of this.stems) { air(s); shut(s.l, gain); shut(s.r, gain); }
    return this.stems;
  }
}
function shut(x: Float32Array, gain: number): void {
  const n = x.length, fade = (0.5 * RATE) | 0;
  for (let i = 0; i < n; i++) x[i] *= gain;
  for (let i = 0; i < fade; i++) x[n - 1 - i] *= i / fade;
}
const LINES = [743, 907, 1129, 1361], KEEP = LINES.map((n) => 10 ** ((-3 * n) / RATE / 0.95));
/** Four delays feeding one another. Written out long, because it runs for every sample there is. */
function air({ l, r, wet }: Stem): void {
  const [A, B, C, D] = LINES.map((n) => new Float32Array(n)), [ka, kb, kc, kd] = KEEP, [na, nb, nc, nd] = LINES, e1 = (0.011 * RATE) | 0, e2 = (0.019 * RATE) | 0;
  let ia = 0, ib = 0, ic = 0, id = 0, da = 0, db = 0, dc = 0, dd = 0;
  for (let i = 0; i < wet.length; i++) {
    const a = A[ia], b = B[ib], c = C[ic], d = D[id], sum = (a + b + c + d) * 0.5, x = wet[i] * 0.5 + 1e-18;
    l[i] += (a - c) * 0.75; r[i] += (b - d) * 0.75;
    if (i >= e2) { l[i] += wet[i - e1] * 0.4; r[i] += wet[i - e2] * 0.4; }
    A[ia] = da += 0.42 * ((a - sum) * ka + x - da); B[ib] = db += 0.42 * ((b - sum) * kb + x - db); C[ic] = dc += 0.42 * ((c - sum) * kc + x - dc); D[id] = dd += 0.42 * ((d - sum) * kd + x - dd);
    if (++ia === na) ia = 0; if (++ib === nb) ib = 0; if (++ic === nc) ic = 0; if (++id === nd) id = 0;
  }
}
