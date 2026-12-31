import { TUNE, TUNES, clamp, partOf, smoothstep } from '@dreadmates/shared';
import { LEAD, TAIL } from './band.ts';
import { RATE } from './synth.ts';
import type { Made, Order } from './worker.ts';

interface Part {
  id: number; tune: number; take: number; at: number; part: number;
  /** When it begins on the shared clock, and when it must stop, if that is before its natural end. */
  due: number; until: number;
  layers: AudioBuffer[]; ready: boolean;
  /** Whether a sung file for it is on its way, here, or not to be had, and when it was asked for on the sound card's clock. */
  song: 'none' | 'coming' | 'here'; asked: number; ordered: boolean;
  sources: AudioBufferSourceNode[]; gains: GainNode[];
  /** On the sound card's clock: its first beat, the first beat of the part after it, and when it has rung out. */
  from: number; next: number; over: number;
}

/** Leave a level where it is at this moment, whatever it was on its way to. Firefox cannot, and only forgets the rest. */
const hold = (g: AudioParam, at: number): void => { if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(at); else g.cancelScheduledValues(at); };

/** Ask for a part this many seconds before it is due, and set it going this many before. */
const ASK = 9, SET = 0.5;
/** If the singers have not turned up this long before a part is due, the band makes it too, and plays it alone if they never do. */
const DOUBT = 3;
/** Our place and the crew's may drift this far apart before we stop easing and simply cut in where they are. */
const LOST = 0.18;
/** A page just opened does not yet know the time well. Let it listen this long before coming in on a tune under way. */
const SETTLE = 1.5;
/** Loudness of the music at a full slider. */
const FULL = 2;

/** Sung parts as they came, still packed small. One that failed is forgotten, so that it is asked for again another time. */
const shelf = new Map<string, Promise<ArrayBuffer | null>>();
const songOf = (tune: number, take: number, part: number): string => { const s = TUNES[tune].sung!; return `${import.meta.env.BASE_URL}songs/${s[take % s.length]}-${part}.mp3`; };
function bring(url: string): Promise<ArrayBuffer | null> {
  let had = shelf.get(url);
  if (!had) {
    had = fetch(url).then((r) => (r.ok && r.headers.get('content-type')?.startsWith('audio') ? r.arrayBuffer() : null)).catch(() => null);
    shelf.set(url, had);
    void had.then((b) => { if (!b) shelf.delete(url); });
  }
  return had;
}

/**
 * Plays what the server's conductor chose, at the place the shared clock says, so a whole crew hears one band.
 * A worker makes the music a part at a time. Here the parts are only laid end to end: each rings on over the start of the next, so no join is a cut.
 */
export class Player {
  private c: AudioContext;
  private duck: GainNode; private rooms: GainNode[];
  private worker: Worker | undefined;
  private ids = 0;
  private parts: Part[] = [];
  private tune: number = TUNE.NONE; private at = 0; private take = 0;
  /** Nothing of this tune sounds after this moment on the shared clock. */
  private until = Infinity;
  /** The last word from the server. */
  private told = -1; private toldAt = 0;
  /** The sound card's clock less the shared one. */
  private offset = NaN;
  private wait = 0; private danger = -1; private stocked = false; private fresh = 0;
  /** For tests and tools: parts made by the band, sung from a file, started and joined late, and the furthest one began from its place. */
  readonly tally = { made: 0, sung: 0, started: 0, joined: 0, astray: 0 };

  constructor(c: AudioContext, out: AudioNode) {
    this.c = c;
    const full = c.createGain();
    this.duck = c.createGain();
    full.gain.value = FULL;
    this.rooms = Array.from({ length: 4 }, (_, i) => { const g = c.createGain(); g.gain.value = i ? 0 : 1; g.connect(this.duck); return g; });
    this.duck.connect(full).connect(out);
  }
  /** The tune sounding now: one of TUNE. */
  get playing(): number { const now = this.c.currentTime; let last = 0; for (const p of this.parts) if (p.sources.length && p.from <= now && now < p.next) last = p.tune; return last; }

  /** Step back for a moment, for a cannon or a cry. `k` from 0 to 1. */
  give(k: number): void {
    const g = this.duck.gain, t = this.c.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(1 - 0.6 * clamp(k, 0, 1), t, 0.015); g.setTargetAtTime(1, t + 0.35, 0.45);
  }

