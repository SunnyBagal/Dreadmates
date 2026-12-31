import { TIDE, TIDEWATER, TOLL, strokeAt, tideAt } from '@dreadmates/shared';
import type { Audio } from './audio.ts';

const TOWER = TIDEWATER.props.find((p) => p.kind === 'belltower')!;
/** The tide island speaks for itself: its bell is heard before the sea comes back, and whoever is near is told what the sea is doing. */
export class Tide {
  private stroke = -1; private was = 0;
  /** `x`, `z` is where you are and `ashore` whether on your own feet or swimming there. */
  update(t: number, x: number, z: number, ashore: boolean, audio: Audio, tell: (text: string) => void): void {
    const far = Math.hypot(x - TIDE.x, z - TIDE.z), n = strokeAt(t), out = tideAt(t), near = far < TIDE.full + 60;
    // The bell is at the top of its swing half way through a stroke, and that is when it rings.
    const s = n < 0 ? -1 : Math.floor(t / TOLL + 0.5);
    if (n >= 0 && s !== this.stroke && this.stroke !== -1) audio.toll(Math.hypot(x - TIDE.x - TOWER.x, z - TIDE.z - TOWER.z), 2.4);
    if (near) {
      if (n >= 0 && this.stroke === -1) tell(ashore ? 'The bell! The sea is coming back. Get off the sand.' : 'The bell of Tollwater: the sea is coming back.');
      else if (out > 0 && this.was === 0) tell('The sea is drawing back from Tollwater. The sand lies bare for two minutes.');
    }
    this.stroke = s; this.was = out;
  }
}
