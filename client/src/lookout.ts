import './lookout.css';
import { BO, BODIES, FRAME, ISLANDS, LAIR, LOOT, clamp, heroOf, onShip, wrapAngle, type Pose } from '@dreadmates/shared';
import type { Fight } from './fight.ts';
import type { Line } from './mouths.ts';
import type { Net } from './net.ts';
import { S } from './timeline.ts';
import { WORDS } from './voicebook.ts';
import type { Place, Voices } from './voices.ts';

export type Side = 'left' | 'right' | 'ahead' | 'behind';
/** Where something lies as the ship points, not as anybody looks. Ahead and behind are a third of the circle between them. */
export function sideOf(ship: { x: number; z: number; heading: number }, x: number, z: number): Side {
  const a = wrapAngle(Math.atan2(x - ship.x, z - ship.z) - ship.heading), off = Math.abs(a);
  return off < 0.5 ? 'ahead' : off > Math.PI - 0.55 ? 'behind' : a > 0 ? 'left' : 'right';
}

export interface Hand { slot: number; hero: number; /** In the ship's own space: x grows to the left, z to the bow. */ x: number; z: number; y: number }
/** Whoever stands on that side and has the best view: well over to it, and high up. Without anybody there, whoever stands nearest to it. Bo speaks only if nobody else can. */
export function watcher(hands: readonly Hand[], side: Side): Hand | undefined {
  const lean = (h: Hand): number => (side === 'left' ? h.x * 2 : side === 'right' ? -h.x * 2 : side === 'ahead' ? h.z / 2 : -h.z / 2) + h.y * 0.3 - (h.slot === BO ? 100 : 0);
  let best: Hand | undefined;
  for (const h of hands) if (!best || lean(h) > lean(best)) best = h;
  return best;
}

/** Seconds a raider must be out of sight before she is news again. */
const LOST = 12;
/** Two that turn up within so many seconds of each other are called as two. */
const TOGETHER = 4;
/** Told of before she could be made out in the dark or the haze, she is no news when she can, unless it takes longer than this. */
const CLOSING = 45;
const SHOWN = 3.4;

/** The server says that `n` raiders come. Which of it is still news to a page that last saw each of them at `last`? One it has just seen for itself it has called already. */
export function stillNews(last: readonly number[], now: number, n: number): { first: boolean; two: boolean } {
  const seen = (i: number): boolean => now - last[i] <= LOST;
  return { first: !seen(0), two: n > 1 && !(seen(0) && seen(1)) };
}

interface Call { line: Line; x: number; z: number; at: number }

/**
 * The lookout. What comes into sight is called by the mate who stands on that side, in their own voice and from where they stand, with a short line on the screen for whoever plays without sound.
 * Each page works it out from what everybody is sent, so a crew hears the same voice call the same thing.
 */
export class Lookout {
  private box = document.createElement('div'); private face = document.createElement('canvas'); private who = document.createElement('b'); private said = document.createElement('span');
  private left = 0; private look = 0;
  /** How far down the screen the box reaches while it is up, in dots, or 0. What else stands in the middle keeps below. */
  bottom = 0;
  private news = document.getElementById('news')!; private under = '';
  private waits: Call[] = [];
  /** When each raider was last in sight, and when we first saw her this time. */
  private raiders = [0, 1].map(() => ({ last: -99, first: -99 }));
  private storm = false; private islands = new Set<number>(ISLANDS.map((_, i) => i)); private lair = false;
  private loot = -99; private begun = -1;
  private hands: Hand[] = Array.from({ length: BODIES }, () => ({ slot: 0, hero: 0, x: 0, y: 0, z: 0 }));
  private faceOf: (hero: number) => HTMLCanvasElement | undefined;

  constructor(hud: HTMLElement, faceOf: (hero: number) => HTMLCanvasElement | undefined) {
    this.faceOf = faceOf;
    this.box.id = 'lookout'; this.box.hidden = true; this.box.setAttribute('role', 'status');
    const words = document.createElement('p'); words.append(this.who, this.said);
    this.box.append(this.face, words); hud.append(this.box);
  }

  /** Something worth a shout that is not looked for here, such as a tornado: where it is, and once only is the caller's affair. */
  call(line: Line, x: number, z: number, now = performance.now() / 1000): void { this.waits.push({ line, x, z, at: now }); }

  /** The server says raiders are out there: `to` is which way, in eighths of a turn from the bow round by the left, and `n` how many. */
  sighted(ours: Pose, to: number, n: number): void {
    const now = performance.now() / 1000, way = ours.heading + to * Math.PI / 4, x = ours.x + Math.sin(way) * 100, z = ours.z + Math.cos(way) * 100, news = stillNews(this.raiders.map((r) => r.last), now, n);
    for (const r of this.raiders) if (now - r.last > LOST) { r.first = now; r.last = now + CLOSING; }
    if (news.first) this.call(sideOf(ours, x, z), x, z, now);
    if (news.two) this.call('two', x, z, now + 1.5);
  }

