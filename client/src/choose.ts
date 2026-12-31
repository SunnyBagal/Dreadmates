import type * as THREE from 'three';
import { BO, HERO, HEROES, ISLANDS, KNOTS, MAX_CREW, MOVES, NAME_LONG, PAIRS, SAYS, LINEUP, maySail, WARE, WARES, cleanName, heroOf } from '@dreadmates/shared';
import type { Mate, Net } from './net.ts';
import type { Env } from './scene/env.ts';
import { type Icon } from './look.ts';
import { Moving } from './moving.ts';
import { Stage } from './scene/stage.ts';

const read = (k: string): string => { try { return localStorage.getItem(`dm-${k}`) ?? ''; } catch { return ''; } };
const write = (k: string, v: string): void => { try { localStorage.setItem(`dm-${k}`, v); } catch { /* Private windows may refuse. */ } };
/** What this player chose last time, for the next voyage. */
export function lastChoice(): { hero?: number; name?: string; team?: number[]; fleet?: number; level?: number } {
  const hero = Number(read('hero')), fleet = Number(read('fleet')) & 255, level = Number(read('ship'));
  return {
    hero: heroOf(hero) ? hero : undefined, name: cleanName(read('name')) || undefined,
    team: read('team').split(',').map(Number).filter((h) => heroOf(h)), fleet: fleet || undefined,
    level: maySail(fleet, level) ? level : undefined,
  };
}

/** The pictures of each hero's two moves: on Q, and on X. */
export const ABLE: Record<number, [Icon, Icon]> = {
  [HERO.ROOK]: ['grapple', 'aboard'], [HERO.EMBER]: ['keg', 'choir'], [HERO.NIX]: ['stream', 'maw'], [HERO.TULLY]: ['bulwark', 'spared'],
  [HERO.GALE]: ['gale', 'wave'], [HERO.SILK]: ['straw', 'fleet'], [HERO.SAFFRON]: ['pot', 'supper'], [HERO.JUNO]: ['figs', 'family'], [HERO.MARLOW]: ['harpoon', 'whale'], [HERO.SMOKE]: ['bomb', 'fog'],
};

/** Does she lie tied up where ships are changed? Near enough: the server has the last word, and where it says no she waits at the next pier. */
const moored = (v: Net['voyage']): boolean => v.ship.anchor > 0.6 && ISLANDS.some((i) => Math.hypot(i.quay.x - v.ship.x, i.quay.z - v.ship.z) < 16);

/** Something of a kind with a class and words of its own. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

const SHIP_LINES: Record<number, string> = {
  4: 'Light and quick to turn. A good first command for a solo sailor.',
  1: 'Four guns and a shallow draught. Easy to handle with a small crew.',
  2: 'Taller and longer, with room to fight. She is slower to answer, so bring a crew.',
  3: 'Heavy guns behind thick oak. She turns slowly and wants all hands.',
};

/** The same picture on another canvas. */
function copy(from: HTMLCanvasElement, to: HTMLCanvasElement): void { to.width = from.width; to.height = from.height; to.getContext('2d')!.drawImage(from, 0, 0); }

interface Card { box: HTMLElement; take: HTMLButtonElement; who: HTMLElement; face: HTMLCanvasElement; add: HTMLButtonElement }

/** Whoever is looked at, in full: both moves with a small moving picture of each, and who they sail well with. */
class About {
  readonly box = el('article', 'about');
  private name = el('h2'); private trade = el('span', 'trade'); private says = el('q');
  private moves = (['q', 'ult'] as const).map((which) => {
    const box = el('section', 'move'), art = new Moving(), name = el('b'), line = el('p'), words = el('div');
    words.append(el('kbd', '', which === 'q' ? 'Q' : 'X'), name, line); box.append(art.canvas, words);
    return { which, box, art, name, line };
  });
  private pals = el('ul');
  private hero = 0;
  constructor() {
    const head = el('header'), friends = el('section', 'pals');
    head.append(this.trade, this.name, this.says); friends.append(el('h4', '', 'Sails well with'), this.pals);
    this.box.append(head, ...this.moves.map((m) => m.box), friends);
    this.box.setAttribute('aria-live', 'polite');
  }
  show(hero: number): void {
    if (hero === this.hero) return;
    this.hero = hero;
    const h = heroOf(hero)!, m = MOVES[hero];
    this.name.textContent = h.name; this.trade.textContent = hero === HERO.JUNO ? 'With Figs' : h.trade; this.says.textContent = SAYS[hero].says;
    for (const v of this.moves) { v.art.show(hero, v.which); v.name.textContent = m[v.which].name; v.line.textContent = m[v.which].line; }
    this.pals.replaceChildren(...PAIRS.filter((p) => p.heroes.includes(hero)).map((p) => {
      const li = el('li'), pal = heroOf(p.heroes[0] === hero ? p.heroes[1] : p.heroes[0])!;
      li.title = p.line;
      li.append(el('b', '', pal.name), el('span', '', p.word)); return li;
    }));
  }
  draw(dt: number): void { for (const v of this.moves) v.art.draw(dt); }
}

