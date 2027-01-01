import { MAW } from './funnel.ts';
import { HEART, SWOON } from './heroes/juno.ts';
import { BOMB, FOG } from './heroes/smoke.ts';
import { HERO, called } from './heroes.ts';

/** What each hero can do, in words and in the numbers everybody reads: the shared step, the server, the display and the choosing screen. How it is done lies in a file for each hero. */
export interface Move {
  name: string;
  /** What it does, in one plain line. */
  line: string;
  /** What it costs or leaves open, and what an enemy does about it. */
  cost: string; answer: string;
  /** Seconds it goes on. 0 for something done in a moment. */
  lasts: number;
}
/** On Q. `wait` is how many steps one charge takes to come back, and `charges` how many can be held. */
export interface Quick extends Move { wait: number; charges: number }
/** On X. `shout` is what they cry, and `warn` the seconds between that and the thing itself: time to see it, and to stop it. */
export interface Ultimate extends Move { shout: string; warn: number }
const s = (seconds: number): number => Math.round(seconds * 60);

export const MOVES: Readonly<Record<number, { q: Quick; ult: Ultimate }>> = {
  [HERO.ROOK]: {
    q: { name: 'Grapple', wait: s(8), charges: 3, lasts: 0,
      line: 'Throws a hook. Swing, haul yourself aboard and land boots first, or drag a man off his feet.',
      cost: 'Three throws, and each takes 8 seconds to come back.', answer: 'A raider beside the hook cuts the line, and Rook drops into the sea.' },
    ult: { name: 'All Aboard!', shout: 'All aboard!', warn: 1.1, lasts: 10,
      line: 'Three lines bite into a raider and drag her alongside, tied fast. Everybody over the rail!',
      cost: 'We are tied to her too, and cannot sail away.', answer: 'Her men chop the lines, one after another. When all three are cut she is free.' },
  },
  [HERO.EMBER]: {
    q: { name: 'Sticky Keg', wait: s(28), charges: 1, lasts: 6,
      line: 'Lobs a sputtering keg that sticks where it lands. Shoot it to set it off, or let it burn down.',
      cost: 'It burns for 6 seconds and hurts friends as well.', answer: 'Run from it. A raider who reaches it in time heaves it over the side.' },
    ult: { name: "Hell's Choir", shout: 'Sing, my beauties!', warn: 1.4, lasts: 9,
      line: 'Every gun on one side fires by itself, on the beat: red-hot balls that skip over the sea to where Ember looks.',
      cost: 'One side only, and it stops if Ember is felled or leaves the ship.', answer: 'Get out of the broadside, or put him down.' },
  },
  [HERO.NIX]: {
    q: { name: 'Slipstream', wait: s(20), charges: 1, lasts: 14,
      line: 'A burst of swimming that leaves a current. Press again and a spout throws you on to a deck, flattening men. Friends can follow.',
      cost: 'Only starts in the water, or with a dive into it. One spout to a burst.', answer: 'Stand clear of where Nix comes down, and sail out of the current.' },
    ult: { name: 'The Maw', shout: 'Down, you devil!', warn: 1.6, lasts: MAW.lasts,
      line: 'The sea opens beside a raider and drags her round and down. Her guns cannot bear, water pours in, and she is spat out with new holes.',
      cost: 'It takes whatever floats: keep our own ship and swimmers 35 metres off.', answer: 'Hard over and full sail in the first two seconds, and she skirts the rim.' },
  },
  [HERO.TULLY]: {
    q: { name: 'Bulwark', wait: s(32), charges: 1, lasts: 10,
      line: 'A wall of oak slams up along one side of the ship, or in front of you ashore. No ball gets through, and holes behind it stop leaking.',
      cost: 'One side only.', answer: 'Seven balls break it. Or come round to the other side.' },
    ult: { name: 'Not Today!', shout: 'Not today!', warn: 0.6, lasts: 8,
      line: 'The ship heaves herself up, even when she is going under. For 8 seconds nothing can sink her and nobody falls.',
      cost: 'Half the harm she was spared comes due afterwards.', answer: 'Keep firing, and make the bill bigger.' },
  },
  [HERO.GALE]: {
    q: { name: 'Second Wind', wait: s(28), charges: 1, lasts: 8,
      line: 'A gale where she looks. Ahead it fills our sail, over the side it throws their shot over us, at men it blows them down.',
      cost: 'One of the three at a time, and the other side of the ship is open.', answer: 'Hold fire until it drops, or come round to the other side.' },
    ult: { name: 'Ride the Monster', shout: 'Hold on to something!', warn: 1.5, lasts: 17,
      line: 'A great wave comes from behind her. Stern to it we ride at twice our speed. Side on, it rolls ships over and takes whoever is by the rail over the side.',
      cost: 'It does the same to us if we are caught side on.', answer: 'Put your bow into it, or be below when it comes.' },
  },
  [HERO.SILK]: {
    q: { name: 'Spitting Image', wait: s(22), charges: 2, lasts: 14,
      line: 'Leaves an exact double of whoever you point at, or of you, and you slip off unseen. With both used, press again to change places.',
      cost: `Two doubles at most. A shot or a cut shows ${called(HERO.SILK)} at once.`, answer: 'Any one hit bursts a double, in a cloud of soot.' },
    ult: { name: "Dead Men's Fleet", shout: 'Count us now!', warn: 1.2, lasts: 16,
      line: 'Two false ships sail beside us. Raiders fire at the wrong one, none of them mends, and a surprise shot strikes double.',
      cost: 'Each gun of ours gives us away for 2.5 seconds.', answer: 'One ball ends a false ship. Only the real one leaves a full wake.' },
  },
  [HERO.SAFFRON]: {
    q: { name: 'The Pot', wait: s(32), charges: 1, lasts: 12,
      line: 'Stand round her pot: it sets blade, pistol and cannon alight and mends you a little. Press again to kick it over under their feet.',
      cost: 'It stays where it stands, and its smoke shows where we are.', answer: 'A hit or a kick tips it over.' },
    ult: { name: "Devil's Supper", shout: 'Eat up!', warn: 1.2, lasts: 9,
      line: 'Everyone near her takes a bite and breathes fire for 9 seconds. A man in the flames can neither aim nor strike.',
      cost: 'It burns 15 health going down, but never fells anyone.', answer: 'Sheer off, throw water, or jump into the sea.' },
  },
  [HERO.JUNO]: {
    q: { name: 'Heartbreaker', wait: s(24), charges: 1, lasts: HEART.charms,
      line: 'Throws a heart, dead straight. The first enemy it meets turns on his nearest shipmate, and every blow he strikes is real.',
      cost: 'It goes only where you aim it, and a miss costs as much as a hit.', answer: 'Get behind something solid. A charmed man with no mate left just stands there.' },
    ult: { name: 'Fight Over Me', shout: 'Boys, fight over me!', warn: 1.4, lasts: SWOON.charms,
      line: 'Every raider near enough loses his heart at once: no gun fires, and they go for one another with blade and musket.',
      cost: 'One man alone has nobody to fight, and only stands dazed.', answer: 'Her captain shakes it off first. Or put Juno down before she has finished shouting.' },
  },
  [HERO.MARLOW]: {
    q: { name: 'Harpoon', wait: s(24), charges: 1, lasts: 4,
      line: 'Throws an iron that nails a man where he stands. In a raider\'s side it tows a cask, and she can hardly turn or run.',
      cost: 'One iron, and it is heavy: it drops as it flies.', answer: 'A friend beside him pulls it out. Her men chop the line.' },
    ult: { name: 'There She Blows!', shout: 'There she blows!', warn: 2.2, lasts: 5,
      line: 'A whale comes up under a raider, throws her out of the sea, holes her, and leaves everyone aboard reeling.',
      cost: 'It makes no difference between friend and foe: be off her deck, and 17 metres away.', answer: 'It rises where she is heading. Whoever turns hard in time feels only the tail.' },
  },
  [HERO.SMOKE]: {
    q: { name: 'Smoke Bomb', wait: s(22), charges: 1, lasts: BOMB.lasts,
      line: 'Throws a bomb that bursts into a ball of black smoke. Enemies in it are blind: they cannot aim and strike at nothing. We can hide in it, and see their outlines.',
      cost: 'It covers eight metres, and it hides them from our friends as well.', answer: 'Walk out of it. Sight comes back after 3 seconds.' },
    ult: { name: 'Dead Reckoning', shout: 'Now you see nothing!', warn: 1.4, lasts: FOG.lasts,
      line: 'Fog rolls out from our ship and hides her, masts and all. Raiders fire at where they last saw us, and nobody boards us.',
      cost: 'Each gun of ours glows in it, and shows them where we are.', answer: 'Fire at the glow, or sail right into the fog.' },
  },
};

