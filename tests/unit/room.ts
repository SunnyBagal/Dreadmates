import { VoyageRoom } from '../../server/src/VoyageRoom.ts';
import type { PlayerInput } from '@dreadmates/shared';

export const DT = 1 / 60;
export const idle = (over: Partial<PlayerInput> = {}): PlayerInput => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, item: 0, aimYaw: 0, aimPitch: 0, seen: 0, ...over });

/** The real room, run by hand one step at a time with no network: the whole server, with inputs of our choosing. */
export class TestRoom {
  readonly room: any = new VoyageRoom();
  readonly sent: { type: string; m: any }[] = [];
  private queue = new Map<string, PlayerInput[]>();
  /** Milliseconds in which the server did nothing. Otherwise a test's clock is exactly its steps, however long they take. */
  lost = 0;
  constructor(options: object = {}) {
    this.room.broadcast = (type: string, m: unknown) => { this.sent.push({ type, m }); };
    this.room.onCreate({ seed: 5, foe: 0, mates: 0, ...options });
    this.room.wall = () => this.room.ran * 1000 + this.lost;
    this.room.setFixedTimestep(() => {}, 1);
    this.room.inputs = { get: (id: string) => { const q = this.queue.get(id) ?? []; this.queue.set(id, []); return q; } };
  }
  join(id: string, wants?: object): any { this.room.onJoin({ sessionId: id }, wants); return this.player(id); }
  /** Cut off without a goodbye, and back again. */
  drop(id: string): void { this.room.allowReconnection = () => Promise.reject(new Error('never came back')); this.room.onDrop({ sessionId: id }); }
  back(id: string): void { this.room.onReconnect({ sessionId: id }); }
  leave(id: string): void { this.room.onLeave({ sessionId: id }); }
  player(id: string): any { return this.room.state.players.get(id); }
  /** The jumps the browser tests use. */
  cheat(id: string, m: object): void { this.room.testCommand({ sessionId: id }, m); }
  /** One step, with everybody's hands. Anyone not named stands still. */
  step(hands: Record<string, PlayerInput> = {}): void {
    for (const id of this.room.state.players.keys()) this.queue.set(id, [hands[id] ?? idle()]);
    this.room.step(DT);
  }
  run(seconds: number, hands: Record<string, PlayerInput> = {}): void { for (let i = 0; i < seconds * 60; i++) this.step(hands); }
}
