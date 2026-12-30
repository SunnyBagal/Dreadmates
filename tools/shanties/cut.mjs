// Cuts a finished song into the parts the game plays: node tools/shanties/cut.mjs <song> <which singing of it: 1, 2...> <mix.wav> [loudness in LUFS, -19] [folder, the game's own]
// Each part overlaps the next by 60 ms, one fading as the other rises, so that laid end to end they are the song again.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LEAD } from '../../client/src/music/band.ts';
import { TUNES, partOf } from '../../shared/src/music.ts';
const [song, which, mix, loud = '-19', to = fileURLToPath(new URL('../../client/public/songs/', import.meta.url))] = process.argv.slice(2), { tune } = JSON.parse(readFileSync(new URL(`${song}.json`, import.meta.url), 'utf8'));
const out = to.replace(/\/?$/, '/'), long = partOf(tune), n = TUNES[tune].parts, X = 0.03;
mkdirSync(out, { recursive: true });
const is = Number(/I:\s+(-[\d.]+) LUFS\s+Threshold/.exec(spawnSync('ffmpeg', ['-hide_banner', '-i', mix, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.split('Summary')[1])[1]);
let all = 0;
for (let k = 0; k < n; k++) {
  const last = k === n - 1, from = k * long, len = long + (last ? 2 : X);
  // Silence for the lead, then the part: `adelay` keeps the first beat exactly LEAD in, whatever comes before it.
  const cut = k ? `atrim=${from - X}:${from + len},asetpts=PTS-STARTPTS,afade=t=in:d=${2 * X}:curve=tri,adelay=${(LEAD - X) * 1000}:all=1` : `atrim=0:${len},asetpts=PTS-STARTPTS,adelay=${LEAD * 1000}:all=1`;
  const end = last ? '' : `,afade=t=out:st=${LEAD + long - X}:d=${2 * X}:curve=tri`, file = `${out}${song}-${which}-${k}.mp3`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mix, '-af', `volume=${Number(loud) - is}dB,${cut}${end},asetpts=N/SR/TB`, '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '112k', '-map_metadata', '-1', file]);
  all += statSync(file).size;
}
console.log(`${song} ${which}: ${n} parts, ${(all / 1e6).toFixed(2)} MB, was ${is} LUFS`);
