import { CHARGE, GRANDS, MOVES, PAIRS, charges, heroOf, shipToWorld, waiting, type Vec3 } from '@dreadmates/shared';
import { ABLE } from './choose.ts';
import type { View } from './heroes/part.ts';
import { port } from './look.ts';

const el = (cls: string, tag = 'span'): HTMLElement => { const e = document.createElement(tag); e.className = cls; return e; };
/** Seconds the shout stays up after it has taken hold, the word for a pair, and the reason why not. */
const STAYS = 0.9, WORD = 2.2, WHY = 1.8;

/** Our two dials, and what the whole crew sees and hears when an ultimate is called: the shout, and a flare from whoever calls it. */
export class Calls {
  private box = el('', 'div'); private shout = el('', 'div'); private word = el('', 'div'); private why = el('why'); private tip = el('tip'); private tipped = '';
  private who = el('caller'); private cry = el('cry'); private fuse = el('', 'b'); private bar = el('fuse');
  private hero = 0;
  private quick: ReturnType<typeof port> | undefined; private pips: HTMLElement[] = []; private left = -1;
  private ultimate: { box: HTMLElement; pct: HTMLElement } | undefined; private full = -1; private state = '';
  /** Seconds each still shows. */
  private shows = { shout: 0, pair: 0, why: 0 };
  /** The shout runs from here to there by the shared clock. */
  private from = 0; private at = 0;
  /** When we called ours, by the page's clock: the server's word of it is then no news. */
  private mine = -9;
  /** Whoever is calling now, for the light over them. */
  private flare = { slot: -1, left: 0, /** which of a raider's men it is, if it is one of theirs */ foe: -1, man: 0 };
  private spot: Vec3 = { x: 0, y: 0, z: 0 };

  constructor() {
    const hud = document.getElementById('hud')!;
    this.box.id = 'able'; this.shout.id = 'shout'; this.word.id = 'pair'; this.box.hidden = true;
    this.shout.setAttribute('role', 'status');
    this.bar.append(this.fuse); this.shout.append(this.who, this.cry, this.bar);
    hud.append(this.box, this.shout, this.word);
  }

  /** Is there a shout or a pair's word up? */
  get loud(): boolean { return this.shows.shout > 0 || this.shows.pair > 0; }

  update(v: View): void {
    const { net, dt } = v, me = net.self, voyage = net.voyage, m = MOVES[me.hero];
    if (me.hero !== this.hero) this.build(me.hero);
    this.box.hidden = !m;
    if (m) {
      const left = charges(me);
      if (left !== this.left) { if (left > this.left && this.left >= 0 && this.left < m.q.charges) v.audio.prime(); this.left = left; this.pips.forEach((e, i) => e.classList.toggle('in', i < left)); }
      this.quick!.wait(left > 0 ? 0 : waiting(me));
      this.dial(v);
      if (v.awake && v.controls.tapped('KeyX')) this.press(v);
    }
    for (const [k, e] of [['shout', this.shout], ['pair', this.word], ['why', this.why]] as const) if (this.shows[k] > 0 && (this.shows[k] -= dt) <= 0) e.classList.remove('on');
    if (this.shows.shout > 0) this.fuse.style.transform = `scaleX(${Math.max(0, Math.min(1, (this.at - v.t) / Math.max(0.1, this.at - this.from))).toFixed(3)})`;
    this.burn(v, voyage.calling?.hero ? voyage.calling.slot : -1);
  }
  private build(hero: number): void {
    this.hero = hero; this.left = this.full = -1; this.state = '';
    const m = MOVES[hero], pics = ABLE[hero];
    this.box.replaceChildren();
    if (!m || !pics) return;
    this.quick = port(pics[0], 'Q');
    this.quick.box.setAttribute('aria-label', m.q.name);
    this.pips = m.q.charges > 1 ? Array.from({ length: m.q.charges }, () => el('', 'i')) : [];
    if (this.pips.length) { const row = el('pips'); row.append(...this.pips); this.quick.box.append(row); }
    const big = el('ult'), p = port(pics[1], 'X'), pct = el('pct');
    big.setAttribute('aria-label', m.ult.name);
    big.append(el('ring'), p.box, pct);
    this.ultimate = { box: big, pct };
    this.box.append(this.quick.box, big, this.why, this.tip);
  }
  /** How full our ultimate is, or how much of it is still to run. */
  private dial(v: View): void {
    const { net } = v, u = this.ultimate!, c = net.voyage.calling, running = c?.hero && c.slot === net.slot;
    const fill = running ? Math.max(0, Math.min(1, (c.until - v.t) / Math.max(0.1, c.until - c.at))) : (net.voyage.ults[net.slot] ?? 0) / CHARGE.full;
    const n = Math.round(fill * 100), state = running ? 'on' : n >= 100 ? 'full' : '';
    if (state !== this.state) {
      if (state === 'full') v.audio.brim();
      this.state = state; this.full = -1;
      u.box.classList.toggle('full', state === 'full'); u.box.classList.toggle('on', state === 'on');
    }
    if (n === this.full) return;
    this.full = n;
    u.box.style.setProperty('--full', `${n / 100}`);
    u.pct.textContent = state === 'full' ? 'Ready!' : state === 'on' ? '' : `${n}%`;
  }
  private press(v: View): void {
    const { net } = v, c = net.voyage.calling;
    if ((net.voyage.ults[net.slot] ?? 0) < CHARGE.full) { if (!(c?.hero && c.slot === net.slot)) { this.no('Not full yet'); v.audio.dull(); } return; }
    if (c?.hero) { this.no('One at a time'); v.audio.dull(); return; }
    // Our own cry goes up at once. If the server says no, `no` takes it back.
    this.mine = v.clock;
    this.call(v, net.slot, this.hero, v.t);
  }
  /** What the key would do now, under its dial. */
  hint(text: string): void { if (text !== this.tipped) { this.tipped = text; this.tip.textContent = text; } }
  /** The server would not have it. */
  no(why: string): void { this.why.textContent = why; this.why.classList.add('on'); this.shows.why = WHY; if (this.mine > 0) { this.mine = -9; this.shows.shout = 0.01; this.flare.left = 0; } }

