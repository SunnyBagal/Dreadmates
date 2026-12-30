import * as THREE from 'three';
import { BODIES, CHARGE, HERO, MOVES, ORDER, ORDERS, charges, clamp, waiting, wrapAngle } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Controls } from './controls.ts';
import { icon, type Icon } from './look.ts';
import type { Net } from './net.ts';
import { C, S } from './timeline.ts';

const PICTURES: Icon[] = ['bucket', 'mend', 'guns', 'loot', 'follow', 'fight', 'fetch', 'hold', 'free', 'grapple', 'choir'];
/** The key for each, while G is down. The powers have the letters they always have. */
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Q', 'X'];
/** Dots the mouse must travel from the middle to mean anything, and the most it is let stray. */
const DEAD = 34, REACH = 110;
/** Seconds a few words stay up, and how far off they can be read over a head. */
const SPOKEN = 3.4, EARSHOT = 32;

interface Bubble { box: HTMLElement; left: number; aside: boolean; text: string; x: number; y: number }

/** Telling the mates what to do, and hearing what they say to it. Hold G, lean toward an order or press its key, and let go. Tab goes from one mate to the next. */
export class Orders {
  private box: HTMLElement;
  private says: HTMLElement; private name: HTMLElement; private ready: HTMLElement;
  private spots: HTMLElement[] = [];
  private bubbles: Bubble[] = [];
  private x = 0; private y = 0;
  private at = -1;
  private open = false;
  /** Whom it is for: one slot, or everybody. */
  private who = -1;
  private net: Net | undefined;
  private controls: Controls;
  private p = new THREE.Vector3();
  private queue: { t: number; slot: number; text: string }[] = [];

  constructor(controls: Controls, hud: HTMLElement) {
    this.controls = controls;
    this.box = document.createElement('div');
    this.box.id = 'orders'; this.box.hidden = true;
    ORDERS.forEach((o, i) => {
      const e = document.createElement('span'), g = i / ORDERS.length * Math.PI * 2;
      e.style.transform = `translate(${(Math.sin(g) * 186).toFixed(1)}px, ${(-Math.cos(g) * 186).toFixed(1)}px)`;
      e.append(icon(PICTURES[i]), Object.assign(document.createElement('kbd'), { textContent: KEYS[i] }), o.name);
      this.spots.push(e); this.box.append(e);
    });
    const p = document.createElement('p');
    this.name = document.createElement('b'); this.says = document.createElement('span');
    this.ready = document.createElement('i'); this.ready.className = 'ready';
    p.append(this.name, this.ready, this.says); this.box.append(p);
    hud.append(this.box);
    for (let i = 0; i < BODIES; i++) {
      const b = document.createElement('div'); b.className = 'speech'; b.hidden = true; b.setAttribute('role', 'status');
      hud.append(b); this.bubbles.push({ box: b, left: 0, aside: false, text: '', x: 0, y: 0 });
    }
    addEventListener('keyup', (e) => { if (e.code === 'KeyG') this.close(true); });
    addEventListener('blur', () => this.close(false));
  }
  get shown(): boolean { return this.open; }
  join(net: Net): void { this.net = net; }
  /** News of something said. It is shown when the picture reaches its moment. */
  hear(m: { t: number; slot: number; text: string }): void { this.queue.push(m); }

