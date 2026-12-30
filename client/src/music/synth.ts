/**
 * The band: instruments made from arithmetic. Every function gives back one whole note, ready to be laid into a piece.
 * Nothing here knows about the browser, so the same code runs in the game's worker and in tools/music.mjs.
 */
export const RATE = 32000;
export type Rng = () => number;
export const rng = (seed: number): Rng => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

const TABLE = 2048, MASK = TABLE - 1, SINE = Float32Array.from({ length: TABLE }, (_, i) => Math.sin((i / TABLE) * 2 * Math.PI));
/** Nothing is made above this, so nothing folds back down. */
const TOP = RATE * 0.42;
const blank = (seconds: number) => new Float32Array(Math.max(1, Math.ceil(seconds * RATE)));
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** How strongly something lets each pitch through, and by how much it turns it. */
type Body = (f: number) => [gain: number, turn: number];
const resonance = (f: number, at: number, width: number): [number, number] => { const r = f / at, a = 1 - r * r, b = (f * width) / (at * at); return [1 / Math.hypot(a, b), -Math.atan2(b, a)]; };
/** Wooden boxes: a few broad humps over a floor, and a roll-off at the top. */
const wood = (humps: readonly (readonly [at: number, gain: number, width: number])[], floor: number, top: number): Body => (f) => {
  let g = floor;
  for (const [at, gain, width] of humps) g += gain * Math.exp(-(((f - at) / width) ** 2));
  // Every real box has fine ripples too, and they are what make a note shimmer under vibrato.
  g *= 1 + 0.35 * Math.sin(f * 0.021) * Math.sin(f * 0.0083 + 1);
  return [g / (1 + (f / top) ** 4), f * 0.0071 + Math.sin(f * 0.013) * 2];
};

/** One turn of a wave whose partials fall off as `slope` and then pass through a body. */
const tables = new Map<string, Float32Array>();
function wave(name: string, f: number, slope: number, body: Body): Float32Array {
  const key = `${name}${Math.round(f * 20)}`, had = tables.get(key);
  if (had) return had;
  const t = new Float32Array(TABLE);
  let power = 0;
  for (let k = 1; k * f < TOP; k++) {
    const [g, turn] = body(k * f), a = g * k ** -slope, p = ((turn / (2 * Math.PI)) * TABLE + 16 * TABLE) | 0;
    if (a < 1e-5) continue;
    power += a * a;
    for (let i = 0; i < TABLE; i++) t[i] += a * SINE[(k * i + p) & MASK];
  }
  const n = 1 / Math.sqrt(power / 2);
  for (let i = 0; i < TABLE; i++) t[i] *= n;
  if (tables.size > 700) tables.clear();
  tables.set(key, t);
  return t;
}
const read = (t: Float32Array, p: number): number => { const i = p | 0, k = p - i; return t[i & MASK] * (1 - k) + t[(i + 1) & MASK] * k; };

/** Noise passed through one resonance and laid into `out`, with a rise and fall of its own. */
function breath(out: Float32Array, r: Rng, from: number, seconds: number, at: number, q: number, gain: number, up = 0.01): void {
  const a = Math.max(0, (from * RATE) | 0), n = Math.min(out.length - a, (seconds * RATE) | 0), g = Math.min(1.5, 2 * Math.sin((Math.PI * at) / RATE)), d = 1 / q, rise = Math.max(1, up * RATE);
  let low = 0, band = 0;
  for (let i = 0; i < n; i++) {
    low += g * band; band += g * (r() * 2 - 1 - low - d * band);
    out[a + i] += band * gain * Math.min(1, i / rise) * (1 - i / n) ** 2;
  }
}
/** A struck mode: rings at `f`, sliding down to it from `f + drop`. */
function ring(out: Float32Array, from: number, f: number, drop: number, decay: number, gain: number): void {
  const a = Math.max(0, (from * RATE) | 0), n = Math.min(out.length - a, (decay * 7 * RATE) | 0);
  let p = 0;
  for (let i = 0; i < n; i++) { const s = i / RATE; p += ((f + drop * Math.exp(-s * 38)) / RATE) * TABLE; out[a + i] += gain * SINE[(p | 0) & MASK] * Math.exp(-s / decay) * Math.min(1, i / 40); }
}
/** Bring a buffer smoothly to nothing at its very end. */
function close(out: Float32Array, seconds = 0.02): Float32Array { const n = Math.min(out.length, (seconds * RATE) | 0); for (let i = 0; i < n; i++) out[out.length - 1 - i] *= i / n; return out; }

