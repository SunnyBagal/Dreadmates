import { TUNE, TUNES, partOf } from '../../../shared/src/music.ts';
import { Band, beside, chord, lengthOf, tune, type Note } from './band.ts';
import { box, clap, drum, fiddle, low, pluck, rng, stamp, throat, voice } from './synth.ts';

/** How many layers each tune is made in. Only the battle has more than one: they come in as the danger grows. */
export const LAYERS = (id: number): number => (id === TUNE.BATTLE ? 4 : 1);
/** Loudness of each tune, set by measuring (tools/music.mjs) so that they sit where they should beside one another. */
const LEVEL: Record<number, number> = { [TUNE.SAIL]: 0.1, [TUNE.NIGHT]: 0.115, [TUNE.LAIR]: 0.155, [TUNE.BATTLE]: 0.12, [TUNE.WON]: 0.11, [TUNE.DRUNKEN]: 0.117, [TUNE.BLOW]: 0.122, [TUNE.HOME]: 0.106 };

/** In six-eight the first of three leans on the others. Whole beats stay where they are. */
const lilt = (x: number): number => { const b = Math.floor(x + 1e-9), g = x - b; return b + (g < 1 / 3 ? g * 1.1 : g < 2 / 3 ? 0.3667 + (g - 1 / 3) * 0.94 : 0.68 + (g - 2 / 3) * 0.96); };

/** Part `part` of a tune. `take` makes one playing of it differ from the next. */
export function play(id: number, part: number, take: number): ReturnType<Band['finish']> {
  const d = TUNES[id], six = id === TUNE.SAIL || id === TUNE.NIGHT || id === TUNE.BLOW;
  const b = new Band(partOf(id), LAYERS(id), take * 101 + id * 7717 + part * 31 + 5, six ? (x) => lilt(x) * d.beat : (x) => x * d.beat);
  PIECES[id](b, part, take);
  return b.finish(LEVEL[id]);
}

// --- Helpers ---
/** Every phrase leans in and out over `span` beats, and high notes carry further than low ones. */
const swell = (beat: number, midi: number, span: number): number => (0.86 + 0.2 * Math.sin((((beat % span) + span) % span / span) * Math.PI)) * (1 + (midi - 67) * 0.012);
type Say = (n: Note, i: number, seconds: number) => void;
/** Every note of a written phrase. `unit` is the written unit in beats, `skip` drops notes before it and `until` those from it on, both in beats. */
function each(b: Band, notes: readonly Note[], unit: number, start: number, act: Say, skip = 0, until = 1e9): void {
  notes.forEach((n, i) => { const at = n.at * unit; if (at > skip - 1e-6 && at < until - 1e-6) act({ at: start + at, len: n.len * unit, midi: n.midi }, i, b.seconds(start + at, n.len * unit)); });
}
interface Lead { gain: number; up?: number; pan?: number; air?: number; layer?: number; grace?: number; skip?: number; until?: number }
/** A squeezebox plays a line, with now and then a quick finger above a long note. */
function boxes(b: Band, notes: readonly Note[], unit: number, start: number, o: Lead): void {
  each(b, notes, unit, start, (n, _i, s) => {
    const m = n.midi + (o.up ?? 0);
    if (s > 0.5 && b.r() < (o.grace ?? 0.25)) b.lay(box(m + 2, 0.05, b.r), n.at - 0.05, o.gain * 0.6, o.pan, o.air, o.layer, 0.002);
    b.lay(box(m, s * 0.93, b.r), n.at, o.gain * swell(n.at, m, 4) * (n.at % 1 < 0.01 ? 1.08 : 0.94), o.pan, o.air ?? 0.22, o.layer);
  }, o.skip, o.until);
}
/** A fiddle plays a line: it slides into some notes, and sounds an open string under some long ones. */
function fiddles(b: Band, notes: readonly Note[], unit: number, start: number, o: Lead): void {
  each(b, notes, unit, start, (n, _i, s) => {
    const m = n.midi + (o.up ?? 0);
    b.lay(fiddle(m, s * 0.97, b.r, s > 0.35 && b.r() < 0.45 ? 0.8 + b.r() : 0.15), n.at, o.gain * swell(n.at, m, 4) * (n.at % 1 < 0.01 ? 1.1 : 0.95), o.pan, o.air ?? 0.28, o.layer);
    if (s > 0.6 && b.r() < (o.grace ?? 0.2)) { const under = m > 71 ? 69 : 62; if (m - under > 2) b.lay(fiddle(under, s * 0.9, b.r), n.at, o.gain * 0.3, o.pan, 0.28, o.layer); }
  }, o.skip, o.until);
}
/** The chord note of this name nearest to `near`. */
const voiced = (name: string, step: number, near: number): number => { const c = chord(name), pc = c[step % c.length]; let m = Math.floor(near / 12) * 12 + pc; if (m - near > 6) m -= 12; if (near - m > 6) m += 12; return m; };

