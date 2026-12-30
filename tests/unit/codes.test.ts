import { describe, expect, it } from 'vitest';
import { CODE, readCode } from '@dreadmates/shared';
import { Codes } from '../../server/src/codes.ts';
import { TestRoom } from './room.ts';

describe('reading a code', () => {
  it('takes small letters, spaces, dashes and a whole pasted link', () => {
    for (const s of ['KBMTX', 'kbmtx', ' kb mtx ', 'K-B-M-T-X', 'K B M T X', 'http://192.168.1.4:5173/?port=2567&room=KBMTX', 'https://play.example/?room=kbmtx&ads=1#x', 'Come aboard: http://localhost:5173/?room=KBMTX now!', 'the code is KBMTX', 'Code: KBMTX.']) expect(readCode(s), s).toBe('KBMTX');
  });
  it('finds none where there is none', () => {
    for (const s of ['', '   ', 'KBMT', 'KBMTXX', 'KBMTO', 'KBM7X', 'https://play.example/', 'https://play.example/?room=', 'http://localhost/?room=aB3dE_9xQ', 'crews', 'come aboard my ship']) expect(readCode(s), s).toBeUndefined();
  });
});

describe('giving codes', () => {
  it('uses only letters that are not mixed up, and no vowels', () => {
    for (const l of 'AEIOUYLQNV0125') expect(CODE.letters).not.toContain(l);
    const c = new Codes();
    for (let i = 0; i < 200; i++) { const code = c.give(() => false); expect(readCode(code)).toBe(code); }
  });
  it('never gives one twice at a time, however the dice fall', () => {
    let n = 0;
    // Throws the same five again and again, then others.
    const c = new Codes(() => (Math.floor(n++ / 15) % 7) / 7), all = Array.from({ length: 7 }, () => c.give(() => false));
    expect(new Set(all).size).toBe(7);
  });
  it('says how a ship stands: here, full, gone or never heard of', () => {
    let full = false;
    const c = new Codes(), code = c.give(() => full);
    expect(c.ask(code.toLowerCase())).toBe('here'); full = true; expect(c.ask(code)).toBe('full');
    c.free(code); expect(c.ask(code)).toBe('gone');
    expect(c.ask('BBBBB')).toBe('none'); expect(c.ask('../etc')).toBe('none');
    c.free('BBBBB'); expect(c.ask('BBBBB')).toBe('none');
  });
  it('gives every voyage one as its room id', () => {
    const a = new TestRoom().room.roomId, b = new TestRoom().room.roomId;
    expect(readCode(a)).toBe(a); expect(readCode(b)).toBe(b); expect(a).not.toBe(b);
  });
});
