import { forge, type BladeSound } from './forge.ts';
import { Player } from './music/player.ts';
import { RATE } from './music/synth.ts';
import { Voices } from './voices.ts';
import { TOLD, type Told, type Wrath } from './wrath.ts';

/** What each slider in the Esc panel moves. `all` is over the other three. */
export type Group = 'all' | 'music' | 'effects' | 'voices';

/** Filtered noise falling from one pitch to another, and a note doing the same: loudness, from, to, seconds, seconds from now, and its kind. */
export interface Maker {
  hiss(gain: number, from: number, to: number, seconds: number, after?: number, type?: BiquadFilterType): void;
  tone(gain: number, from: number, to: number, seconds: number, after?: number, type?: OscillatorType): void;
}

/** Leaves room at the top for several blows at once, and for guns over them. */
const MIGHT = 0.8;

/** Every sound is made here from noise and sine waves. Nothing is downloaded. */
export class Audio {
  private ctx: AudioContext | undefined;
  /** Where `hiss` and `tone` play: effects, or voices inside `voiced`. */
  private out!: GainNode;
  private groups: Partial<Record<Group, GainNode>> = {};
  /** The guardians' own way out, by the effects slider and by the voices slider: squashed with everything else, their blows would lose their weight. */
  private might!: { effects: GainNode; voices: GainNode };
  private noise!: AudioBuffer;
  /** Everything is heard through this. Under water it lets only the low sounds by. */
  private water!: BiquadFilterNode;
  private under = false;
  /** The band. See `client/src/music`. */
  music: Player | undefined;
  /** Everybody's spoken words: `audio.voices?.say(who, line, at)`. There from the moment the sound card is open. */
  voices: Voices | undefined;
  /** Effects go through this, and step back while somebody has something to say. */
  private room!: GainNode;
  private levels: Record<Group, number> = { all: 0.64, music: 0.25, effects: 1, voices: 1 };

  /** Browsers only allow sound after a click or key, so this is called from one. */
  wake(): void { this.open(); if (this.ctx!.state === 'suspended') void this.ctx!.resume(); }
  /**
   * Gets the sound card ready before play, silent until `wake`. Opening it stops the page for a quarter of a second while the browser starts its sound service,
   * which used to land on the first click. Asking what devices there are starts the same service without stopping anything, and asks the player nothing.
   */
  async ready(): Promise<void> {
    // A page that came over plain http from another machine is not told about devices.
    try { await navigator.mediaDevices?.enumerateDevices(); } catch { /* Then it is opened the slow way. */ }
    this.open();
  }
  private open(): void {
    if (this.ctx) return;
    const c = (this.ctx = new AudioContext());
    const group = (g: Group) => { const n = (this.groups[g] = c.createGain()); n.gain.value = this.levels[g]; return n; };
    const all = group('all'), music = group('music'), effects = group('effects'), voices = group('voices');
    // Loud effects are squashed together. Music goes round that, or every cannon would make it gasp, and a last limiter keeps the sum clean.
    const squash = c.createDynamicsCompressor(), limit = c.createDynamicsCompressor();
    limit.threshold.value = -2; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.12;
    this.room = c.createGain(); effects.connect(this.room).connect(squash); voices.connect(squash);
    squash.connect(all); music.connect(all);
    this.water = c.createBiquadFilter(); this.water.type = 'lowpass'; this.water.Q.value = 0.4; this.water.frequency.value = 16000;
    all.connect(this.water).connect(limit).connect(c.destination);
    this.out = effects;
    const loose = (g: 'effects' | 'voices') => { const n = c.createGain(); n.gain.value = this.levels[g] * MIGHT; n.connect(all); return n; };
    this.might = { effects: loose('effects'), voices: loose('voices') };
    this.music = new Player(c, music);
    // Speech goes round the squash as the guardians do: through it, a broadside would swallow the scream that warns of it.
    this.voices = new Voices(c, this.might.voices, (seconds, deep) => {
      const g = this.room.gain, t = c.currentTime;
      g.cancelScheduledValues(t); g.setTargetAtTime(deep, t, 0.03); g.setTargetAtTime(1, t + seconds, 0.25);
      this.music!.give(1 - deep);
    });
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  /** Loudness of one group, 0 to 1. Eased, so dragging a slider never crackles. */
  volume(g: Group, v: number): void { this.levels[g] = v; if (this.ctx) { this.groups[g]!.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); if (g === 'effects' || g === 'voices') this.might[g].gain.setTargetAtTime(v * MIGHT, this.ctx.currentTime, 0.02); } }
  /** Once a frame: keeps the band where the crew's shared clock says. With the slider at nought nothing is made at all. */
  band(t: number, tune: number, tuneAt: number, take: number, danger: number): void { if (this.levels.music * this.levels.all > 0) this.music?.update(t, tune, tuneAt, take, danger); else this.music?.stop(); }
  /** Our ears go under, or come up. Everything turns dull at once. */
  sink(under: boolean): void { if (!this.ctx || under === this.under) return; this.under = under; this.water.frequency.setTargetAtTime(under ? 480 : 16000, this.ctx.currentTime, 0.06); }
  /** Whatever is played inside belongs to the voices group: cries, grunts and calls. `this.voiced(() => this.tone(...))` */
  protected voiced(play: () => void): void { const was = this.out; this.out = this.groups.voices!; play(); this.out = was; this.music?.give(0.4); }