/** A crew. The first is the shantyman. */
const CREW = Array.from({ length: 8 }, (_, i) => throat(i + 3));
const PLACE = [0, -0.5, 0.45, -0.25, 0.65, -0.7, 0.25, 0.05];
interface Sung { unit: number; start: number; say: readonly string[]; chords: readonly string[]; /** Beats each chord lasts. */ every: number; push: number; gain: number; up?: number; skip?: number; until?: number }
/** One man sings the line, freely. */
function solo(b: Band, notes: readonly Note[], o: Sung, who = 0): void {
  each(b, notes, o.unit, o.start, (n, i, s) => b.lay(voice(CREW[who], n.midi + (o.up ?? 0), s * 0.94, o.say[i], o.push, b.r), n.at - 0.02, o.gain * swell(n.at, n.midi, 8), PLACE[who] * 0.4, 0.24, 0, 0.016), o.skip, o.until);
}
/** Everyone sings it: half on the tune, the rest on whichever notes of the chord lie to hand. Rough, and all slightly late in their own way. */
function crew(b: Band, notes: readonly Note[], o: Sung, men = 6): void {
  const each1 = o.gain / Math.sqrt(men);
  for (let k = 0; k < men; k++) {
    const who = CREW[(k + 1) % CREW.length], part = k % 6;
    each(b, notes, o.unit, o.start, (n, i, s) => {
      const c = chord(o.chords[Math.min(o.chords.length - 1, Math.floor((n.at - o.start) / o.every + 1e-6))]), m = n.midi + (o.up ?? 0);
      const sung = part === 1 || part === 5 ? beside(m, c, -1) : part === 3 ? beside(m, c, 1) : m;
      b.lay(voice(who, sung > 64 ? sung - 12 : sung < 43 ? sung + 12 : sung, s * (0.88 + (k % 3) * 0.04), o.say[i], o.push * (0.85 + who.rough * 0.15), b.r), n.at + who.late / TUNES[TUNE.DRUNKEN].beat, each1 * (part === 3 ? 0.6 : part === 1 || part === 5 ? 0.8 : 1), PLACE[(k + 1) % 8], 0.3, 0, 0.02);
    }, o.skip, o.until);
  }
}
const says = (s: string): string[] => s.split(/[\s|]+/).filter(Boolean);

