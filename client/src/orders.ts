import * as THREE from 'three';
import { BODIES, CHARGE, FRAME, HELM, HELM_SAYS, HERO, LOOT, MEN, MOVES, ORDER, RAIDER_SIZE, RING, STAY, atPier, charges, clamp, goesWith, haulage, heroOf, onFoe, onShip, orderName, waiting, wise, wrapAngle, type Plight, type Pose } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import { ABLE } from './choose.ts';
import { clearOf } from './clear.ts';
import type { Controls } from './controls.ts';
import type { Fight } from './fight.ts';
import { icon, type Icon } from './look.ts';
import type { Net } from './net.ts';
import { C, S } from './timeline.ts';

/** A picture for each place on the ring, and for staying put. */
const PICTURES: Icon[] = ['guns', 'fight', 'keg', 'choir', 'mend', 'loot', 'follow', 'barrel', 'free'];
/** Where the powers stand on it. */
const ABILITY = RING.findIndex((o) => o.id === ORDER.ABILITY), ULTIMATE = RING.findIndex((o) => o.id === ORDER.ULTIMATE);
/** Dots from the middle of the ring to its pictures. */
const OUT = 192;
/** Dots the mouse must travel from the middle to mean anything, and the most it is let stray. */
const DEAD = 34, REACH = 110;
/** Seconds E is held before the ring opens. Anything shorter is a tap. */
const HOLD = 0.2;
/** Seconds a few words stay up, and how far off they can be read over a head. */
const SPOKEN = 3.4, EARSHOT = 32;
/** Dots a bubble stands over a head, and under the middle of the screen when its speaker is out of sight. The same as the margins in orders.css. */
const LIFT = 26, ASIDE = 30;

/** What stands under Bo's line while a tap would give no order. */
const IDLE = 'Hold: orders and powers';

interface Bubble { box: HTMLElement; left: number; aside: boolean; text: string; x: number; y: number; wide: number; tall: number }

interface Card { box: HTMLElement; face: HTMLCanvasElement; name: HTMLElement; doing: HTMLElement; hp: HTMLElement; powers: [HTMLElement, HTMLElement]; said: string }

/**
 * Telling the mates what to do, and hearing what they say to it. A tap on E gives the one order that makes most sense, which stands beside Bo's line all the while.
 * Held, it opens a ring: lean toward an order, or a power of theirs, and let go. The numbers choose the mate it is for, and Q and X are the short way to the powers.
 */
export class Orders {
  private box: HTMLElement;
  private says: HTMLElement; private name: HTMLElement; private ready: HTMLElement;
  private spots: HTMLElement[] = [];
  private bubbles: Bubble[] = [];
  /** How far down the lookout's box reaches just now: words of somebody out of sight stand below it. */
  below = 0;
  /** The compass with the wind and all the lines under it: no bubble covers those. */
  private compass = new DOMRect();
  private x = 0; private y = 0;
  private at = -1;
  private open = false;
  /** Whom it is for: one slot, or everybody. */
  private who = -1;
  private net: Net | undefined;
  private controls: Controls;
  private p = new THREE.Vector3();
  private queue: { t: number; slot: number; text: string }[] = [];
  /** Seconds E has been down, by the frames drawn, or -1. */
  private down = -1;
  private crew = document.createElement('ol'); private cards: Card[] = [];
  /** What a tap would give, and until when it is looked at again. */
  private tapped: number = ORDER.NONE; private look = 0;
  private tap = document.getElementById('tap')!; private word = document.createElement('span');
  private stay = false;
  private purse = { n: 0, gold: 0 };
  /** The picture of a hero, if there is one yet. */
  private portrait: (hero: number) => HTMLCanvasElement | undefined;

