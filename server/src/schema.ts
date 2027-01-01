import { schema, t, type SchemaType } from '@colyseus/schema';
import { LAIR } from '@dreadmates/shared';

export const PlayerSchema = schema({
  slot: t.uint8(),
  frame: t.uint16(),
  x: t.float32(), y: t.float32(), z: t.float32(),
  vx: t.float32(), vy: t.float32(), vz: t.float32(),
  grounded: t.boolean(),
  station: t.uint8(),
  ctl: t.float32(), ctl2: t.float32(),
  held: t.uint8(),
  /** What is in their arms: one of LOAD. */
  load: t.uint8(),
  /** As fine as the input they come from, so nothing is lost and prediction still agrees to the last bit. */
  yaw: t.quantized({ min: 0, max: Math.PI * 2, mode: 'wrap' }), pitch: t.quantized({ min: -1.6, max: 1.6, bits: 16 }),
  /** Weapons. See `Arms` in the shared rules. */
  item: t.uint8(), pistol: t.uint8(), rifle: t.uint8(), wait: t.uint8(), charge: t.uint8(), blows: t.uint8(), guard: t.uint8(), cut: t.uint8(),
  /** The hero's ability. See `Able` in the shared rules. */
  cool: t.uint16(), beat: t.uint8(), knack: t.uint16(), hook: t.uint8(), ax: t.float32(), ay: t.float32(), az: t.float32(), rope: t.float32(), gust: t.uint8(), daze: t.uint8(),
  /** Who they are: one of HERO, the name over their head, and whether the server plays them. */
  hero: t.uint8(), name: t.string(), bot: t.boolean(),
}, 'Player');
export type PlayerSchema = SchemaType<typeof PlayerSchema>;

export const ShipSchema = schema({
  x: t.float32(), z: t.float32(), heading: t.float32(), speed: t.float32(), flood: t.float32(),
  wheel: t.float32(), sail: t.float32(), trim: t.float32(), anchor: t.float32(), pace: t.float32(),
  /** What is being done to her: bits of PLIGHT. */
  plight: t.uint8(),
}, 'Ship');
export type ShipSchema = SchemaType<typeof ShipSchema>;

/** Damage below deck. The slots are fixed; only `open` ones leak. */
export const HoleSchema = schema({
  x: t.float32(), y: t.float32(), z: t.float32(),
  open: t.boolean(),
  /** How far along the repair is, 0 to 1. */
  mend: t.float32(),
  /** 1 is what a cannonball usually makes. A bigger hole lets in more water and costs more hull. */
  size: t.float32(),
}, 'Hole');
export type HoleSchema = SchemaType<typeof HoleSchema>;

/** What a player is only sent when they could see it. `veil.ts` decides. Unsent, a raider and the guardians are missing, and a loot slot reads as empty. */
export const SEEN = { FOE: 1, GUARDS: 2, AFLOAT: 4 } as const;
/** One thing worth having. See `Loot` in the shared rules. */
export const LootSchema = schema({
  kind: t.uint8().view(SEEN.AFLOAT), frame: t.uint16(),
  x: t.float32().view(SEEN.AFLOAT), y: t.float32(), z: t.float32().view(SEEN.AFLOAT), yaw: t.float32(),
  by: t.uint8(), deep: t.boolean(), work: t.float32(), kept: t.boolean(),
}, 'Loot');
export type LootSchema = SchemaType<typeof LootSchema>;

/** One link of a current that Nix leaves. See `Flow` in the shared rules. */
export const FlowSchema = schema({
  on: t.uint8(), x: t.float32(), y: t.float32(), z: t.float32(), dx: t.float32(), dy: t.float32(), dz: t.float32(),
}, 'Flow');
export type FlowSchema = SchemaType<typeof FlowSchema>;

