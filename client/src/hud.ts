import { FRAME, GUN, STATION, LEAK, clamp, holeInReach, ladderInReach, stationById, stationInReach, windDirection, windKnots, wrapAngle, KNOTS, TRIM_MAX, type Vec3 } from '@dreadmates/shared';
import type { Fight } from './fight.ts';
import type { Net } from './net.ts';
import { C, S } from './timeline.ts';
import { MAX_CREW } from '@dreadmates/shared';

const $ = (id: string) => document.getElementById(id)!;

/** A labelled bar that only touches the page when its reading changes. */
class Meter {
  private box: HTMLElement;
  private bar: HTMLElement;
  private last = '';
  constructor(id: string) { this.box = $(id); this.bar = this.box.querySelector('b')!; }
  hide(): void { if (this.last !== '') { this.last = ''; this.box.hidden = true; } }
  show(name: string, from: number, to: number, text: string): void {
    const id = `${name}${from.toFixed(2)}${to.toFixed(2)}${text}`;
    if (id === this.last) return;
    this.last = id;
    this.box.hidden = false;
    this.box.firstElementChild!.textContent = name;
    this.box.lastElementChild!.textContent = text;
    this.bar.style.left = `${Math.min(from, to) * 100}%`;
    this.bar.style.width = `${Math.max(0.015, Math.abs(to - from)) * 100}%`;
  }
}

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** Compass name of a world direction. North is +z, and angles grow to the left, so east is negative. */
export const pointName = (angle: number): string => POINTS[((Math.round((-angle / Math.PI) * 4) % 8) + 8) % 8];

/** Compass turned to match your view: the top is where you are looking. The arrow is the wind, the small hull is the ship. */
class Dial {
  private seen = new Map<string, string>();
  private letters: SVGElement[] = [];
  constructor() {
    const ns = 'http://www.w3.org/2000/svg', card = $('card');
    POINTS.forEach((p, i) => {
      const g = document.createElementNS(ns, 'g');
      g.setAttribute('transform', `rotate(${i * 45})`);
      const e = document.createElementNS(ns, i % 2 ? 'line' : 'text');
      if (i % 2) { e.setAttribute('y1', '-54'); e.setAttribute('y2', '-46'); }
      else { e.setAttribute('dominant-baseline', 'central'); this.letters.push(e); e.textContent = p; if (i === 0) e.setAttribute('class', 'n'); }
      g.append(e);
      card.append(g);
    });
  }
  /** Red marker for the enemy, `at` being her direction. Pass undefined to hide it. */
  foe(view: number, at: number | undefined, text: string): void {
    if (at !== undefined) this.set('foe', (((view - at) * 180) / Math.PI).toFixed(0), true);
    if (this.seen.get('foe-line') === text) return;
    this.seen.set('foe-line', text);
    $('foe-line').textContent = text;
    $('foe').style.display = $('foe-line').style.display = text ? '' : 'none';
  }
  private set(id: string, value: string, turn: boolean): void {
    if (this.seen.get(id) === value) return;
    this.seen.set(id, value);
    if (turn) $(id).setAttribute('transform', `rotate(${value})`); else $(id).textContent = value;
  }
  update(view: number, now: Float64Array): void {
    const wind = windDirection(now[S.t]), deg = (a: number) => (((view - a) * 180) / Math.PI).toFixed(1);
    if (this.seen.get('card') !== deg(0)) {
      // The letters travel round the rim but stay upright.
      this.letters.forEach((e, i) => e.setAttribute('transform', `translate(0 -45) rotate(${-i * 90 - Number(deg(0))})`));
      this.set('card', deg(0), true);
    }
    this.set('wind', deg(wind), true);
    this.set('hull', deg(now[S.heading]), true);
    this.set('wind-speed', `${windKnots(now[S.t], now[S.storm]).toFixed(0)} kn`, false);
    this.set('wind-to', `wind to ${pointName(wind)}`, false);
    this.set('ship-speed', `${(now[S.speed] * KNOTS).toFixed(0)} kn`, false);
  }
}