// --- Fair Wind: our own tune, for a ship under way. In D, in the old sailors' scale without its sharp seventh ---
export const FAIR = {
  /** Three strains of eight bars, in six-eight, written in eighths. */
  a: 'D2E F2A | G3 E2C | D2F A2d | c3 A3 | B2A G2E | F2E D2A, | C2D E2G | D6',
  b: 'd3 c2A | B2c A3 | G2A B2d | A6 | d2e f2e | d2B c2A | G2E F2E | D6',
  c: 'A,3 D3 | E2F E3 | C3 G3 | F2E D3 | F3 A3 | G2F E2C | D3 A,3 | D6',
  chords: { a: 'Dm C Dm Am G Dm C Dm', b: 'Dm G G Dm Dm G C Dm', c: 'Dm Am C Dm F C Dm Dm' },
};
type Strain = 'a' | 'b' | 'c';
const EIGHTH = 1 / 3;
const strain = (k: Strain, half: number): Note[] => tune(FAIR[k]).filter((n) => (half ? n.at >= 24 : n.at < 24)).map((n) => ({ ...n, at: n.at - half * 24 }));
const bars = (k: Strain, half: number): string[] => FAIR.chords[k].split(' ').slice(half * 4, half * 4 + 4);
/** Plucked chords rolling under the tune. `full` from 0 to 1 is how many of the notes are played. */
function roll(b: Band, names: readonly string[], gain: number, full: number, near = 55, soft = 0.5): void {
  names.forEach((c, bar) => {
    const at = bar * 2;
    b.lay(pluck(voiced(c, 0, 45), 2.2, b.r, 0.7), at, gain * 1.15, -0.2, 0.2);
    const fig = b.r() < 0.5 ? [2, 0, 1, 2, 1] : [0, 1, 2, 0, 2];
    fig.forEach((s, i) => { if (b.r() < full || i === 2) b.lay(pluck(voiced(c, s, near + (i % 3) * 4), 1.5, b.r, soft), at + (i + 1) * EIGHTH, gain * (i === 2 ? 0.85 : 0.55), -0.35, 0.22); });
  });
}
/** The order of the strains, and who has the tune. A voyage hears the leads change places from one playing to the next. */
const SAILS: readonly [Strain | '', string][] = [['', 'open'], ['a', 'box'], ['a', 'fiddle'], ['', 'rest'], ['b', 'fiddle+box'], ['c', 'box'], ['a', 'pluck'], ['b', 'both'], ['c', 'fiddle'], ['a', 'end']];
function sail(b: Band, part: number, take: number): void {
  const k = Math.floor(part / 2) % SAILS.length, half = part % 2, [s, how0] = SAILS[k], swap = take % 2 === 1;
  const how = swap ? ({ box: 'fiddle', fiddle: 'box', 'fiddle+box': 'box+fiddle' }[how0] ?? how0) : how0;
  const names = s ? bars(s, half) : half ? ['Dm', 'C', 'G', 'Dm'] : ['Dm', 'Dm', 'C', 'Dm'], notes = s ? strain(s, half) : [];
  const hold = (gain: number, up = 0) => names.forEach((c, i) => { for (const n of [0, 1, 2]) b.lay(box(voiced(c, n, 57) + up, b.seconds(i * 2, 2) * 0.96, b.r, 0.5), i * 2, gain * 0.5, 0.35, 0.3); });
  const bass = (gain: number) => names.forEach((c, i) => b.lay(low(voiced(c, 0, 41), b.seconds(i * 2, 2) * 0.95, b.r), i * 2, gain, 0.1, 0.25));
  const pulse = (gain: number) => { for (let i = 0; i < 4; i++) { b.lay(drum(78, 0.55, b.r), i * 2, gain, 0, 0.2); b.lay(drum(104, 0.15, b.r), i * 2 + 1, gain * 0.5, 0.1, 0.2); if (b.r() < 0.5) b.lay(drum(110, 0.1, b.r), i * 2 + 1 + EIGHTH * 2, gain * 0.35, 0.1, 0.2); } };
  if (how === 'open') { roll(b, names, 0.8, half ? 0.7 : 0.35); if (half) hold(0.24); return; }
  if (how === 'rest') { roll(b, names, 0.62, 0.4, 60); bass(half ? 0.5 : 0.4); if (half) each(b, tune('z24 A3 G3'), EIGHTH, -2, (n, _i, sec) => b.lay(fiddle(n.midi, sec, b.r, 1), n.at, 0.4, 0.3, 0.4)); return; }
  if (how === 'end') { boxes(b, notes, EIGHTH, 0, { gain: 0.5, pan: 0.15 }); bass(0.32); if (half) { b.lay(pluck(50, 2.4, b.r, 0.6), 6, 0.5, -0.2); b.lay(pluck(57, 2.4, b.r, 0.6), 6.12, 0.4, -0.2); b.lay(pluck(62, 2.4, b.r, 0.6), 6.24, 0.4, -0.2); } else roll(b, names, 0.4, 0.3); return; }
  const quiet = how === 'pluck';
  roll(b, names, quiet ? 0.36 : 0.46, quiet ? 0.2 : 0.75, 57);
  if (how === 'box') boxes(b, notes, EIGHTH, 0, { gain: 0.62, pan: 0.18 });
  if (how === 'fiddle') { fiddles(b, notes, EIGHTH, 0, { gain: 0.6, pan: -0.12 }); bass(0.34); }
  if (quiet) { each(b, notes, EIGHTH, 0, (n, _i, sec) => b.lay(pluck(n.midi, Math.max(0.7, sec * 1.5), b.r, 0.15), n.at, 0.8, 0.12, 0.25)); bass(0.42); }
  if (how === 'fiddle+box' || how === 'both') { fiddles(b, notes, EIGHTH, 0, { gain: 0.6, pan: -0.15 }); hold(0.24); bass(0.34); pulse(how === 'both' ? 0.5 : 0.36); }
  if (how === 'box+fiddle') { boxes(b, notes, EIGHTH, 0, { gain: 0.6, pan: 0.15 }); bass(0.4); pulse(0.4); }
  // A second fiddle finds the note below.
  if (how === 'both') each(b, notes, EIGHTH, 0, (n, _i, sec) => { const c = chord(names[Math.min(3, Math.floor(n.at / 2))]); if (sec > 0.3) b.lay(fiddle(beside(n.midi, c, -1), sec * 0.95, b.r, 0.3), n.at, 0.3, 0.3, 0.3); });
}

