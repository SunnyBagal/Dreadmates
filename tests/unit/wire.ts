// @ts-expect-error Node wants the very file, and there are no types beside it.
import { Reflection } from '../../server/node_modules/@colyseus/schema/build/index.mjs';
import { TestRoom, idle } from './room.ts';
import type { PlayerInput } from '@dreadmates/shared';

/** One player's end of the line: what was sent to them, read back by the real decoder. */
export class Ear {
  state: any; bytes = 0;
  private decoder: any;
  readonly client: any;
  constructor(wire: Wire, id: string) {
    this.client = { sessionId: id, id, state: 0, send() {}, enqueueRaw() {}, raw: (d: Uint8Array) => { if ((d[0] & 31) === 15 && this.client.state === 1) { this.bytes += d.length; this.read(d); } } };
    void wire;
  }
  /** The raider, if we have been told where she is. */
  get foe(): any { const s = this.state.foes[0]?.ship; return s?.x === undefined ? undefined : s; }
  /** Past the code and the clock reading. */
  private read(d: Uint8Array): void { const b = d.slice(d[0] & 224 ? 9 : 1); if (b.length) this.decoder.decode(b); }
  /** The whole state, as someone gets it on joining or coming back. */
  welcome(room: any): void {
    // As the game's own client does it: the shapes come over the line too.
    this.decoder = Reflection.decode(room._serializer.handshake()); this.state = this.decoder.state;
    this.read(room._serializer.getFullState(this.client, { sNow: 0 }));
    this.client.state = 1;
  }
}

/** The test room with real updates: everything is written by the real encoder for each player and read back by the real decoder. */
export class Wire extends TestRoom {
  readonly ears = new Map<string, Ear>();
  private n = 0;
  constructor(options: object = {}) { super(options); this.room.__init(); this.room.patchRate = null; }
  override join(id: string): any {
    const e = this.plug(id);
    this.room.onJoin(e.client);
    e.welcome(this.room);
    return this.player(id);
  }
  /** Their player stays; only the connection is new. */
  comeBack(id: string): Ear { this.unplug(id); const e = this.plug(id); e.welcome(this.room); return e; }
  unplug(id: string): void { const e = this.ears.get(id)!; e.client.state = 2; this.room.clients.delete(e.client); this.ears.delete(id); }
  private plug(id: string): Ear { const e = new Ear(this, id); this.ears.set(id, e); this.room.clients.push(e.client); return e; }
  /** A message, as their page would send it. */
  say(id: string, type: string, m: unknown): void { this.room.onMessageEvents.emit(type, this.ears.get(id)!.client, m); }
  override step(hands: Record<string, PlayerInput> = {}): void { super.step(hands); if (++this.n % 2 === 0) this.room.broadcastPatch(); }
}
export { idle };
