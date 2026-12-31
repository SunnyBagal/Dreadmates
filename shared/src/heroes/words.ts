import { HERO } from '../heroes.ts';

/** What each hero says of themselves, for the choosing screen, and one tip each for the list of keys: when to press, and what to watch for. */
export const SAYS: Readonly<Record<number, { says: string; q: string; ult: string }>> = {
  [HERO.ROOK]: { says: 'Never walk where you can swing.', q: 'Look at a mast, a rail or a man, and throw. Space lets go. Three throws.', ult: 'Call it near a raider: she is dragged in and tied to us. Be ready to board.' },
  [HERO.EMBER]: { says: 'It only looks dangerous.', q: 'Throw the keg, then shoot it. Keep your friends clear.', ult: 'Turn one side to her first. You conduct the guns, and cannot walk while you do.' },
  [HERO.NIX]: { says: 'The sea does the work.', q: 'Start in the water, or dive in. Press again beside a ship and a spout throws you aboard. Friends can follow.', ult: 'Within 90 metres, and best when she is slow. Steer well clear: it takes us as gladly as her.' },
  [HERO.TULLY]: { says: 'I have mended worse.', q: 'Puts a wall up on the side you look at. Get behind it to mend.', ult: 'Keep it for when she is going under. Half the harm comes due after.' },
  [HERO.GALE]: { says: 'The wind goes where I look.', q: 'Look at the bow to sail faster, over the side to throw their shot over us, at men to blow them down.', ult: 'It comes from behind you, the way you look. Keep our stern to it and ride. Never take it side on.' },
  [HERO.SILK]: { says: 'That was never me.', q: 'Point at anyone to leave their double, or at nobody to leave your own. Only you can tell. Attacking gives you away.', ult: 'Two false ships sail beside us. Every gun we fire gives us away for a moment.' },
  [HERO.SAFFRON]: { says: 'Gather round.', q: 'Stand by the pot to set your weapons alight, and to catch your breath. Press again to kick it over at boarders.', ult: 'Call it with friends close by. Everyone breathes fire. It burns a little going down.' },
  [HERO.JUNO]: { says: 'He does what I look at.', q: 'Look at a gunner, a guardian or loot, and Figs goes for it. Stand by the man he is on.', ult: 'Within 55 metres of a raider. Fire on her and the bang sends the family home sooner.' },
  [HERO.MARLOW]: { says: 'Stand still. It hurts less.', q: 'Aim a little over him: the iron drops. Put one in her side and she can hardly turn.', ult: 'Look at a raider within 90 metres, and keep our own ship well clear of the splash.' },
  [HERO.SMOKE]: { says: 'Look at the pretty light.', q: 'Throw it over their heads, then look away. Everyone under it shows through the dark.', ult: 'Look where you want them to go. Near rocks is good. Near another raider is better.' },
};