/** A wandering value that never strays far: hands and throats are never quite still. */
class Drift {
  private v = 0; private to = 0; private left = 0;
  private r: Rng; private every: number;
  constructor(r: Rng, seconds: number) { this.r = r; this.every = (seconds * RATE) / 16; }
  /** Call once every 16 samples. */
  next(): number { if (this.left-- <= 0) { this.to = this.r() * 2 - 1; this.left = this.every * (0.5 + this.r()); } return (this.v += (this.to - this.v) * (3 / this.every)); }
}

/** Notes already made, oldest first. Players repeat themselves, so most of a piece is made of notes heard before; each comes in three slightly different tellings. */
const made = new Map<string, Float32Array>();
const KEPT = 8e6, TELLINGS = 3;
let kept = 0;
function once(key: string, r: Rng, make: (r: Rng) => Float32Array, tellings = TELLINGS): Float32Array {
  const k = `${key}/${(r() * tellings) | 0}`;
  let n = made.get(k);
  if (n) return n;
  let h = 2166136261;
  for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619);
  made.set(k, (n = make(rng(h))));
  kept += n.length;
  for (const [old, x] of made) { if (kept <= KEPT) break; made.delete(old); kept -= x.length; }
  return n;
}
/** Lengths to the nearest 30 ms, so that notes can be shared. */
const near = (seconds: number): number => Math.max(1, Math.round(seconds / 0.03)) * 0.03;

// --- Reeds ---
const BOX = wood([[420, 0.7, 260], [1150, 1, 500], [2300, 0.95, 700], [3600, 0.25, 900]], 0.42, 4000);
/** A small squeezebox. Two reeds a hair apart, an octave reed behind them, air, and a button. `swell` leans on the bellows. */
export const box = (midi: number, seconds: number, r: Rng, swell = 0.25): Float32Array => { const s = near(seconds); return once(`box${midi},${s},${swell}`, r, (q) => reeds(midi, s, q, swell)); };
function reeds(midi: number, seconds: number, r: Rng, swell: number): Float32Array {
  const f = hz(midi), hold = Math.max(0.06, seconds), out = blank(hold + 0.14), t = wave('box', f, 0.92, BOX), up = wave('boxup', f * 2, 1, BOX);
  const beat = 0.9 + r() * 0.5, arm = new Drift(r, 0.35);
  let a = r() * TABLE, b = r() * TABLE, c = r() * TABLE, lean = 0;
  for (let i = 0; i < out.length; i++) {
    const s = i / RATE;
    if (!(i & 15)) lean = arm.next();
    // A reed starts slightly flat and speaks after a moment; low ones take longer.
    const bend = 1 - 0.011 * Math.exp(-s * 42), step = (TABLE / RATE) * bend;
    a += (f - beat) * step; b += (f + beat) * step; c += f * 2.0015 * step;
    const env = ease(s / (0.028 + 9 / f)) * (s > hold ? Math.max(0, 1 - (s - hold) / 0.09) ** 1.5 : 1) * (1 - swell * 0.4 + swell * Math.sin(Math.min(1, s / hold) * Math.PI) + lean * 0.09);
    out[i] = (read(t, a) * 0.52 + read(t, b) * 0.48 + read(up, c) * 0.13) * env;
  }
  breath(out, r, 0, hold + 0.1, 2600, 0.8, 0.018, 0.05);
  breath(out, r, 0, 0.018, 1900, 2, 0.12, 0.001);
  return close(out);
}

