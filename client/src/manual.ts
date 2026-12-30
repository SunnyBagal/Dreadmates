import { HEROES, MOVES } from '@dreadmates/shared';

/** The part of the list of keys that tells of each hero's Q and X, in the same words as the choosing screen. A new hero gets a row by having moves. */
export function heroKeys(list: HTMLElement): void {
  const add = (tag: string, text: string, to: HTMLElement = list): HTMLElement => { const e = to.appendChild(document.createElement(tag)); e.textContent = text; return e; };
  for (const h of HEROES) {
    const m = MOVES[h.id];
    if (!m) continue;
    add('dt', h.name);
    const d = add('dd', '');
    for (const [key, move] of [['Q', m.q], ['X', m.ult]] as const) { const p = add('div', '', d); add('b', `${key}  ${move.name}${/[!?]$/.test(move.name) ? '' : '.'} `, p); p.append(move.line); }
  }
}
