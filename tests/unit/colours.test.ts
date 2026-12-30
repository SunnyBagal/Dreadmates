import { expect, test } from 'vitest';
import { DEFAULT_FLAG, RAIDER_FLAGS } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

const [A, B] = RAIDER_FLAGS;
/** The room keeps its message handlers to itself, so note them as they are made. */
function room(options: object = {}): { r: TestRoom; send: (id: string, v: unknown) => void } {
  const on = new Map<string, (c: object, v: unknown) => void>();
  class Heard extends TestRoom {}
  const proto = Object.getPrototypeOf(new TestRoom().room), was = proto.onMessage;
  proto.onMessage = function (type: string, f: never) { on.set(type, f); return () => {}; };
  try { const r = new Heard(options); return { r, send: (id, v) => { on.get('flag')!({ sessionId: id }, v); r.run(1); } }; }
  finally { proto.onMessage = was; }
}

test('a ship sets out under the flag she was given, or a plain default', () => {
  expect(room().r.room.state.flag).toBe(DEFAULT_FLAG);
  expect(room({ flag: A }).r.room.state.flag).toBe(A);
  for (const flag of ['<b>', 7, null, { length: 3 }, 'x'.repeat(1e6)]) expect(room({ flag }).r.room.state.flag).toBe(DEFAULT_FLAG);
});

test('only the captain changes the flag, and only to a flag', () => {
  const { r, send } = room(), st = r.room.state;
  r.join('a'); r.join('b'); r.run(1);
  // The first aboard is the captain.
  send('b', A); expect(st.flag).toBe(DEFAULT_FLAG);
  send('nobody', A); expect(st.flag).toBe(DEFAULT_FLAG);
  send('a', A); expect(st.flag).toBe(A);
  for (const bad of [undefined, null, '', 4, [], {}, `${B} `, B.replace(':', ':<script>')]) { send('a', bad); expect(st.flag).toBe(A); }
  r.room.crew.handOver('a', 1);
  send('a', B); expect(st.flag).toBe(A);
  send('b', B); expect(st.flag).toBe(B);
  r.leave('b');
  send('b', A); expect(st.flag).toBe(B);
  send('a', A); expect(st.flag).toBe(A);
});

test('another ship flies the same flag', () => {
  const { r, send } = room(), st = r.room.state;
  r.join('a'); r.run(1);
  send('a', A);
  r.room.refit(2);
  expect(st.level).toBe(2); expect(st.flag).toBe(A);
});

test('a flood of flags changes it once', () => {
  const { r, send } = room(), st = r.room.state;
  r.join('a'); r.run(1);
  send('a', A);
  r.run = () => {};
  send('a', B); expect(st.flag).toBe(B);
  for (let i = 0; i < 50; i++) send('a', i % 2 ? A : DEFAULT_FLAG);
  expect(st.flag).toBe(B);
});
