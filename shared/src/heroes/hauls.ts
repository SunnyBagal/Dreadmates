/** Rook's hook on a man: how far it reaches him, how close to the crosshair he must be, what it does, how fast it drags him, and how much health he must have lost before he goes clean over the side. */
export const GAFF = { reach: 22, cone: 0.11, harm: 25, drag: 10, seconds: 0.5, spent: 0.7 } as const;
/** Landing boots first: how near, what it does, how hard it shoves. And how near a man must stand to cut the line, and seconds he takes. */
export const BOOTS = { reach: 3, harm: 30, shove: 8, cutter: 2.3, cut: 0.75 } as const;
/** All Aboard: how far the lines carry, how fast they haul her in, the water left between the two, seconds a line takes to cut, and how fast we go with her in tow. */
export const LINES = { reach: 75, haul: 17, gap: 0.7, cut: 1.8, tow: 3, at: [-3, 0, 3], stagger: 1 } as const;
/**
 * The whirlpool, beyond what the sea does (`MAW`): how far off a raider it can be opened, how far off her beam its eye is (`skew` more on her left and less on her right: the water runs one way round, and one side would be easier to leave), and seconds of her way ahead. How near the eye there is
 * no getting out, seconds before it closes on her, how much of its pull she is spared with way on and her helm hard over, water that comes over her side each second, how fast she is spat out, and how much water that costs her at once. Ours takes `ours` a second, whatever her size, for her pumps are no use while she is in it: a fifth of her hold in a full ride, and never enough to founder her: `most`.
 */
export const DEVIL = { reach: 90, off: 18, skew: -1, lead: 2.3, grip: 18, slack: 1.7, fights: 0.65, water: 0.032, ours: 0.024, spit: 13, hurt: 0.1, most: 0.95 } as const;
/** Nix out of the water on to a deck: how near, what it does, how hard. And what the current does for a ship: how near she must be to it, how much faster than her best, how quickly, and with a bulwark up. */
export const SPLASH = { reach: 3.4, harm: 22, shove: 9, /** Out of a spout there is more sea in it: how near then, and seconds that men lie flat. */ wider: 4.6, flat: 1.6 } as const;
export const RACE = { wide: 5, best: 1.35, surf: 1.65, gather: 1.6, shove: 3.5, ram: 7, holes: 0.6 } as const;
/** The bulwark: balls it takes, how high it stands over the deck; and the one ashore, in front of you: how far, how wide, and how many blows. */
export const OAK = { balls: 7, high: 2.3, ahead: 2, half: 2.4, blows: 2, fall: 40, flat: 3 } as const;
/** The posts the one ashore is made of, for whatever has to go round it or is stopped by it. `x z` is its middle and `yaw` the way it faces. */
export const oakPosts = (x: number, z: number, yaw: number): { x: number; z: number; r: number }[] => [-2, -1, 0, 1, 2].map((k) => ({ x: x + Math.cos(yaw) * k / 2 * OAK.half, z: z - Math.sin(yaw) * k / 2 * OAK.half, r: 0.5 }));
/** Not Today: how fast the water is thrown out of her, how dry she gets, and what share of the holes she was spared open afterwards. */
export const SPARE = { drain: 0.22, dry: 0.3, due: 0.5 } as const;