/** One guardian of the black island. See `GUARD` and `ACT` in the shared rules. Asleep, it sends nothing. */
export const GuardSchema = schema({
  kind: t.uint8(), act: t.uint8(),
  x: t.quantized({ min: LAIR.x - 80, max: LAIR.x + 80, bits: 16 }), z: t.quantized({ min: LAIR.z - 80, max: LAIR.z + 80, bits: 16 }),
  yaw: t.quantized({ min: 0, max: Math.PI * 2, mode: 'wrap' }),
  /** How much of it is left, 0 to 1. */
  hp: t.quantized({ min: 0, max: 1, bits: 8 }),
  /** Counts the acts it has begun, so that the same blow twice running is two. Then which part of the fight he is in, 0 to 2. */
  nth: t.uint8(), part: t.uint8(),
  /** Hundredths of a second this warning is drawn out, and tenths of a metre: how far this leap goes, or how much chain is out. */
  hold: t.uint8(), out: t.uint8(),
  /** What draws people to it. See `TUG` in the shared rules. */
  wind: t.uint8(),
  /** What is being done to it: bits of PLIGHT. */
  plight: t.uint8(),
}, 'Guard');
export type GuardSchema = SchemaType<typeof GuardSchema>;
/** A shark. See `SHARK` in the shared rules. `y` is measured as a swimmer's is. While none is about, nothing is sent. */
export const SharkSchema = schema({
  act: t.uint8(), x: t.float32(), y: t.float32(), z: t.float32(),
  yaw: t.quantized({ min: 0, max: Math.PI * 2, mode: 'wrap' }), pitch: t.quantized({ min: -1.2, max: 1.2, bits: 8 }), hp: t.quantized({ min: 0, max: 1, bits: 8 }),
}, 'Shark');
export type SharkSchema = SchemaType<typeof SharkSchema>;
/** One of the raider's crew once he has left his post to fight, in her own space. At his post `loose` is false, and nothing is sent. */
export const ManSchema = schema({
  loose: t.boolean(),
  /** Far beyond her rail, for whoever leaps or swims between two ships that lie apart is reckoned in the space of the one he is bound for, and at that distance her heel lifts or sinks him by metres. Steps of 3 mm at the most. */
  x: t.quantized({ min: -100, max: 100, bits: 16 }), y: t.quantized({ min: -50, max: 50, bits: 16 }), z: t.quantized({ min: -100, max: 100, bits: 16 }),
  yaw: t.quantized({ min: 0, max: Math.PI * 2, mode: 'wrap' }),
  /** Whether his cutlass is out, how many strokes he has begun and which the last one was, and whether his guard is up. */
  armed: t.boolean(), blows: t.uint8(), cut: t.uint8(), guard: t.boolean(), /** 1 hammering at her side, 2 at the pump, 3 the captain with a musket, 4 levelling it. */ work: t.uint8(),
  /** On our deck, and placed in our ship's space. */
  over: t.boolean(),
  /** How much of him is left, in hundredths. */
  hp: t.uint8(),
  /** What is being done to him: bits of PLIGHT. */
  plight: t.uint8(),
}, 'Man');
export type ManSchema = SchemaType<typeof ManSchema>;
/** What stands in the world by somebody's ability. See `Work` in the shared rules. The slots are fixed, and an empty one has no `kind`. */
export const WorkSchema = schema({
  kind: t.uint8(), slot: t.uint8(), frame: t.uint16(), x: t.float32(), y: t.float32(), z: t.float32(), yaw: t.float32(), n: t.uint8(), from: t.float64(), until: t.float64(),
}, 'Work');
export type WorkSchema = SchemaType<typeof WorkSchema>;
/** The ultimate being called or running. See `Calling` in the shared rules. `hero` is 0 while there is none. */
export const CallingSchema = schema({ hero: t.uint8(), slot: t.uint8(), at: t.float64(), until: t.float64() }, 'Calling');
export type CallingSchema = SchemaType<typeof CallingSchema>;