/**
 * Picking a pirate, a crew and a ship, with everybody's picks shown as they make them. The server holds the truth: a press asks,
 * and the cards are drawn from what comes back.
 */
export class Chooser {
  readonly root = el('section', 'choose');
  /** They are ready to go on deck. */
  onReady: () => void = () => {};
  /** They took this pirate. */
  onPick: (hero: number) => void = () => {};
  /** More pages can be put here, such as the flag. */
  readonly tabs = el('nav', 'choose-tabs');
  private stage: Stage | undefined;
  private env: Env;
  private net: Net | undefined;
  private cards: Card[] = [];
  private hulls: { box: HTMLElement; take: HTMLButtonElement; note: HTMLElement }[] = [];
  private pages: Record<string, HTMLElement> = {};
  private name = el('input');
  private go = el('button', 'main', 'Go aboard');
  private say = el('p', 'choose-say');
  private crew = el('ol', 'lineup');
  private count = el('b');
  private help = el('p', 'roster-hint');
  /** The ship we sail, on every page, and the way to the others. */
  private vessel = el('button', 'vessel');
  /** Our own face beside our name. */
  private mine = el('canvas'); private shown = 0;
  private portrait = el('div', 'portrait');
  private fleet = el('div', 'fleet');
  private about = new About();
  /** Preview follows the last pointer or keyboard visit, independent of who was picked. */
  private eyed = 0;
  private last = '';
  private frameBox = new DOMRect();