  private call(v: View, slot: number, hero: number, t: number): void {
    const u = MOVES[hero]?.ult, p = slot === v.net.slot ? v.net.self : v.net.mateAt(slot);
    if (!u) return;
    this.who.textContent = slot === v.net.slot ? u.name : `${p?.name || heroOf(hero)?.name}: ${u.name}`; this.cry.textContent = u.shout;
    this.shout.classList.remove('lost', 'on', 'foe'); void this.shout.offsetWidth; this.shout.classList.add('on'); this.bar.hidden = false;
    this.from = t; this.at = t + u.warn; this.shows.shout = u.warn + STAYS;
    this.flare.slot = slot; this.flare.foe = -1; this.flare.left = u.warn;
    const g = v.crew[slot]?.group.position;
    v.audio.roar(slot === v.net.slot || !g ? 0 : g.distanceTo(v.camera.position), hero, v.audio.voices?.say(hero, 'ult', slot === v.net.slot ? undefined : g));
  }
  ult(m: { k: string; slot: number; hero: number; t: number }, v: View): void {
    if (m.k === 'call') {
      if (m.slot === v.net.slot && v.clock - this.mine < 1.5) { this.at += m.t - this.from; this.from = m.t; return; }
      return this.call(v, m.slot, m.hero, m.t);
    }
    if (m.slot === v.net.slot) this.mine = -9;
    if (m.k !== 'lost') return;
    this.flare.left = 0; this.shout.classList.add('lost'); this.bar.hidden = true; this.cry.textContent = 'Stopped short!'; this.shows.shout = 1.6;
    v.audio.dull();
  }
  /** One of a raider's heroes calls theirs: in the enemy's colour, with a flare from whoever is to be shot. */
  theirs(m: { k: string; foe: number; man: number; hero: number; t: number }, v: View): void {
    const u = MOVES[m.hero]?.ult, g = GRANDS[m.hero], from = this.place(m.foe, m.man, v);
    if (!u || !g) return;
    const mine = this.flare.foe === m.foe;
    if (m.k === 'on') return;
    if (m.k === 'lost') {
      if (!mine) return;
      this.flare.left = 0; this.shout.classList.add('lost'); this.bar.hidden = true; this.cry.textContent = 'Shouted down!'; this.shows.shout = 1.6;
      return v.audio.met();
    }
    const name = v.net.voyage.foes[m.foe]?.called?.split(' ')[m.man];
    this.who.textContent = `${name || heroOf(m.hero)?.name}: ${u.name}`; this.cry.textContent = g.cry;
    this.shout.classList.remove('lost', 'on'); void this.shout.offsetWidth; this.shout.classList.add('on', 'foe'); this.bar.hidden = false;
    this.from = m.t; this.at = m.t + g.warn; this.shows.shout = g.warn + STAYS;
    Object.assign(this.flare, { slot: -1, foe: m.foe, man: m.man, left: g.warn });
    v.audio.roar(Math.hypot(from.x - v.camera.position.x, from.z - v.camera.position.z) * 0.6, m.hero, v.audio.voices?.say(m.hero, 'ult', from, true));
  }
  private place(foe: number, man: number, v: View): Vec3 {
    const f = v.fight.foes[foe], at = f.men.place(man);
    return shipToWorld(f.pose, at.x, at.y, at.z, this.spot);
  }
  pair(m: { id: string; a: number; b: number }, v: View): void {
    const p = PAIRS.find((o) => o.id === m.id);
    if (!p) return;
    const small = el('', 'small'), name = (h: number): string => heroOf(h)?.name ?? '';
    small.textContent = `${name(p.heroes[0])} and ${name(p.heroes[1])}`;
    this.word.replaceChildren(p.word, small);
    this.word.classList.remove('on'); void this.word.offsetWidth; this.word.classList.add('on'); this.shows.pair = WORD;
    v.audio.met();
  }
  /** Sparks going up from whoever is calling, like a signal rocket: seen from the masthead and from the raider's deck. */
  private burn(v: View, slot: number): void {
    const f = this.flare;
    if (f.left <= 0) { if (slot < 0) f.slot = -1; f.foe = -1; return; }
    f.left -= v.dt;
    const g = v.crew[f.slot]?.group.position, at = f.foe >= 0 ? this.place(f.foe, f.man, v) : f.slot === v.net.slot ? v.feet : g, r = Math.random;
    if (!at) return;
    for (let n = r() < v.dt * 70 ? 1 : 0; n > 0; n--) v.fight.fx.puffAt(at.x + (r() - 0.5) * 0.7, at.y + 2.1 + r() * 0.5, at.z + (r() - 0.5) * 0.7, (r() - 0.5) * 2.4, 7 + r() * 7, (r() - 0.5) * 2.4, 0.16 + r() * 0.16, 0.7 + r() * 0.5, 1, 0.9);
  }
}