// --- Dog Watch: the same tune by lantern light, slower and with few hands awake ---
const WATCH: readonly (readonly [Strain | '', string])[] = [['', 'open'], ['c', 'pluck'], ['c', 'box'], ['', 'hum'], ['a', 'pluck'], ['c', 'hum'], ['', 'open']];
function night(b: Band, part: number): void {
  const [s, how] = WATCH[Math.floor(part / 2) % WATCH.length], half = part % 2, names = s ? bars(s, half) : half ? ['Dm', 'Am', 'C', 'Dm'] : ['Dm', 'Dm', 'Am', 'Dm'];
  names.forEach((c, i) => { b.lay(pluck(voiced(c, 0, 43), 3, b.r, 0.85), i * 2, 0.6, -0.15, 0.3); if (how !== 'pluck' || i % 2) b.lay(pluck(voiced(c, 2, 55), 2.4, b.r, 0.8), i * 2 + 1 + (b.r() < 0.4 ? EIGHTH : 0), 0.34, -0.3, 0.35); });
  for (const at of [0, 4]) b.lay(low(38, b.seconds(at, 4), b.r), at, 0.2, 0.2, 0.4);
  if (!s) { if (how === 'hum') names.forEach((c, i) => { for (let k = 0; k < 3; k++) b.lay(voice(CREW[k + 1], voiced(c, k, 50), b.seconds(i * 2, 2) * 0.97, 'u', 0.05, b.r), i * 2, 0.16, PLACE[k + 1], 0.4, 0, 0.04); }); return; }
  const notes = strain(s, half);
  if (how === 'pluck') each(b, notes, EIGHTH, 0, (n, _i, sec) => b.lay(pluck(n.midi, Math.max(1, sec * 1.6), b.r, 0.55), n.at, 0.62, 0.15, 0.35, 0, 0.015));
  if (how === 'box') boxes(b, notes, EIGHTH, 0, { gain: 0.36, pan: 0.2, air: 0.4, grace: 0.1 });
  if (how === 'hum') each(b, notes, EIGHTH, 0, (n, _i, sec) => { for (let k = 0; k < 3; k++) b.lay(voice(CREW[k + 1], n.midi - 12, sec * 0.97, 'u', 0.08, b.r), n.at, 0.2, PLACE[k + 1], 0.4, 0, 0.03); });
}

// --- Widowmaw: scraps of the same tune gone wrong, over a drone that will not settle ---
function lair(b: Band, part: number, take: number): void {
  const r = b.r, whole = b.seconds(0, 8), k = (part + take * 3) % 8;
  // The drone sinks, sours and now and then stops altogether.
  const floor = [38, 38, 37, 38, 0, 36, 39, 0][k];
  if (floor) { b.lay(low(floor, whole + 1, r), 0, 0.17, 0, 0.5, 0, 0); if (k === 1 || k === 6) b.lay(low(floor + 13, whole * 0.6, r), 1.5, 0.1, 0.4, 0.6, 0, 0); }
  // Thin high reeds, out of tune with one another, coming and going.
  const thin = [[81.2, 80.1], [], [84.8, 83.7, 86.35], [77.3], [81.2, 82.35, 80.1], [], [88.2, 86.9], [74.2, 75.1]][k];
  thin.forEach((m, i) => b.lay(box(m, 3.6, r, 0.9), 0.4 + i * 2.1 + r() * 0.6, 0.08, r() * 1.4 - 0.7, 0.9, 0, 0.1));
  // The first notes of our own tune, with the second one sunk.
  const scrap = [[62, 63, 65, 69], [], [69, 67, 63, 62], [65, 63, 62, 56], [62, 63, 65, 69, 74], [57, 56], [62, 68, 67, 63], [50]][k];
  scrap.forEach((m, i) => b.lay(pluck(m - 0.13, 2.4, r, 0.35), 1 + i * 1.35 + (i === 3 ? 0.6 : 0), 0.5 - i * 0.04, 0.5 - i * 0.35, 0.8, 0, 0.05));
  // A slow heart.
  if ([2, 3, 5, 6].includes(k)) for (const at of [0, 0.36, 4, 4.36]) b.lay(drum(52, 0.8, r), at, at % 4 ? 0.22 : 0.36, 0, 0.5, 0, 0.004);
  // Someone breathing who is not there, and the crew, far down.
  if (k === 1 || k === 7) b.lay(voice(CREW[4], 50.3, 3.4, 'ou', 0, r), 4, 0.24, k === 1 ? -0.8 : 0.8, 0.9, 0, 0);
  if (k === 5) for (const [i, m] of [50, 51, 57].entries()) b.lay(voice(CREW[i + 1], m, whole * 0.7, 'u', 0, r), 1 + i, 0.16, PLACE[i + 1], 0.9, 0, 0.05);
}

