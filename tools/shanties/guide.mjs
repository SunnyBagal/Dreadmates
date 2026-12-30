// Plays a shanty with our own band into a WAV for the singers to follow: node tools/shanties/guide.mjs <song> <out.wav>
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { wav, whole } from '../music.mjs';
import { LEAD } from '../../client/src/music/band.ts';
import { TUNES } from '../../shared/src/music.ts';
import { RATE } from '../../client/src/music/synth.ts';
const [song, out] = process.argv.slice(2), s = JSON.parse(readFileSync(new URL(`${song}.json`, import.meta.url), 'utf8'));
const m = whole(s.tune, TUNES[s.tune].parts), from = Math.round((LEAD + (s.skip ?? 0) * s.beat) * RATE), n = Math.round(s.beats * s.beat * RATE);
writeFileSync(`${out}.tmp.wav`, wav(m.l.subarray(from, from + n).map((v) => v * 1.6), m.r.subarray(from, from + n).map((v) => v * 1.6)));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${out}.tmp.wav`, '-ar', '48000', out]); execFileSync('unlink', [`${out}.tmp.wav`]);
