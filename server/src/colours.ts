import { DEFAULT_FLAG, readFlag } from '@dreadmates/shared';
import type { Crew } from './crew.ts';
import type { VoyageState } from './schema.ts';

/** How often a crew may change its flag, in seconds. Every change makes everyone paint a new one. */
const OFTEN = 0.5;

/** The crew's flag: only the captain changes it, and only to something that is a flag. */
export class Colours {
  private st: VoyageState;
  private crew: Crew;
  private last = -Infinity;

  constructor(st: VoyageState, crew: Crew, first: unknown) {
    this.st = st; this.crew = crew;
    st.flag = readFlag(first) ? (first as string) : DEFAULT_FLAG;
  }

  hoist(id: string, text: unknown): void {
    if (this.st.t - this.last < OFTEN || !this.crew.commands(id) || !readFlag(text)) return;
    this.last = this.st.t;
    this.st.flag = text as string;
  }
}