// --- Stand to the Guns: our own. Four layers, each let in by the danger ---
export const GUNS = {
  /** Written in eighths, eight to the bar. */
  x: 'D2A2 A2GF | E2F2 D4 | B2BA G2AB | c2G2 E4 | D2A2 A2GF | G2AG F2ED | E2G2 B2AG | A4 ^C4',
  y: 'd4 c2A2 | B2A2 G4 | A2F2 D2F2 | E6 z2 | d2d2 e2f2 | e2d2 c2A2 | B2G2 A2^c2 | d6 z2',
  chords: { x: 'Dm Dm Bb C Dm Dm Gm A', y: 'Dm Gm Dm A Dm Am Gm Dm', z: 'Dm Dm Bb C Dm Dm Bb A' },
};
function battle(b: Band, part: number, take: number): void {
  const r = b.r, form = ['z', 'x', 'z', 'y', 'x', 'z', 'y', 'y'], k = form[(Math.floor(part / 2) + take) % form.length] as 'x' | 'y' | 'z', half = part % 2, names = GUNS.chords[k].split(' ').slice(half * 4, half * 4 + 4);
  for (let bar = 0; bar < 4; bar++) {
    const at = bar * 4, c = names[bar], last = bar === 3 && half === 1;
    // 0. The deck drum, and one long low note. This alone is a sail coming nearer.
    b.lay(drum(54, 1, r), at, 1, 0, 0.18, 0, 0.003); b.lay(drum(58, 0.7, r), at + 1.5, 0.5, 0, 0.18, 0, 0.004); b.lay(drum(54, 0.9, r), at + 2.5, 0.72, 0, 0.18, 0, 0.004);
    if (bar % 2) b.lay(drum(64, 0.6, r), at + 3.5, 0.45, 0, 0.18, 0, 0.004);
    b.lay(low(voiced(c, 0, 38), b.seconds(at, 4) * 0.97, r), at, 0.42, -0.1, 0.25, 0);
    // 1. Low strings, biting.
    const root = voiced(c, 0, 45), third = voiced(c, 1, root + 3), fifth = voiced(c, 2, root + 7), fig = bar % 2 ? [root, root, fifth, root, third, root, fifth, third] : [root, root, third, root, fifth, root, third, root];
    fig.forEach((m, i) => b.lay(low(m, 0.13, r, true), at + i / 2, (i % 4 === 0 ? 1 : i % 2 ? 0.62 : 0.76) * 0.8, 0.3, 0.2, 1, 0.005));
    // 2. Small drums, boots, and strings struck across.
    for (let i = 0; i < 16; i++) { const hit = i % 4 === 2 ? 0.6 : i % 8 === 7 || i === 13 ? 0.5 : last && i > 9 ? 0.4 + i * 0.03 : r() < 0.35 ? 0.24 : 0; if (hit) b.lay(drum(128 + (i % 3) * 8, 0.3, r), at + i / 4, hit * 0.8, -0.35, 0.2, 2, 0.004); }
    b.lay(stamp(5, r), at + 1, 0.8, 0.1, 0.22, 2, 0.004); b.lay(stamp(5, r), at + 3, 0.9, 0.1, 0.22, 2, 0.004);
    for (const i of [0, 1.5, 2.5]) for (const [j, n] of [0, 1, 2].entries()) b.lay(pluck(voiced(c, n, 57 + j * 4), 0.5, r, 0.1), at + i + j * 0.012, 0.38, -0.5, 0.2, 2, 0.004);
    // 3. The crew's shout, with the box behind them.
    for (const i of bar % 2 ? [0, 2.5] : [0]) for (let v = 0; v < 4; v++) b.lay(voice(CREW[v + 1], voiced(c, v % 3 ? 2 : 0, 50), 0.26, 'ho', 0.85, r), at + i, 0.26, PLACE[v + 1], 0.35, 3, 0.012);
    for (const n of [0, 1, 2]) b.lay(box(voiced(c, n, 60), b.seconds(at, 1.4), r, 0.1), at, 0.2, 0.4, 0.25, 3);
  }
  if (k !== 'z') { const notes = tune(GUNS[k], '', 'B').filter((n) => (half ? n.at >= 32 : n.at < 32)).map((n) => ({ ...n, at: n.at - half * 32 })); fiddles(b, notes, 0.5, 0, { gain: 0.68, pan: -0.15, layer: 3, up: 0, grace: 0.35 }); }
}
/** She has struck: the battle tune turns its face to the sun, and stops on a shout. */
function won(b: Band): void {
  const r = b.r, names = ['D', 'G', 'A', 'D'], notes = tune('D2FA d2AF | G2Bd g2dB | A2ce a2ge | d8', 'FC');
  names.forEach((c, bar) => {
    const at = bar * 4, end = bar === 3;
    for (const i of end ? [0] : [0, 1.5, 2.5, 3.5]) b.lay(drum(56, 1, r), at + i, i ? 0.6 : 1, 0, 0.2);
    if (!end) for (const i of [1, 3]) b.lay(stamp(6, r), at + i, 0.9, 0, 0.25);
    b.lay(low(voiced(c, 0, 38), b.seconds(at, end ? 5 : 4), r), at, 0.5, 0, 0.3);
    for (const n of [0, 1, 2]) { b.lay(box(voiced(c, n, 62), b.seconds(at, end ? 5 : 3.7), r, 0.2), at, 0.3, 0.35, 0.3); b.lay(pluck(voiced(c, n, 57), 1.6, r, 0.15), at + n * 0.03, 0.4, -0.4); }
  });
  fiddles(b, notes, 0.5, 0, { gain: 0.7, pan: -0.15, grace: 0.3 });
  for (let v = 0; v < 7; v++) { b.lay(voice(CREW[v], v % 3 === 1 ? 57 : v % 3 ? 54 : 50, b.seconds(0, 2.2), 'hei', 0.95, r), 12, 0.3, PLACE[v], 0.4, 0, 0.03); b.lay(voice(CREW[v], v % 2 ? 57 : 62, 0.3, 'he', 1, r), 15, 0.32, PLACE[v], 0.4, 0, 0.03); }
  b.lay(stamp(8, r), 12, 1, 0, 0.3); b.lay(stamp(8, r), 15, 1.1, 0, 0.3);
}

