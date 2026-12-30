import type * as THREE from 'three';
import { BO, HERO, HEROES, KNOTS, MAX_CREW, MOVES, NAME_LONG, PAIRS, SAYS, LINEUP, maySail, WARE, WARES, cleanName, heroOf } from '@dreadmates/shared';
import type { Net } from './net.ts';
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
  [HERO.ROOK]: ['grapple', 'aboard'], [HERO.EMBER]: ['keg', 'choir'], [HERO.NIX]: ['stream', 'chain'], [HERO.TULLY]: ['bulwark', 'spared'],
  [HERO.GALE]: ['gale', 'wave'], [HERO.SILK]: ['straw', 'fleet'], [HERO.SAFFRON]: ['pot', 'supper'], [HERO.JUNO]: ['figs', 'family'],
};

/** Something of a kind with a class and words of its own. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

const SHIP_LINES: Record<number, string> = {
  4: 'Light and quick to turn. A good first command for a solo sailor.',
  1: 'Four guns and a shallow draught. Easy to handle with a small crew.',
  2: 'Taller and longer, with room to fight. She is slower to answer, so bring a crew.',
  3: 'Heavy guns behind thick oak. She turns slowly and wants all hands.',
};

interface Card { box: HTMLElement; take: HTMLButtonElement; who: HTMLElement; mate: HTMLLabelElement; along: HTMLInputElement; crown: HTMLButtonElement }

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
    head.append(this.name, this.trade, this.says); friends.append(el('h4', '', 'Sails well with'), this.pals);
    this.box.append(head, ...this.moves.map((m) => m.box), friends);
    this.box.setAttribute('aria-live', 'polite');
  }
  show(hero: number): void {
    if (hero === this.hero) return;
    this.hero = hero;
    const h = heroOf(hero)!, m = MOVES[hero];
    this.name.textContent = h.name; this.trade.textContent = h.trade; this.says.textContent = SAYS[hero].says;
    for (const v of this.moves) { v.art.show(hero, v.which); v.name.textContent = m[v.which].name; v.line.textContent = m[v.which].line; }
    this.pals.replaceChildren(...PAIRS.filter((p) => p.heroes.includes(hero)).map((p) => {
      const li = el('li'), pal = heroOf(p.heroes[0] === hero ? p.heroes[1] : p.heroes[0])!;
      li.append(el('b', '', pal.name), ` ${p.word}`); return li;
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
    for (const h of HEROES) {
      const box = el('article', 'card'), take = el('button', 'take'), who = el('p', 'who'), mate = el('label', 'along'), along = el('input', 'hire'), crown = el('button', 'crown', 'Make captain');
      along.type = 'checkbox'; along.setAttribute('aria-label', `${h.name} comes along`);
      mate.append(el('span', '', 'Hire'), along);
      take.append(el('h3', '', h.name), el('span', 'role', h.trade));
      box.append(take, who, mate, crown);
      take.onclick = () => { this.net?.pickHero(h.id); write('hero', String(h.id)); };
      const preview = () => { this.eyed = h.id; };
      box.onpointerenter = preview; box.addEventListener('focusin', preview);
      along.onchange = () => this.hire(h.id, along.checked);
      crown.onclick = () => { const p = this.who(h.id); if (p) this.net?.handOver(p.slot); };
      row.append(box);
      this.cards.push({ box, take, who, mate, along, crown });
    }
    heroes.append(row, this.portrait, this.about.box);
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
    const label = el('label', 'called', 'Your name');
    label.append(this.name);
    const invite = document.querySelector('#extras .invite')!.cloneNode(true) as HTMLButtonElement;
    this.go.onclick = () => this.onReady();
    const bar = el('div', 'choose-bar');
    bar.append(label, this.say, invite, this.go);
    this.root.append(this.tabs, heroes, ships, bar);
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

  /** Build the stage and draw it once into a single dot, behind the title. Left until it is opened, it halts the game for a twelfth of a second. */
  prepare(renderer: THREE.WebGLRenderer): void {
    this.stage ??= new Stage(this.env);
    renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true);
    for (const page of ['ships', 'heroes'] as const) { this.stage.showing = page; this.stage.draw(renderer, new DOMRect(0, 0, innerWidth, innerHeight), 0); }
    renderer.setScissorTest(false);
  }
  open(net: Net): void {
    this.net = net; this.last = ''; this.eyed = 0;
    this.stage ??= new Stage(this.env);
    this.show('heroes');
    this.root.hidden = false;
    this.name.placeholder = heroOf(net.self.hero)?.name ?? '';
    this.go.focus({ preventScroll: true });
  }
  close(): void { this.root.hidden = true; }
  get opened(): boolean { return !this.root.hidden; }

  private who(hero: number) { for (const p of this.net?.voyage.players.values() ?? []) if (p.hero === hero && p.slot !== BO) return p; return undefined; }
  private hire(hero: number, on: boolean): void {
    // What was chosen before stands for heroes a friend plays just now: they come back when the friend leaves.
    const team = new Set(lastChoice().team);
    // Whoever is asked for last is asked for most: they go before any who are only waiting for a place.
    const old = [...team].filter((h) => h !== hero), here = old.filter((h) => this.who(h)?.bot), rest = old.filter((h) => !here.includes(h));
    team.clear(); for (const h of on ? [...here, hero, ...rest] : [...here, ...rest]) team.add(h);
    write('team', [...team].join(','));
    this.net?.hire([...team]);
  }

  /** In place of the sea, once a frame. */
  frame(renderer: THREE.WebGLRenderer, dt: number): void {
    const n = this.net!, v = n.voyage;
    this.stage!.flag = v.flag;
    let id = `${n.self.hero} ${v.level} ${v.captain} ${v.fleet} ${n.timeline.now[10] > 0.6}`;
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
    let full = 0; for (const p of v.players.values()) if (p.slot !== BO) full++;
    HEROES.forEach((h, i) => {
      const c = this.cards[i], p = this.who(h.id), mine = h.id === me, hired = !!p?.bot && p.name === h.name, friend = p && !mine && !hired;
      c.box.classList.toggle('mine', mine); c.box.classList.toggle('taken', !!friend);
      c.box.classList.toggle('captain', !!p && !p.bot && v.captain === p.slot + 1);
      c.take.disabled = !!friend;
      c.take.setAttribute('aria-pressed', String(mine));
      c.who.textContent = mine ? 'You' : friend ? (p.bot ? `${p.name}, back soon` : p.name) : hired && !lead ? 'Sails with you' : '';
      c.mate.hidden = !lead || mine || !!friend;
      c.along.checked = hired; c.along.disabled = !hired && full >= MAX_CREW;
      c.mate.title = c.along.disabled ? `${MAX_CREW} to a crew. Send somebody home first.` : '';
      c.crown.hidden = !lead || !friend || p.bot;
    });
    const moored = n.timeline.now[10] > 0.6;
    LINEUP.forEach((d, i) => {
      const c = this.hulls[i], here = v.level === d.level, locked = !maySail(v.fleet, d.level);
      c.box.classList.toggle('mine', here); c.box.classList.toggle('locked', locked);
      c.take.setAttribute('aria-pressed', String(here));
      c.take.disabled = here || locked || !lead || !moored;
      c.note.textContent = here ? 'Your ship' : locked ? `Buy her from the trader on Penny Cay for ${WARES[WARE.SHIP].gold} gold` : !lead ? 'The captain picks the ship' : !moored ? 'Change ships when tied up at a pier' : 'Press to sail her';
    });
    const mates = [...v.players.values()].filter((p) => p.bot && p.name === heroOf(p.hero)?.name).length, friends = [...v.players.values()].filter((p) => p.slot !== BO).length - mates;
    this.say.textContent = `${friends === 1 ? 'You sail alone' : `${friends} friends aboard`}${mates ? `, with ${mates} hired ${mates === 1 ? 'mate' : 'mates'}` : ''}. ${lead ? 'You are the captain.' : ''}`;
    this.name.placeholder = heroOf(me)?.name ?? '';
  }
}
