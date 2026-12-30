import { DEFAULT_FLAG, FLAG_BADGES, FLAG_COLOURS, FLAG_CUTS, FLAG_NAME, FLAG_PATTERNS, FLAG_PLACES, FLAG_SIZES, FLAG_SKULLS, flagLight, flagName, randomFlag, readFlag, writeFlag, type Flag } from '@dreadmates/shared';
import { drawBadge, fetchSkulls } from './badges.ts';
import { LETTERS, clothEdge, paintFlag } from './scene/flag.ts';
import './flagmaker.css';

type Choice = Exclude<keyof Flag, 'name'>;
export interface FlagMakerOptions {
  /** The flag the crew flies now, as text. */
  flying(): string;
  /** May this player change it? */
  commands(): boolean;
  /** Raise a new one. Only called for whoever commands. */
  hoist(text: string): void;
  /** The page has closed. `flown` when a new flag went up. */
  closed?(flown: boolean): void;
}

const KEY = 'dm-flag';
/** The flag this player made last, kept in the browser. Nothing if there is none, or it is not a flag. */
export function savedFlag(): string | undefined {
  try { const t = localStorage.getItem(KEY) ?? ''; return readFlag(t) ? t : undefined; } catch { return undefined; }
}
function saveFlag(text: string): void { try { localStorage.setItem(KEY, text); } catch { /* Private windows may refuse. */ } }

const hex = (c: number): string => `#${FLAG_COLOURS[c].hex.toString(16).padStart(6, '0')}`;
const swatch = (k: Choice, title: string, labels: readonly string[], kind: string, legend = title, from = 0): string => `<fieldset class="${kind}"><legend>${legend}</legend><div${kind === 'words' ? ' class="seg"' : ''}>${labels.map((l, i) => `<label title="${l}"><input type="radio" name="${k}" value="${from + i}" aria-label="${title}: ${l}"><span>${kind === 'words' ? l : kind === 'dye' ? '' : '<canvas></canvas>'}</span></label>`).join('')}</div></fieldset>`;

/** The flag maker: a page of its own over whatever is open. Everything in it is a choice from a list, but for the name. */
export class FlagMaker {
  /** Is it open? */
  get open(): boolean { return !this.root.hidden; }
  private root = document.createElement('section');
  private to: FlagMakerOptions;
  private f: Flag = readFlag(DEFAULT_FLAG)!;
  private past: string[] = [];
  /** The name was typed by hand, so chance leaves it alone. */
  private named = false;
  private cloth = document.createElement('canvas').getContext('2d')!;
  private view: CanvasRenderingContext2D;
  private back: Element | null = null;
  private stale = false;
  private still = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(to: FlagMakerOptions) {
    this.to = to;
    const r = this.root, names = FLAG_COLOURS.map((c) => c.name);
    r.id = 'flagmaker'; r.hidden = true; r.tabIndex = -1;
    r.setAttribute('role', 'dialog'); r.setAttribute('aria-modal', 'true'); r.setAttribute('aria-labelledby', 'flagmaker-title');
    r.innerHTML = `<div class="loft board">
      <div class="show">
        <h2 id="flagmaker-title">Your flag</h2>
        <canvas width="960" height="700" role="img" aria-label="Your flag in the wind"></canvas>
        <label class="called"><span>Name on it</span><input type="text" name="name" class="writes" maxlength="${FLAG_NAME}" autocomplete="off" spellcheck="false" placeholder="No name"></label>
        <div class="acts"><button type="button" class="slab" data-do="random">Surprise me</button><button type="button" class="slab" data-do="undo">Undo</button></div>
        <div class="acts"><button type="button" class="plate" data-do="fly"></button><button type="button" class="slab" data-do="close">Close</button></div>
        <p role="status"></p>
      </div>
      <form>
        ${swatch('pattern', 'Pattern', FLAG_PATTERNS, 'cloths')}
        <div class="dyes">${swatch('ground', 'Cloth', names, 'dye')}${swatch('second', 'Pattern colour', names, 'dye')}${swatch('ink', 'Badge and name', names, 'dye')}</div>
        ${swatch('badge', 'Badge', FLAG_BADGES.slice(0, FLAG_SKULLS), 'badges')}
        ${swatch('badge', 'Badge', FLAG_BADGES.slice(FLAG_SKULLS), 'skulls', 'Skulls', FLAG_SKULLS)}
        ${swatch('size', 'Badge size', FLAG_SIZES, 'words')}${swatch('place', 'Badge place', FLAG_PLACES, 'words')}${swatch('cut', 'Loose end', FLAG_CUTS, 'words')}
      </form></div>`;
    document.body.append(r);
    this.view = r.querySelector<HTMLCanvasElement>('.show canvas')!.getContext('2d')!;
    this.cloth.canvas.width = 780; this.cloth.canvas.height = 520;
    r.querySelectorAll<HTMLElement>('.dye input').forEach((e) => { (e.nextElementSibling as HTMLElement).style.background = hex(Number((e as HTMLInputElement).value)); });
    const form = r.querySelector('form')!, name = this.name;
    form.onsubmit = (e) => e.preventDefault();
    form.oninput = (e) => { const i = e.target as HTMLInputElement; this.change({ ...this.f, [i.name]: Number(i.value) }); };
    name.oninput = () => { this.named = true; this.change({ ...this.f, name: flagName(name.value) }, false); };
    // What could not be painted leaves the box once you are done typing.
    name.onchange = () => { name.value = this.f.name; };
    r.onclick = (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
      if (act === 'random') { const f = randomFlag(Math.random); this.change(this.named ? { ...f, name: this.f.name } : f); }
      else if (act === 'undo') { const f = readFlag(this.past.pop()); if (f) { this.f = f; this.fill(); } }
      else if (act === 'fly') this.fly();
      else if (act === 'close') this.close(false);
    };
    // While it is open, no key reaches the game.
    for (const type of ['keydown', 'keyup'] as const) addEventListener(type, (e) => {
      if (!this.open) return;
      e.stopPropagation();
      if (type === 'keydown' && e.key === 'Escape') { e.preventDefault(); this.close(false); }
      if (type === 'keydown' && e.key === 'Tab') this.keep(e);
    }, true);
    document.fonts.ready.then(() => { this.stale = true; });
  }