  /** Once a frame. `t` is the shared clock and the rest is as the server says. */
  update(t: number, tune: number, tuneAt: number, take: number, danger: number): void {
    const now = this.c.currentTime, off = now - t;
    if (this.c.state !== 'running') return this.stop();
    // Frames come unevenly, so the difference is eased. A jump means one clock was moved, and we join in afresh.
    if (Math.abs(off - this.offset) > 0.5) this.stop();
    this.offset = Number.isNaN(this.offset) ? off : this.offset + (off - this.offset) * 0.05;
    if (tune !== this.told || tuneAt !== this.toldAt) this.hear(tune, tuneAt, take, t);
    if (danger !== this.danger) {
      this.danger = danger;
      const d = danger / 200;
      for (let i = 1; i < 4; i++) this.rooms[i].gain.setTargetAtTime(smoothstep(0.08 + i * 0.17, 0.27 + i * 0.19, d), now, 0.8);
    }
    if (now < this.wait) return;
    this.wait = now + 0.1;
    this.lay(t, now);
    this.sweep(now);
  }

  /** Word from the server: whatever plays now ends at `at`, and `tune` begins there. */
  private hear(tune: number, at: number, take: number, t: number): void {
    if (!this.stocked) { this.stocked = true; void this.stock(); }
    if (this.told === -1) this.fresh = this.c.currentTime;
    this.told = tune; this.toldAt = at;
    this.until = Math.min(this.until, at);
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      if (p.tune !== this.tune || p.at !== this.at) continue;
      if (p.due >= this.until - 0.05) this.drop(i);
      else if (p.due + partOf(p.tune) > this.until + 0.05) { p.until = this.until; this.fade(p, t); }
    }
    if (tune !== TUNE.NONE) { this.tune = tune; this.at = at; this.take = take; this.until = Infinity; this.wait = 0; }
  }

  private lay(t: number, now: number): void {
    // Over: it must not be taken up again while we wait for the next.
    if (t >= this.until) this.tune = TUNE.NONE;
    if (this.tune === TUNE.NONE) return;
    const d = TUNES[this.tune], long = partOf(this.tune), first = Math.max(0, Math.floor((t - this.at) / long));
    for (let k = first; k <= first + 1; k++) {
      const due = this.at + k * long;
      if ((d.parts && k >= d.parts) || due >= this.until - 0.05 || due - t > ASK) continue;
      let p: Part | undefined;
      for (const x of this.parts) if (x.tune === this.tune && x.at === this.at && x.part === k) p = x;
      if (!p) {
        // Too little of it left to be worth coming in for.
        if (due + long - t < 1.5) continue;
        p = { id: ++this.ids, tune: this.tune, take: this.take, at: this.at, part: k, due, until: Infinity, layers: [], ready: false, song: 'none', asked: now, ordered: false, sources: [], gains: [], from: 0, next: 0, over: 0 };
        this.parts.push(p);
        if (d.sung) void this.sing(p);
      }
      if (p.sources.length) continue;
      if (!p.ordered && p.song !== 'here' && (p.song === 'none' || due - t < DOUBT)) { p.ordered = true; this.ask({ id: p.id, tune: p.tune, take: Math.abs(Math.floor(p.at)) % 997, part: k }); }
      // Give the singers until the last moment, or a second when we come in part way.
      const late = due - t < 0.3, hope = p.song === 'coming' && (!late || (due < t && now - p.asked < 1));
      if (p.ready && !hope && due - t < SET && (due > t || now - this.fresh > SETTLE)) this.start(p, t, now);
    }
  }
  /** Fetch and unpack the sung part. The browser unpacks it off the page's own thread. */
  private async sing(p: Part): Promise<void> {
    p.song = 'coming';
    const packed = await bring(songOf(p.tune, p.take, p.part)), b = packed && (await this.c.decodeAudioData(packed.slice(0)).catch(() => null));
    if (!b) { p.song = 'none'; return; }
    p.song = 'here';
    if (p.sources.length) return;
    p.layers = [b]; p.ready = true; this.tally.sung++;
  }
  /** Bring every song in quietly, one file at a time, so that they are to hand before anybody calls for one. */
  async stock(): Promise<void> { for (let t = 0; t < TUNES.length; t++) for (let n = 0; n < (TUNES[t].sung?.length ?? 0); n++) for (let k = 0; k < TUNES[t].parts; k++) await bring(songOf(t, n, k)); }
  private ask(o: Order): void {
    if (!this.worker) {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<Made>) => this.receive(e.data);
    }
    this.worker.postMessage(o);
  }
  private receive(m: Made): void {
    const p = this.parts.find((x) => x.id === m.id);
    if (!p || p.song === 'here' || p.sources.length) return;
    const b = this.c.createBuffer(2, m.l.length, RATE);
    b.copyToChannel(m.l, 0); b.copyToChannel(m.r, 1);
    // Copied, so let go of them now: 11 MB for each part, which would lie about until the collector came by. An older browser waits for it.
    for (const x of [m.l, m.r]) (x.buffer as { transfer?: (size: number) => ArrayBuffer }).transfer?.(0);
    p.layers[m.layer] = b;
    if (m.layer === m.layers - 1) { p.ready = true; this.tally.made++; }
  }

  private start(p: Part, t: number, now: number): void {
    const long = partOf(p.tune), ideal = p.due + this.offset;
    let at = ideal, rate = 1;
    // Follow straight on from the part before, a hair fast or slow, to be back with the others by its end.
    for (const x of this.parts) if (x.tune === p.tune && x.at === p.at && x.part === p.part - 1 && x.sources.length && Math.abs(x.next - ideal) < LOST) { at = x.next; rate = clamp(long / (ideal + long - at), 0.994, 1.006); }
    const begin = at - LEAD, soon = now + 0.03, missed = Math.max(0, soon - begin);
    p.from = at; p.next = at + long / rate; p.over = p.next + TAIL + 0.2;
    p.layers.forEach((b, i) => {
      const s = this.c.createBufferSource(), g = this.c.createGain();
      s.buffer = b; s.playbackRate.value = rate;
      // Coming in part way through, come in gently.
      if (missed > 0) { g.gain.setValueAtTime(0, soon); g.gain.linearRampToValueAtTime(1, soon + (missed > 0.2 ? 0.8 : 0.03)); }
      s.connect(g).connect(this.rooms[i]);
      s.start(begin + missed, missed * rate);
      p.sources.push(s); p.gains.push(g);
    });
    p.layers.length = 0;
    this.tally.started++;
    if (missed > 0) this.tally.joined++;
    this.tally.astray = Math.max(this.tally.astray, Math.abs(at - ideal));
    if (p.until < Infinity) this.fade(p, t);
  }
  /** Silence a part at its `until`: short enough to stop dead, long enough not to click. */
  private fade(p: Part, t: number): void {
    if (!p.sources.length) return;
    const at = Math.max(this.c.currentTime, p.until + this.offset), sudden = p.until - t < 0.3;
    for (const g of p.gains) { if (sudden) hold(g.gain, at); g.gain.setTargetAtTime(0, at, sudden ? 0.018 : 0.07); }
    for (const s of p.sources) s.stop(at + (sudden ? 0.2 : 0.7));
    p.over = Math.min(p.over, at + 0.9); p.next = Math.min(p.next, at);
  }
  private drop(i: number): void {
    const [p] = this.parts.splice(i, 1), now = this.c.currentTime;
    for (const g of p.gains) { hold(g.gain, now); g.gain.setTargetAtTime(0, now, 0.015); }
    for (const s of p.sources) s.stop(now + 0.15);
  }
  private sweep(now: number): void { for (let i = this.parts.length - 1; i >= 0; i--) { const p = this.parts[i]; if (p.sources.length ? now > p.over : now - this.offset > p.due + partOf(p.tune)) { for (const g of p.gains) g.disconnect(); this.parts.splice(i, 1); } } }
  /** Everything off, ready to join in again wherever the crew are. */
  stop(): void {
    if (this.told === -1) return;
    for (let i = this.parts.length - 1; i >= 0; i--) this.drop(i);
    this.tune = TUNE.NONE; this.until = Infinity; this.told = -1; this.offset = NaN; this.wait = 0;
  }
}