// --- Drunken Sailor: old, sung hauling in the anchor. See docs/ASSETS.md for where it comes from ---
export const DRUNKEN = {
  /** Written in eighths, four to the bar. The verse, and "hooray and up she rises". */
  verse: 'AA/A/ AA/A/ | A D F A | GG/G/ GG/G/ | G C E G | AA/A/ AA/A/ | A B c d | c A G E | D2 D2',
  chorus: 'A2 A A | A D F A | G2 G G | G C E G | A2 A A | A B c d | c A G E | D2 D2',
  chords: 'Dm Dm C C Dm Dm C Dm'.split(' '),
  verseSay: says('o a i u i a | a e e o | o a i u i a | a e e o | o a i u i a | a e e o | e i i a | o i'),
  chorusSay: says('hu ei a | a i ai e | hu ei a | a i ai e | hu ei a | a i ai e | e i i a | o i'),
};
function heave(b: Band, bars: number, beats: number, o: { stamp: number; clap: number; from?: number }): void {
  for (let i = o.from ?? 0; i < bars * beats; i++) { if (i % 2 === 0) b.lay(stamp(6, b.r), i, o.stamp, 0, 0.25, 0, 0.006); else if (o.clap) b.lay(clap(5, b.r), i, o.clap, 0.1, 0.25, 0, 0.006); }
}
function drunken(b: Band, part: number, take: number): void {
  const verse = tune(DRUNKEN.verse), chorus = tune(DRUNKEN.chorus), c = DRUNKEN.chords, sung = { unit: 0.5, start: 0, chords: c, every: 2, up: -12 };
  const chug = (gain: number) => c.forEach((n, bar) => { for (const at of [0.5, 1.5]) for (const s of [0, 1, 2]) b.lay(box(voiced(n, s, 62), 0.17, b.r, 0), bar * 2 + at, gain * 0.36, 0.45, 0.2, 0, 0.004); b.lay(pluck(voiced(n, 0, 43), 0.8, b.r, 0.5), bar * 2, gain, -0.3); b.lay(pluck(voiced(n, 2, 43), 0.8, b.r, 0.5), bar * 2 + 1, gain * 0.8, -0.3); });
  if (part === 0) { heave(b, 8, 2, { stamp: 0.8, clap: 0, from: 4 }); boxes(b, chorus, 0.5, 0, { gain: 0.5, pan: 0.3, skip: 8 }); for (let k = 0; k < 5; k++) for (const at of [4, 6]) b.lay(voice(CREW[k + 1], k % 2 ? 50 : 45, 0.22, 'he', 0.9, b.r), at, 0.24, PLACE[k + 1], 0.3, 0, 0.02); return; }
  const round = (part - 1) >> 1, isChorus = part % 2 === 0, bare = round === 2;
  if (!isChorus) {
    // One man asks, and everyone tells him: early in the morning.
    solo(b, verse, { ...sung, say: DRUNKEN.verseSay, push: 0.6, gain: 0.62, until: 12 }, round === 1 ? 6 : 0);
    crew(b, verse, { ...sung, say: DRUNKEN.verseSay, push: 0.75, gain: 0.95, skip: 12 }, 6);
    if (round) crew(b, verse, { ...sung, say: DRUNKEN.verseSay, push: 0.6, gain: 0.4, until: 12, skip: 4 }, 2);
  } else crew(b, chorus, { ...sung, say: DRUNKEN.chorusSay, push: 0.85, gain: 1.1 }, 7);
  heave(b, 8, 2, { stamp: isChorus ? 0.85 : 0.6, clap: bare || isChorus ? 0.42 : 0 });
  if (!bare) chug(isChorus ? 0.5 : 0.36);
  if (isChorus && !bare) (round + take) % 2 ? fiddles(b, chorus, 0.5, 0, { gain: 0.34, pan: -0.4 }) : boxes(b, chorus, 0.5, 0, { gain: 0.34, pan: 0.4 });
  if (part === 8) for (let k = 0; k < 7; k++) b.lay(voice(CREW[k], [50, 57, 62][k % 3], 0.35, 'he', 1, b.r), 15, 0.3, PLACE[k], 0.4, 0, 0.02);
}