// --- Gut under a bow ---
const FIDDLE = wood([[285, 0.95, 60], [470, 1.15, 90], [570, 0.8, 70], [980, 0.55, 200], [1500, 0.3, 300], [2650, 0.6, 750]], 0.24, 4300);
const CELLO = wood([[98, 0.8, 30], [185, 1.1, 45], [225, 0.9, 40], [410, 0.7, 120], [720, 0.4, 200], [1900, 0.4, 600]], 0.22, 3400);
/** One bowed string. `from` is how many half-tones below the note the finger slides from. `short` is a bow that bites and leaves. */
function bowed(name: string, body: Body, midi: number, seconds: number, r: Rng, from: number, short: boolean): Float32Array {
  const f = hz(midi), big = name === 'low', hold = Math.max(0.05, seconds), out = blank(hold + (short ? 0.22 : 0.16));
  // The same string read a little flat and a little sharp. Vibrato moves between the two, so the wood colours it as it does a real one.
  const wide = 0.011, flat = wave(name, f * (1 - wide), big ? 1.05 : 1.04, body), sharp = wave(name, f * (1 + wide), big ? 1.05 : 1.04, body);
  const rate = (big ? 4.7 : 5.5) + r() * 0.6, depth = (big ? 0.55 : 0.8) * (0.8 + r() * 0.4), hand = new Drift(r, 0.12), arm = new Drift(r, 0.22), start = r() * 6.28;
  let p = r() * TABLE, wobble = 0, press = 0;
  for (let i = 0; i < out.length; i++) {
    const s = i / RATE;
    if (!(i & 15)) { wobble = hand.next(); press = arm.next(); }
    const vib = short ? 0 : Math.sin(start + s * rate * 6.283) * depth * ease((s - 0.16) / 0.4), lean = vib * 0.5 + 0.5;
    p += f * (1 + vib * wide + wobble * 0.0017 - from * 0.0578 * Math.exp(-s * 24)) * (TABLE / RATE);
    const env = short ? ease(s / 0.012) * (s < hold ? 1 - 0.35 * (s / hold) : 0.65 * Math.exp(-(s - hold) / 0.045))
      : ease(s / (big ? 0.11 : 0.06)) * (s > hold ? Math.exp(-(s - hold) / 0.035) : 1) * (0.86 + 0.14 * Math.sin(Math.min(1, s / hold) * Math.PI) + press * 0.1);
    out[i] = (read(flat, p) * (1 - lean) + read(sharp, p) * lean) * env;
  }
  // Rosin: a scratch as the bow takes hold, and a whisper after it.
  breath(out, r, 0, 0.05, big ? 900 : 2300, 1.2, short ? 0.5 : 0.16, 0.002);
  breath(out, r, 0, hold, big ? 1500 : 3300, 0.8, big ? 0.035 : 0.045, 0.05);
  return close(out);
}
export const fiddle = (midi: number, seconds: number, r: Rng, from = 0): Float32Array => { const s = near(seconds), f = Math.round(from * 2) / 2; return once(`fiddle${midi},${s},${f}`, r, (q) => bowed('fiddle', FIDDLE, midi, s, q, f, false)); };
/** Low strings, three together, never quite at once and never quite in tune. */
export const low = (midi: number, seconds: number, r: Rng, short = false): Float32Array => { const s = near(seconds); return once(`low${midi},${s},${short}`, r, (q) => trio(midi, s, q, short)); };
function trio(midi: number, seconds: number, r: Rng, short: boolean): Float32Array {
  const out = blank(seconds + 0.26);
  for (let k = 0; k < 3; k++) { const v = bowed('low', CELLO, midi + (k - 1) * 0.055, seconds, r, 0, short), at = (r() * (short ? 0.012 : 0.03) * RATE) | 0; for (let i = 0; i < v.length && at + i < out.length; i++) out[at + i] += v[i] * 0.5; }
  return close(out);
}

