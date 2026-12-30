/** Makes the shared pieces of the display that have moving parts. Their looks are in look.css, and /look.html shows them all. */
export const NAMES = ['fruit', 'planks', 'gold', 'powder', 'barrel', 'bucket', 'mend', 'guns', 'loot', 'follow', 'fight', 'fetch', 'hold', 'free', 'grapple', 'aboard', 'keg', 'choir', 'stream', 'chain', 'bulwark', 'spared', 'breath', 'glass', 'ship', 'gale', 'straw', 'pot', 'figs', 'wave', 'fleet', 'supper', 'family', 'harpoon', 'whale', 'flare', 'beacon'] as const;
export type Icon = (typeof NAMES)[number];

const make = (tag: string, cls: string): HTMLElement => { const e = document.createElement(tag); e.className = cls; return e; };
/** A small picture. Give `size` in dots, or leave it to the style sheet. */
export function icon(name: Icon, size?: number): HTMLElement {
  const e = make('i', `ico ico-${name}`);
  if (size) e.style.setProperty('--s', `${size}px`);
  return e;
}

/** A reading in a forged frame, with its percentage. The page is only touched when the number changes. */
export class Bar {
  readonly box: HTMLElement;
  private fill: HTMLElement; private wet: HTMLElement | null; private pct: HTMLElement | null; private label: HTMLElement | null;
  private last = -1; private sea = -1; private on: boolean;
  constructor(box: HTMLElement) {
    this.box = box; this.on = !box.hidden;
    this.fill = box.querySelector('i b')!; this.wet = box.querySelector('.wet b'); this.pct = box.querySelector('.pct'); this.label = box.querySelector('.name');
  }
  name(text: string): void { if (this.label && this.label.textContent !== text) this.label.textContent = text; }
  show(on: boolean): void { if (on !== this.on) { this.on = on; this.box.hidden = !on; } }
  /** `part` runs from 0 to 1. Anything left at all reads as at least 1%. */
  set(part: number): void {
    const n = part > 0 ? Math.max(1, Math.round(Math.min(1, part) * 100)) : 0;
    if (n === this.last) return;
    this.last = n;
    this.fill.style.width = `${n}%`;
    if (this.pct) this.pct.textContent = `${n}%`;
    this.box.classList.toggle('low', n <= 30);
  }
  /** The ship's second window: how full of water she is, from 0 to 1. */
  water(part: number): void {
    const n = part > 0.01 ? Math.max(1, Math.round(Math.min(1, part) * 100)) : 0;
    if (n === this.sea || !this.wet) return;
    this.sea = n; this.wet.style.width = `${n}%`;
  }
}
/** `kind` is ship, me, mate-hp, tube (brass, without a percentage) or `tube air`. */
export function bar(kind: string, name = ''): Bar {
  const box = make('div', `bar ${kind}`), tube = kind.startsWith('tube');
  box.innerHTML = `<i><b></b></i>${kind === 'ship' ? '<i class="wet"><b></b></i>' : ''}${tube ? '' : '<span class="name"></span><span class="pct"></span>'}`;
  const b = new Bar(box); b.name(name); return b;
}

/** A gilt medallion with a picture in it, for something that must fill up again before it can be used. */
export function port(name: Icon, key = ''): { box: HTMLElement; /** 1 just used, 0 ready. */ wait(left: number): void } {
  const box = make('span', 'port'); let last = -1;
  box.append(icon(name)); if (key) box.append(Object.assign(document.createElement('kbd'), { textContent: key }));
  return { box, wait(left) {
    const n = Math.ceil(Math.min(1, Math.max(0, left)) * 60); if (n === last) return;
    last = n; box.classList.toggle('wait', n > 0); box.style.setProperty('--wait', `${n / 60}`);
  } };
}
