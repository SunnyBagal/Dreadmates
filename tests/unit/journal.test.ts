import { expect, test } from 'vitest';
import { Journal } from '../../server/src/journal.ts';
// @ts-expect-error A plain script.
import { gate, read } from '../../tools/evening.mjs';
import { BTN } from '@dreadmates/shared';
import { HERO, WORK, packAces } from '@dreadmates/shared';
import { Feel } from '../../client/src/feel.ts';
import { TestRoom, idle } from './room.ts';

/** A room whose journal writes here. */
function logged(options: object = {}): { r: TestRoom; lines: string[]; voyage: () => any } {
  const lines: string[] = [], r = new TestRoom(options);
  r.room.journal = new Journal((l) => { lines.push(l); });
  r.room.journal.begin(4);
  return { r, lines, voyage: () => read(lines.join('\n'))[0] };
}

test('a voyage is written down without names, addresses or anything typed', () => {
  const { r, lines, voyage } = logged();
  r.join('session-one', { hero: 7, name: 'Margaret' }); r.join('session-two', { hero: 1, name: 'Bartholomew' });
  r.room.crew.rename('session-one', 'Maggie');
  r.cheat('session-one', { gold: 0, hurt: 100 });
  r.run(1);
  r.leave('session-two');
  r.room.onDispose();
  const text = lines.join('\n'), v = voyage();
  expect(text).not.toMatch(/margaret|maggie|barthol|session/i);
  expect(v).toMatchObject({ ship: 4, ended: true, most: 2 });
  expect(v.friends.map((p: any) => [p.p, p.heroes, p.down])).toEqual([['A', [7], 1], ['B', [1], 0]]);
});

test('a power is counted for the friend who used it, and not for a mate', () => {
  const { r, voyage } = logged({ mates: 1 });
  r.join('a', { hero: 7, team: [1, 2] });
  r.room.jot('q', r.player('a').slot);
  for (const p of r.room.state.players.values()) if (p.bot) r.room.jot('q', p.slot);
  r.room.tell('ult', { k: 'warn', slot: r.player('a').slot }); r.room.tell('ult', { k: 'on', slot: r.player('a').slot });
  expect(voyage().friends).toHaveLength(1);
  expect(voyage().friends[0]).toMatchObject({ q: 1, ult: 1 });
});

test.each([['Rook on deck, into the rigging', 1, false, 1], ['Rook in the open sea, at nothing', 1, true, 0], ['Saffron on deck', 7, false, 1]])('Q counts once it has come to something: %s', (_, hero, swims, uses) => {
  const { r, voyage } = logged();
  r.join('a', { hero }); if (swims) r.cheat('a', { water: [300, 0, 300] }); r.run(1);
  r.step({ a: idle({ buttons: BTN.ABILITY, pitch: 1.4, aimPitch: 1.4 }) }); r.run(0.5);
  expect(voyage().friends[0].q).toBe(uses);
});

test('sinkings, raids and sales are counted, and a lost line is told from a goodbye', () => {
  const { r, voyage } = logged();
  r.join('a'); r.join('b');
  r.cheat('a', { foe: { far: 200 } }); r.run(0.1);
  r.room.tell('news', 'tight');
  r.room.tell('sold', { kind: 1, gold: 250 }); r.room.tell('sold', { kind: 0, n: 3, gold: 90 });
  r.cheat('a', { flood: 1.95 }); r.run(3);
  r.room.allowReconnection = () => Promise.resolve();
  r.room.onDrop({ sessionId: 'b' }); r.back('b');
  const v = voyage();
  expect(v.news).toMatchObject({ 'foe-sighted': 1, sunk: 1, 'new-ship': 1 });
  expect(v.news.tight).toBeUndefined();
  expect(v).toMatchObject({ chests: 1, sales: 4, gold: 340, ended: false });
  expect(v.friends[1]).toMatchObject({ drops: 1, returns: 1, here: true });
});

test('nonsense from a page stays out of the log, and nobody can fill the disk', () => {
  const lines: string[] = [], j = new Journal((l) => { lines.push(l); });
  for (const m of [null, 'x', { p95: 'fast' }, { p95: -1, name: 'Margaret' }]) j.feel('a', m);
  expect(lines).toEqual([]);
  j.feel('b', { p95: 16.666, name: 'Margaret' }); j.feel('b', { p95: 17 });
  expect(lines.map((l) => { const { p95, name } = JSON.parse(l); return [p95, name]; })).toEqual([[16.7, undefined]]);
  for (let i = 0; i < 1e4; i++) j.note('q');
  expect(lines.length).toBeLessThan(6000);
});

test('a log cut off in the middle of a line is still read, and the gate is judged only on what was seen', () => {
  const line = (o: object) => JSON.stringify({ v: 'x', m: 0, ...o });
  const text = [line({ e: 'begin', at: 'now', ship: 4 }), line({ e: 'join', p: 'A', hero: 1 }), line({ m: 6, e: 'feel', p: 'A', p95: 16.7, storm: 0, start: 14 }), '{"v":"x","m":7,"e":"q'].join('\n');
  const said = gate(read(text));
  expect(said[0]).toContain('?');
  expect(said[1]).toContain('yes');
  expect(said[2]).toContain('yes');
  expect(said[3]).toContain('NO');
});

test('a picture that stands still is told at once, with the powers of both ships by our own word', () => {
  const { r, lines } = logged();
  r.join('a', { hero: HERO.SMOKE }); r.run(0.1);
  const st = r.room.state;
  st.calling.hero = HERO.SMOKE; st.works[0].kind = WORK.FOG; st.foes[0].aces = packAces([HERO.GALE, HERO.EMBER], 2, 1, true);
  r.room.journal.halt('a', { ms: 216.66, own: 1.52, open: 26.1, hid: 0, foes: 'Margaret' }, () => r.room.powers());
  expect(JSON.parse(lines.at(-1)!)).toMatchObject({ e: 'halt', p: 'A', ms: 216.7, own: 1.5, open: 26.1, hid: 0, ult: HERO.SMOKE, works: [WORK.FOG], foes: [[HERO.EMBER, 1]] });
  // A page that halts all the time, or says so, does not fill the log.
  for (let i = 0; i < 500; i++) r.room.journal.halt('a', { ms: 300 }, () => ({}));
  r.room.journal.halt('b', { ms: 'long' }, () => ({}));
  expect(lines.filter((l) => l.includes('"halt"'))).toHaveLength(10);
});

test('the page tells only of long frames, how much was our own code, and whether it had been put away', () => {
  const sent: [string, any][] = [], net = { ping: 40, room: { send: (k: string, m: object) => sent.push([k, m]) } } as any, f = new Feel();
  for (let i = 0; i < 100; i++) f.frame(8.3, 2, net, 1, 0);
  expect(sent).toEqual([]);
  f.frame(8.3, 90, net, 1, 0); f.frame(120, 2, net, 1, 0);
  f.hidden(); f.frame(5000, 2, net, 1, 0); f.frame(130, 2, net, 1, 0);
  expect(sent.map(([k, m]) => [k, m.ms, m.own, m.hid])).toEqual([['halt', 120, 90, 0], ['halt', 5000, 2, 1], ['halt', 130, 2, 0]]);
  for (let i = 0; i < 100; i++) f.frame(300, 2, net, 1, 0);
  expect(sent.filter(([k]) => k === 'halt')).toHaveLength(10);
});