// --- Gut under a finger ---
/** A plucked pair of strings on a round wooden body, let ring for `seconds`. `soft` is the flesh of a thumb, 0 is a quill. */
export const pluck = (midi: number, seconds: number, r: Rng, soft = 0.4): Float32Array => { const s = near(seconds); return once(`pluck${midi},${s},${soft}`, r, (q) => gut(midi, s, q, soft)); };
function gut(midi: number, seconds: number, r: Rng, soft: number): Float32Array {
  const f = hz(midi), out = blank(seconds + 0.1), dry = new Float32Array(out.length);
  for (let k = 0; k < 2; k++) {
    // The averaging in the loop is itself a delay, so it is taken off the string's length. The rest is made up by an all-pass.
    const damp = 0.22 + soft * 0.24, length = RATE / (f * (1 + (k ? 0.0011 : -0.0009))) - damp, whole = Math.floor(length - 0.4), part = length - whole, ap = (1 - part) / (1 + part), line = new Float32Array(whole);
    const keep = 0.001 ** (1 / (f * (1.5 + 260 / f)));
    // The pluck: a rounded burst, taken a seventh of the way along the string.
    let lp = 0, mean = 0;
    const pick = Math.max(1, (whole / 7) | 0), smooth = 0.25 + (1 - soft) * 0.55, burst = Array.from({ length: whole }, () => (lp += smooth * (r() * 2 - 1 - lp)));
    for (let i = 0; i < whole; i++) { line[i] = burst[i] - burst[(i + pick) % whole]; mean += line[i] / whole; }
    let power = 0;
    for (let i = 0; i < whole; i++) { line[i] -= mean; power += line[i] ** 2; }
    const level = 0.5 / Math.sqrt(power / whole);
    let at = 0, was = 0, apx = 0, apy = 0;
    for (let i = k * ((0.005 * RATE) | 0); i < out.length; i++) {
      const x = line[at], y = (x * (1 - damp) + was * damp) * keep; was = x;
      const z = ap * y + apx - ap * apy; apx = y; apy = z;
      line[at] = z; if (++at === whole) at = 0;
      dry[i] += x * level;
    }
  }
  // The belly of the instrument.
  const modes = [[105, 0.35, 5], [215, 0.5, 6], [430, 0.4, 5], [1250, 0.3, 2]].map(([at, g, q]) => ({ c: 2 * Math.sin((Math.PI * at) / RATE), g, d: 1 / q, lo: 0, bd: 0 }));
  for (let i = 0; i < out.length; i++) { const x = dry[i]; let y = x * 0.62; for (const m of modes) { m.lo += m.c * m.bd; m.bd += m.c * (x - m.lo - m.d * m.bd); y += m.bd * m.g; } out[i] = y; }
  breath(out, r, 0, 0.012, 1500 + (1 - soft) * 1500, 1.5, 0.18 - soft * 0.1, 0.001);
  return close(out, Math.min(0.25, seconds * 0.4));
}