  /** G went down. `yaw` is the way we look in the world and `feet` gives where each of the crew stands. */
  show(yaw: number, feet: (slot: number) => THREE.Vector3): void {
    const n = this.net;
    if (!n || this.open) return;
    // The mate we are looking at, if there is one close by. With only one aboard there is nobody else to mean.
    const T = n.timeline.now, me = feet(n.slot);
    let best = 0.3, bots = 0, only = -1;
    this.who = -1;
    for (let i = 0; i < BODIES; i++) {
      if (i === n.slot || T[S.crew + i * C.size + C.on] !== 1 || !n.isBot(i)) continue;
      bots++; only = i;
      const f = feet(i), far = Math.hypot(f.x - me.x, f.z - me.z), off = Math.abs(wrapAngle(Math.atan2(f.x - me.x, f.z - me.z) - yaw));
      if (far < 16 && off < best) { best = off; this.who = i; }
    }
    if (!bots) return;
    if (bots === 1) this.who = only;
    this.open = true; this.x = this.y = 0; this.at = -1;
    this.whom();
    this.box.hidden = false; this.box.parentElement!.classList.add('ordering');
    this.controls.lean = (dx, dy) => this.lean(dx, dy);
    this.controls.pick = (k) => this.pick(k);
  }
  private whom(): void {
    this.name.textContent = this.who < 0 ? 'All mates' : this.net!.nameOf(this.who) || 'Mate';
    this.mark();
  }
  /** Is there a mate of the server's in this place? */
  private mate(i: number): boolean { const n = this.net!; return i !== n.slot && n.timeline.now[S.crew + i * C.size + C.on] === 1 && n.isBot(i); }
  /** The next mate round, and after the last of them all of them again. */
  private next(): void {
    let i = this.who + 1;
    while (i < BODIES && !this.mate(i)) i++;
    this.who = i < BODIES ? i : -1; this.whom();
  }
  /** How a mate's powers stand: by name, and ready or how much there is to go. */
  private power(slot: number, ult: boolean): { text: string; ready: boolean } | undefined {
    const n = this.net!, o = MOVES[n.heroOf(slot)], a = n.mateAt(slot);
    if (!o || !a) return undefined;
    const full = n.voyage.ults[slot] ?? 0, ready = ult ? full >= CHARGE.full : charges(a) > 0;
    return { ready, text: `${(ult ? o.ult : o.q).name}: ${ready ? 'ready' : ult ? `${full}%` : `${Math.ceil(waiting(a) * o.q.wait / 60)} s`}` };
  }
  private lean(dx: number, dy: number): void {
    this.x += dx; this.y += dy;
    const far = Math.hypot(this.x, this.y);
    if (far > REACH) { this.x *= REACH / far; this.y *= REACH / far; }
    const at = far < DEAD ? -1 : (Math.round(Math.atan2(this.x, -this.y) / (Math.PI * 2) * ORDERS.length) + ORDERS.length) % ORDERS.length;
    if (at !== this.at) { this.at = at; this.mark(); }
  }
  private pick(code: string): boolean {
    if (code === 'Tab') { this.next(); return true; }
    const k = KEYS.indexOf(code.replace(/^(Digit|Key)/, ''));
    if (k < 0 || k >= ORDERS.length) return false;
    this.at = k; this.mark(); this.close(true);
    return true;
  }
  private mark(): void {
    this.spots.forEach((e, i) => e.classList.toggle('on', i === this.at));
    const o = this.at < 0 ? undefined : ORDERS[this.at], ult = o?.id === ORDER.ULTIMATE, asks = ult || o?.id === ORDER.ABILITY;
    this.says.textContent = o ? o.hint : 'Lean, or press a key. Tab: next mate';
    let text = '';
    if (this.who >= 0) { const q = this.power(this.who, false), x = this.power(this.who, true); text = !q || !x ? (asks ? 'No powers' : '') : asks ? (ult ? x : q).text : `${q.text}\n${x.text}`; }
    // Of all of them, who has it ready.
    else if (asks) {
      const who: string[] = [];
      for (let i = 0; i < BODIES; i++) if (this.mate(i) && this.power(i, ult)?.ready) who.push(this.net!.nameOf(i));
      text = who.length ? `Ready: ${who.join(', ')}` : 'Nobody is ready yet';
    }
    this.ready.textContent = text;
  }
  private close(give: boolean): void {
    if (!this.open) return;
    this.open = false; this.box.hidden = true; this.box.parentElement!.classList.remove('ordering');
    this.controls.lean = undefined; this.controls.pick = undefined;
    if (give && this.at >= 0) this.net?.tell(ORDERS[this.at].id, this.who, this.controls.aimYaw, this.controls.aimPitch);
  }

  /** Once a frame: words over heads. Someone out of sight is heard all the same, with their name. */
  update(net: Net, playing: boolean, camera: THREE.PerspectiveCamera, feet: (slot: number) => THREE.Vector3, audio: Audio, dt: number): void {
    if (!playing) this.close(false);
    while (this.queue.length && this.queue[0].t <= net.timeline.time) {
      const m = this.queue.shift()!, b = this.bubbles[m.slot];
      if (!b || m.slot === net.slot) continue;
      b.left = SPOKEN; b.text = m.text; b.x = b.y = NaN;
      this.write(net, m.slot, b, b.aside);
      audio.call(feet(m.slot).distanceTo(camera.position), net.armsOf(m.slot) ? net.heroOf(m.slot) : HERO.NONE, m.text.endsWith('!'));
    }
    let row = 0;
    for (let i = 0; i < BODIES; i++) {
      const b = this.bubbles[i];
      if (b.left <= 0) continue;
      if ((b.left -= dt) <= 0) { b.box.hidden = true; continue; }
      const f = feet(i), p = this.p.set(f.x, f.y + 2.12, f.z), far = p.distanceTo(camera.position);
      p.project(camera);
      const seen = far < EARSHOT && p.z < 1 && Math.abs(p.x) < 0.94 && p.y > -0.85 && p.y < 0.93;
      if (seen === b.aside) this.write(net, i, b, !seen);
      const x = Math.round(seen ? (p.x + 1) / 2 * innerWidth : innerWidth / 2), y = Math.round(seen ? (1 - p.y) / 2 * innerHeight : innerHeight * 0.27 + row++ * 38);
      if (x !== b.x || y !== b.y) { b.x = x; b.y = y; b.box.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; }
      const fade = Math.round(clamp(b.left * 4, 0, 1) * 10) / 10;
      if (fade < 1) b.box.style.opacity = `${fade}`;
    }
  }
  private write(net: Net, slot: number, b: Bubble, aside: boolean): void {
    b.aside = aside;
    b.box.textContent = aside ? `${net.nameOf(slot) || 'Mate'}: ${b.text}` : b.text;
    b.box.classList.toggle('aside', aside); b.box.style.opacity = '1'; b.box.hidden = false;
  }
}