/** Short prompts, gauges and the compass. The DOM is only touched when something changes. */
export class Hud {
  private prompt = $('prompt');
  private one = new Meter('gauge');
  private two = new Meter('gauge2');
  private health = new Meter('health');
  private water = new Meter('water');
  private dial = new Dial();
  private told = '';
  private alarm = '';
  private last = '';
  private started = 0;

  private say(key: string, text: string): void {
    const id = key + text;
    if (id === this.last) return;
    this.last = id;
    this.prompt.classList.toggle('on', text !== '');
    if (!text) return;
    this.prompt.replaceChildren(...(key ? [Object.assign(document.createElement('kbd'), { textContent: key })] : []), text);
  }
  /** Top left while she is leaking: what to do about it, and how long there is to do it. */
  private warn(open: number, wet: number): void {
    let text = '', left = 0;
    if (open && wet < 1) {
      left = Math.ceil((1 - wet) / (open * LEAK.rate) / 5) * 5;
      text = `${open} ${open === 1 ? 'hole' : 'holes'} below. Patch ${open === 1 ? 'it' : 'them'} or she sinks in ${left >= 60 ? `${Math.floor(left / 60)} min ${left % 60 ? `${left % 60} s` : ''}`.trim() : `${left} s`}.`;
    }
    if (text === this.alarm) return;
    this.alarm = text;
    const box = $('alarm');
    box.hidden = !text;
    if (!text) return;
    box.classList.toggle('grave', left <= 45);
    box.firstElementChild!.textContent = left <= 45 ? 'She is sinking!' : 'Repairs needed';
    box.lastElementChild!.textContent = text;
  }
  /** What Bo is up to. */
  private mate(net: Net, now: Float64Array, mine: number): void {
    let held = mine === STATION.HELM ? 'you have the wheel' : '';
    for (let i = 0; i < MAX_CREW; i++) { const at = S.crew + i * C.size; if (i !== net.slot && now[at + C.on] && now[at + C.station] === STATION.HELM) held = 'a mate has the wheel'; }
    const text = held || ['waiting for orders', `sailing ${pointName(now[S.heading])}`, 'bringing the guns to bear', 'stopping the ship'][net.mate];
    if (text !== this.bo) { this.bo = text; $('bo').textContent = text; }
  }
  private bo = '';
  private quiet(): void { this.one.hide(); this.two.hide(); }