  constructor(env: Env) {
    this.env = env;
    this.root.hidden = true;
    this.root.setAttribute('aria-label', 'Choose your pirate and your ship');
    const heroes = (this.pages.heroes = el('div', 'pirates')), row = el('div', 'cards row');
    const roster = el('section', 'roster'), header = el('header');
    header.append(el('h2', '', 'Pick your pirate'), this.help);
    roster.append(header, row);
    for (const h of HEROES) {
      const box = el('article', 'card'), take = el('button', 'take'), face = el('canvas'), who = el('p', 'who'), add = el('button', 'along', '+');
      face.setAttribute('aria-hidden', 'true');
      take.setAttribute('aria-label', `Play as ${h.name}`);
      take.append(face, el('h3', '', h.name));
      add.title = `Add ${h.name} to crew`;
      add.setAttribute('aria-label', add.title);
      box.append(take, who, add);
      take.onclick = () => { this.net?.pickHero(h.id); write('hero', String(h.id)); this.onPick(h.id); };
      const preview = () => { this.eyed = h.id; };
      box.onpointerenter = preview; box.addEventListener('focusin', preview);
      add.onclick = () => this.hire(h.id, true);
      row.append(box);
      this.cards.push({ box, take, face, who, add });
    }
    heroes.append(this.about.box, this.portrait, roster);
    const ships = (this.pages.ships = el('div', 'ships')), choices = el('div', 'cards hulls');
    ships.append(this.fleet, choices);
    const stats = [
      ['Guns', LINEUP.map((d) => d.cannons.length)],
      ['Health', LINEUP.map((d) => d.stout)],
      ['Hold', LINEUP.map((d) => d.roomy)],
      ['Speed', LINEUP.map((d) => d.handling.top * KNOTS)],
    ] as const;
    for (const [i, d] of LINEUP.entries()) {
      const box = el('article', 'card'), take = el('button', 'take'), note = el('p', 'who');
      take.append(el('h3', '', d.name), el('span', 'length', `${Math.round(d.bow - d.stern)} m`));
      const bars = el('dl');
      for (const [name, values] of stats) {
        const value = values[i], track = el('dd'), fill = el('i');
        fill.style.width = `${100 * value / Math.max(...values)}%`;
        track.append(fill);
        const label = name === 'Speed' ? `${Math.round(value)} kn` : name === 'Guns' ? String(value) : `${Math.round(value * 100)}%`;
        bars.append(el('dt', '', name), track, el('dd', 'value', label));
      }
      box.append(take, bars, el('p', 'line', SHIP_LINES[d.level]), note);
      take.onclick = () => { this.net?.pickShip(d.level); if (this.net?.captain) write('ship', String(d.level)); };
      choices.append(box);
      this.hulls.push({ box, take, note });
    }
    this.name.maxLength = NAME_LONG; this.name.spellcheck = false; this.name.autocomplete = 'off'; this.name.value = read('name');
    this.name.oninput = () => { const n = cleanName(this.name.value); write('name', n); this.net?.rename(n); };
    this.name.onkeydown = (e) => { if (e.key === 'Enter') { this.name.blur(); this.go.focus(); } };
    // Who we are: face, name and ship. The name is written straight onto the plate.
    const label = el('label', 'called'), plate = el('div', 'me'), written = el('div');
    this.mine.setAttribute('aria-hidden', 'true');
    written.append(el('span', '', 'Your name'), this.name); label.append(this.mine, written); plate.append(this.vessel, label);
    // One place for bringing friends: the code to read out, and the button that copies the link.
    const [code, invite] = ['.code', '.invite'].map((c) => document.querySelector(`#pause ${c}`)!.cloneNode(true) as HTMLButtonElement);
    const friends = el('section', 'friends'), both = el('div');
    code.replaceChildren(el('b'), el('span', '', 'Copy')); code.setAttribute('aria-label', 'Copy the code of your ship');
    both.append(code, invite); friends.append(el('h2', '', 'Bring friends'), both);
    this.go.onclick = () => this.onReady();
    const bar = el('div', 'choose-bar');
    const top = el('header', 'choose-head'), crew = el('section', 'company'), caption = el('h2', 'crew-size', 'Your crew ');
    this.vessel.onclick = () => this.show('ships');
    top.append(this.tabs, plate);
    this.say.setAttribute('role', 'status');
    this.crew.setAttribute('aria-label', 'Your crew');
    caption.append(this.count);
    crew.append(caption, this.crew);
    bar.append(crew, this.say, friends, this.go);
    this.root.append(top, heroes, ships, bar);
    this.tab('heroes', 'Pirates'); this.tab('ships', 'Ships');
    document.body.append(this.root);
    this.show('heroes');
  }
  private tab(page: string, text: string): void { const b = el('button', '', text); b.dataset.page = page; b.onclick = () => this.show(page); this.tabs.append(b); }
  show(page: string): void {
    for (const [k, e] of Object.entries(this.pages)) e.hidden = k !== page;
    for (const b of this.tabs.querySelectorAll('button')) b.setAttribute('aria-current', String(b.dataset.page === page));
    if (this.stage) this.stage.showing = page === 'ships' ? 'ships' : 'heroes';
    this.page = page; this.measured = 0;
  }
  private page = 'heroes';

  /** The stage is made and every face drawn, so it can be opened. */
  prepared = false;
  private finish!: () => void;
  readonly made = new Promise<void>((r) => { this.finish = r; });
  private work: Generator<void> | undefined;
  /** Makes the next piece of it, behind the title. All at once it would halt the page for a quarter of a second. */
  prepare(renderer: THREE.WebGLRenderer): void {
    this.work ??= this.pieces(renderer);
    if (!this.work.next().done) return;
    this.prepared = true; this.finish();
  }
  private *pieces(renderer: THREE.WebGLRenderer): Generator<void> {
    this.stage = new Stage(this.env); yield;
    yield* this.stage.pieces(renderer, this.cards.map((c) => c.face));
  }
  /** The deck is not ready yet, and the button says so. The rest can be used. */
  wait(on: boolean): void {
    this.go.disabled = on;
    if (!on && this.opened && document.activeElement === document.body) this.go.focus({ preventScroll: true });
  }
  open(net: Net): void {
    this.net = net; this.last = ''; this.eyed = 0;
    this.show('heroes');
    this.root.hidden = false;
    this.name.placeholder = heroOf(net.self.hero)?.name ?? '';
    this.go.focus({ preventScroll: true });
  }
  close(): void { this.root.hidden = true; }
  /** The portrait of a hero, once they have been drawn. */
  face(hero: number): HTMLCanvasElement | undefined { return this.cards[HEROES.findIndex((h) => h.id === hero)]?.face; }
  get opened(): boolean { return !this.root.hidden; }

