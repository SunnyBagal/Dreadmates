import { DEFAULT_FLAG, readFlag } from '@dreadmates/shared';
import type { VoyageState } from './schema.ts';

/** How often a crew may change its flag, in seconds. Every change makes everyone paint a new one. */
const OFTEN = 0.5;

/** The crew's flag: only the captain changes it, and only to something that is a flag. */
export class Colours {
  private st: VoyageState;
  private last = -Infinity;

  constructor(st: VoyageState, first: unknown) {
    this.st = st;
    st.flag = readFlag(first) ? (first as string) : DEFAULT_FLAG;
  }

  /** The crew's captain. While nobody holds the role, whoever has been aboard longest. */
  private captain(id: string): boolean {
    const st = this.st, p = st.players.get(id);
    if (!p) return false;
    if (st.captain) return p.slot === st.captain - 1;
    for (const first of st.players.keys()) return first === id;
    return false;
  }

  hoist(id: string, text: unknown): void {
    if (this.st.t - this.last < OFTEN || !this.captain(id) || !readFlag(text)) return;
    this.last = this.st.t;
    this.st.flag = text as string;
  }
}