// --- Blow the Man Down: old, sung hauling up a sail ---
export const BLOW = {
  /** Written in eighths, six to the bar, with the pick-up at the end so that verse runs into verse. */
  verse: 'ABA FDF | ABA F2 D/F/ | A3 B3 | G3/2F/G E2F | GAG ECE | GFE B3 | AAA A2G | F3/2E/F D2F',
  chords: 'D D D Em A A A D'.split(' '),
  say: says('a i a u e o | a o o i u i | ei ei | o e a au a | ei ei e e o a | i e u i | i i a ai u | o e a au o'),
};
function blow(b: Band, part: number, take: number): void {
  const verse = tune(BLOW.verse, 'FC'), sung = { unit: EIGHTH, start: 0, chords: BLOW.chords, every: 2, up: -12, say: BLOW.say };
  const strum = (gain: number) => BLOW.chords.forEach((n, bar) => { b.lay(pluck(voiced(n, 0, 43), 1, b.r, 0.5), bar * 2, gain, -0.25); b.lay(pluck(voiced(n, 2, 43), 1, b.r, 0.5), bar * 2 + 1, gain * 0.8, -0.25); for (const at of [2 * EIGHTH, 1 + 2 * EIGHTH]) for (const s of [0, 1, 2]) b.lay(box(voiced(n, s, 62), 0.2, b.r, 0), bar * 2 + at, gain * 0.3, 0.45, 0.2); });
  if (part === 0) { boxes(b, verse, EIGHTH, 0, { gain: 0.52, pan: 0.25, skip: 8, until: 15.6 }); strum(0.4); heave(b, 8, 2, { stamp: 0.6, clap: 0, from: 8 }); solo(b, verse, { ...sung, push: 0.6, gain: 0.62, skip: 15.6 }); return; }
  const all = part % 2 === 0, last = part === 6, bare = part === 3;
  if (all) crew(b, verse, { ...sung, push: 0.8, gain: 1.05, until: last ? 15.6 : 16 }, 7);
  else {
    const who = part === 3 ? 5 : 0, line = { ...sung, push: 0.6, gain: 0.64 };
    solo(b, verse, { ...line, until: 2 + 5 * EIGHTH }, who); solo(b, verse, { ...line, skip: 7 + 2 * EIGHTH, until: 12 }, who); solo(b, verse, { ...line, skip: 15.6 }, who);
    crew(b, verse, { ...sung, push: 0.8, gain: 0.95, skip: 2 + 5 * EIGHTH, until: 7 + 2 * EIGHTH }, 6); crew(b, verse, { ...sung, push: 0.8, gain: 0.95, skip: 12, until: 15.6 }, 6);
  }
  // A long pull on the first beat of each bar.
  heave(b, 8, 2, { stamp: all ? 0.85 : 0.62, clap: all || bare ? 0.36 : 0 });
  if (!bare) strum(all ? 0.48 : 0.36);
  if (all) (part / 2 + take) % 2 ? fiddles(b, verse, EIGHTH, 0, { gain: 0.32, pan: -0.4, until: 15.6 }) : boxes(b, verse, EIGHTH, 0, { gain: 0.32, pan: 0.4, until: 15.6 });
  if (last) for (let k = 0; k < 7; k++) b.lay(voice(CREW[k], [50, 57, 62][k % 3], 0.4, 'he', 1, b.r), 15, 0.28, PLACE[k], 0.4, 0, 0.02);
}