  constructor(controls: Controls, hud: HTMLElement, portrait: (hero: number) => HTMLCanvasElement | undefined) {
    this.controls = controls; this.portrait = portrait;
    this.word.textContent = IDLE;
    this.tap.append(Object.assign(document.createElement('kbd'), { textContent: 'E' }), this.word);
    this.box = document.createElement('div');
    this.box.id = 'orders'; this.box.hidden = true;
    RING.forEach((o, i) => {
      const e = document.createElement('span'), g = i / RING.length * Math.PI * 2;
      e.style.transform = `translate(${(Math.sin(g) * OUT).toFixed(1)}px, ${(-Math.cos(g) * OUT).toFixed(1)}px)`;
      e.append(icon(PICTURES[i]), Object.assign(document.createElement('b'), { textContent: o.name }));
      if (i === ABILITY || i === ULTIMATE) e.classList.add('power'), e.append(Object.assign(document.createElement('kbd'), { textContent: i === ABILITY ? 'Q' : 'X' }));
      this.spots.push(e); this.box.append(e);
    });
    const p = document.createElement('p');
    this.name = document.createElement('b'); this.says = document.createElement('span');
    this.ready = document.createElement('i'); this.ready.className = 'ready';
    p.append(this.name, this.says, this.ready); this.box.append(p, this.crew);
    hud.append(this.box);
    for (let i = 0; i < BODIES; i++) {
      const b = document.createElement('div'); b.className = 'speech'; b.hidden = true; b.setAttribute('role', 'status');
      hud.append(b); this.bubbles.push({ box: b, left: 0, aside: false, text: '', x: 0, y: 0, wide: 0, tall: 0 });
    }
    addEventListener('keyup', (e) => { if (e.code === 'KeyE') this.letGo(); });
    addEventListener('blur', () => { this.down = -1; this.close(false); });
  }
  get shown(): boolean { return this.open; }
  join(net: Net): void { this.net = net; }
  /** News of something said. It is shown when the picture reaches its moment. */
  hear(m: { t: number; slot: number; text: string }): void { this.queue.push(m); }

  /** E went down. It is a tap until it has been held for a moment, or a key is pressed with it. */
  press(yaw: () => number, feet: (slot: number) => THREE.Vector3): void {
    if (!this.net || this.open) return;
    this.down = 0;
    this.opens = () => this.show(yaw(), feet);
    this.controls.pick = (k) => { if (!/^(Digit[1-4]|KeyQ|KeyX)$/.test(k)) return false; this.opens(); return this.open && this.pick(k); };
  }
  private opens = (): void => {};
  private letGo(): void {
    const tap = this.down >= 0 && !this.open;
    this.down = -1;
    if (!tap) return this.close(true);
    this.controls.pick = undefined;
    if (!this.tapped || !this.net) return;
    this.net.tell(this.tapped); this.look = 1.2;
    this.tap.classList.remove('given'); void this.tap.offsetWidth; this.tap.classList.add('given');
  }

