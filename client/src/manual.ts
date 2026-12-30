import { HEROES, MOVES, SAYS } from '@dreadmates/shared';

/** The part of the list of keys that tells of each hero's Q and X, when to press and what to watch for. What the moves do is told on the choosing screen. A new hero gets a row by having moves and words. */
export function heroKeys(list: HTMLElement): void {
  const add = (tag: string, text: string, to: HTMLElement = list): HTMLElement => { const e = to.appendChild(document.createElement(tag)); e.textContent = text; return e; };
  for (const h of HEROES) {
    const m = MOVES[h.id], tips = SAYS[h.id];
    if (!m || !tips) continue;
    add('dt', h.name);
    const d = add('dd', '');
    for (const [key, move, tip] of [['Q', m.q, tips.q], ['X', m.ult, tips.ult]] as const) { const p = add('div', '', d); add('b', `${key}  ${move.name}${/[!?]$/.test(move.name) ? '' : '.'} `, p); p.append(tip); }
  }
}