  update(net: Net, yaw: number, view: number, shipLocal: Vec3, fromShip: number, fight: Fight, eye: Vec3, dt: number): void {
    const p = net.self, now = net.timeline.now, d = net.ship;
    this.started += dt;
    this.dial.update(view, now);
    if (now[S.foe] === 0) this.dial.foe(view, undefined, '');
    else {
      const dx = now[S.fx] - eye.x, dz = now[S.fz] - eye.z, hurt = now[S.fflood];
      this.dial.foe(view, Math.atan2(dx, dz), hurt >= 1 ? 'Raider sinking' : `Raider ${Math.round(Math.hypot(dx, dz) / 5) * 5} m${hurt > 0.02 ? `, ${Math.round(hurt * 100)}% flooded` : ''}`);
    }
    if (fight.news !== this.told) { this.told = fight.news; $('news').textContent = this.told; $('news').classList.toggle('on', this.told !== ''); }
    let open = 0;
    for (let i = 0; i < net.holes.length; i++) if (net.holes[i].open) open++;
    const wet = now[S.flood], hp = net.hp;
    if (hp < 100) this.health.show('Health', 0, hp / 100, hp > 0 ? `${hp}` : 'knocked out'); else this.health.hide();
    if (open || wet > 0.01) this.water.show('Water', 0, Math.min(1, wet), wet >= 1 ? 'going down' : open ? `${open} ${open === 1 ? 'hole' : 'holes'} below` : 'pumping out'); else this.water.hide();
    this.warn(open, wet);
    this.mate(net, now, p.station);
    if (p.station === STATION.DOWN) { this.quiet(); return this.say('', 'Knocked out. You will be back on your feet in a moment.'); }
    if (p.frame === FRAME.WATER) {
      this.quiet();
      if (wet >= 1) this.say('', 'Swim clear. A new ship is on its way.');
      else if (ladderInReach(d, shipLocal.x, shipLocal.y, shipLocal.z)) this.say('F', 'Climb aboard');
      else if (fromShip > 26) this.say('F', 'Get hauled back to the ship');
      else this.say('', 'Swim to a ladder on the side of the ship');
      return;
    }
    const s = stationById(d, p.station);
    if (s?.id === STATION.CLIMB_MAST) { this.quiet(); return this.say('F', `Let go      ${s.hint}`); }
    if (s) {
      const c = net.value('ctl'), c2 = net.value('ctl2');
      if (s.id === STATION.HELM) {
        const v = now[S.speed] / d.handling.top;
        this.two.show('Speed', 0, Math.min(1, Math.abs(v)), now[S.anchor] > 0.6 ? 'anchor is down' : v < -0.02 ? 'going astern' : c2 < -0.1 ? 'braking' : v < 0.03 ? 'stopped' : c2 > 0.1 ? v > 0.8 ? 'full sail' : 'gathering speed' : 'running on');
      }
      if (s.id >= STATION.CANNON) { const left = fight.loading[s.id - STATION.CANNON]; this.two.show('Range', 0, c2 / GUN.far, `${Math.round(c2 / 5) * 5} m`); this.one.show('Cannon', 0, clamp(1 - left / GUN.reload, 0, 1), left > 0 ? 'loading' : 'ready'); }
      else if (s.id === STATION.HELM) this.one.show('Wheel', 0.5, 0.5 + c / 2, Math.abs(c) < 0.04 ? 'straight' : c > 0 ? 'right' : 'left');
      else if (s.id === STATION.SAIL) {
        this.two.hide();
        const off = wrapAngle(windDirection(now[S.t]) - now[S.heading] - c2 * TRIM_MAX);
        this.one.show('Sail', 0, c, c < 0.05 ? 'furled' : Math.abs(off) < 0.3 ? 'catching the wind' : off > 0 ? 'swing it left (A)' : 'swing it right (D)');
      } else { this.two.hide(); this.one.show('Anchor', 0, 1 - c, c < 0.03 ? 'up' : c > 0.97 ? 'on the bottom' : c > 0.6 ? 'holding' : 'coming up'); }
      this.say('F', `Let go      ${s.hint}`);
      return;
    }
    const hole = holeInReach(net.holes, { x: net.value('x'), y: net.value('y'), z: net.value('z') });
    if (hole) { this.two.hide(); this.one.show('Patch', 0, hole.mend, hole.mend > 0 ? 'hammering' : 'leaking'); return this.say('R', 'Hold to patch the hole'); }
    this.quiet();
    const near = stationInReach(d, p, yaw);
    if (near) {
      if (near.id < STATION.CLIMB_PORT) for (let i = 0; i < MAX_CREW; i++) {
        const at = S.crew + i * C.size;
        if (i !== net.slot && now[at + C.on] && now[at + C.station] === near.id) return this.say('', 'A mate has this');
      }
      return this.say('F', near.name);
    }
    if (open && p.y > d.deck - 0.6) this.say('', 'Water is coming in. Go down the hatch and patch the holes.');
    else if (now[S.anchor] > 0.6 && this.started > 2) this.say('', 'Look where you want to go and press T. Bo will take her there.');
    else if (now[S.anchor] < 0.6 && now[S.sail] < 0.05 && now[S.speed] < 0.5) this.say('', 'Anchor is up. Take the wheel and hold W.');
    else this.say('', '');
  }
}