  private get name(): HTMLInputElement { return this.root.querySelector<HTMLInputElement>('[name="name"]')!; }
  private say(text: string): void { this.root.querySelector('[role="status"]')!.textContent = text; }

  show(): void {
    if (this.open) return;
    const mine = this.to.commands(), f = readFlag((mine ? undefined : savedFlag()) ?? this.to.flying()) ?? readFlag(DEFAULT_FLAG)!;
    this.f = f; this.past = []; this.named = f.name !== '' && f.name !== readFlag(DEFAULT_FLAG)!.name;
    this.back = document.activeElement;
    this.root.hidden = false;
    this.root.querySelector('[data-do="fly"]')!.textContent = mine ? 'Fly it' : 'Keep it for later';
    this.say(mine ? '' : 'The captain chooses the flag here. Yours is kept for a ship of your own.');
    this.fill();
    this.root.focus();
    fetchSkulls().then(() => { this.stale = true; }, () => {});
    document.fonts.load(LETTERS).then(() => { this.stale = true; }, () => {});
    requestAnimationFrame(this.wave);
  }
  close(flown: boolean): void {
    if (!this.open) return;
    this.root.hidden = true;
    if (this.back instanceof HTMLElement) this.back.focus();
    this.to.closed?.(flown);
  }
  private fly(): void {
    const text = writeFlag(this.f), mine = this.to.commands();
    saveFlag(text);
    if (mine) this.to.hoist(text);
    this.close(mine);
  }
  /** Tab goes round inside the page. */
  private keep(e: KeyboardEvent): void {
    const all = [...this.root.querySelectorAll<HTMLElement>('button:not(:disabled), input[type="text"], input:checked')], on = document.activeElement;
    const end = e.shiftKey ? all[0] : all[all.length - 1];
    if (on !== end && !(on === this.root && e.shiftKey)) return;
    e.preventDefault();
    (e.shiftKey ? all[all.length - 1] : all[0]).focus();
  }

  private change(f: Flag, fill = true): void {
    const was = writeFlag(this.f);
    if (writeFlag(f) !== was) { this.past.push(was); if (this.past.length > 60) this.past.shift(); }
    this.f = f;
    if (fill) this.fill(); else { this.stale = true; this.undoable(); }
  }
  private undoable(): void { this.root.querySelector<HTMLButtonElement>('[data-do="undo"]')!.disabled = !this.past.length; }
  private fill(): void {
    const f = this.f;
    for (const i of this.root.querySelectorAll<HTMLInputElement>('form input')) i.checked = f[i.name as Choice] === Number(i.value);
    this.name.value = f.name;
    this.undoable();
    this.stale = true;
  }

