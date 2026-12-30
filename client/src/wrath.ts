import { RATE, rng } from './music/synth.ts';

/**
 * The guardians by ear: weight, iron, stone and rage. Each sound is built in layers, as for a film: a crack you flinch at, a drop you feel in the chest,
 * what breaks and falls afterwards, and the black island throwing it all back. Worked out sample by sample; nothing here is a recording.
 * Made once, in a worker, since it is far too much for a frame. The same code runs in `tools/wrath.mjs`, which writes them to a file and measures them.
 */
export const WRATHS = ['smash', 'crater', 'step', 'swing', 'growl', 'roar', 'chain', 'toll', 'gale', 'fire', 'crack', 'rattle', 'bone', 'hurt'] as const;
export type Wrath = (typeof WRATHS)[number];
/** How many tellings of each there are, how loud its loudest moment is, and how far it carries in metres. */
export const TOLD: Record<Wrath, readonly [tellings: number, peak: number, reach: number]> = {
  smash: [3, 0.95, 22], crater: [2, 1.1, 30], step: [3, 0.6, 18], swing: [3, 0.46, 17], growl: [3, 0.48, 24], roar: [3, 0.78, 40], chain: [2, 0.55, 20],
  toll: [1, 0.7, 50], gale: [2, 0.38, 30], fire: [2, 0.65, 28], crack: [1, 1, 32], rattle: [3, 0.55, 15], bone: [3, 0.7, 14], hurt: [3, 0.85, 14],
};
/** How much of the crunch between a voice and a hiss is brought out of each. Without it they are only felt, and on small speakers not even that. */
const BITE: Record<Wrath, number> = { smash: 1.5, crater: 1.4, step: 2, swing: 3.6, growl: 2.6, roar: 2, chain: 0.7, toll: 2, gale: 3.4, fire: 1.2, crack: 1.4, rattle: 0.9, bone: 2.6, hurt: 2.4 };
export interface Told { l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer> }

