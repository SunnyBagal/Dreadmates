import * as THREE from 'three';
import { BODIES, HERO, ORDERS, clamp, wrapAngle } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Controls } from './controls.ts';
import { icon, type Icon } from './look.ts';
import type { Net } from './net.ts';
import { C, S } from './timeline.ts';

const PICTURES: Icon[] = ['bucket', 'mend', 'guns', 'loot', 'follow', 'fight', 'fetch', 'hold', 'free'];
/** Dots the mouse must travel from the middle to mean anything, and the most it is let stray. */
const DEAD = 34, REACH = 110;
/** Seconds a few words stay up, and how far off they can be read over a head. */
const SPOKEN = 3.4, EARSHOT = 32;

interface Bubble { box: HTMLElement; left: number; aside: boolean; text: string; x: number; y: number }

/** Telling the mates what to do, and hearing what they say to it. Hold G, lean toward an order or press its number, and let go. */
export class Orders {
  private box: HTMLElement;
  private says: HTMLElement; private name: HTMLElement;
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
      e.style.transform = `translate(${(Math.sin(g) * 172).toFixed(1)}px, ${(-Math.cos(g) * 172).toFixed(1)}px)`;
      e.append(icon(PICTURES[i]), Object.assign(document.createElement('kbd'), { textContent: `${i + 1}` }), o.name);
      this.spots.push(e); this.box.append(e);
    });
    const p = document.createElement('p');
    this.name = document.createElement('b'); this.says = document.createElement('span');
    p.append(this.name, this.says); this.box.append(p);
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
    this.name.textContent = this.who < 0 ? 'All mates' : n.nameOf(this.who) || 'Mate';
    this.mark();
    this.box.hidden = false; this.box.parentElement!.classList.add('ordering');
    this.controls.lean = (dx, dy) => this.lean(dx, dy);
    this.controls.pick = (k) => this.pick(k);
  }
  private lean(dx: number, dy: number): void {
    this.x += dx; this.y += dy;
    const far = Math.hypot(this.x, this.y);
    if (far > REACH) { this.x *= REACH / far; this.y *= REACH / far; }
    const at = far < DEAD ? -1 : (Math.round(Math.atan2(this.x, -this.y) / (Math.PI * 2) * ORDERS.length) + ORDERS.length) % ORDERS.length;
    if (at !== this.at) { this.at = at; this.mark(); }
  }
  private pick(code: string): boolean {
    const k = code.startsWith('Digit') ? Number(code.slice(5)) - 1 : -1;
    if (k < 0 || k >= ORDERS.length) return false;
    this.at = k; this.mark(); this.close(true);
    return true;
  }
  private mark(): void {
    this.spots.forEach((e, i) => e.classList.toggle('on', i === this.at));
    this.says.textContent = this.at < 0 ? 'Lean the mouse, or press a number' : ORDERS[this.at].hint;
  }
  private close(give: boolean): void {
    if (!this.open) return;
    this.open = false; this.box.hidden = true; this.box.parentElement!.classList.remove('ordering');
    this.controls.lean = undefined; this.controls.pick = undefined;
    if (give && this.at >= 0) this.net?.tell(ORDERS[this.at].id, this.who);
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
