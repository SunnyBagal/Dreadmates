import { CODE, readCode, type Afloat } from '@dreadmates/shared';

/** How many codes of ships that are gone are remembered, so that a late friend is told so, and nobody else is given one too soon. */
const KEPT = 2000;

/** The codes this server has given out. Never the same one to two ships at a time. */
export class Codes {
  private here = new Map<string, () => boolean>();
  private gone = new Set<string>();
  private random: () => number;
  constructor(random: () => number = Math.random) { this.random = random; }
  /** A code for a new ship. `full` says whether every place aboard is taken. */
  give(full: () => boolean): string {
    for (let tries = 0; ; tries++) {
      let code = '';
      while (code.length < CODE.long) code += CODE.letters[Math.floor(this.random() * CODE.letters.length)];
      // With a great many out, one of a ship long gone will do. One of a ship still sailing never does.
      if (this.here.has(code) || (tries < 50 && this.gone.has(code))) continue;
      this.gone.delete(code); this.here.set(code, full);
      return code;
    }
  }
  /** Her voyage is over. */
  free(code: string): void {
    if (!this.here.delete(code)) return;
    this.gone.add(code);
    if (this.gone.size > KEPT) this.gone.delete(this.gone.values().next().value!);
  }
  ask(text: string): Afloat {
    const code = readCode(text), full = code === undefined ? undefined : this.here.get(code);
    return full ? (full() ? 'full' : 'here') : code !== undefined && this.gone.has(code) ? 'gone' : 'none';
  }
}
export const codes = new Codes();