  /** Filtered noise that falls from one pitch to another. */
  private hiss(gain: number, from: number, to: number, seconds: number, after = 0, type: BiquadFilterType = 'lowpass'): void {
    const c = this.ctx!, t = c.currentTime + after, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    f.type = type;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random()); s.stop(t + seconds + 0.05);
  }
  private tone(gain: number, from: number, to: number, seconds: number, after = 0, type: OscillatorType = 'sine'): void {
    const c = this.ctx!, t = c.currentTime + after, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + seconds + 0.05);
  }
  /** For whoever makes a sound of their own elsewhere: `far` is how far off it is, `reach` how far it carries, and `make` gets how loud it is and what to make it with. `voice` puts it with the voices. */
  play(far: number, reach: number, make: (v: number, a: Pick<Maker, 'hiss' | 'tone'>) => void, voice = false): void {
    const v = this.near(far, reach);
    if (v < 0.015) return;
    if (voice) this.voiced(() => make(v, this.maker)); else make(v, this.maker);
  }
  private maker: Maker = { hiss: (...a) => this.hiss(...a), tone: (...a) => this.tone(...a) };
  private near(far: number, reach: number): number { return this.ctx?.state === 'running' ? 1 / (1 + (far / reach) ** 2) : 0; }

  /** A crack, a thump you feel, and a roll that dies away. Far guns are late and dull. */
  boom(far: number): void {
    const v = this.near(far, 45); if (v < 0.01) return;
    const late = Math.min(0.8, far / 340), dull = 1 / (1 + far / 50);
    this.music!.give(v);
    this.hiss(0.9 * v * dull, 5200, 300, 0.16, late);
    this.tone(1.1 * v, 118, 30, 0.62, late);
    this.hiss(0.75 * v, 900 * dull + 160, 55, 1.5, late + 0.02);
  }
  /** A flintlock: the snap of the lock, then the charge. The rifle is deeper and rolls away longer. */
  shot(far: number, big: boolean): void {
    const v = this.near(far, 30); if (v < 0.01) return;
    const late = Math.min(0.5, far / 340), dull = 1 / (1 + far / 60);
    this.hiss(0.3 * v * dull, 7000, 3000, 0.03, late, 'highpass');
    this.hiss(0.85 * v * dull, big ? 4600 : 6200, big ? 260 : 420, big ? 0.17 : 0.11, late + 0.012);
    this.tone((big ? 0.75 : 0.5) * v, big ? 170 : 230, big ? 44 : 70, big ? 0.24 : 0.14, late + 0.012);
    this.hiss((big ? 0.4 : 0.22) * v, 1100 * dull + 200, 90, big ? 0.9 : 0.5, late + 0.03);
  }
  /** The spyglass drawn out, or pushed shut: brass sliding on brass, and a stop. */
  glass(out: boolean): void {
    if (!this.near(0, 1)) return;
    this.hiss(0.07, out ? 1800 : 3400, out ? 3800 : 1900, 0.14, 0, 'bandpass'); this.hiss(0.09, out ? 2200 : 3600, out ? 4400 : 2000, 0.1, 0.13, 'bandpass');
    this.tone(0.05, 1500, 1150, 0.05, 0.23, 'triangle');
  }
  click(): void { if (!this.near(0, 1)) return; this.tone(0.06, 1700, 1300, 0.03, 0, 'triangle'); this.hiss(0.06, 4200, 2600, 0.04, 0, 'bandpass'); }
  /** Something has been pointed out: two small bells. */
  spied(): void { if (!this.near(0, 1)) return; this.tone(0.09, 988, 984, 0.35); this.tone(0.09, 1318, 1312, 0.6, 0.11); }
  private blades = new Map<BladeSound, Float32Array<ArrayBuffer>[]>();
  private cast = new Map<BladeSound, AudioBuffer[]>();
  private turn = 0;
  /** Every sound a blade makes comes from the worker, before play begins. One wanted sooner is made on the spot. */
  private forged(k: BladeSound): Float32Array<ArrayBuffer>[] { let l = this.blades.get(k); if (!l || l.length < 4) this.blades.set(k, (l = [1, 2, 3, 4].map((n) => forge(k, n)))); return l; }
  /** One of them, never the same one twice running and never quite the same pitch. `slow` below 1 is for under water. */
  blade(k: BladeSound, far: number, loud = 1, after = 0, slow = 1): void {
    const v = this.near(far, 13) * loud;
    if (v < 0.03) return;
    const c = this.ctx!, t = c.currentTime + after;
    let set = this.cast.get(k);
    if (!set) this.cast.set(k, (set = this.forged(k).map((x) => { const b = c.createBuffer(1, x.length, 44100); b.copyToChannel(x, 0); return b; })));
    const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    this.turn = (this.turn + 1 + Math.floor(Math.random() * 3)) % 4;
    s.buffer = set[this.turn]; s.playbackRate.value = slow * (0.95 + Math.random() * 0.1); g.gain.value = v * (0.88 + Math.random() * 0.24);
    // Far steel loses its top, and so does anything under water.
    f.type = 'lowpass'; f.frequency.value = slow < 1 ? 900 : 16000 / (1 + far / 12);
    s.connect(f).connect(g).connect(this.out); s.start(t);
  }
  private told = new Map<Wrath, (Told | AudioBuffer)[]>();
  private brewing = false;
  /** Has the blades' sounds made, and then the guardians', off to the side, before anyone can draw steel or reach the black island. */
  brew(): void {
    if (this.brewing) return;
    this.brewing = true;
    const w = new Worker(new URL('./wrath-worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<(Told & { kind: Wrath }) | { blade: BladeSound; made: Float32Array<ArrayBuffer>[] }>) => { if ('blade' in e.data) { this.blades.set(e.data.blade, e.data.made); return; } const { kind, l, r } = e.data, had = this.told.get(kind); if (had) had.push({ l, r }); else this.told.set(kind, [{ l, r }]); };
  }
  /** One of the guardians' sounds. `pitch` below 1 is bigger and slower. The band steps back for the great ones, so that they land in a hush. */
  wrath(kind: Wrath, far: number, loud = 1, pitch = 1): void {
    const set = this.told.get(kind), v = this.near(far, TOLD[kind][2]) * loud;
    if (!set || v < 0.02) return;
    const c = this.ctx!, s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    this.turn = (this.turn + 1 + Math.floor(Math.random() * 3)) % 12;
    const at = this.turn % set.length; let b = set[at];
    if (!(b instanceof AudioBuffer)) { const t = b; b = set[at] = c.createBuffer(2, t.l.length, RATE); b.copyToChannel(t.l, 0); b.copyToChannel(t.r, 1); }
    s.buffer = b; s.playbackRate.value = pitch * (0.96 + Math.random() * 0.08); g.gain.value = v;
    // The bottom of it carries; the crunch is lost on the way.
    f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = 15000 / (1 + far / 16);
    s.connect(f).connect(g).connect(kind === 'roar' || kind === 'growl' ? this.might.voices : this.might.effects); s.start();
    if (kind !== 'step' && v * TOLD[kind][1] > 0.35) this.music!.give(Math.min(1, v));
  }
  /** A mate calls out: two rough syllables, pitched by who it is. */
  call(far: number, who: number, loud: boolean): void {
    const v = this.near(far, 14) * (loud ? 1 : 0.65); if (v < 0.03) return;
    const f = [118, 128, 196, 178, 98, 210, 168, 150, 222, 132, 188][who] ?? 118;
    this.voiced(() => {
      this.tone(0.16 * v, f * 1.15, f * 1.4, 0.11, 0, 'sawtooth'); this.hiss(0.1 * v, 900, 1500, 0.1, 0, 'bandpass');
      this.tone(0.2 * v, f * 1.5, f * 0.9, 0.24, 0.1, 'sawtooth'); this.hiss(0.12 * v, 1300, 500, 0.2, 0.1, 'bandpass');
    });
  }
  /** A hook goes out on its line; it bites into wood; a ball is made ready to skip; it skips; a patch is slapped on; and Nix is off. */
  fling(far: number): void { const v = this.near(far, 12); if (v < 0.03) return; this.hiss(0.3 * v, 500, 2600, 0.24, 0, 'bandpass'); this.tone(0.1 * v, 320, 620, 0.16, 0, 'triangle'); }
  bite(far: number): void { const v = this.near(far, 16); if (v < 0.03) return; this.tone(0.4 * v, 880, 520, 0.08, 0, 'triangle'); this.tone(0.45 * v, 200, 90, 0.12, 0.01, 'triangle'); this.hiss(0.3 * v, 3000, 900, 0.07); }
  /** An ultimate is ready: a rising call on a bosun's pipe, with a bell under it. */
  brim(): void { this.play(0, 1, (_v, a) => { a.tone(0.16, 1180, 1190, 0.16); a.tone(0.2, 1200, 2050, 0.2, 0.14); a.tone(0.15, 2040, 2020, 0.55, 0.32); a.tone(0.2, 660, 655, 1.2, 0.3); a.tone(0.1, 1320, 1310, 0.9, 0.3); }); }
  /** Somebody roars an ultimate, `who` by their hero, with a drum under it. Heard all over the fight. */
  roar(far: number, who: number, spoken = false): void {
    const f = [0, 122, 150, 205, 92, 236, 178, 164, 218, 138, 196][who] ?? 130;
    // Until their own scream is here, two rough syllables stand in for it.
    if (!spoken) this.play(far, 90, (v, a) => {
      for (const [at, up, down, long] of [[0, 1.2, 1.7, 0.16], [0.17, 1.75, 1.6, 0.2], [0.38, 2, 0.95, 0.62]]) {
        a.tone(0.24 * v, f * up, f * down, long, at, 'sawtooth'); a.tone(0.1 * v, f * up * 2.02, f * down * 2, long, at, 'square'); a.hiss(0.2 * v, 1100, 1700 * down / 1.6, long, at, 'bandpass');
      }
    }, true);
    this.play(far, 90, (v, a) => { for (const at of [0, 0.22, 0.38]) { a.tone(0.8 * v, 105, 42, 0.32, at); a.hiss(0.2 * v, 900, 200, 0.1, at); } });
  }
  /** Two moves have met: three quick notes, together at the last. */
  met(): void { this.play(0, 1, (_v, a) => { [523, 659, 784].forEach((n, i) => a.tone(0.15, n, n, 0.3, i * 0.08, 'triangle')); for (const n of [1046, 1318]) a.tone(0.08, n, n, 0.7, 0.24); }); }
  /** Not now. */
  dull(): void { this.play(0, 1, (_v, a) => { a.tone(0.2, 150, 110, 0.1, 0, 'triangle'); a.tone(0.2, 120, 90, 0.14, 0.11, 'triangle'); }); }
  prime(): void { if (!this.near(0, 1)) return; for (let i = 0; i < 3; i++) this.tone(0.14, 420 + i * 170, 440 + i * 180, 0.09, i * 0.06, 'triangle'); this.hiss(0.14, 2200, 4200, 0.3, 0.05); }
  skip(far: number): void { const v = this.near(far, 45); if (v < 0.02) return; this.tone(0.5 * v, 260, 620, 0.1, 0, 'triangle'); this.hiss(0.55 * v, 3200, 700, 0.22); }
  slap(far: number): void { const v = this.near(far, 16); if (v < 0.03) return; this.tone(0.6 * v, 170, 80, 0.12, 0, 'triangle'); this.hiss(0.4 * v, 2100, 500, 0.06); for (let i = 1; i < 4; i++) this.tone(0.28 * v, 520, 300, 0.05, i * 0.09, 'triangle'); }
  surge(): void { if (!this.near(0, 1)) return; this.hiss(0.5, 300, 1800, 0.7, 0, 'bandpass'); this.tone(0.3, 90, 210, 0.5, 0, 'triangle'); }
  /** A blade or a ball striking home. */
  smack(far: number): void { const v = this.near(far, 14); if (v < 0.03) return; this.hiss(0.45 * v, 2100, 300, 0.09); this.tone(0.4 * v, 190, 70, 0.12, 0, 'triangle'); }
  /** Loading: a pour, a push of the rod, and the lock drawn back. `part` is 0, 1 or 2. */
  ram(part: number): void {
    if (!this.near(0, 1)) return;
    if (part === 0) this.hiss(0.1, 5200, 2600, 0.22, 0, 'bandpass');
    else if (part === 1) { this.hiss(0.16, 1500, 700, 0.13, 0, 'bandpass'); this.tone(0.1, 320, 220, 0.06, 0.12, 'triangle'); }
    else for (const w of [0, 0.07]) { this.tone(0.13, 1900, 1200, 0.025, w, 'square'); this.hiss(0.16, 4200, 1800, 0.03, w); }
  }
  splash(far: number): void {
    const v = this.near(far, 22); if (v < 0.02) return;
    this.hiss(0.4 * v, 2600, 420, 0.8, 0, 'bandpass'); this.hiss(0.3 * v, 700, 120, 0.5);
  }
  /** A bucketful thrown, or a bucket dipped. */
  slosh(): void { if (!this.near(0, 1)) return; this.hiss(0.3, 1700, 380, 0.38, 0, 'bandpass'); this.hiss(0.2, 2800, 600, 0.5, 0.22, 'bandpass'); }
  /** Timber breaking. */
  crash(far: number): void {
    const v = this.near(far, 30); if (v < 0.02) return;
    this.tone(0.7 * v, 150, 45, 0.3); this.hiss(0.8 * v, 3400, 260, 0.38);
    for (let i = 0; i < 5; i++) this.hiss(0.35 * v, 2600 + Math.random() * 1500, 900, 0.05, 0.05 + Math.random() * 0.35, 'bandpass');
  }
  /** Our own ball has gone home: a deep knock right in the ear, over the crash from across the water. */
  struck(): void { if (!this.near(0, 1)) return; this.tone(0.6, 210, 62, 0.2, 0, 'triangle'); this.tone(0.22, 660, 520, 0.26, 0.03); this.hiss(0.32, 3000, 500, 0.12); }
  /** Our own ball has found a head: a short bright crack, high over everything else. */
  head(): void { if (!this.near(0, 1)) return; this.hiss(0.34, 6400, 2400, 0.05, 0, 'highpass'); this.tone(0.3, 1480, 1180, 0.09, 0, 'triangle'); this.tone(0.2, 2220, 2160, 0.2, 0.035); }
  /** A mallet on planks, over the water. */
  mallet(far: number): void { const v = this.near(far, 22); if (v < 0.03) return; this.tone(0.4 * v, 310, 170, 0.07, 0, 'triangle'); this.hiss(0.3 * v, 2600, 700, 0.04); }
  knock(): void { if (!this.near(0, 1)) return; this.tone(0.35, 230, 120, 0.09, 0, 'triangle'); this.hiss(0.25, 1900, 600, 0.05); }
  /** A blade going into sand. */
  dig(): void { if (!this.near(0, 1)) return; this.hiss(0.3, 2400, 500, 0.16, 0, 'bandpass'); this.tone(0.16, 150, 80, 0.08); this.hiss(0.14, 3800, 1500, 0.3, 0.3, 'bandpass'); }
  /** Something heavy lifted or set down. */
  thud(): void { if (!this.near(0, 1)) return; this.tone(0.45, 140, 62, 0.16, 0, 'triangle'); this.hiss(0.3, 1300, 260, 0.12); for (let i = 0; i < 3; i++) this.tone(0.035, 3100 + i * 500, 3000 + i * 500, 0.09, 0.04 + i * 0.035); }
  /** The spade knocks on wood, and something heaves up out of the sand. `rich` when it chinks. */
  find(great: boolean, rich: boolean): void {
    if (!this.near(0, 1)) return;
    for (const t of [0, 0.13]) { this.tone(0.4, 260, 130, 0.09, t, 'triangle'); this.hiss(0.2, 1800, 600, 0.05, t); }
    this.hiss(0.34, 500, 2200, 0.4, 0.1, 'bandpass'); this.tone(0.45, 120, 58, 0.2, 0.62, 'triangle');
    if (rich) for (let i = 0; i < (great ? 14 : 7); i++) { const f = 2600 + Math.random() * 2600; this.tone(0.05, f, f * 0.98, 0.2, 0.3 + i * 0.04); }
    (great ? [392, 494, 587] : [440, 587]).forEach((f, i) => this.tone(0.13, f, f, 0.4, 0.3 + i * 0.12, 'triangle'));
  }
  munch(): void { if (!this.near(0, 1)) return; for (let i = 0; i < 4; i++) this.hiss(0.26, 2600 - i * 200, 700, 0.07, 0.08 + i * 0.28, 'bandpass'); }
  /** A purse filling up, and a short rising tune when it was the chest. */
  coins(rich: boolean): void {
    if (!this.near(0, 1)) return;
    for (let i = 0; i < (rich ? 22 : 8); i++) { const f = 2600 + Math.random() * 2600; this.tone(0.055, f, f * 0.98, 0.16 + Math.random() * 0.2, i * 0.05 + Math.random() * 0.04); }
    if (rich) [392, 494, 587, 784].forEach((f, i) => { this.tone(0.16, f, f, 0.5, 0.1 + i * 0.13, 'triangle'); this.tone(0.07, f * 2, f * 2, 0.35, 0.1 + i * 0.13); });
  }
  // Under water. All of it lies low, because everything there is heard through a filter that takes the top off.
  bubbles(): void { if (!this.near(0, 1)) return; for (let i = 0; i < 6; i++) { const f = 230 + Math.random() * 260; this.tone(0.16, f, f * 1.7, 0.07 + Math.random() * 0.05, i * 0.06 + Math.random() * 0.05); } this.hiss(0.12, 420, 260, 0.4, 0, 'bandpass'); }
  /** The first breath after a long dive. */
  gasp(loud: number): void { if (!this.near(0, 1)) return; this.voiced(() => { this.hiss(0.4 * loud, 700, 2300, 0.42, 0.05, 'bandpass'); this.hiss(0.2 * loud, 1500, 600, 0.55, 0.6, 'bandpass'); }); }
  heart(hard: number): void { if (!this.near(0, 1)) return; const v = 0.5 + hard * 0.6; this.tone(v, 74, 44, 0.16); this.tone(v * 0.7, 64, 40, 0.2, 0.2); }
  /** The weight of the water, and something far off settling. */
  depths(): void { if (!this.near(0, 1)) return; this.hiss(0.22, 170, 95, 4.2); if (Math.random() < 0.3) this.tone(0.12, 88 + Math.random() * 50, 62, 1.8, Math.random() * 2, 'triangle'); }
  /** Something big has turned your way: two low notes, close together. */
  prowl(far: number, loud: number): void { const v = this.near(far, 30) * loud; if (v < 0.03) return; this.tone(0.75 * v, 82, 78, 0.34, 0, 'sawtooth'); this.tone(0.85 * v, 87, 83, 0.5, 0.42, 'sawtooth'); }
  rush(far: number): void { const v = this.near(far, 18); if (v < 0.03) return; this.hiss(1 * v, 160, 620, 0.75); this.tone(0.5 * v, 60, 120, 0.6, 0, 'triangle'); }
  chomp(far: number): void { const v = this.near(far, 7); if (v < 0.12) return; this.tone(0.9 * v, 210, 70, 0.1, 0, 'square'); this.hiss(0.9 * v, 900, 200, 0.14); }
  // The black island. Each sound comes before the blow it warns of.
  /** Shell on bone, quick and dry. */
  chitter(far: number, loud: number): void {
    const v = this.near(far, 12) * loud; if (v < 0.02) return;
    for (let i = 0; i < 9; i++) this.hiss(0.34 * v, 3300 + Math.random() * 1700, 1500, 0.035, i * (0.035 + Math.random() * 0.03), 'bandpass');
    this.tone(0.13 * v, 310, 190, 0.34, 0, 'sawtooth');
  }
  /** Two claws meeting. */
  clack(far: number): void { const v = this.near(far, 14); if (v < 0.02) return; this.tone(0.5 * v, 420, 160, 0.07, 0, 'triangle'); this.hiss(0.6 * v, 4200, 1200, 0.07, 0, 'bandpass'); }
  /** A cracked ship's bell, slow and low. */
  toll(far: number, loud: number): void { const v = this.near(far, 45) * loud; if (v < 0.01) return; for (const [f, g, s] of [[196, 0.42, 3.2], [233, 0.2, 2.6], [392, 0.18, 1.9], [571, 0.12, 1.2], [1090, 0.06, 0.5]]) this.tone(g * v, f, f * 0.985, s); this.hiss(0.2 * v, 3000, 900, 0.05); }
  /** Near, it cracks before it rolls. Far off there is only the roll, low and long. */
  thunder(far: number): void {
    const v = this.near(far, 420); if (v < 0.02) return;
    const close = Math.max(0, 1 - far / 260);
    this.music?.give(v);
    if (close > 0) { this.hiss(1.1 * close, 7000, 900, 0.12); this.hiss(0.9 * close, 3800, 300, 0.4, 0.05); this.tone(1 * close, 140, 28, 0.9, 0.03); }
    this.hiss(0.9 * v, 260 + close * 500, 60, 2.6, 0.06);
    for (let i = 0; i < 5; i++) { const at = 0.35 + i * 0.5 + Math.random() * 0.35; this.hiss((0.65 - i * 0.1) * v, 170 + Math.random() * 120, 50, 1.4, at); this.tone((0.4 - i * 0.06) * v, 52 + Math.random() * 16, 30, 1.2, at, 'triangle'); }
  }
  /** The masthead before it is struck: a dry crackle that quickens. */
  hum(k: number): void { if (!this.near(0, 1)) return; this.hiss(0.1 + 0.14 * k, 6500, 5200, 0.03, 0, 'highpass'); this.tone(0.05 + 0.06 * k, 940 + k * 500, 930 + k * 520, 0.09, 0, 'sawtooth'); }
  private blow: { rain: GainNode; wind: GainNode; pitch: BiquadFilterNode } | undefined;
  /** Rain and wind, for as long as they last. Two loops of the one noise, made the first time there is any. */
  weather(rain: number, wind: number): void {
    const c = this.ctx;
    if (c?.state !== 'running' || (!this.blow && rain + wind < 0.15)) return;
    if (!this.blow) {
      const loop = (type: BiquadFilterType, f: number, q: number, rate: number): [GainNode, BiquadFilterNode] => {
        const n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
        n.buffer = this.noise; n.loop = true; n.playbackRate.value = rate; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0;
        n.connect(b).connect(g).connect(this.groups.effects!); n.start();
        return [g, b];
      }, [r] = loop('bandpass', 2600, 0.35, 1), [w, pitch] = loop('bandpass', 320, 1.6, 0.62);
      this.blow = { rain: r, wind: w, pitch };
    }
    const { blow } = this, t = c.currentTime;
    blow.rain.gain.setTargetAtTime(rain * 0.075, t, 0.4); blow.wind.gain.setTargetAtTime(Math.max(0, wind - 0.12) * 0.3, t, 0.35); blow.pitch.frequency.setTargetAtTime(240 + wind * 330, t, 0.5);
  }
  private gyre: { low: GainNode; wail: GainNode; pitch: BiquadFilterNode } | undefined;
  /** The tornado: a roar that carries a long way, and a wail on top of it near by. The same noise, looped twice more, from the first time there is one. */
  howl(low: number, wail: number): void {
    const c = this.ctx;
    if (c?.state !== 'running' || (!this.gyre && low + wail < 0.01)) return;
    if (!this.gyre) {
      const loop = (f: number, q: number, rate: number): [GainNode, BiquadFilterNode] => {
        const n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
        n.buffer = this.noise; n.loop = true; n.playbackRate.value = rate; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = 0;
        n.connect(b).connect(g).connect(this.groups.effects!); n.start();
        return [g, b];
      }, [l] = loop(95, 0.6, 0.31), [w, pitch] = loop(520, 3.2, 0.8);
      this.gyre = { low: l, wail: w, pitch };
    }
    const { gyre } = this, t = c.currentTime;
    gyre.low.gain.setTargetAtTime(low * 1.1, t, 0.5); gyre.wail.gain.setTargetAtTime(wail * 0.34, t, 0.4); gyre.pitch.frequency.setTargetAtTime(430 + wail * 260 + Math.sin(t * 1.3) * 60, t, 0.3);
  }
  /** Timbers under strain. */
  groan(far: number, loud: number): void { const v = this.near(far, 20) * loud; if (v < 0.02) return; this.tone(0.3 * v, 62, 108, 0.75, 0, 'sawtooth'); this.tone(0.2 * v, 91, 57, 0.9, 0.1, 'sawtooth'); this.hiss(0.3 * v, 700, 220, 0.8, 0, 'bandpass'); }
  stomp(far: number, loud: number): void { const v = this.near(far, 18) * loud; if (v < 0.02) return; this.tone(0.8 * v, 92, 32, 0.3); this.hiss(0.45 * v, 900, 120, 0.28); }
  bell(times: number): void {
    if (!this.near(0, 1)) return;
    for (let i = 0; i < times; i++) { this.tone(0.2, 1320, 1300, 1.1, i * 0.32); this.tone(0.1, 3170, 3150, 0.5, i * 0.32); }
  }
}
