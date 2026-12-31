import './stall.css';
import { FOOD, FOR_SALE, FRAME, LOOT, PLANKS, maySail, STATION, WARE, WARES, atPier, atTrader, deal, worth, type Bought, type Buyer, type Pose, type Refusal } from '@dreadmates/shared';
import { icon, type Icon } from './look.ts';
import type { Net } from './net.ts';

const make = (tag: string, name = '', text = ''): HTMLElement => { const e = document.createElement(tag); if (name) e.className = name; e.textContent = text; return e; };
/** Why he shakes his head, in a few words. */
const NO: Record<Refusal, string> = {
  far: 'step up to the counter', poor: 'not enough gold', gone: 'sold out, more soon', larder: 'your larder is full', store: 'your store is full',
  arms: 'your arms are full', deck: 'no room on your deck', owned: 'yours already',
};
/** What he buys, dearest first. */
const WANTS: [string, number][] = [['Treasure chest', LOOT.CHEST], ['Keg of gunpowder', LOOT.POWDER], ['Small chest', LOOT.COFFER], ['Barrel', LOOT.BARREL], ['Planks', LOOT.PLANKS],
  ['Fire opal', LOOT.OPAL], ['Old idol', LOOT.RELIC], ['Silver', LOOT.SILVER], ['Pearls', LOOT.PEARLS], ['Spice', LOOT.SPICE], ['Rum', LOOT.RUM]];

/** Their pictures. */
const PICTURE: Icon[] = ['fruit', 'planks', 'powder', 'ship'];

/** One line of what he sells. The page is only touched when something changes. */
class Row {
  readonly box = make('li'); private note = make('span', 'left'); private last = ''; private said = 0;
  constructor(i: number) {
    const w = WARES[i], name = make('span', 'what', i === WARE.PLANKS ? `${w.name}, a pair` : w.name);
    const pic = PICTURE[i];
    this.box.append(make('kbd', '', `${i + 1}`), icon(pic), name, this.note, make('b', '', `${w.gold}`));
  }
  /** `can` is whether pressing the key would buy it. */
  show(can: boolean, text: string): void {
    const id = `${can}${text}`;
    if (this.said > 0 || id === this.last) return;
    this.last = id; this.note.textContent = text;
    this.box.classList.toggle('no', !can);
  }
  private flash(name: string): void { this.box.classList.remove('asked', 'done', 'shake'); void this.box.offsetWidth; this.box.classList.add(name); }
  ask(): void { this.flash('asked'); }
  done(): void { this.said = 0; this.last = ''; this.flash('done'); }
  refuse(why: string): void { this.flash('shake'); this.said = 1.8; this.last = ''; this.note.textContent = why; }
  tick(dt: number): void { if (this.said > 0) this.said -= dt; }
}

/**
 * The trader's price list. It opens beside the view, never over the middle, and is worked with the number keys, so the mouse keeps looking round and nobody stands still for it.
 * It says what the server would answer, by the same rule. The server alone sells.
 */
export class Stall {
  /** The list is up. The number keys buy instead of choosing a weapon. */
  open = false;
  /** Standing where the trader can hear us. */
  near = false;
  private box = make('section'); private purse = make('b'); private rows = WARES.map((_, i) => new Row(i)); private wants = WANTS.map(() => make('b'));
  private last = ''; private send: (ware: number) => void = () => {};
  private buyer: Buyer = { gold: 0, food: 0, planks: 0, stock: [], fleet: 0, moored: false, full: false };

  constructor(parent: HTMLElement) {
    this.box.id = 'stall'; this.box.className = 'board'; this.box.hidden = true; this.box.setAttribute('aria-label', "The trader's prices");
    const head = make('header'), mine = make('span', 'purse'), sells = make('ul'), buys = make('dl');
    mine.append(icon('gold', 26), this.purse); head.append(make('h2', '', 'He sells'), mine);
    sells.setAttribute('role', 'status'); sells.append(...this.rows.map((r) => r.box));
    WANTS.forEach(([name], i) => { const line = make('div'), dd = make('dd'); dd.append(this.wants[i]); line.append(make('dt', '', name), dd); buys.append(line); });
    this.box.append(head, sells, make('h2', '', 'He buys'), buys);
    parent.append(this.box);
  }

  /** A key went down in play. True if the list had a use for it. `act` is what F would do. */
  key(code: string, act: string): boolean {
    if (!this.near) return false;
    if (code === 'Tab' || (code === 'KeyF' && act === 'trade')) { this.show(!this.open); return true; }
    const n = this.open ? WARES.findIndex((_, i) => code === `Digit${i + 1}` || code === `Numpad${i + 1}`) : -1;
    if (n < 0 || this.rows[n].box.hidden) return false;
    this.rows[n].ask(); this.send(n);
    return true;
  }
  private show(on: boolean): void { if (on !== this.open) { this.open = on; this.box.hidden = !on; } }

  update(net: Net, pose: Pose, playing: boolean, dt: number): void {
    const me = net.self, v = net.voyage, b = this.buyer;
    this.send = (n) => net.buy(n);
    this.near = playing && me.frame === FRAME.LAND && me.station === STATION.NONE && net.hp > 0 && atTrader(me.x, me.z);
    if (!this.near) this.show(false);
    if (!this.open) return;
    b.gold = v.gold; b.food = v.food; b.planks = v.planks; b.stock = v.stock; b.fleet = v.fleet; b.full = me.load > 0; b.moored = v.ship.flood < 1 && atPier(pose);
    WARES.forEach((w, i) => {
      const row = this.rows[i], d = deal(i, b);
      row.tick(dt);
      if (i === WARE.SHIP) { const ours = maySail(v.fleet, FOR_SALE); if (row.box.hidden !== ours) row.box.hidden = ours; }
      const have = i === WARE.FRUIT ? `, you have ${v.food} of ${FOOD.most}` : i === WARE.PLANKS ? `, you have ${v.planks} of ${PLANKS.most}` : '';
      row.show('to' in d, 'no' in d ? NO[d.no] : i === WARE.SHIP ? 'eight guns, yours to keep' : `${v.stock[i]} left${have}`);
    });
    const id = `${v.gold} ${v.voyage}`;
    if (id === this.last) return;
    this.last = id;
    this.purse.textContent = `${v.gold}`;
    WANTS.forEach(([, kind], i) => { this.wants[i].textContent = `${worth(kind, v.voyage)}`; });
  }
  refused(ware: number, no: Refusal): void { this.rows[ware]?.refuse(NO[no] ?? ''); }
  bought(ware: number): void { this.rows[ware]?.done(); }
}

/** What to tell the crew when something has been bought. `mine` is whether we bought it. */
export function boughtNews(ware: number, to: Bought, mine: boolean): string {
  if (ware === WARE.SHIP) return 'The Galleon is yours! Fair winds to all who sail in her.';
  const what = ['fruit', 'repair planks', 'a keg of gunpowder'][ware];
  if (!mine) return `A mate has bought ${what}.`;
  return { larder: 'Fruit for the larder.', store: 'His lads carry the planks to your store.', deck: 'His lads set the keg on your deck. Mind it.', arms: `You have ${what}. Mind your step.`, berth: '' }[to];
}
