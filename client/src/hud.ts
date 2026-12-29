import { FRAME, STATION, ladderInReach, stationById, stationInReach, windDirection, windKnots, wrapAngle, KNOTS, TRIM_MAX, type Vec3 } from '@dreadmates/shared';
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
  private set(id: string, value: string, turn: boolean): void {
    if (this.seen.get(id) === value) return;
    this.seen.set(id, value);
    if (turn) $(id).setAttribute('transform', `rotate(${value})`); else $(id).textContent = value;
  }
  update(view: number, now: Float64Array): void {
    const wind = windDirection(now[S.t]), deg = (a: number) => (((view - a) * 180) / Math.PI).toFixed(0);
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
  private dial = new Dial();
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
  private quiet(): void { this.one.hide(); this.two.hide(); }

  update(net: Net, yaw: number, view: number, shipLocal: Vec3, fromShip: number, dt: number): void {
    const p = net.self, now = net.timeline.now, d = net.ship;
    this.started += dt;
    this.dial.update(view, now);
    if (p.frame === FRAME.WATER) {
      this.quiet();
      if (ladderInReach(d, shipLocal.x, shipLocal.y, shipLocal.z)) this.say('F', 'Climb aboard');
      else if (fromShip > 26) this.say('F', 'Get hauled back to the ship');
      else this.say('', 'Swim to a ladder on the side of the ship');
      return;
    }
    const s = stationById(d, p.station);
    if (s?.id === STATION.CLIMB_MAST) { this.quiet(); return this.say('F', `Let go      ${s.hint}`); }
    if (s) {
      const c = net.value('ctl'), c2 = net.value('ctl2');
      if (s.id !== STATION.HELM) this.two.hide();
      else {
        const v = now[S.speed] / d.handling.top;
        this.two.show('Speed', 0, Math.min(1, Math.abs(v)), now[S.anchor] > 0.6 ? 'anchor is down' : v < -0.02 ? 'going astern' : c2 < -0.1 ? 'braking' : v < 0.03 ? 'stopped' : c2 > 0.1 ? v > 0.8 ? 'full sail' : 'gathering speed' : 'running on');
      }
      if (s.id === STATION.HELM) this.one.show('Wheel', 0.5, 0.5 + c / 2, Math.abs(c) < 0.04 ? 'straight' : c > 0 ? 'right' : 'left');
      else if (s.id === STATION.SAIL) {
        const off = wrapAngle(windDirection(now[S.t]) - now[S.heading] - c2 * TRIM_MAX);
        this.one.show('Sail', 0, c, c < 0.05 ? 'furled' : Math.abs(off) < 0.3 ? 'catching the wind' : off > 0 ? 'swing it left (A)' : 'swing it right (D)');
      } else this.one.show('Anchor', 0, 1 - c, c < 0.03 ? 'up' : c > 0.97 ? 'on the bottom' : c > 0.6 ? 'holding' : 'coming up');
      this.say('F', `Let go      ${s.hint}`);
      return;
    }
    this.quiet();
    const near = stationInReach(d, p, yaw);
    if (near) {
      if (near.id < STATION.CLIMB_PORT) for (let i = 0; i < MAX_CREW; i++) {
        const at = S.crew + i * C.size;
        if (i !== net.slot && now[at + C.on] && now[at + C.station] === near.id) return this.say('', 'A mate has this');
      }
      return this.say('F', near.name);
    }
    if (now[S.anchor] > 0.6 && this.started > 2) this.say('', 'Anchor is down. The capstan is at the bow.');
    else if (now[S.anchor] < 0.6 && now[S.sail] < 0.05 && now[S.speed] < 0.5) this.say('', 'Anchor is up. Take the wheel and hold W.');
    else this.say('', '');
  }
}