// --- Skin, wood and hands ---
/** A big frame drum. `hard` is how squarely it is struck; the light strokes are fingertips near the rim. */
export const drum = (f: number, hard: number, r: Rng): Float32Array => once(`drum${f},${hard}`, r, (q) => skin(f, hard, q));
function skin(f: number, hard: number, r: Rng): Float32Array {
  const out = blank(0.4 + 45 / f), k = 1 + (r() - 0.5) * 0.02;
  [[1, 1, 0.2], [1.59, 0.55, 0.12], [2.14, 0.35, 0.08], [2.3, 0.25, 0.08], [2.65, 0.2, 0.06], [3.16, 0.14, 0.05]].forEach(([m, g, d], i) => ring(out, 0, f * m * k, f * 0.28 * hard, d * (70 / f) ** 0.5, g * (i ? 0.4 + 0.6 * (1 - hard) + r() * 0.2 : 0.35 + hard * 0.65) * 0.8));
  breath(out, r, 0, 0.045, 700 + (1 - hard) * 1400, 0.9, 0.5 * (0.4 + hard * 0.6), 0.0015);
  return close(out, 0.05);
}
/** `n` pairs of boots on a wooden deck, more or less together. */
export const stamp = (n: number, r: Rng): Float32Array => once(`stamp${n},${(r() * 3) | 0}`, r, (q) => boots(n, q));
function boots(n: number, r: Rng): Float32Array {
  const out = blank(0.55), g = 1.1 / Math.sqrt(n);
  for (let k = 0; k < n; k++) {
    const at = 0.02 + (r() + r()) * 0.016, w = 0.75 + r() * 0.5, m = 0.9 + r() * 0.22;
    ring(out, at, 62 * m, 46, 0.075, 0.8 * g * w); ring(out, at, 148 * m, 30, 0.045, 0.42 * g * w); ring(out, at, 263 * m, 0, 0.028, 0.26 * g * w); ring(out, at, 415 * m, 0, 0.016, 0.16 * g * w);
    breath(out, r, at, 0.05, 520 + r() * 500, 0.7, 0.42 * g * w, 0.001);
    breath(out, r, at + 0.012, 0.09, 1900 + r() * 900, 0.7, 0.05 * g * w, 0.004);
  }
  return close(out, 0.08);
}
export const clap = (n: number, r: Rng): Float32Array => once(`clap${n},${(r() * 3) | 0}`, r, (q) => hands(n, q));
function hands(n: number, r: Rng): Float32Array {
  const out = blank(0.3), g = 1.25 / Math.sqrt(n);
  for (let k = 0; k < n; k++) {
    const at = 0.02 + (r() + r()) * 0.013, f = 850 + r() * 950, w = 0.7 + r() * 0.6;
    for (let j = 0; j < 3; j++) breath(out, r, at + j * (0.004 + r() * 0.004), 0.012, f, 1.6, 0.42 * g * w, 0.0006);
    breath(out, r, at + 0.012, 0.075, f * 1.08, 1.5, 0.5 * g * w, 0.001);
  }
  return close(out, 0.05);
}

// --- Throats ---
/** Where a grown man's mouth rings for each vowel. */
const MOUTH: Record<string, readonly number[]> = { a: [710, 1130, 2480, 3350], e: [510, 1780, 2470, 3400], i: [310, 2120, 2820, 3500], o: [480, 860, 2420, 3250], u: [330, 780, 2280, 3200] };
const WIDTH = [85, 105, 150, 230, 320];
export interface Throat { id: number; /** Size of the head: under 1 is a big man. */ size: number; rate: number; depth: number; /** Half-tones out of tune. */ off: number; late: number; rough: number }
/** A singer who is the same person every time he opens his mouth. */
export const throat = (id: number): Throat => { const r = rng(id * 7919 + 13); return { id, size: 0.93 + r() * 0.17, rate: 4.4 + r() * 1.3, depth: 0.35 + r() * 0.5, off: (r() - 0.5) * 0.2, late: (r() - 0.35) * 0.04, rough: 0.35 + r() * 0.65 }; };
const mouth = (vowel: string, size: number): Body => { const at = [...MOUTH[vowel], 4300]; return (f) => { let g = 1, turn = 0; for (let i = 0; i < 5; i++) { const [a, b] = resonance(f, at[i] * size, WIDTH[i]); g *= a; turn += b; } return [g * Math.min(1.6, 0.75 + f / 1500), turn]; }; };
/**
 * One sung syllable. `say` is a vowel, with an `h` before it for a breath ("he"), or a second vowel to glide to ("ei").
 * `push` runs from a hum at 0 to a shout at 1.
 */
