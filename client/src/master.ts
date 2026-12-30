import { ACT, GUARD, LAIR } from '@dreadmates/shared';
import type { GuardsView } from './guards.ts';

/** What each blow is called, and how to live through the next one. True to `touches` and `land`: a hint that lies is worse than none. */
const BLOWS_TOLD: Record<number, readonly [name: string, how: string]> = {
  [ACT.SNAP]: ['Skullback’s claw', 'Raise your blade as it comes, or step back.'],
  [ACT.RAKE]: ['Skullback’s rake', 'Both claws up means all round it. Step back.'],
  [ACT.POUNCE]: ['Skullback’s pounce', 'Step aside as it leaves the ground.'],
  [ACT.SMASH]: ['anchor from above', 'He aims until the last moment. Step aside just before it falls.'],
  [ACT.REAP]: ['anchor swung low', 'Jump it, or step out of reach.'],
  [ACT.THROW]: ['thrown anchor', 'It flies straight. Step sideways as he lets go.'],
  [ACT.RUSH]: ['Bellwarden’s rush', 'He comes for whoever backs away. Step aside.'],
  [ACT.RAMPAGE]: ['Rampage', 'Run, or get a rock between you. He tires, and then he is open.'],
  [ACT.LEAP]: ['Bellwarden’s leap', 'Get off the burning ring before he lands.'],
  [ACT.PULL]: ['chain', 'It flies straight. Step sideways as he lets go.'],
  [ACT.WHIRL]: ['Maelstrom', 'Stand behind a rock. The wind does not reach there.'],
  [ACT.FLING]: ['last blow of the Maelstrom', 'Get well away from him, or jump it.'],
  [ACT.RING]: ['ring of fire', 'Jump as it reaches your feet.'],
  [ACT.TURN]: ['breaking of the bell', 'When he throws his head back, get away from him.'],
};
/** What we read while we lie there: what it was, and what to do about it. */
export const felledBy = (act: number, kind: number): string => {
  const t = BLOWS_TOLD[act];
  return t ? `Felled by the ${t[0]}\n${t[1]}` : `Felled by ${kind === GUARD.BELLWARDEN ? 'the Bellwarden' : 'a Skullback'}`;
};

/** The bar with his name, along the top while he is awake and we are near: how much of him is left, and in which of his three parts he is. */
export class MasterBar {
  private box = document.getElementById('master')!;
  private left = this.box.querySelector('b')! as HTMLElement; private was = this.box.querySelector('s')! as HTMLElement; private word = this.box.querySelector('p')!;
  private on = false; private n = -1; private slow = 1; private slowN = -1; private said = ''; private part = -1;

  private red = document.getElementById('sting')!;
  /** The edges of the picture go red for a moment: that one hit you. */
  sting(): void { for (const a of this.red.getAnimations()) a.cancel(); this.red.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' }); }

  update(g: GuardsView, dt: number): void {
    const m = g.master, on = m.up && m.far < LAIR.r + 45;
    if (on !== this.on) { this.on = on; this.box.hidden = !on; this.slow = m.hp; }
    if (!on) return;
    const hp = m.act === ACT.DEAD ? 0 : m.hp, n = Math.ceil(hp * 300);
    if (n !== this.n) { this.n = n; this.left.style.transform = `scaleX(${n / 300})`; }
    // What he has just lost is seen going.
    this.slow = this.slow < hp ? hp : this.slow + (hp - this.slow) * (1 - Math.exp(-dt * 2.2));
    const s = Math.ceil(this.slow * 300);
    if (s !== this.slowN) { this.slowN = s; this.was.style.transform = `scaleX(${s / 300})`; }
    if (m.part !== this.part) { this.part = m.part; this.box.dataset.part = `${m.part}`; }
    const { open } = m, word = open ? 'He is open! Strike the bell.' : m.act === ACT.COVER ? 'Out of his reach he folds up, and heals.' : '';
    if (word !== this.said) { this.said = word; this.word.textContent = word; this.box.classList.toggle('open', open); }
  }
}
