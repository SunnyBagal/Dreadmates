import { describe, expect, it } from 'vitest';
import { FOE_MEN, FOES, NAME_LONG, NAME_PARTS, RAIDERS, callsign, callsigns, cleanName, rng } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

/** Nothing a parent would frown at, wherever two parts meet. */
const RUDE = /a[s5]s|tit|cum|cock|dick|dic|fuk|fuc|shit|piss|pee|poo|turd|crap|damn|hell(?!o)|slut|whor|hoe|sex|xxx|anal|anus|bum|butt(?!on)|boob|nip(?!p)|rape|rapi(?!d)|nazi|kkk|fag|gay|homo|jew|jap|spic(?!y)|chink|nig|coon|kike|dyke|tran|cunt|twat|wank|arse|bitch|kill|suic|drug|weed|meth|coke|dope|drunk|isis|jihad|hitler|ss$|pedo|loli|teen|kid|69|88|420|666|1488/i;
const { FIRST, LAST, LONE, BEFORE, AFTER } = NAME_PARTS;

describe('the names raiders go by', () => {
  it('has a few hundred parts, each of them once', () => {
    for (const part of [FIRST, LAST, LONE]) expect(new Set(part).size).toBe(part.length);
    expect(FIRST.length + LAST.length + LONE.length + BEFORE.length + AFTER.length).toBeGreaterThan(300);
  });
  it('makes nothing rude where two parts meet', () => {
    const bad: string[] = [], look = (s: string): void => { if (RUDE.test(s)) bad.push(s); };
    for (const b of [...LAST, ...LONE]) { for (const a of [...FIRST, ...BEFORE]) look(a + b); for (const c of AFTER) look(`${b}_${c}`); }
    expect(bad).toEqual([]);
  });
  it('fits over a head, as ours do, and may be written there', () => {
    const r = rng(5), seen = new Set<string>();
    for (let i = 0; i < 5000; i++) { const s = callsign(r); seen.add(s); expect(s.length).toBeLessThanOrEqual(NAME_LONG); expect(cleanName(s)).toBe(s); expect(s).not.toMatch(/\s/); expect(s).not.toMatch(/(69|88|420|666)$/); }
    expect(seen.size).toBeGreaterThan(4000);
  });
  it('never gives one twice in a raid, nor one of our own', () => {
    for (let s = 0; s < 300; s++) {
      const r = rng(s), one = callsigns(4, [], r), two = callsigns(4, one, r), all = [...one, ...two].map((n) => n.toLowerCase());
      expect(new Set(all).size).toBe(8);
    }
    const ours = callsigns(1, [], rng(9))[0];
    expect(callsigns(1, [ours.toUpperCase()], rng(9))[0]).not.toBe(ours);
  });
});

describe('a raider with people aboard', () => {
  it('names her men, says how each fares, and counts none of them among us', async () => {
    const r = new TestRoom(); r.join('a', { name: 'Someone' }); r.step(); const people = r.room.state.players.size;
    r.room.battle.arrive(r.room.ship, 60); r.room.battle.arrive(r.room.ship, 70, 1, 1);
    r.step();
    const names = Array.from({ length: FOES }, (_, i) => r.room.state.foes[i].called.split(' ')).flat();
    expect(names).toHaveLength(FOES * FOE_MEN); expect(new Set(names).size).toBe(names.length);
    r.room.battle.foes[0].crew!.strike(1, RAIDERS.health / 2, 0, 0, 0, true, false); r.step();
    expect(r.room.state.foes[0].fencers[1].hp).toBeGreaterThan(30); expect(r.room.state.foes[0].fencers[1].hp).toBeLessThan(80); expect(r.room.state.foes[0].fencers[2].hp).toBe(100);
    expect(r.room.state.players.size).toBe(people);
    for (const p of r.room.state.players.values()) expect(names).not.toContain(p.name);
  });
});
