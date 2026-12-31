import { BO, BODIES, FRAME, LOOT, charges } from '@dreadmates/shared';
import type { Line } from './mouths.ts';
import type { Net } from './net.ts';
import type { Place, Voices } from './voices.ts';

/** A wound smaller than this passes without a word. */
const STINGS = 12;

/** The small words of a crew: what they say of a blow, a fall, a hand up, their Q, a chest and a raider sunk. Worked out from what everybody is sent, so nothing more travels. */
export class Chatter {
  private was = Array.from({ length: BODIES }, () => ({ hero: -1, hp: 100, left: -1 }));
  private look = 0;

  /** Once a frame. The voices of whoever is about are fetched as they turn up. */
  update(net: Net, playing: boolean, feet: (slot: number) => Place, voices: Voices | undefined, dt: number): void {
    if (!voices) return;
    if ((this.look -= dt) <= 0) { this.look = 1; voices.fetch(0); }
    net.voyage.players.forEach((p) => {
      const w = this.was[p.slot];
      if (!w || p.slot === BO) return;
      const hp = net.voyage.hp[p.slot] ?? 100, left = charges(p);
      if (w.hero !== p.hero) { w.hero = p.hero; w.hp = hp; w.left = left; voices.fetch(p.hero); return; }
      const line: Line | undefined = hp <= 0 && w.hp > 0 ? 'felled' : hp > 0 && w.hp <= 0 ? 'thanks' : hp < w.hp - STINGS ? 'hurt' : left < w.left ? 'q' : undefined;
      w.hp = hp; w.left = left;
      if (line && playing) this.say(net, p.slot, p.hero, line, feet, voices);
    });
  }
  /** The server's news. Somebody who was there has something to say of it. */
  news(id: string, net: Net, feet: (slot: number) => Place, voices: Voices | undefined): void {
    const chest = id.startsWith('dug:') && Number(id.split(':')[1]) === LOOT.CHEST;
    if (!voices || !(chest || id === 'foe-sunk' || id === 'cargo')) return;
    const there: { slot: number; hero: number }[] = [];
    net.voyage.players.forEach((p) => { if (p.slot !== BO && (net.voyage.hp[p.slot] ?? 100) > 0 && (!chest || p.frame === FRAME.LAND)) there.push(p); });
    if (!chest) there.push({ slot: BO, hero: 0 });
    const p = there[Math.floor(Math.random() * there.length)];
    if (p) this.say(net, p.slot, p.hero, chest ? 'chest' : 'sunk', feet, voices);
  }
  private say(net: Net, slot: number, hero: number, line: Line, feet: (slot: number) => Place, voices: Voices): void { voices.say(hero, line, slot === net.slot ? undefined : feet(slot)); }
}
