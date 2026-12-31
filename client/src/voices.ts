import type * as THREE from 'three';
import { Mouths, weigh, type Line } from './mouths.ts';
import { BOOK } from './voicebook.ts';

export type { Line } from './mouths.ts';
/** Somewhere in the world. One that moves, such as a pirate's own `group.position`, is followed for as long as they speak. */
export interface Place { readonly x: number; readonly y: number; readonly z: number }

/** How far each kind of line carries: at this many metres it is half as loud. A scream is made for the whole fight. */
const CARRIES = { ult: 110, foe: 130, small: 13, call: 34 };
/** How loud. A scream stands over the guns, whose own sounds step back for it. */
const LOUD = { ult: 2.35, foe: 2.6, small: 0.85, call: 1.25 };
const FILES = `${import.meta.env.BASE_URL}voices/`;

interface Speaking { source: AudioBufferSourceNode; gain: GainNode; dull: BiquadFilterNode; side: StereoPannerNode; at: Place | undefined; half: number; loud: number; mouth: string; until: number }

/**
 * Everybody's voice, through one door: `audio.voices.say(who, line, at)`.
 * Recordings are fetched once play has begun, all the screams first and then a file for each pirate who is about. Until one is here, or if it never comes, the door says no and
 * nothing is heard, so whoever knocks shows the words as well.
 */
export class Voices {
  private c: AudioContext; private out: AudioNode; private duck: (seconds: number, deep: number) => void;
  private mouths = new Mouths();
  private files = new Map<string, AudioBuffer | 'coming' | 'gone'>();
  private now: Speaking[] = [];
  private ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };

  constructor(c: AudioContext, out: AudioNode, duck: (seconds: number, deep: number) => void) { this.c = c; this.out = out; this.duck = duck; }

  /** Gets a pirate's voice ready, by their hero (0 is Bo), after everybody's screams. Asking again costs nothing. */
  fetch(who: number): void { this.bring('shouts'); if (BOOK[who]) this.bring(BOOK[who].file); }
  private bring(file: string): void {
    if (this.files.has(file)) return;
    this.files.set(file, 'coming');
    // The dev server answers a missing file with the page itself, so its kind is looked at too.
    fetch(`${FILES}${file}.mp3`).then((r) => (r.ok && r.headers.get('content-type')?.startsWith('audio') ? r.arrayBuffer() : Promise.reject(new Error('no voice')))).then((b) => this.c.decodeAudioData(b))
      .then((b) => { this.files.set(file, b); }, () => { this.files.set(file, 'gone'); });
  }

  /**
   * Somebody says something. `who` is a hero, or 0 for Bo. `at` is where they stand, or nothing for a voice in our own ear, and `foe` when it is an enemy's mouth.
   * Tells whether it is heard. It is not when there is no recording, when they are speaking already, or when it is too soon for more.
   */
  say(who: number, line: Line, at?: Place, foe = false): boolean {
    const pages = BOOK[who]?.lines, takes = (foe && line === 'ult' ? pages?.foe : undefined) ?? pages?.[line];
    if (!takes || this.c.state !== 'running') return false;
    const file = line === 'ult' ? 'shouts' : BOOK[who].file, sound = this.files.get(file);
    if (!(sound instanceof AudioBuffer)) { this.fetch(who); return false; }
    const kind = line === 'ult' ? (foe ? 'foe' : 'ult') : weigh(line) > 1 ? 'call' : 'small', half = CARRIES[kind];
    if (at && Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z) > half * 5) return false;
    const mouth = `${who}${foe ? ' foe' : ''}`, t = this.c.currentTime;
    const take = this.mouths.open(mouth, line, t, takes.map(([from, to]) => to - from), () => { for (const s of this.now) if (s.mouth === mouth) this.hush(s); });
    if (take < 0) return false;
    const [from, to] = takes[take], source = this.c.createBufferSource(), gain = this.c.createGain(), dull = this.c.createBiquadFilter(), side = this.c.createStereoPanner();
    source.buffer = sound; dull.type = 'lowpass'; dull.Q.value = 0.3;
    source.connect(dull).connect(gain).connect(side).connect(this.out);
    const s: Speaking = { source, gain, dull, side, at, half, loud: LOUD[kind], mouth, until: t + to - from };
    this.place(s, 0);
    source.start(t, from, to - from);
    source.onended = () => { side.disconnect(); this.now = this.now.filter((o) => o !== s); };
    this.now.push(s);
    this.duck(to - from, line === 'ult' ? 0.45 : kind === 'call' ? 0.75 : 0.9);
    return true;
  }
  /** Whoever was just picked in the choosing screen says who they are, as soon as their voice is here. Picking another meanwhile takes the word from them. */
  greet(who: number): void {
    this.picked = who; this.fetch(who);
    const file = BOOK[who]?.file, had = file && this.files.get(file);
    if (!file || had === 'gone') return;
    if (had !== 'coming') { for (const s of this.now) this.hush(s); this.say(who, 'pick'); return; }
    setTimeout(() => { if (this.picked === who) this.greet(who); }, 120);
  }
  private picked = 0;
  private hush(s: Speaking): void { const t = this.c.currentTime; s.gain.gain.cancelScheduledValues(t); s.gain.gain.setTargetAtTime(0, t, 0.02); s.source.stop(t + 0.1); }

  /** Once a frame: where our ears are, and which way is right. Whoever speaks is heard from where they stand by then. */
  hear(camera: THREE.Camera): void {
    const m = camera.matrixWorld.elements, e = this.ear;
    e.x = m[12]; e.y = m[13]; e.z = m[14]; e.rx = m[0]; e.rz = m[2];
    for (const s of this.now) if (s.at && this.c.currentTime < s.until) this.place(s, 0.05);
  }
  private place(s: Speaking, ease: number): void {
    let far = 0, pan = 0;
    if (s.at) {
      const x = s.at.x - this.ear.x, y = s.at.y - this.ear.y, z = s.at.z - this.ear.z;
      far = Math.hypot(x, y, z);
      // Close by, a voice is all round us. It moves to its side over the first few metres, and never leaves one ear empty.
      pan = (x * this.ear.rx + z * this.ear.rz) / Math.max(4, far) * 0.75;
    }
    const v = s.loud / (1 + (far / s.half) ** 2), top = 15000 / (1 + far / (s.half * 1.2)), t = this.c.currentTime;
    if (!ease) { s.gain.gain.value = v; s.side.pan.value = pan; s.dull.frequency.value = top; return; }
    s.gain.gain.setTargetAtTime(v, t, ease); s.side.pan.setTargetAtTime(pan, t, ease); s.dull.frequency.setTargetAtTime(top, t, ease);
  }
}
