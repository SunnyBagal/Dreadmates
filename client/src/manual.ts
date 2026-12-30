import { HEROES, MOVES, PAIRS, SAYS, heroOf } from '@dreadmates/shared';

const add = (tag: string, text: string, to: HTMLElement): HTMLElement => { const e = to.appendChild(document.createElement(tag)); e.textContent = text; return e; };

/** The part of the list of keys that tells of each hero's Q and X, when to press and what to watch for. What the moves do is told on the choosing screen. A new hero gets a row by having moves and words. */
export function heroKeys(list: HTMLElement): void {
  for (const h of HEROES) {
    const m = MOVES[h.id], tips = SAYS[h.id];
    if (!m || !tips) continue;
    add('dt', h.name, list);
    const d = add('dd', '', list);
    for (const [key, move, tip] of [['Q', m.q, tips.q], ['X', m.ult, tips.ult]] as const) { const p = add('div', '', d); add('b', `${key}  ${move.name}${/[!?]$/.test(move.name) ? '' : '.'} `, p); p.append(tip); }
  }
}

/** What two heroes can do together. The choosing screen only names these; here is how each is done. */
export function pairKeys(list: HTMLElement): void {
  for (const p of PAIRS) { add('dt', p.heroes.map((id) => heroOf(id)!.name).join(' and '), list); const d = add('dd', '', list); add('b', `${p.word} `, d); d.append(p.line); }
}