  /** `yaw` is the way we look in the world and `feet` gives where each of the crew stands. */
  private show(yaw: number, feet: (slot: number) => THREE.Vector3): void {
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
    if (!bots) { this.controls.pick = undefined; return; }
    if (bots === 1) this.who = only;
    this.open = true; this.x = this.y = 0; this.at = -1;
    this.whom();
    this.box.hidden = false; this.box.parentElement!.classList.add('ordering');
    this.controls.lean = (dx, dy) => this.lean(dx, dy);
    this.controls.pick = (k) => this.pick(k);
  }
  private whom(): void {
    // Whoever goes with us already is told to stay, and the other way round.
    this.stay = goesWith(this.under());
    this.spots[RING.findIndex((o) => o.id === ORDER.FOLLOW)].querySelector('b')!.textContent = this.stay ? STAY.name : orderName(ORDER.FOLLOW);
    this.name.textContent = this.who < 0 ? 'All mates' : this.net!.nameOf(this.who) || 'Mate';
    this.mark();
  }
  /** Is there a mate of the server's in this place? */
  private mate(i: number): boolean { const n = this.net!; return i !== n.slot && n.timeline.now[S.crew + i * C.size + C.on] === 1 && n.isBot(i); }
  /** What those it is for were all told before, or NONE. */
  private under(who = this.who): number {
    const n = this.net!; let all = -1;
    for (let i = 0; i < BODIES; i++) if (this.mate(i) && (who < 0 || i === who)) { const o = n.voyage.told?.[i] ?? 0; if (all >= 0 && o !== all) return ORDER.NONE; all = o; }
    return Math.max(0, all);
  }
  /** The mates there are, in the order of their numbers. */
  private slots(): number[] { return Array.from({ length: BODIES }, (_, i) => i).filter((i) => this.mate(i)).slice(0, 4); }
  /** Faces, numbers, what each is about, and how each fares. The page is only touched where something changed. */
  private muster(): void {
    const n = this.net!, all = this.slots();
    while (this.cards.length < all.length) {
      const c: Card = { box: document.createElement('li'), face: document.createElement('canvas'), name: document.createElement('b'), doing: document.createElement('span'), hp: document.createElement('i'), powers: [document.createElement('em'), document.createElement('em')], said: '' }, key = document.createElement('kbd'), words = document.createElement('div'), bar = document.createElement('u');
      key.textContent = `${this.cards.length + 1}`; bar.append(c.hp); words.append(c.name, c.doing, ...c.powers, bar);
      c.box.append(c.face, key, words); this.crew.append(c.box); this.cards.push(c);
    }
    this.cards.forEach((c, k) => {
      const i = all[k]; c.box.hidden = i === undefined;
      if (i === undefined) return;
      const hero = n.heroOf(i), hp = n.voyage.hp[i] ?? 0, doing = n.voyage.doing?.[i] ?? 0, told = n.voyage.told?.[i] ?? 0;
      c.box.classList.toggle('on', this.who < 0 || this.who === i);
      const says = hp <= 0 ? 'knocked out' : doing === HELM.SAILING ? 'at the wheel' : doing === HELM.WAITING && told ? orderName(told).toLowerCase() : doing === HELM.WAITING ? 'standing by' : HELM_SAYS[doing] ?? '', q = this.power(i, false), x = this.power(i, true), said = `${hero} ${n.nameOf(i)} ${says} ${hp} ${q?.text} ${x?.text}`;
      if (said === c.said) return;
      const face = !c.said.startsWith(`${hero} `) || !c.said;
      c.said = said; c.name.textContent = n.nameOf(i) || 'Mate'; c.doing.textContent = says; c.hp.style.width = `${hp}%`; c.box.classList.toggle('low', hp <= 30);
      [q, x].forEach((o, u) => { const e = c.powers[u]; e.hidden = !o; e.textContent = o ? `${u ? 'X' : 'Q'}  ${o.text}` : ''; e.classList.toggle('full', !!o?.ready); });
      // A power that has filled while the ring is open lights up on it too.
      this.mark();
      if (!face) return;
      const g = c.face.getContext('2d')!, from = this.portrait(hero);
      c.face.width = 96; c.face.height = 96;
      if (from?.width) g.drawImage(from, (from.width - from.height) / 2, 0, from.height, from.height, 0, 0, 96, 96);
      else { g.fillStyle = '#5a3b20'; g.fillRect(0, 0, 96, 96); g.fillStyle = '#ffe0a5'; g.font = '700 60px serif'; g.textAlign = 'center'; g.fillText((n.nameOf(i) || heroOf(hero)?.name || 'M')[0], 48, 69); }
    });
  }
  /** How a mate's powers stand: by name, and ready or how much there is to go. */
  private power(slot: number, ult: boolean): { name: string; text: string; ready: boolean; /** How much of it there is, from 0 to 1. */ part: number } | undefined {
    const n = this.net!, o = MOVES[n.heroOf(slot)], a = n.mateAt(slot);
    if (!o || !a) return undefined;
    const full = n.voyage.ults[slot] ?? 0, ready = ult ? full >= CHARGE.full : charges(a) > 0;
    const { name } = ult ? o.ult : o.q;
    return { name, ready, part: ready ? 1 : ult ? full / CHARGE.full : 1 - waiting(a), text: `${name}: ${ready ? 'ready' : ult ? `${full}%` : `${Math.ceil(waiting(a) * o.q.wait / 60)} s`}` };
  }
  private lean(dx: number, dy: number): void {
    this.x += dx; this.y += dy;
    const far = Math.hypot(this.x, this.y);
    if (far > REACH) { this.x *= REACH / far; this.y *= REACH / far; }
    const at = far < DEAD ? -1 : (Math.round(Math.atan2(this.x, -this.y) / (Math.PI * 2) * RING.length) + RING.length) % RING.length;
    if (at !== this.at) { this.at = at; this.mark(); }
  }
  private pick(code: string): boolean {
    if (code === 'KeyQ' || code === 'KeyX') { this.at = -1; this.net!.tell(code === 'KeyQ' ? ORDER.ABILITY : ORDER.ULTIMATE, this.who, this.controls.aimYaw, this.controls.aimPitch); this.close(false); return true; }
    const slot = this.slots()[['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code)];
    if (slot === undefined) return code.startsWith('Digit');
    // The same number again means all of them.
    this.who = this.who === slot ? -1 : slot; this.whom(); this.muster();
    return true;
  }
  private mark(): void {
    this.spots.forEach((e, i) => e.classList.toggle('on', i === this.at));
    this.box.classList.toggle('leaning', this.at >= 0);
    if (this.at >= 0) this.box.style.setProperty('--turn', `${this.at / RING.length * 360}deg`);
    const o = this.at < 0 ? undefined : RING[this.at];
    this.says.textContent = !o ? 'Lean the mouse, then let go of E' : o.id === ORDER.FOLLOW && this.stay ? STAY.hint : o.hint;
    let text = '';
    // Of one mate the cards say it already, so here only the power that is leaned to.
    if (this.who >= 0) { if (this.at === ABILITY || this.at === ULTIMATE) text = this.power(this.who, this.at === ULTIMATE)?.text ?? ''; }
    // Of all of them, who has it ready.
    else for (const ult of [false, true]) {
      const who = this.slots().filter((i) => this.power(i, ult)?.ready).map((i) => this.net!.nameOf(i));
      if (who.length) text += `${ult ? '\nX' : 'Q'}  ${who.join(', ')}`;
    }
    this.ready.textContent = text.trim() || (this.slots().some((i) => (this.who < 0 || i === this.who) && this.power(i, false)) ? '' : 'No powers here. The pirates you hire have them');
    // Both powers stand on the ring by their own names once it is plain whose they are, and are dim until there is one to be had.
    for (const [at, ult] of [[ABILITY, false], [ULTIMATE, true]] as const) {
      const e = this.spots[at], one = this.who < 0 ? undefined : this.power(this.who, ult), pic = one ? ABLE[this.net!.heroOf(this.who)]?.[ult ? 1 : 0] : undefined;
      e.querySelector('b')!.textContent = one?.name ?? RING[at].name; e.querySelector('.ico')!.className = `ico ico-${pic ?? PICTURES[at]}`;
      e.style.setProperty('--part', `${Math.round((this.who < 0 ? Math.max(0, ...this.slots().map((i) => this.power(i, ult)?.part ?? 0)) : one?.part ?? 0) * 100)}%`);
      e.classList.toggle('spent', !(this.who < 0 ? this.slots().some((i) => this.power(i, ult)?.ready) : one?.ready));
    }
  }
  private close(give: boolean): void {
    if (!this.open) return;
    this.open = false; this.box.hidden = true; this.box.parentElement!.classList.remove('ordering');
    this.controls.lean = undefined; this.controls.pick = undefined;
    if (give && this.at >= 0) this.net?.tell(RING[this.at].id === ORDER.FOLLOW && this.stay ? ORDER.HOLD : RING[this.at].id, this.who, this.controls.aimYaw, this.controls.aimPitch);
  }

  private readonly plight: Plight = { overboard: false, ashore: false, boarding: false, foe: Infinity, weak: false, holes: 0, flood: 0, loot: false, told: 0 };
  /** A few times a second: what a tap on E would mean now. */
  private weigh(net: Net, fight: Fight, ours: Pose, feet: THREE.Vector3, sight: number): void {
    const T = net.timeline.now, me = net.self, v = net.voyage, p = this.plight, away = Math.hypot(feet.x - ours.x, feet.z - ours.z);
    p.overboard = me.frame === FRAME.WATER && away > 22; p.ashore = me.frame === FRAME.LAND; p.boarding = onFoe(me.frame);
    p.foe = Infinity; p.weak = false; p.flood = T[S.flood]; p.holes = 0;
    for (const h of net.holes) if (h.open) p.holes++;
    for (const f of fight.foes) {
      if (f.is(T) !== 1) continue;
      const far = Math.hypot(T[S.fx + f.o] - ours.x, T[S.fz + f.o] - ours.z), men = (v.foes[f.id]?.men ?? 0) & MEN.all;
      if (far > sight + RAIDER_SIZE || far >= p.foe) continue;
      p.foe = far; p.weak = (men & men - 1) === 0 || T[S.fflood + f.o] > 0.45 || (v.foes[f.id]?.hull ?? 1) < 0.3;
    }
    p.loot = atPier(ours) && haulage(v.loot, ours, v.voyage, this.purse).n > 0;
    if (!p.loot && onShip(me.frame)) for (let i = 0; i < v.loot.length; i++) { const a = v.loot[i]; if (a.kind !== LOOT.NONE && !a.by && a.frame === FRAME.WATER && !a.deep && Math.hypot(a.x - ours.x, a.z - ours.z) < 110) { p.loot = true; break; } }
    this.who = -1; p.told = this.under(-1);
    const order = wise(p);
    if (order === this.tapped) return;
    this.tapped = order; this.word.textContent = order ? `${orderName(order)}. Hold: powers` : IDLE;
  }

  /** Once a frame: words over heads. Someone out of sight is heard all the same, with their name. */
  update(net: Net, fight: Fight, ours: Pose, sight: number, playing: boolean, camera: THREE.PerspectiveCamera, feet: (slot: number) => THREE.Vector3, audio: Audio, dt: number): void {
    if (!playing) { this.down = -1; this.controls.pick = undefined; this.close(false); }
    if (this.down >= 0 && !this.open && (this.down += dt) > HOLD) { this.opens(); if (!this.open) this.down = -1; }
    if (this.open) this.muster();
    else if ((this.look -= dt) <= 0) { this.look = 0.25; this.weigh(net, fight, ours, feet(net.slot), sight); }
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
      const x = Math.round(seen ? (p.x + 1) / 2 * innerWidth : innerWidth / 2), y = Math.round(seen ? (1 - p.y) / 2 * innerHeight : Math.max(innerHeight * 0.27, this.below + 46 - ASIDE) + row++ * 38);
      if (x !== b.x || y !== b.y) {
        b.x = x; b.y = y;
        const low = y + (seen ? -LIFT : ASIDE), move = clearOf({ left: x - b.wide / 2, right: x + b.wide / 2, top: low - b.tall, bottom: low }, this.compass);
        b.box.style.transform = `translate(${x + move.x}px, ${y + move.y}px) translate(-50%, -100%)`;
      }
      const fade = Math.round(clamp(b.left * 4, 0, 1) * 10) / 10;
      if (fade < 1) b.box.style.opacity = `${fade}`;
    }
  }
  private write(net: Net, slot: number, b: Bubble, aside: boolean): void {
    b.aside = aside;
    b.box.textContent = aside ? `${net.nameOf(slot) || 'Mate'}: ${b.text}` : b.text;
    b.box.classList.toggle('aside', aside); b.box.style.opacity = '1'; b.box.hidden = false;
    // Measured when words go up, not every frame.
    b.wide = b.box.offsetWidth; b.tall = b.box.offsetHeight; b.x = NaN; this.compass = document.getElementById('compass')!.getBoundingClientRect();
  }
}