/** Two heroes who do more together than apart. `word` shows on screen when it comes off. */
export interface Pair { id: string; heroes: readonly [number, number]; word: string; line: string }
export const PAIRS: readonly Pair[] = [
  { id: 'room', heroes: [HERO.ROOK, HERO.EMBER], word: 'Room service!', line: "Ember's keg sticks to Rook, who drops it where he lands." },
  { id: 'sinker', heroes: [HERO.ROOK, HERO.NIX], word: 'Hook, line and sinker!', line: 'Nobody can cut his rope on a ship in the whirlpool, and boots first sends men overboard.' },
  { id: 'gangway', heroes: [HERO.ROOK, HERO.TULLY], word: 'Mind the gangway!', line: 'The bulwark falls across to a ship tied alongside, and flattens her crew.' },
  { id: 'hatch', heroes: [HERO.EMBER, HERO.NIX], word: 'Down the hatch!', line: 'A keg on a ship in the whirlpool is sucked under and blows below the waterline.' },
  { id: 'oak', heroes: [HERO.EMBER, HERO.TULLY], word: 'Oak and iron!', line: 'From behind the bulwark the choir sings twice as fast.' },
  { id: 'surf', heroes: [HERO.NIX, HERO.TULLY], word: "Surf's up!", line: "Bulwark up on Nix's current: the ship rides it faster still, and rams whatever is in the way." },
  { id: 'fanned', heroes: [HERO.GALE, HERO.EMBER], word: 'Fanned!', line: "Wind on men set alight by Ember's keg spreads the fire." },
  { id: 'flung', heroes: [HERO.GALE, HERO.ROOK], word: 'Flung!', line: 'Swinging with the wind behind him, Rook flies half as far again.' },
  { id: 'ram', heroes: [HERO.GALE, HERO.TULLY], word: 'Battering ram!', line: 'Bulwark up when the wind or the wave drives us into her: the harm is all hers.' },
  { id: 'smoked', heroes: [HERO.GALE, HERO.SILK], word: 'Smoked out!', line: "Wind carries the soot of a double over her whole deck." },
  { id: 'picked', heroes: [HERO.SILK, HERO.JUNO], word: 'Double date!', line: 'While they gape at a double, one heart turns two heads.' },
  { id: 'landing', heroes: [HERO.SAFFRON, HERO.ROOK], word: 'Hot landing!', line: 'Fed at the pot, Rook lands in a ring of fire.' },
  { id: 'done', heroes: [HERO.SAFFRON, HERO.EMBER], word: 'Well done!', line: 'A burning hand on the keg makes twice the blaze.' },
  { id: 'delivery', heroes: [HERO.JUNO, HERO.NIX], word: 'Head over heels!', line: "On a ship in the whirlpool they are dizzy already, and a heart holds half as long again." },
  { id: 'nailed', heroes: [HERO.MARLOW, HERO.ROOK], word: 'Nailed it!', line: `Rook lands boots first on a man ${called(HERO.MARLOW)} has nailed down, and he does not get up.` },
  { id: 'hotiron', heroes: [HERO.MARLOW, HERO.SAFFRON], word: 'Strike while it is hot!', line: `Fed at the pot, ${called(HERO.MARLOW)}'s iron sets fire to whatever it bites.` },
  { id: 'fuse', heroes: [HERO.SMOKE, HERO.EMBER], word: 'Short fuse!', line: "A smoke bomb that bursts by Ember's keg sets it off at once." },
  { id: 'flash', heroes: [HERO.SMOKE, HERO.SILK], word: 'Flash powder!', line: 'The soot of a double that bursts in the smoke catches fire: a white flash that hurts.' },
];