  /** Paints the flag, and every small picture in the colours chosen. */
  private paint(): void {
    this.stale = false;
    const f = this.f, g = this.cloth, { width: w, height: h } = g.canvas, dpr = Math.min(2, devicePixelRatio);
    g.save();
    g.clearRect(0, 0, w, h);
    g.beginPath(); g.moveTo(0, 0);
    for (let i = 0; i <= 32; i++) g.lineTo(clothEdge(f.cut, 1 - i / 32) * w, (i / 32) * h);
    g.lineTo(0, h); g.clip();
    paintFlag(g, f, w, h);
    g.restore();
    const each = (kind: string, cw: number, ch: number, draw: (g: CanvasRenderingContext2D, i: number) => void) => this.root.querySelectorAll<HTMLCanvasElement>(`.${kind} canvas`).forEach((c, i) => {
      if (c.width !== cw * dpr) { c.width = cw * dpr; c.height = ch * dpr; }
      const k = c.getContext('2d')!;
      k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, cw, ch);
      draw(k, i);
    });
    each('cloths', 60, 40, (k, i) => paintFlag(k, { ...f, pattern: i, badge: 0, name: '' }, 60, 40, false, false));
    each('badges', 44, 44, (k, i) => {
      k.fillStyle = hex(f.ground); k.fillRect(0, 0, 44, 44);
      if (i) drawBadge(k, i, 22, 22, 35, hex(f.ink));
      else { k.strokeStyle = hex(f.ink); k.lineWidth = 2; k.beginPath(); k.moveTo(15, 29); k.lineTo(29, 15); k.stroke(); }
    });
    each('skulls', 72, 72, (k, i) => {
      k.fillStyle = hex(f.ground); k.fillRect(0, 0, 72, 72);
      drawBadge(k, FLAG_SKULLS + i, 36, 36, 60, hex(f.ink), undefined, undefined, flagLight(f.ink) > flagLight(f.ground));
    });
  }

  /** The cloth in the wind: thin upright strips, each a little higher or lower, lighter or darker, than the last. */
  private wave = (now: number): void => {
    if (!this.open) return;
    requestAnimationFrame(this.wave);
    const fresh = this.stale;
    if (fresh) this.paint();
    if (this.still.matches && !fresh) return;
    const g = this.view, { width: W, height: H } = g.canvas, c = this.cloth.canvas, beat = this.still.matches ? 1.2 : now * 0.0042, long = 760, tall = 507, left = 78, top = 84, n = 190;
    g.clearRect(0, 0, W, H);
    const at = (x: number) => { const loose = Math.min(1, x * 3) * (0.35 + 0.65 * x); return loose * (Math.sin(x * 8.6 - beat) + 0.36 * Math.sin(x * 15 - beat * 1.63) + 0.5 * Math.sin(x * 3.6 - beat * 0.41)); };
    let px = left;
    for (let i = 0; i < n; i++) {
      const x = i / n, z = at(x), slope = (at(x + 0.01) - z) * 100, wide = (long / n) * (1.03 - Math.min(0.2, Math.abs(slope) * 0.013)), grow = 1 + z * 0.035;
      const y = top + x * x * 46 + z * 13 + (tall - tall * grow) / 2;
      g.drawImage(c, x * c.width, 0, c.width / n + 0.6, c.height, px, y, wide + 0.8, tall * grow);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = slope > 0 ? `rgba(8,4,2,${Math.min(0.5, slope * 0.045)})` : `rgba(255,240,214,${Math.min(0.2, -slope * 0.019)})`;
      g.fillRect(px, 0, wide + 0.4, H);
      g.globalCompositeOperation = 'source-over';
      px += wide;
    }
    const wood = g.createLinearGradient(left - 24, 0, left + 2, 0);
    wood.addColorStop(0, '#5b3a20'); wood.addColorStop(0.35, '#b98350'); wood.addColorStop(1, '#4a2d18');
    g.fillStyle = wood; g.fillRect(left - 22, 46, 22, H - 46);
    const gilt = g.createRadialGradient(left - 17, 26, 3, left - 11, 32, 24);
    gilt.addColorStop(0, '#ffe9ac'); gilt.addColorStop(0.5, '#d19a35'); gilt.addColorStop(1, '#6d4312');
    g.fillStyle = gilt; g.beginPath(); g.arc(left - 11, 32, 22, 0, 7); g.fill();
  };
}
