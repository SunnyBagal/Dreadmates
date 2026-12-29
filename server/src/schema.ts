import { schema, t, type SchemaType } from '@colyseus/schema';

export const PlayerSchema = schema({
  slot: t.uint8(),
  frame: t.uint16(),
  x: t.float32(), y: t.float32(), z: t.float32(),
  vx: t.float32(), vy: t.float32(), vz: t.float32(),
  grounded: t.boolean(),
  station: t.uint8(),
  ctl: t.float32(), ctl2: t.float32(),
  held: t.uint8(),
  yaw: t.float32(), pitch: t.float32(),
}, 'Player');
export type PlayerSchema = SchemaType<typeof PlayerSchema>;

export const ShipSchema = schema({
  x: t.float32(), z: t.float32(), heading: t.float32(), speed: t.float32(), flood: t.float32(),
  wheel: t.float32(), sail: t.float32(), trim: t.float32(), anchor: t.float32(), pace: t.float32(),
}, 'Ship');
export type ShipSchema = SchemaType<typeof ShipSchema>;

export const VoyageState = schema({
  /** Simulated seconds. Waves, ship and crew are all drawn against this one clock. */
  t: t.float64(),
  storm: t.float32(),
  /** Which ship this crew sails. Fixed for the voyage. */
  level: t.uint8(),
  ship: ShipSchema,
  players: t.map(PlayerSchema),
}, 'Voyage');
export type VoyageState = SchemaType<typeof VoyageState>;

export const InputSchema = schema({
  mx: t.int8(), mz: t.int8(),
  yaw: t.quantized({ min: 0, max: Math.PI * 2, mode: 'wrap' }),
  pitch: t.quantized({ min: -1.6, max: 1.6, bits: 8 }),
  buttons: t.uint8(),
}, 'Input');
export type InputSchema = SchemaType<typeof InputSchema>;