/** What stands in the world by somebody's ability. See `Work`. */
export const WORK = {
  NONE: 0, KEG: 1, /** Rook's lines. `n` has a bit for each that still holds. */ LINES: 2, CHOIR: 3, /** Nix's whirlpool. `n` has a bit for each raider it has caught. */ MAW: 4, /** `n` is how many balls it can still take, `yaw` which side: 1 or -1. */ BULWARK: 5, /** The ship held up. */ SPARED: 6,
  WIND: 7, WAVE: 8, STRAW: 9, FLEET: 10, POT: 11, SUPPER: 12, /** Marlow's iron: in a man, or in a raider with a cask on its line. */ IRON: 15, WHALE: 16, /** Smoke's ball of smoke, and the fog about our ship. */ BOMB: 17, FOG: 18,
} as const;
/** How many can stand at once. */
export const WORKS = 12;
/** One of them. `slot` is whose it is, `x y z` lies in `frame`, and `from` and `until` are on the shared clock. */
export interface Work { kind: number; slot: number; frame: number; x: number; y: number; z: number; yaw: number; n: number; from: number; until: number }

/** The side of our ship the bulwark stands on, 1 or -1, or 0 when there is none. */
export function shutSide(works: ArrayLike<Work>): number { for (let i = 0; i < works.length; i++) if (works[i].kind === WORK.BULWARK && works[i].frame === 0) return works[i].yaw; return 0; }

