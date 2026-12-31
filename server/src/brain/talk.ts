import { HERO } from '@dreadmates/shared';

/** What the mates say, short enough to read at a glance. Several ways of saying a thing, so they do not sound like a machine. */
export const LINES = {
  // Told to do something, and doing it. The number is the order's.
  yes1: ['Bailing!', 'Bucket, aye.'], yes2: ['I\'ll patch her.', 'Hammer and nails, aye.'], yes3: ['To the guns!', 'Guns, aye.'], yes4: ['Loot it is.', 'I like that order.'],
  yes5: ['Right behind you.', 'With you.'], yes6: ['At them!', 'With pleasure.'], yes7: ['Coming for you!', 'Hold on, coming about.'], yes8: ['Holding here.', 'I\'ll stay put.'], yes12: ['Hammer and bucket, aye!', 'She\'ll not go down today.'], yes9: ['Aye. I\'ll find work.', 'Leave it to me.'],
  // Nothing to be done about it.
  no1: ['She\'s dry already.'], no2: ['Not a hole in her.'], no3: ['Guns, aye.'], no4: ['Nothing to loot.'], no5: ['Aye.'], no6: ['Nobody to fight.', 'Fight who?'], no7: ['Aye.'], no8: ['Aye.'], no9: ['Aye.'], no12: ['Dry and tight already.'],
  // To where the ship should go.
  sail: ['Aye, taking the wheel!', 'I have her. On our way!'], stop: ['Bringing her to a stop.', 'Taking the way off her.'], here: ['She\'s here already.', 'We are there!'], bring: ['Stay there! Bringing her round to you!', 'Coming in to fetch you!'],
  // And done.
  did1: ['Dry as a bone.', 'She\'s dry.'], did2: ['All patched.', 'She\'ll hold.'], did3: ['Guns secured.'], did4: ['That\'s the lot.', 'Nothing left worth having.'], did5: ['Aye.'], did6: ['That\'s them done.'], did7: ['Got you.', 'Welcome back.'], did8: ['Aye.'], did9: ['Aye.'],
  hole: ['Hole below! On it.', 'She\'s leaking!'], bail: ['I\'ll bail.', 'Water\'s rising!'], man: ['Man overboard!', 'Hang on, coming!'], raider: ['Raider! To the guns!', 'Sail! She means trouble.'],
  mark: ['Marked! All guns on her!', 'I see her. She\'s the one!'], after: ['After her!', 'She won\'t get away!'], lost: ['Lost sight of her.', 'She\'s gone. I can\'t see her.'], yours: ['She\'s yours.', 'All yours.'],
  doom: ['{n} seconds and we go under! Take a gun and I\'ll patch her!', 'She\'s filling! {n} seconds! Take this gun and I\'ll mend!'],
  beside: ['Side by side with her! Give her all you have!', 'Laying us beside her. Within reach of everything!'], range: ['Back to gun range.', 'Easing out. Let the guns talk!'],
  yes13: ['I\'ll carry. Lead on!', 'Arms free, right behind you.'], no13: ['Lead on.'], did13: ['Aye.'], bring1: ['I\'ll get that aboard.', 'That one? Got it!', 'Mine. Taking it aboard.'], busy: ['Can\'t get to that now.', 'No hands free for it!'],
  close: ['Closing with her! Stand by to board!', 'Rail to rail it is!'],
  unfit: ['She\'d sink under us! T again and I\'ll go in all the same.', 'We\'d go under first! T again if you mean it.'], reck: ['In we go, then!', 'On your head be it! At her!'],
  prize: ['She\'s ours! I\'ll lie by her. Her goods are below: hold E and choose Loot!', 'Laying us beside her. Hold E, choose Loot, and we\'ll empty her!'], goods: ['Her goods lie below! Bring us alongside, then hold E and choose Loot.', 'There\'s cargo in her hold. Lie by her, hold E and choose Loot!'],
  shy: ['The far one hangs back. New hands! Sink the near one first!', 'That second one keeps her distance: green crew. The near one first!'],
  sheer: ['Too much water in her! Sheering off!', 'She can\'t take more. Sheering off!'],
  keg: ['Powder! Run!', 'It\'s lit!'], hurt: ['Argh!', 'That stung.'], haul: ['Got one.', 'Up she comes.'], dig: ['Here, I\'ll help dig.', 'Pass me a spade.'], ashore: ['Wait for me!', 'Coming with you.'], up: ['Up you get.', 'On your feet.'], heavy: ['Heavy, this.', 'Mind your backs.'],
} as const;
export type Line = keyof typeof LINES;
export function line(what: Line, _hero: number = HERO.NONE, random: () => number = Math.random): string { const l = LINES[what]; return l[Math.floor(random() * l.length)]; }