export const FrontSchema = schema({ from: t.float64(), dir: t.float32(), holds: t.float32() }, 'Front');
export type FrontSchema = SchemaType<typeof FrontSchema>;
/** The great wave. See `Swell` in the shared rules. `from` is 0 until one has been called. */
export const SwellSchema = schema({ from: t.float64(), x: t.float32(), z: t.float32(), dir: t.float32() }, 'Swell');
export type SwellSchema = SchemaType<typeof SwellSchema>;
/** See `Tornado` in the shared rules. `from` is 0 while there is none. */
export const TornadoSchema = schema({ from: t.float64(), until: t.float64(), x: t.float32(), z: t.float32(), at: t.float64(), vx: t.float32(), vz: t.float32(), held: t.uint8(), since: t.float64(), out: t.float32(), turn: t.float32() }, 'Tornado');
export type TornadoSchema = SchemaType<typeof TornadoSchema>;
/** Nix's whirlpool. See `Maw` in the shared rules. */
export const MawSchema = schema({ from: t.float64(), x: t.float32(), z: t.float32() }, 'Maw');
export type MawSchema = SchemaType<typeof MawSchema>;
/** One raider. Where she is and how she fares is only sent to those who could see her. */
export const FoeSchema = schema({
  /** 0 not there, 1 sailing, 2 going down, 3 she has struck her colours to us. */
  is: t.uint8(),
  /** Taken, and one of us has had a hand on her wheel, her guns or her sail since: she is sailed as ours, and floats for as long as she is kept. */
  ours: t.boolean(),
  ship: t.ref(ShipSchema).view(SEEN.FOE),
  /** How sound her timbers are, as ours. */
  hull: t.float32().view(SEEN.FOE),
  /** Her crew on deck. See `MEN` in the shared rules. */
  men: t.uint16(),
  /** What her captain is up to. See `packTrick` in the shared rules. */
  trick: t.uint8(),
  /** The heroes her men play, and what they are at. See `packAces`. */
  aces: t.uint32(),
  /** What her men call themselves, the captain first, with a space between. They are nobody's crew: no list of people ever reads this. */
  called: t.string().view(SEEN.FOE),
  fencers: t.array(ManSchema).view(SEEN.FOE),
}, 'Foe');
export type FoeSchema = SchemaType<typeof FoeSchema>;
export const VoyageState = schema({
  /** Simulated seconds. Waves, ship and crew are all drawn against this one clock. */
  t: t.float64(),
  storm: t.float32(),
  /** The storm that is on its way or about. See `Front` in the shared rules. */
  front: FrontSchema,
  swell: SwellSchema,
  maw: MawSchema,
  tornado: TornadoSchema,
  /** Which ship this crew sails. The captain can change her at a pier. */
  level: t.uint8(),
  /** The ship that waits for them at the next pier, by her level. 0 for none. */
  next: t.uint8(),
  ship: ShipSchema,
  /** The raiders: always `FOES` places, most of them empty. */
  foes: t.array(FoeSchema),
  /** The raider the crew's guns are to go for, plus one. 0 for none marked. */
  mark: t.uint8(),
  /** How near Bo is to bring us to her: one of NIGH. */
  nigh: t.uint8(),
  holes: t.array(HoleSchema),
  /** How sound her timbers are, 0 to 1. Holes wear it down, a patch alone does not bring it back, planks do. */
  hull: t.float32(),
  /** Repair planks in the ship's store. */
  planks: t.uint8(),
  /** How far along the next new plank is, 0 to 1. */
  repair: t.float32(),
  /** The captain's crew slot, plus one. 0 for nobody yet. */
  captain: t.uint8(),
  /** The crew's flag, as short text. Only the flag's own module reads it. */
  flag: t.string(),
  /** Health by crew slot. Kept off the player so that being hurt never disturbs prediction. */
  hp: t.array('uint8'),
  /** What each crew slot's hands are busy with: 0 nothing, 1 digging, 2 hauling, 3 eating. */
  busy: t.array('uint8'),
  /** Breath left by crew slot, in hundredths. Only what is below full matters to anyone. */
  breath: t.array('uint8'),
  loot: t.array(LootSchema),
  /** What each island turned out to hold, and how much of it is left there. 0 until one of the crew has been ashore. See `richly` in the shared rules. */
  riches: t.array('uint8'),
  flows: t.array(FlowSchema),
  works: t.array(WorkSchema),
  /** By crew slot: what the server has laid on them for a while (bits of BOON), and how full their ultimate is, 0 to 100. */
  boons: t.array('uint8'), ults: t.array('uint8'),
  /** By slot, for the mates: the order each still stands under (one of ORDER), and what each is about (one of HELM). */
  told: t.array('uint8'), doing: t.array('uint8'),
  calling: CallingSchema,
  /** The crew's shared purse and larder, how many chests they have sold, and which spot this map marks. */
  gold: t.uint32(), food: t.uint8(), voyage: t.uint8(), site: t.uint8(),
  /** How many of each thing the trader has left, and whether this crew may sail the Brig. See `WARES`. */
  stock: t.array('uint8'), /** The ships the crew have bought: a bit for each one's level. */ fleet: t.uint8(),
  /** What the ship is about, as far as the mates decide it: one of HELM. */
  mate: t.uint8(),
  /** The island he is bound for, plus one. 0 for none. */
  bound: t.uint8(),
  /** The place on the open sea he is bound for instead, as shown on the chart. Both 0 for none. */
  toX: t.int16(), toZ: t.int16(),
  /** Only sent to those near enough to the black island. */
  guards: t.array(GuardSchema).view(SEEN.GUARDS),
  sharks: t.array(SharkSchema),
  /** Has this crew been close enough to the black island to know it again? */
  lair: t.boolean(),
  /** What the band plays: `tune` (one of TUNE) begins at `tuneAt` on the shared clock and whatever came before it stops there. `take` counts how often this tune has been played, so that its singings take turns. `danger` is how fierce the battle music is, 0 to 200. */
  tune: t.uint8(), tuneAt: t.float64(), take: t.uint8(), danger: t.uint8(),
  players: t.map(PlayerSchema),
}, 'Voyage');
export type VoyageState = SchemaType<typeof VoyageState>;

export const InputSchema = schema({
  mx: t.int8(), mz: t.int8(),
  yaw: t.quantized({ min: 0, max: Math.PI * 2, mode: 'wrap' }),
  pitch: t.quantized({ min: -1.6, max: 1.6, bits: 16 }),
  buttons: t.uint8(),
  item: t.uint8(),
  /** See HANDS in the shared rules. */
  hands: t.uint8(),
  aimYaw: t.quantized({ min: 0, max: Math.PI * 2, mode: 'wrap' }),
  aimPitch: t.quantized({ min: -1.6, max: 1.6, bits: 16 }),
  seen: t.uint16(),
}, 'Input');
export type InputSchema = SchemaType<typeof InputSchema>;