/** What the server has laid on somebody for a while, one byte to each crew slot. */
export const BOON = { /** Blade, pistol and the next cannon burn. */ HOT: 1, UNSEEN: 2, FIRE: 4, /** Cannot be felled. */ SPARED: 8, /** Carries Ember's keg on their back. */ KEG: 16 } as const;

/** What can be done to an enemy besides hurting them, and the marks everyone can see on one it is being done to. */
export const VERB = { HOLD: 0, BLIND: 1, BURN: 2, PULL: 3, PUSH: 4, /** Struck silly: slow on their feet, and shooting wide. */ DAZE: 5, /** In love with Juno: he takes his own mates for the enemy. */ CHARM: 6 } as const;
export const PLIGHT = { HELD: 1, BLIND: 2, BURNING: 4, DAZED: 8, CHARMED: 16 } as const;

/** What an ultimate costs, and what fills it. Points; the slow trickle is by the second. */
export const CHARGE = {
  full: 100, trickle: 0.14, /** Seconds after one is spent before the next begins to fill. */ rest: 25,
  /** A cannonball home in a raider, one point for so much harm done by hand, a hole patched, a plank set, a bucket thrown, a friend helped up or fetched in, treasure brought aboard. */
  ball: 5, harm: 14, patch: 7, plank: 6, bucket: 3, rescue: 15, treasure: 8, /** Working together. */ pair: 10,
} as const;
/** Who is calling an ultimate or has one running: there is never more than one to a crew. `at` is when it takes hold, `until` when it is over. */
export interface Calling { hero: number; slot: number; at: number; until: number }