  /** Once a frame. `ours` is our ship as drawn, and `feet` where each of the crew stands in the world. */
  update(net: Net, fight: Fight, ours: Pose, sight: number, playing: boolean, feet: (slot: number) => Place, voices: Voices | undefined, dt: number): void {
    if (this.left > 0) { if ((this.left -= dt) <= 0) { this.box.hidden = true; this.bottom = 0; } else if (this.news.textContent !== this.under) this.place(); }
    if ((this.look -= dt) > 0) return;
    this.look = 0.2;
    const now = performance.now() / 1000;
    if (!playing) { this.waits.length = 0; return; }
    if (this.begun < 0) this.begun = now;
    this.watch(net, fight, ours, sight, now);
    const c = this.waits[0];
    if (!c || c.at > now) return;
    // Old news is no news. One call at a time.
    if (now - c.at > 5) { this.waits.shift(); return; }
    if (this.left > SHOWN - 2.2) return;
    this.waits.shift();
    this.speak(net, ours, c, feet, voices);
  }

  private watch(net: Net, fight: Fight, ours: Pose, sight: number, now: number): void {
    const T = net.timeline.now, v = net.voyage;
    let danger = false;
    for (const f of fight.foes) {
      const r = this.raiders[f.id], far = Math.hypot(f.pose.x - ours.x, f.pose.z - ours.z);
      if (f.is(T) !== 1 || !f.seen || far > sight + 20) continue;
      danger = true;
      const news = now - r.last > LOST; r.last = now;
      if (!news) continue;
      r.first = now;
      const other = this.raiders[1 - f.id];
      if (now - other.last < 1 && now - other.first < TOGETHER) this.call('two', f.pose.x, f.pose.z, now + 0.4);
      else this.call(sideOf(ours, f.pose.x, f.pose.z), f.pose.x, f.pose.z, now);
    }
    const storm = T[S.storm];
    if (!this.storm && storm > 0.35) { this.storm = true; if (now - this.begun > 5) this.call('storm', ours.x, ours.z + 1, now); } else if (this.storm && storm < 0.1) this.storm = false;
    const lair = Math.hypot(LAIR.x - ours.x, LAIR.z - ours.z), close = Math.min(sight, 190);
    if (lair < close && !this.lair) { this.lair = true; this.call('monster', LAIR.x, LAIR.z, now); } else if (lair > close + 120) this.lair = false;
    // Quiet news, and only from our own deck: nobody cares for a cask while the guns are out.
    ISLANDS.forEach((o, i) => {
      const d = Math.hypot(o.x - ours.x, o.z - ours.z);
      if (d > Math.min(sight * 0.95, 330) + 60) this.islands.delete(i);
      else if (d < Math.min(sight * 0.95, 330) && !this.islands.has(i)) { this.islands.add(i); if (!danger && Math.hypot(o.x - LAIR.x, o.z - LAIR.z) > 60) this.call('land', o.x, o.z, now); }
    });
    if (danger || now - this.loot < 70) return;
    for (let i = 0; i < v.loot.length; i++) {
      const l = v.loot[i];
      if (l.kind === LOOT.NONE || l.by || l.frame !== FRAME.WATER) continue;
      const d = Math.hypot(l.x - ours.x, l.z - ours.z);
      if (d < 25 || d > Math.min(sight, 110)) continue;
      this.loot = now; this.call('treasure', l.x, l.z, now); break;
    }
  }

  private speak(net: Net, ours: Pose, c: Call, feet: (slot: number) => Place, voices: Voices | undefined): void {
    const side = sideOf(ours, c.x, c.z), hands: Hand[] = [], cos = Math.cos(ours.heading), sin = Math.sin(ours.heading);
    // A raider may have come round while the call waited.
    const line = c.line === 'left' || c.line === 'right' || c.line === 'ahead' || c.line === 'behind' ? side : c.line;
    const put = (slot: number, hero: number): void => {
      const p = feet(slot), x = p.x - ours.x, z = p.z - ours.z;
      if (Math.hypot(x, z) > 30) return;
      const h = this.hands[slot]; h.slot = slot; h.hero = hero; h.x = x * cos - z * sin; h.z = x * sin + z * cos; h.y = clamp(p.y - ours.y, -3, 20); hands.push(h);
    };
    // Whoever is captain is the one who is told.
    net.voyage.players.forEach((p) => { if (p.slot !== BO && p.slot + 1 !== net.voyage.captain && onShip(p.frame) && (net.voyage.hp[p.slot] ?? 100) > 0) put(p.slot, p.hero); });
    put(BO, 0);
    const h = watcher(hands, side);
    if (!h) return;
    voices?.say(h.hero, line, feet(h.slot));
    const face = h.hero ? this.faceOf(h.hero) : undefined;
    this.face.hidden = !face;
    if (face) { this.face.width = face.width; this.face.height = face.height; this.face.getContext('2d')!.drawImage(face, 0, 0); }
    this.who.textContent = h.hero ? net.nameOf(h.slot) || heroOf(h.hero)!.name : 'Bo';
    this.said.textContent = WORDS[h.hero]?.[line] ?? line;
    this.box.dataset.side = side; this.box.hidden = false; this.left = SHOWN;
    this.box.style.top = ''; this.place();
  }
  /** Stands under the big news, however many lines that takes. It goes down for it and not up again, so nobody has to chase the words. */
  private place(): void {
    this.under = this.news.textContent!;
    const low = this.under ? this.news.getBoundingClientRect().bottom + 12 : 0;
    if (low > this.box.offsetTop) this.box.style.top = `${Math.round(low)}px`;
    this.bottom = this.box.offsetTop + this.box.offsetHeight;
  }
}