// --- The Long Haul Home: our own. Slow, for tired hands and evenings ---
export const HOMEWARD = {
  /** Written in eighths. One man calls for two bars and the crew answer for two. */
  parts: ['A,2D2 D2EF | A4 F2z2 | B2A2 F2E2 | D6 z2', 'F2A2 A2Bc | d4 B2z2 | A2F2 E2D2 | E6 z2', 'd2B2 A2F2 | B4 A2z2 | d2B2 A2F2 | E6 z2', 'A,2D2 D2EF | A4 F2z2 | B2A2 F2E2 | D6 z2'],
  chords: ['D D G D', 'D G D A', 'G D G A', 'D D G D'],
  say: ['o e a i a | o ei | ho ei a ei | o', 'o e a i a | o ei | ho ei a ei | o', 'ho ei a o | o ei | ho ei a o | ei', 'o e a i a | o ei | ho ei a ei | o'].map(says),
};
function homeward(b: Band, part: number): void {
  const k = part === 0 ? 3 : (part - 1) % 4, second = part > 4, notes = tune(HOMEWARD.parts[k], 'FC'), names = HOMEWARD.chords[k].split(' '), sung = { unit: 0.5, start: 0, chords: names, every: 4, up: -12, say: HOMEWARD.say[k] };
  names.forEach((c, bar) => {
    b.lay(low(voiced(c, 0, 38), b.seconds(bar * 4, 4) * 0.97, b.r), bar * 4, 0.3, 0.1, 0.35);
    for (const s of [0, 2]) b.lay(box(voiced(c, s, 57), b.seconds(bar * 4, 4) * 0.97, b.r, 0.6), bar * 4, 0.13, 0.4, 0.35);
    if (part) { b.lay(stamp(5, b.r), bar * 4, 0.6, 0, 0.3); if (second) b.lay(stamp(5, b.r), bar * 4 + 2, 0.36, 0, 0.3); }
  });
  if (part === 0) { fiddles(b, notes, 0.5, 0, { gain: 0.5, pan: -0.2, air: 0.4 }); return; }
  solo(b, notes, { ...sung, push: 0.42, gain: 0.66, until: 8 }, second ? 6 : 0);
  if (second) crew(b, notes, { ...sung, push: 0.2, gain: 0.3, until: 8 }, 3);
  crew(b, notes, { ...sung, push: 0.6, gain: 1.05, skip: 8 }, 7);
  if (second) fiddles(b, notes, 0.5, 0, { gain: 0.26, pan: -0.4, air: 0.4, up: k === 2 ? 0 : 12, skip: 8 });
}

const PIECES: Record<number, (b: Band, part: number, take: number) => void> = {
  [TUNE.SAIL]: sail, [TUNE.NIGHT]: night, [TUNE.LAIR]: lair, [TUNE.BATTLE]: battle, [TUNE.WON]: won, [TUNE.DRUNKEN]: drunken, [TUNE.BLOW]: blow, [TUNE.HOME]: homeward,
};
/** Every written tune with the length its bars should add up to, for the tests. */
export const WRITTEN: readonly [name: string, abc: string, bar: number, bars: number, sharps?: string, flats?: string][] = [
  ['fair a', FAIR.a, 6, 8], ['fair b', FAIR.b, 6, 8], ['fair c', FAIR.c, 6, 8], ['guns x', GUNS.x, 8, 8, '', 'B'], ['guns y', GUNS.y, 8, 8, '', 'B'],
  ['drunken verse', DRUNKEN.verse, 4, 8], ['drunken chorus', DRUNKEN.chorus, 4, 8], ['blow', BLOW.verse, 6, 8, 'FC'], ...HOMEWARD.parts.map((p, i): [string, string, number, number, string] => [`home ${i}`, p, 8, 4, 'FC']),
];
export { lengthOf, rng };
