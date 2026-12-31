/**
 * What raiders call themselves: the sort of name people choose for themselves in games. Made of parts, so that nobody meets the same crew twice.
 * They are all made up. A part goes in only if it is clean by itself and beside any other: `callsigns.test.ts` looks at every pair.
 */
const FIRST = `Salty Lucky Sleepy Turbo Silent Cosmic Frosty Toasty Sneaky Grumpy Mellow Rusty Dizzy Crispy Hollow Neon Velvet Wild Lazy Swift
Stormy Foggy Icy Sunny Mossy Dusty Smoky Golden Silver Crimson Cobalt Amber Violet Scarlet Jade Ivory Copper Iron Marble Paper
Pixel Quantum Atomic Electric Magnetic Lunar Solar Astral Polar Arctic Tropic Desert Twilight Morning Autumn Winter Summer Sunday Monday Friday
Brave Clever Gentle Humble Jolly Merry Noble Proud Quiet Rapid Royal Secret Simple Sour Spicy Sweet Tiny Giant Mighty Little
Broken Burning Drifting Falling Flying Hidden Laughing Lonely Lost Roaming Running Sinking Sleeping Spinning Vanishing Wandering Whispering Yawning Zigzag Double
Angry Bored Chilly Cozy Dapper Fancy Feral Fuzzy Goofy Hungry Invisible Jumpy Loud Mystic Nimble Odd Peppy Quirky Rogue Shady
Soggy Zippy Stoic Sudden Tidy Unlucky Vivid Wobbly Zesty Retro`.split(/\s+/);
const LAST = `Otter Badger Falcon Raven Walrus Puffin Lobster Kraken Marlin Barracuda Pelican Heron Gecko Panda Koala Lynx Jackal Wolf Tiger Bison
Moose Yak Alpaca Ferret Hedgehog Hamster Rabbit Turtle Lizard Cobra Viper Mantis Beetle Cricket Moth Spider Owl Penguin Sparrow Dolphin
Waffle Crumpet Biscuit Muffin Pretzel Nacho Taco Ramen Dumpling Pancake Mango Papaya Cashew Pepper Radish Carrot Potato Cookie Toffee
Comet Meteor Nebula Orbit Rocket Satellite Eclipse Skyline Thunder Blizzard Cyclone Avalanche Ember Lantern Beacon Rudder Harbor Lagoon Canyon Glacier
Wizard Squire Tracker Nomad Pilot Baker Goblin Phantom Ghost Samurai Viking Gladiator Hermit Jester Monk Outlaw Pharaoh Rascal Scholar Sheriff
Anvil Bandana Bucket Button Cactus Domino Gadget Hammock Kayak Jigsaw Saucepan Ladder Magnet Napkin Pebble Pillow Puzzle Ribbon Sandal Teapot
Toaster Parasol Violin Walnut Yoyo Zipper Glitch Static Echo Riddle`.split(/\s+/);
/** Names by themselves, with something before or after. */
const LONE = `Zephyrix Kairo Nyxen Vexel Ozmo Quillon Tavrik Brinny Dravo Elowick Fenzo Grizzik Halvek Ixo Jorvi Pestro Lumo Mirelle Nimbo Orrin
Pazu Ravik Sorrel Tibbo Ulvar Varnik Wrenley Xando Yorrik Zanzo Bramblo Corvane Dexil Fennik Gizmo Hexen Indrik Jinxo Kobi Lorcan`.split(/\s+/);
const BEFORE = ['its', 'im', 'the', 'mr', 'just', 'not', 'only', 'captain'];
const AFTER = ['TV', 'YT', 'HD', 'GG', 'Plays', 'Jr', 'Main', 'afk', 'z', 'exe', 'irl'];
/** Numbers that say something, or that people keep away from, are left out. */
const NUMBERS = [2, 3, 4, 5, 7, 9, 11, 12, 13, 17, 21, 22, 23, 24, 27, 31, 32, 33, 37, 42, 44, 47, 51, 54, 63, 64, 71, 72, 73, 76, 77, 81, 87, 91, 92, 93, 94, 95, 96, 97, 98, 99, 101, 404, 505, 707, 777, 808, 2001, 2003, 2007, 2009];
/** As long as one of our own names may be. */
const LONG = 16;
/** Every part there is, for whoever wants to look them over. */
export const NAME_PARTS = { FIRST, LAST, LONE, BEFORE, AFTER } as const;

/** One name. */
export function callsign(random: () => number): string {
  const of = <T>(all: readonly T[]): T => all[Math.floor(random() * all.length)];
  for (;;) {
    const a = of(FIRST), b = of(LAST), c = of(LONE), n = of(NUMBERS), way = random();
    const name = way < 0.24 ? a + b : way < 0.38 ? `${a}${b}${n}` : way < 0.48 ? `${a}_${b}`.toLowerCase() : way < 0.56 ? (a + b).toLowerCase() : way < 0.66 ? `${b}${n}` : way < 0.72 ? `${b.toLowerCase()}_${n}`
      : way < 0.78 ? c : way < 0.85 ? `${c}${n}` : way < 0.9 ? `${c}_${of(AFTER)}` : way < 0.95 ? `${of(BEFORE)}${random() < 0.5 ? b : c}` : way < 0.98 ? `${b}_${of(AFTER)}` : `_${b}_`;
    if (name.length <= LONG) return name;
  }
}
/** A crew's worth: no two alike, no two on the same word, and none that anybody in `taken` goes by. */
export function callsigns(n: number, taken: Iterable<string>, random: () => number): string[] {
  const plain = (s: string | undefined): string => (s ?? '').toLowerCase().replace(/[^a-z]/g, ''), had = new Set([...taken].map(plain)), out: string[] = [];
  while (out.length < n) {
    const s = callsign(random), p = plain(s);
    if (had.has(p) || [...LAST, ...LONE].some((w) => p.includes(w.toLowerCase()) && out.some((o) => plain(o).includes(w.toLowerCase())))) continue;
    had.add(p); out.push(s);
  }
  return out;
}