export const voice = (who: Throat, midi: number, seconds: number, say: string, push: number, r: Rng): Float32Array => { const s = near(seconds), p = Math.round(push * 6) / 6; return once(`voice${who.id},${midi},${s},${say},${p}`, r, (q) => sing(who, midi, s, say, p, q), 2); };
function sing(who: Throat, midi: number, seconds: number, say: string, push: number, r: Rng): Float32Array {
  const h = say[0] === 'h', v = h ? say.slice(1) : say, f = hz(midi + who.off + (r() - 0.5) * 0.12), hold = Math.max(0.07, seconds), out = blank(hold + 0.16);
  const slope = 1.32 - push * 0.42, wide = 0.013, at = (vowel: string, k: number) => wave(`v${who.id}${vowel}${Math.round(push * 9)}`, f * (1 + k * wide), slope, mouth(vowel, who.size));
  const last = v[1] ?? v[0], flat = at(v[0], -1), sharp = at(v[0], 1), flat2 = last === v[0] ? flat : at(last, -1), sharp2 = last === v[0] ? sharp : at(last, 1), shut = at('u', 0);
  const pitch = new Drift(r, 0.16), shake = new Drift(r, 0.03), force = new Drift(r, 0.2), start = r() * 6.28, scoop = (0.35 + r() * 0.9) * (h ? 1.5 : 1);
  // Lips, breath and pitch move slowly, so they are worked out every 16 samples and the loudness glides between.
  let p = r() * TABLE, env = 0;
  for (let i = 0; i < out.length; i += 16) {
    const s = i / RATE, e = s + 16 / RATE, end = Math.min(out.length, i + 16), wander = pitch.next(), jit = shake.next(), press = force.next();
    const vib = Math.sin(start + s * who.rate * 6.283) * who.depth * ease((s - 0.25) / 0.5), lean = vib * 0.5 + 0.5, fall = s > hold ? (s - hold) * 0.5 : 0;
    const step = f * (1 + vib * wide + wander * 0.0045 + jit * 0.0035 - scoop * 0.0578 * Math.exp(-s * 26) - fall * 0.2) * (TABLE / RATE);
    const glide = flat2 === flat ? 0 : ease((s - hold * 0.45) / (hold * 0.4)), open = h ? 1 : ease(s / 0.07);
    // The four wave shapes in play and how much of each. Every syllable opens from a closed mouth.
    const g1 = (1 - lean) * (1 - glide) * open, g2 = lean * (1 - glide) * open, g3 = (1 - lean) * glide * open, g4 = lean * glide * open, g5 = 0.7 * (1 - open);
    const to = ease(e / (h ? 0.035 : 0.05)) * (e > hold ? Math.exp(-(e - hold) / 0.032) : 1) * (1 - (0.1 + 0.2 * push) * Math.min(1, e / hold) + press * 0.12) * (1 + jit * 0.12 * push), rise = (to - env) / 16, rough = who.rough * push * 0.3;
    for (let j = i; j < end; j++) {
      p += step; env += rise;
      const n = p | 0, k = p - n, q = n & MASK, w = (n + 1) & MASK;
      let x = (flat[q] * g1 + sharp[q] * g2) * (1 - k) + (flat[w] * g1 + sharp[w] * g2) * k;
      if (glide > 0) x += (flat2[q] * g3 + sharp2[q] * g4) * (1 - k) + (flat2[w] * g3 + sharp2[w] * g4) * k;
      if (open < 1) x += (shut[q] * (1 - k) + shut[w] * k) * g5;
      // A hoarse voice beats at half its own pitch.
      out[j] = x * env * (1 + rough * SINE[(n >> 1) & MASK]);
    }
    env = to;
  }
  if (h) breath(out, r, 0, 0.11, 1500, 0.7, 0.3 * (0.4 + push), 0.02);
  breath(out, r, 0, hold, 2300 * who.size, 0.7, 0.03 + 0.02 * push, 0.05);
  return close(out);
}