const TAU = 2 * Math.PI, ease = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** A pitch that slides through these places: [seconds, value], in order. */
const path = (...p: readonly (readonly [number, number])[]) => (t: number): number => { for (let i = 1; i < p.length; i++) if (t < p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * ease((t - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return p[p.length - 1][1]; };
/** A resonance whose pitch may move. `band` is what lies round it, `low` what lies under it. */
class Pass {
  private a = 0; private b = 0; low = 0; band = 0;
  run(x: number, f: number, q: number): this {
    const g = Math.tan(Math.PI * Math.min(0.45, f / RATE)), k = 1 / q, h = 1 / (1 + g * (g + k)), v3 = x - this.b, v1 = h * (this.a + g * v3), v2 = this.b + g * v1;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.low = v2; this.band = v1 * k; return this;
  }
}

/** One telling of one of them, in stereo. */
export function wrath(kind: Wrath, seed: number): Told {
  const r = rng(seed * 6151 + WRATHS.indexOf(kind) * 977 + 3), noise = (): number => r() * 2 - 1, off = (by: number): number => 1 + noise() * by;
  let dry = new Float32Array(0), long = 0;
  const begin = (seconds: number): void => { long = seconds; dry = new Float32Array(Math.round(seconds * RATE)); };
  const lay = (from: number, seconds: number, at: (t: number, u: number) => number): void => { const a = Math.round(from * RATE), n = Math.min(dry.length - a, Math.round(seconds * RATE)); for (let i = 0; i < n; i++) dry[a + i] += at(i / RATE, i / n) * Math.min(1, i / 16); };
  /** Drive everything so far hard into the stops: it thickens, and even small speakers then tell of the lowest notes. */
  const drive = (by: number): void => { for (let i = 0; i < dry.length; i++) dry[i] = Math.tanh(dry[i] * by); };

  /** The drop: from a knock to a note felt more than heard. */
  const drop = (from: number, gain: number, high: number, low: number, seconds: number): void => { let p = 0; lay(from, seconds, (t, u) => { p += (low + (high - low) * Math.exp(-t * 17)) / RATE; return Math.tanh(Math.sin(TAU * p) * 2.4) * gain * Math.exp(-t * 3.4 / seconds) * (1 - u); }); };
  /** The crack at the front of a blow: everything at once, for a hundredth of a second. */
  const snap = (from: number, gain: number, f: number, quick: number): void => { const a = new Pass(), b = new Pass(); lay(from, 0.16, (t) => { const x = noise(); return Math.tanh((a.run(x, f, 0.6).band * 3 + b.run(x, f * 0.3, 0.7).band * 4) * Math.exp(-t * quick)) * gain; }); };
  /** The body of it: earth giving way, dark and rough. */
  const earth = (from: number, gain: number, f: number, seconds: number): void => { const a = new Pass(), b = new Pass(); let brown = 0; lay(from, seconds, (t, u) => { brown = brown * 0.985 + noise() * 0.2; const k = Math.exp(-t * 4.5 / seconds) * (1 - u); return Math.tanh((a.run(brown, f * (0.35 + 0.65 * k), 0.8).low * 3 + b.run(noise(), f * 0.6, 1.1).band * 1.1) * k * 1.6) * gain; }); };
  /** What was broken comes down again: stones, thick at first and then one by one. */
  const rubble = (from: number, gain: number, n: number, seconds: number, size: number): void => {
    for (let k = 0; k < n; k++) {
      const at = from + seconds * r() ** 2, big = r() ** 2, f = (1500 - 1150 * big) / size * off(0.3), g = gain * (0.25 + 0.75 * big) * (1 - 0.6 * (at - from) / seconds), q = new Pass(), turn = r() * 6;
      lay(at, 0.05 + big * 0.12, (t, u) => (q.run(noise(), f * 2.1, 1.2).band * 1.4 * Math.exp(-t * 130) + Math.sin(TAU * f * t + turn) * 0.5 * Math.exp(-t * (70 - 38 * big))) * g * (1 - u));
    }
  };
  /** Iron, struck. A forged thing the size of an anchor has its parts at no tidy distances, and each beats against its neighbour. */
  const iron = (from: number, gain: number, root: number, seconds: number, bright: number): void => {
    [1, 1.47, 2.09, 2.56, 3.39, 4.08, 5.21, 6.77].forEach((k, i) => { const f = root * k * off(0.02), g = gain * bright ** i * off(0.3), d = seconds / (1 + i * 0.42), beat = f * (1 + 0.003 + r() * 0.004), a = r() * 6; if (f < RATE * 0.4) lay(from, Math.min(long - from, d * 1.5), (t, u) => (Math.sin(TAU * f * t + a) + 0.7 * Math.sin(TAU * beat * t)) * g * Math.exp(-5 * t / d) * (1 - u)); });
  };
  /** Something heavy tearing the air. Its loudness climbs far more steeply than its pitch. */
  const tear = (from: number, seconds: number, top: number, low: number, high: number, gain: number): void => {
    const a = new Pass(), b = new Pass(), c = new Pass(), flap = 21 * off(0.2); let brown = 0;
    lay(from, seconds, (t, u) => { const v = u < top ? ease(u / top) : ease((1 - u) / (1 - top)), x = noise(), f = low + (high - low) * v * (u < top ? 1 : 0.62); brown = brown * 0.97 + x * 0.25; return Math.tanh((a.run(x, f, 1.5).band * 1.5 + b.run(x, f * 2.7, 1.8).band * 0.45 + c.run(brown, low * 0.75, 1).low * 1.3) * v ** 2.2 * (1 + 0.3 * Math.sin(TAU * flap * t))) * gain; });
  };
  /**
   * A throat as wide as a barrel. The folds beat unevenly, every other beat weaker, with a second pair half as fast below them, and breath torn by each beat;
   * the mouth opens and shuts over it. `rough` is how torn it is.
   */
  const throat = (from: number, seconds: number, gain: number, pitch: (t: number) => number, open: (t: number) => number, rough: number, swell: (t: number, u: number) => number): void => {
    const f = Array.from({ length: 5 }, () => new Pass()), under = new Pass(); let p = r(), q = r(), s = r(), shake = 0, goal = 0, left = 0, weak = 1, was = 0;
    lay(from, seconds, (t, u) => {
      if (left-- <= 0) { goal = noise(); left = RATE * (0.006 + r() * 0.02); }
      shake += (goal - shake) * 0.006;
      const hz = pitch(t) * (1 + shake * 0.16 * rough); p += hz / RATE; q += hz * 0.502 / RATE; s += hz * 1.512 / RATE;
      const turn = Math.floor(p); if (turn !== was) { was = turn; weak = turn % 2 ? 1 : 1 - 0.55 * rough * r(); }
      // A sharp shove of air, then the folds fall shut.
      const x = p - turn, shove = x < 0.62 ? Math.sin(Math.PI * x / 0.62) ** 0.7 * (1 - x * 0.4) : -0.75 * Math.exp(-(x - 0.62) * 18), deep = 2 * (q - Math.floor(q)) - 1, third = 2 * (s - Math.floor(s)) - 1;
      const breath = noise() * (0.25 + 0.95 * Math.max(0, shove)) * rough, src = Math.tanh((shove * weak * 1.5 + deep * 0.55 + third * 0.3 * rough + breath * 0.9) * 1.7), o = open(t);
      const mouth = f[0].run(src, 230 + 380 * o, 3).band * 1.5 + f[1].run(src, 620 + 560 * o, 3.8).band * (0.45 + 0.5 * o) + f[2].run(src, 1750 + 500 * o, 4).band * (0.16 + 0.42 * o) + f[3].run(src, 3100, 3).band * 0.24 * o + f[4].run(src, 105, 1.6).band * 0.6 + under.run(src, 240, 0.7).low * 0.16;
      return Math.tanh(mouth * 2.1 * swell(t, u)) * gain;
    });
  };
  const breathOut = (up: number, down: number) => (t: number, u: number): number => Math.min(1, (t / up) ** 1.4) * ease((1 - u) / down);

  /** The place it happens in: how loud the island answers, for how long, and how dark. */
  let wet = 0.3, last = 1.6, dark = 0.45;
  switch (kind) {
    case 'smash': begin(2.7); snap(0, 1.1, 2600 * off(0.1), 60); drop(0, 1.25, 150 * off(0.06), 36 * off(0.05), 0.85); earth(0, 1.1, 1500, 0.65); iron(0.004, 0.17, 163 * off(0.05), 1.1, 0.8); drive(1.5); rubble(0.07, 0.5, 34, 1.2, 1.1); break;
    case 'crater': begin(3.8); snap(0, 1.2, 2100, 42); drop(0, 1.5, 135, 29, 1.6); drop(0.085, 0.8, 90, 41, 0.7); earth(0, 1.35, 1900, 1.25); snap(0.06, 0.7, 1300, 50); iron(0.01, 0.15, 121 * off(0.04), 1.7, 0.8); drive(1.7); rubble(0.1, 0.65, 70, 2, 1.45); wet = 0.42; last = 2.4; break;
    case 'step': begin(1.2); snap(0, 0.4, 1100 * off(0.15), 85); drop(0, 1.2, 105 * off(0.08), 38 * off(0.06), 0.42); earth(0, 0.7, 800, 0.3); iron(0.02, 0.05, 420 * off(0.1), 0.25, 0.7); drive(1.3); rubble(0.05, 0.22, 8, 0.4, 0.9); wet = 0.2; last = 0.9; break;
    // The loud part comes a tenth of a second in, where the blow is; the chain sings after it.
    case 'swing': begin(1.25); tear(0, 0.52 * off(0.06), 0.33, 88 * off(0.08), 560 * off(0.08), 1.25); { let p = 0; lay(0, 0.45, (t, u) => { p += (58 + 40 * Math.sin(Math.PI * u)) / RATE; return Math.sin(TAU * p) * Math.sin(Math.PI * u) ** 2 * 0.75; }); } for (let k = 0; k < 3; k++) iron(0.1 + k * 0.07 * off(0.3), 0.045, 610 * off(0.2), 0.3, 0.75); wet = 0.22; last = 1.1; break;
    case 'growl': { begin(2); const f = 47 * off(0.07); throat(0, 1.25, 1, path([0, f * 0.85], [0.35, f * 1.2], [0.8, f * 1.45], [1.25, f * 0.9]), path([0, 0.05], [0.7, 0.42], [1.25, 0.1]), 0.9, breathOut(0.07, 0.3)); drop(0, 0.35, 70, 38, 0.8); wet = 0.25; last = 1.4; break; }
    case 'roar': { begin(3.3); const f = 66 * off(0.06), k = off(0.08); throat(0, 1.75 * k, 1, path([0, f * 0.8], [0.22, f * 1.7], [0.6, f * 1.95], [1.1, f * 1.5], [1.75, f * 0.75]), path([0, 0.1], [0.2, 0.95], [0.9, 1], [1.75, 0.2]), 1, breathOut(0.05, 0.42)); throat(0.03, 1.8 * k, 0.6, path([0, f * 0.55], [0.3, f * 0.98], [1.7, f * 0.5]), path([0, 0.1], [0.3, 0.55], [1.7, 0.1]), 1, breathOut(0.09, 0.4)); drop(0, 0.5, 90, 37, 1.1); drive(1.25); wet = 0.42; last = 2.3; break; }
    // Links as thick as a wrist, dragged over a stock and snatched tight.
    case 'chain': { begin(1.9); let at = 0; while (at < 0.8) { const big = 0.5 + 0.5 * r(); iron(at, 0.13 * big, 235 * off(0.28), 0.22 + 0.2 * r(), 0.86); snap(at, 0.2 * big, 2400 * off(0.3), 130); at += 0.034 + 0.07 * r() * (1 - at * 0.5); } const g = new Pass(); lay(0, 0.95, (t, u) => g.run(noise(), 420 + 500 * u, 1.6).band * (0.4 + 0.6 * Math.abs(Math.sin(TAU * 9.5 * t))) * Math.sin(Math.PI * u) * 0.5); iron(0.86, 0.3, 172, 0.8, 0.84); snap(0.86, 0.6, 1900, 70); drop(0.86, 0.5, 120, 48, 0.4); drive(1.2); break; }
    // The bell in him: cracked, so it buzzes, and big enough to be under the hearing.
    case 'toll': { begin(5); for (const [k, g, d] of [[0.5, 0.75, 5], [1, 0.7, 4], [1.19, 0.5, 3.2], [1.5, 0.28, 2.6], [2, 0.42, 2.4], [2.52, 0.2, 1.6], [2.66, 0.16, 1.5], [3.01, 0.17, 1.2], [4.17, 0.12, 0.8], [5.43, 0.08, 0.5]]) { const f = 88 * k, b = f * 1.0065; lay(0, 5, (t, u) => (Math.sin(TAU * f * t) + 0.75 * Math.sin(TAU * b * t + 1)) * g * 0.5 * Math.exp(-4.2 * t / d) * (1 - u)); } snap(0, 0.6, 1700, 75); drop(0, 0.7, 110, 44, 0.7); const z = new Pass(); for (let i = 0; i < dry.length; i++) { const x = dry[i], t = i / RATE; dry[i] = Math.tanh(x * 1.5) + z.run(Math.sign(x) * Math.max(0, Math.abs(x) - 0.42), 1500, 0.8).band * 1.1 * Math.exp(-t * 1.6); } wet = 0.45; last = 2.8; break; }
    case 'gale': begin(2.3); tear(0, 1.7, 0.42, 95, 430 * off(0.1), 1.1); tear(0.15, 1.45, 0.55, 230, 1150 * off(0.1), 0.4); { let p = 0; lay(0, 1.7, (t, u) => { p += (41 + 12 * Math.sin(TAU * 1.7 * t)) / RATE; return Math.tanh(Math.sin(TAU * p) * 2) * Math.sin(Math.PI * u) ** 1.6 * 0.6; }); } wet = 0.3; break;
    case 'fire': { begin(2.9); snap(0, 0.7, 900, 28); drop(0, 1.3, 95, 31, 1); const a = new Pass(), b = new Pass(), c = new Pass(); let brown = 0, lick = 0, goal = 0, left = 0; lay(0, 2.1, (t, u) => { if (left-- <= 0) { goal = r(); left = RATE * (0.015 + r() * 0.05); } lick += (goal - lick) * 0.004; const x = noise(), k = Math.min(1, t / 0.05) * (1 - u) ** 1.5, f = 260 + 1700 * Math.exp(-t * 2.4); brown = brown * 0.98 + x * 0.22; return Math.tanh((a.run(brown, f, 0.7).low * 2.6 + b.run(x, f * 1.4, 0.9).band * 0.8 + c.run(x, 3800, 0.8).band * 0.14) * k * (0.55 + 0.75 * lick) * 1.8) * 1.05; }); drive(1.25); for (let k = 0; k < 26; k++) snap(0.1 + r() * 1.7, 0.1 + 0.25 * r() ** 3, 2200 * off(0.4), 260); break; }
    // Iron and stone splitting: three cracks running into one, and the whole weight after them.
    case 'crack': begin(3.6); for (const [at, g] of [[0, 1], [0.055, 0.65], [0.1, 0.9], [0.19, 0.5]]) snap(at, g, 3000 * off(0.25), 75); drop(0, 1.3, 170, 31, 1.4); earth(0, 1.1, 2300, 0.9); iron(0, 0.42, 97, 2.6, 0.83); iron(0.1, 0.2, 143, 1.6, 0.85); drive(1.6); rubble(0.08, 0.6, 60, 1.9, 1.2); wet = 0.42; last = 2.4; break;
    // The Skullback: dry bone knocked together, over a hiss from something that eats people.
    case 'rattle': { begin(1.35); const f = 83 * off(0.1); let at = 0; while (at < 0.5) { const g = 0.55 + 0.45 * r(), h = 520 * off(0.3), q = new Pass(); lay(at, 0.06, (t) => Math.tanh((q.run(noise(), h * 2.3, 2).band * 2 + Math.sin(TAU * h * t)) * Math.exp(-t * 95)) * g * 0.75); at += 0.028 + 0.035 * r(); } throat(0, 0.72, 0.8, path([0, f], [0.2, f * 1.75], [0.72, f * 1.05]), path([0, 0.35], [0.25, 1], [0.72, 0.5]), 1.25, breathOut(0.03, 0.4)); const s = new Pass(); lay(0, 0.75, (_t, u) => s.run(noise(), 2700 - 900 * u, 1.3).band * Math.sin(Math.PI * u) ** 1.5 * 0.4); drive(1.3); wet = 0.2; last = 0.9; break; }
    case 'bone': begin(0.95); snap(0, 1, 2300 * off(0.15), 95); snap(0.022 * off(0.4), 0.6, 1500 * off(0.2), 110); drop(0, 0.95, 190, 58, 0.24); for (const k of [1, 1.83, 2.9]) { const f = 270 * k * off(0.08); lay(0, 0.16, (t) => Math.sin(TAU * f * t) * Math.exp(-t * 42) * 0.55 / k); } drive(1.6); wet = 0.18; last = 0.7; break;
    // Through armour, meat and breath, right in the ear.
    case 'hurt': begin(1.1); snap(0, 0.75, 1200 * off(0.12), 58); drop(0, 1.35, 165, 42, 0.5); earth(0, 0.9, 900, 0.22); iron(0, 0.08, 310 * off(0.1), 0.35, 0.8); drive(1.8); wet = 0.14; last = 0.8; break;
  }
  return room(dry, wet, last, dark, TOLD[kind][1], BITE[kind], r);
}

/** The black island round it: a few hard throws off the pillars, then a dark tail that comes from every side. Brought to `peak`, with nothing under what a speaker can move and no click at either end. */
function room(dry: Float32Array, wet: number, seconds: number, dark: number, peak: number, bite: number, r: () => number): Told {
  const n = dry.length, l = new Float32Array(n), rr = new Float32Array(n), size = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0713, 0.0831].map((s) => Math.round(s * RATE)), lines = size.map((s) => new Float32Array(s)), at = size.map(() => 0), damp = size.map(() => 0), keep = size.map((s) => 10 ** (-3 * s / RATE / seconds));
  const early = Array.from({ length: 8 }, (_, i) => [Math.round((0.011 + i * 0.0125 + r() * 0.008) * RATE), 0.42 * 0.8 ** i * (r() < 0.5 ? -1 : 1), i % 2] as const);
  // Smeared before it goes round, so that the tail is a wash and never a ringing pipe.
  const smear = [0.0047, 0.0073, 0.0119, 0.0187].map((s) => new Float32Array(Math.round(s * RATE))), spot = [0, 0, 0, 0];
  const seen = new Float32Array(8);
  for (let i = 0; i < n; i++) {
    let sum = 0; const x = dry[i];
    for (let k = 0; k < 8; k++) { const o = lines[k][at[k]]; damp[k] += (o - damp[k]) * (1 - dark); seen[k] = damp[k] * keep[k]; sum += seen[k]; }
    let a = 0, b = 0, fed = x;
    for (let k = 0; k < 4; k++) { const d = smear[k], was = d[spot[k]], into = fed + was * 0.62; fed = was - into * 0.62; d[spot[k]] = into; spot[k] = (spot[k] + 1) % d.length; }
    for (let k = 0; k < 8; k++) { lines[k][at[k]] = fed * 0.35 + seen[k] - sum * 0.25; at[k] = (at[k] + 1) % size[k]; if (k % 2) a += seen[k] * (k & 2 ? 1 : -1); else b += seen[k] * (k & 2 ? 1 : -1); }
    let ea = 0, eb = 0; for (const [d, g, side] of early) if (i >= d) { if (side) ea += dry[i - d] * g; else eb += dry[i - d] * g; }
    l[i] = x + (a * 1.5 + ea * 0.8) * wet; rr[i] = x + (b * 1.5 + eb * 0.8) * wet;
  }
  // The very bottom held back, and the crunch let forward.
  for (const y of [l, rr]) { let a = 0, b = 0; const q = new Pass(), h = new Pass(); for (let i = 0; i < n; i++) { const x = y[i]; a += (x - a) * 0.0165; b += (a - b) * 0.0165; y[i] = x - 0.6 * b + q.run(x, 750, 0.5).band * bite * 0.55 + h.run(x, 2600, 0.55).band * bite * 0.9; } }
  let most = 1e-9; const tail = Math.round(0.25 * RATE);
  for (const y of [l, rr]) { let low = 0, slow = 0; for (let i = 0; i < n; i++) { low += (y[i] - low) * 0.0045; slow += (low - slow) * 0.0045; y[i] = (y[i] - slow) * Math.min(1, i / 24) * Math.min(1, (n - 1 - i) / tail); most = Math.max(most, Math.abs(y[i])); } }
  // Rounded off at the top rather than turned down: the crack stays, and the body behind it comes up.
  const up = 1.7 / most, down = peak / Math.tanh(1.7);
  for (const y of [l, rr]) for (let i = 0; i < n; i++) y[i] = Math.tanh(y[i] * up) * down;
  return { l, r: rr };
}
