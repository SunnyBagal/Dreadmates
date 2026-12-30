import { HERO } from '../heroes.ts';

/** What each hero says of themselves, for the choosing screen, and one tip each for the list of keys: when to press, and what to watch for. */
export const SAYS: Readonly<Record<number, { says: string; q: string; ult: string }>> = {
  [HERO.ROOK]: { says: 'Never walk where you can swing.', q: 'Look at a mast, a rail or a man, and throw. Space lets go. Three throws.', ult: 'Call it near a raider: she is dragged in and tied to us. Be ready to board.' },
  [HERO.EMBER]: { says: 'It only looks dangerous.', q: 'Throw the keg, then shoot it. Keep your friends clear.', ult: 'Turn one side to her first. You conduct the guns, and cannot walk while you do.' },
  [HERO.NIX]: { says: 'The sea does the work.', q: 'In the water, or with a dive into it. Race for a ship and press again beside her: the spout throws you aboard. It stands a while for friends.', ult: 'Within 90 metres. She stops dead and leans: stay on her low side.' },
  [HERO.TULLY]: { says: 'I have mended worse.', q: 'Puts a wall up on the side you look at. Get behind it to mend.', ult: 'Keep it for when she is going under. Half the harm comes due after.' },
  [HERO.GALE]: { says: 'The wind goes where I look.', q: 'Look at the bow to sail faster, over the side to throw their shot over us, at men to blow them down.', ult: 'It comes from behind you, the way you look. Keep our stern to it and ride. Never take it side on.' },
  [HERO.SILK]: { says: 'That was never me.', q: 'Point at a friend or a raider to leave their double, or at nobody to leave your own. Only you see which is which. Attacking gives you away.', ult: 'Two false ships sail beside us. Every gun we fire gives us away for a moment.' },
  [HERO.SAFFRON]: { says: 'Gather round.', q: 'Stand by the pot to heal and set your weapons alight. Press again to kick it over at boarders.', ult: 'Call it with friends close by. Everyone breathes fire. It burns a little going down.' },
  [HERO.JUNO]: { says: 'He does what I look at.', q: 'Look at a gunner, a guardian or loot, and Figs goes for it. Stand by the man he is on.', ult: 'Within 40 metres of a raider. Do not fire on her: the bang sends the family home.' },
};
