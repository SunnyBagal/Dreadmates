import { ITEM, PISTOL, RIFLE, loaded, wields } from '@dreadmates/shared';
import type { Net } from './net.ts';
import { loading } from './scene/arms.ts';

const NAMES = ['Hands', 'Cutlass', 'Pistol', 'Rifle'], HOLDS = [0, 0, PISTOL.holds, RIFLE.holds];

/** Bottom right: the four things you can have out, their keys, and the balls in each gun. Only touches the page when something changes. */
export class ArmsBar {
  private box = document.createElement('div');
  private slots: { row: HTMLElement; pips: HTMLElement[] }[];
  private last = '';
  private dot = document.getElementById('dot')!;
  private hit = false;
  constructor() {
    this.box.id = 'arms';
    this.slots = NAMES.map((name, i) => {
      const row = document.createElement('div'), key = document.createElement('kbd'), text = document.createElement('span');
      key.textContent = `${i + 1}`; text.textContent = name;
      const pips = Array.from({ length: HOLDS[i] }, () => document.createElement('i'));
      row.append(key, text, ...pips);
      return { row, pips };
    });
    const tip = document.createElement('p'), key = document.createElement('kbd');
    key.textContent = 'R'; tip.append(key, 'Reload');
    this.box.append(tip, ...this.slots.map((s) => s.row));
    document.getElementById('hud')!.append(this.box);
  }
  /** `struck` is seconds since our last hit landed. */
  update(net: Net, want: number, struck: number): void {
    const hit = struck < 0.16;
    if (hit !== this.hit) { this.hit = hit; this.dot.classList.toggle('hit', hit); }
    const me = net.self, item = me.item ?? want, full = Math.round(loading(item, me.charge ?? 0) * 20), idle = item !== ITEM.HANDS && wields(me) === ITEM.HANDS;
    const id = `${item} ${me.pistol} ${me.rifle} ${full} ${idle}`;
    if (id === this.last) return;
    this.last = id;
    this.box.classList.toggle('idle', idle);
    this.box.classList.toggle('empty', !idle && item >= ITEM.PISTOL && loaded(me, item) === 0 && full === 0);
    this.slots.forEach(({ row, pips }, i) => {
      row.classList.toggle('on', i === item);
      const n = loaded(me, i);
      pips.forEach((p, k) => p.style.setProperty('--full', `${k < n ? 100 : k === n && i === item ? full * 5 : 0}%`));
    });
  }
}
