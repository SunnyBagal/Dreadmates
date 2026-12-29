import { FRAME, STATION, ladderInReach, stationById, stationInReach, windDirection, wrapAngle, TRIM_MAX, type Vec3 } from '@dreadmates/shared';
import type { Net } from './net.ts';
import { C, S } from './timeline.ts';
import { MAX_CREW } from '@dreadmates/shared';

const $ = (id: string) => document.getElementById(id)!;

/** Short prompts and one gauge. The DOM is only touched when something changes. */
export class Hud {
  private prompt = $('prompt');
  private gauge = $('gauge');
  private name = $('gauge-name');
  private text = $('gauge-text');
  private bar = this.gauge.querySelector('b')!;
  private last = '';
  private lastGauge = '';
  private started = 0;

  private say(key: string, text: string): void {
    const id = key + text;
    if (id === this.last) return;
    this.last = id;
    this.prompt.classList.toggle('on', text !== '');
    if (!text) return;
    this.prompt.replaceChildren(...(key ? [Object.assign(document.createElement('kbd'), { textContent: key })] : []), text);
  }
  private meter(name: string, from: number, to: number, text: string): void {
    const id = `${name}${from.toFixed(2)}${to.toFixed(2)}${text}`;
    if (id === this.lastGauge) return;
    this.lastGauge = id;
    this.gauge.hidden = name === '';
    if (!name) return;
    this.name.textContent = name;
    this.text.textContent = text;
    this.bar.style.left = `${Math.min(from, to) * 100}%`;
    this.bar.style.width = `${Math.max(0.015, Math.abs(to - from)) * 100}%`;
  }

  update(net: Net, yaw: number, shipLocal: Vec3, fromShip: number, dt: number): void {
    const p = net.self, now = net.timeline.now, d = net.ship;
    this.started += dt;
    if (p.frame === FRAME.WATER) {
      this.meter('', 0, 0, '');
      if (ladderInReach(d, shipLocal.x, shipLocal.y, shipLocal.z)) this.say('F', 'Climb aboard');
      else if (fromShip > 26) this.say('F', 'Get hauled back to the ship');
      else this.say('', 'Swim to a ladder on the side of the ship');
      return;
    }
    const s = stationById(d, p.station);
    if (s?.id === STATION.CLIMB_MAST) { this.meter('', 0, 0, ''); return this.say('F', `Let go      ${s.hint}`); }
    if (s) {
      const c = net.value('ctl'), c2 = net.value('ctl2');
      if (s.id === STATION.HELM) this.meter('Wheel', 0.5, 0.5 + c / 2, Math.abs(c) < 0.04 ? 'straight' : c > 0 ? 'right' : 'left');
      else if (s.id === STATION.SAIL) {
        const off = wrapAngle(windDirection(now[S.t]) - now[S.heading] - c2 * TRIM_MAX);
        this.meter('Sail', 0, c, c < 0.05 ? 'furled' : Math.abs(off) < 0.3 ? 'catching the wind' : off > 0 ? 'swing it left (A)' : 'swing it right (D)');
      } else this.meter('Anchor', 0, 1 - c, c < 0.03 ? 'up' : c > 0.97 ? 'on the bottom' : c > 0.6 ? 'holding' : 'coming up');
      this.say('F', `Let go      ${s.hint}`);
      return;
    }
    this.meter('', 0, 0, '');
    const near = stationInReach(d, p, yaw);
    if (near) {
      if (near.id < STATION.CLIMB_PORT) for (let i = 0; i < MAX_CREW; i++) {
        const at = S.crew + i * C.size;
        if (i !== net.slot && now[at + C.on] && now[at + C.station] === near.id) return this.say('', 'A mate has this');
      }
      return this.say('F', near.name);
    }
    if (now[S.anchor] > 0.6 && this.started > 2) this.say('', 'Anchor is down. The capstan is at the bow.');
    else if (now[S.sail] < 0.05 && now[S.anchor] < 0.6) this.say('', 'Anchor is up. Set the sail at the mast.');
    else this.say('', '');
  }
}