  private who(hero: number) { for (const p of this.net?.voyage.players.values() ?? []) if (p.hero === hero && p.slot !== BO) return p; return undefined; }
  // A disconnected friend can have both the default name and a computer at the controls.
  // Only the dedicated mate entries from Crew.muster can be removed.
  private isMate(hero: number): boolean { return this.net!.voyage.players.has(`mate:${hero}`); }
  private team?: number[];
  private hire(hero: number, on: boolean): void {
    if (!this.net?.captain) return;
    // What was chosen before stands for heroes a friend plays just now: they come back when the friend leaves.
    // Keep requests in memory while the server catches up, even if storage is blocked.
    const team = new Set(this.team);
    // Whoever is asked for last is asked for most: they go before any who are only waiting for a place.
    const old = [...team].filter((h) => h !== hero), here = old.filter((h) => this.isMate(h)), rest = old.filter((h) => !here.includes(h));
    team.clear(); for (const h of on ? [...here, hero, ...rest] : [...here, ...rest]) team.add(h);
    this.team = [...team];
    write('team', this.team.join(','));
    this.net.hire(this.team);
  }

  /** In place of the sea, once a frame. */
  frame(renderer: THREE.WebGLRenderer, dt: number): void {
    const n = this.net!, v = n.voyage;
    this.stage!.flag = v.flag;
    let id = `${n.self.hero} ${v.level} ${v.next} ${v.captain} ${v.fleet} ${moored(v)}`;
    v.players.forEach((p) => { id += `|${p.slot} ${p.hero} ${p.name} ${p.bot}`; });
    if (id !== this.last) { this.last = id; this.write(n); }
    if (this.measured !== innerWidth * 1e5 + innerHeight) {
      this.measured = innerWidth * 1e5 + innerHeight;
      this.frameBox = (this.page === 'heroes' ? this.portrait : this.fleet).getBoundingClientRect();
    }
    if (this.page === 'heroes') {
      const hero = this.eyed || n.self.hero || HERO.ROOK;
      if (hero !== this.preview) {
        this.preview = hero;
        HEROES.forEach((h, i) => this.cards[i].box.classList.toggle('preview', h.id === hero));
        this.stage!.preview(hero);
        this.about.show(hero);
        this.about.box.scrollTop = 0;
      }
      this.about.draw(dt);
    }
    this.stage!.draw(renderer, this.frameBox, dt);
  }
  private measured = 0;
  private preview = 0;
  private write(n: Net): void {
    const v = n.voyage, me = n.self.hero, lead = n.captain;
    const people = [...v.players.values()].filter((p) => p.slot !== BO);
    const mates = people.filter((p) => this.isMate(p.hero));
    // A new captain inherits the mates already aboard, even on a different device.
    if (!lead) this.team = undefined;
    else if (!this.team) {
      const saved = lastChoice().team ?? [];
      this.team = [...new Set([...mates.map((p) => p.hero), ...saved.filter((h) => this.who(h))])];
    }
    const full = people.length >= MAX_CREW;
    this.count.textContent = `${people.length} / ${MAX_CREW}`;
    this.help.textContent = !lead ? 'Captain adds mates' : full ? 'Crew full' : '+ Add to crew';
    HEROES.forEach((h, i) => {
      const c = this.cards[i], p = this.who(h.id), mine = h.id === me, hired = this.isMate(h.id), friend = p && !mine && !hired;
      c.box.classList.toggle('mine', mine); c.box.classList.toggle('taken', !!friend);
      c.take.disabled = !!friend;
      c.take.setAttribute('aria-pressed', String(mine));
      c.who.textContent = mine ? 'You' : friend ? (p.bot ? `${p.name}, back soon` : p.name) : hired ? (lead ? 'Crew' : 'Sails with you') : '';
      c.add.hidden = !lead || !!p;
      c.add.disabled = full;
      c.add.title = full ? 'Remove a mate to free a place' : `Add ${h.name} to crew`;
    });
    this.showCrew(n, people);
    const tied = moored(v), skipper = people.find((p) => p.slot + 1 === v.captain)?.name ?? 'The captain';
    LINEUP.forEach((d, i) => {
      const c = this.hulls[i], here = v.level === d.level, locked = !maySail(v.fleet, d.level), waits = v.next === d.level;
      c.box.classList.toggle('mine', here); c.box.classList.toggle('locked', locked); c.box.classList.toggle('waits', waits);
      c.take.setAttribute('aria-pressed', String(here));
      c.take.disabled = (here && !v.next) || waits || locked || !lead;
      c.note.textContent = here ? (v.next && lead ? 'Your ship. Press to keep her' : 'Your ship') : locked ? `Buy her from the trader on Penny Cay for ${WARES[WARE.SHIP].gold} gold` : waits ? 'Waits for you at the next pier'
        : !lead ? `${skipper} is captain and picks the ship` : tied ? 'Press to sail her' : 'Press, and she waits for you at the next pier';
    });
    const name = (level: number) => LINEUP.find((d) => d.level === level)?.name ?? '';
    this.vessel.replaceChildren(el('span', '', 'Your ship '), el('b', '', name(v.level)), v.next ? `, then the ${name(v.next)}` : '');
    if (me !== this.shown) { const face = this.face(me); if (face) { this.shown = me; copy(face, this.mine); } }
    const friends = people.length - mates.length;
    this.say.textContent = `${friends === 1 ? 'You sail alone' : `${friends} friends aboard`}${mates.length ? `, with ${mates.length} hired ${mates.length === 1 ? 'mate' : 'mates'}` : ''}. ${lead ? 'You are the captain.' : ''}`;
    this.name.placeholder = heroOf(me)?.name ?? '';
  }
  /** Shows where a mate is added, and puts the keyboard there. */
  private point(): void {
    this.show('heroes');
    const roster = this.pages.heroes.querySelector('.roster')!;
    roster.classList.remove('point'); void (roster as HTMLElement).offsetWidth; roster.classList.add('point');
    this.cards.find((c) => !c.add.hidden && !c.add.disabled)?.add.focus();
  }
  private showCrew(n: Net, people: Mate[]): void {
    const v = n.voyage, lead = n.captain;
    // Use real seat numbers. Removing one mate never moves the next remove button under the pointer.
    for (let slot = 0; slot < MAX_CREW; slot++) {
      const seat = this.crew.children[slot] ?? this.crew.appendChild(el('li'));
      const p = people.find((m) => m.slot === slot);
      const key = p ? JSON.stringify([p.hero, p.name, p.bot, this.isMate(p.hero), lead, v.captain]) : 'empty';
      if (seat.getAttribute('data-member') === key) continue;
      seat.setAttribute('data-member', key); seat.classList.toggle('self', slot === n.slot);
      if (!p) {
        // The captain may fill it: the plus signs on the pirates light up. Everybody else sees that there is room.
        const open = el(lead ? 'button' : 'div', 'open-seat');
        open.append(el('i'), el('b', '', 'Open seat'), el('span', '', lead ? 'Add a mate' : 'For a friend'));
        if (lead) open.onclick = () => this.point();
        seat.replaceChildren(open); continue;
      }
      const h = heroOf(p.hero)!;
      const mine = slot === n.slot, hired = this.isMate(p.hero);
      const face = el('canvas'), source = this.cards[HEROES.indexOf(h)].face;
      copy(source, face);
      const label = el('div'), name = el('b', '', p.name);
      name.title = p.name;
      label.append(name);
      seat.replaceChildren(face, label);
      if (lead && !p.bot && !mine) {
        const crown = el('button', 'crown', 'Make captain');
        crown.onclick = () => n.handOver(slot);
        label.append(crown);
      } else {
        const title = v.captain === slot + 1 ? 'Captain' : hired ? 'Mate' : p.bot ? 'Back soon' : 'Player';
        label.append(el('span', '', mine && title === 'Player' ? 'You' : title));
      }
      if (lead && hired) {
        const remove = el('button', 'remove', '×');
        remove.title = `Remove ${h.name} from crew`;
        remove.setAttribute('aria-label', remove.title);
        remove.onclick = () => this.hire(h.id, false);
        seat.append(remove);
      }
    }
  }
}
