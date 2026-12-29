// What one moving player and one sailing ship cost in each update, in bytes, and what packing the numbers tighter would save.
// node tools/load/sizes.mjs
// The game's own player step and ship step drive the game's own synced classes. No server and no clock, so a busy Mac does not change it.
import { Encoder, schema, t } from '../../server/node_modules/@colyseus/schema/build/index.mjs';
import { CUTTER, DT, stepPlayer, stepShip } from '@dreadmates/shared';
import { freshShip } from '../../server/src/battle.ts';
import { PlayerSchema, ShipSchema } from '../../server/src/schema.ts';

const turn = () => t.quantized({ min: 0, max: Math.PI * 2, mode: 'wrap' }), near = () => t.quantized({ min: -32, max: 32, bits: 16 }), wide = () => t.quantized({ min: -1200, max: 1200, bits: 16 }), part = () => t.quantized({ min: -1, max: 1, bits: 8 });
/** What another player needs to draw someone: no fall speed, no held keys, and positions to a millimetre on deck. */
const LeanPlayer = schema({ x: near(), y: near(), z: near(), vx: t.quantized({ min: -16, max: 16, bits: 8 }), vz: t.quantized({ min: -16, max: 16, bits: 8 }), yaw: turn(), pitch: t.quantized({ min: -1.6, max: 1.6, bits: 8 }), station: t.uint8(), ctl: part(), ctl2: part() }, 'LeanPlayer');
/** A ship to 4 centimetres. */
const LeanShip = schema({ x: wide(), z: wide(), heading: turn(), speed: t.quantized({ min: -16, max: 16, bits: 8 }), flood: t.quantized({ min: 0, max: 2, bits: 8 }), wheel: part(), sail: part(), trim: part(), anchor: part(), pace: part() }, 'LeanShip');

/** Average bytes an update carries for a map of 100 of these, each moved by `move`, over ten seconds at 30 updates a second. */
function measure(Item, count, make, move) {
  const State = schema({ all: t.map(Item) }, `Of${count}${Item.name}`), st = new State(), items = [];
  for (let i = 0; i < count; i++) { const from = make(i), o = new Item(); items.push([o, from]); st.all.set(String(i), o); copy(o, from); }
  const e = new Encoder(st); e.encodeAll(); e.discardChanges();
  let bytes = 0;
  for (let n = 1; n <= 600; n++) {
    for (const [o, from] of items) { move(from, n); if (n % 2 === 0) copy(o, from); }
    if (n % 2) continue;
    bytes += e.encode().byteLength; e.discardChanges();
  }
  return bytes / 300 / count;
}
let fields = [];
const copy = (o, from) => { for (const k of fields) o[k] = from[k]; };
const man = (i) => ({ frame: 0, x: (i % 3) - 1, y: CUTTER.deck, z: -1, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, slot: i % 4 });
const walk = (p, n) => stepPlayer(CUTTER, p, { mx: 0, mz: 1, yaw: (n * 0.02) % 6.28, pitch: Math.sin(n * 0.02) * 0.4, buttons: 0 }, DT);
const boat = (i) => Object.assign(freshShip(), { x: i * 5 - 300, z: 200, anchor: 0, sail: 1, speed: 8, pace: 1 });
const sail = (s, n) => { s.wheel = Math.sin(n * 0.01); stepShip(CUTTER, s, n * DT, 1, DT); };
const row = (name, v) => console.log(`${name.padEnd(34)} ${v.toFixed(1).padStart(6)} bytes an update  ${(v * 30 / 1024).toFixed(2).padStart(6)} KB/s`);
fields = Object.keys(man(0)); row('One player walking, as synced now', measure(PlayerSchema, 60, man, walk));
fields = ['x', 'y', 'z', 'vx', 'vz', 'yaw', 'pitch', 'station', 'ctl', 'ctl2']; row('One player walking, packed', measure(LeanPlayer, 60, man, walk));
fields = ['x', 'z', 'heading', 'speed', 'flood', 'wheel', 'sail', 'trim', 'anchor', 'pace']; row('One ship turning, as synced now', measure(ShipSchema, 60, boat, sail)); row('One ship turning, packed', measure(LeanShip, 60, boat, sail));
