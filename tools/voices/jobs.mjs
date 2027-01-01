// Lists what is to be spoken, for speak.py: node tools/voices/jobs.mjs <refs|shouts|screams|lines> <out.json> [seeds, 1-4] [who,who]
// refs: each pirate talking. shouts: the same pirate calling across the deck. screams: the ultimates. lines: everything else, gone on with in the voices of chosen.json's refs.
import { readFileSync, writeFileSync } from 'node:fs';
const [what, out, span = '1-4', names] = process.argv.slice(2), here = new URL('.', import.meta.url).pathname, read = (f) => JSON.parse(readFileSync(here + f, 'utf8'));
const cast = read('cast.json'), [a, b] = span.split('-').map(Number), seeds = Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i), jobs = [];
const FULL = 'Shouting at full volume, urgently, across the deck of a ship in a storm, loud, breathless and strained, never calm.';
const CALL = 'Captain! Captain, over here! There she is, right there! All hands, quickly, come on! Man the guns!';
for (const [who, c] of Object.entries(cast)) {
  if (names && !names.split(',').includes(who)) continue;
  const add = (name, text, seed, more) => jobs.push({ name, text, seed: seed * 101 + c.hero, ...more });
  if (what === 'refs') for (const s of seeds) add(`${who}-ref-0-${s}`, c.says, s, { instruct: c.voice, max: 220 });
  if (what === 'shouts') for (const s of seeds) add(`${who}-shout-0-${s}`, CALL, s, { instruct: `${c.voice} ${c.call ?? FULL}`, max: 160 });
  if (what === 'screams') for (const [i, line] of ['ult', 'foe'].entries()) if (c.lines[line]) for (const s of seeds) {
    // Every other take is written with the vowel held, which is how one is made to hold it.
    const text = s % 2 ? c.lines[line][0].toUpperCase() : c.held[i];
    add(`${who}-${line}-0-${s}`, text, s, { want: c.lines[line][0], max: 70, instruct: `${c.voice} Now screaming at the very top of the lungs: ${c.cry}. ${line === 'foe' ? 'Full of hatred and menace. ' : ''}Extremely loud, raw and strained, the voice breaking, heard across a sea battle.` });
  }
  if (what === 'lines') {
    const base = `${process.env.HOME}/dreadmates-speech`, { ref, shout } = read('chosen.json').refs[who];
    for (const [line, texts] of Object.entries(c.lines)) if (line !== 'ult' && line !== 'foe') for (const [i, text] of texts.entries()) for (const s of seeds) {
      const calm = ['pick', 'thanks', 'chest'].includes(line), from = calm ? ref : shout;
      add(`${who}-${line}-${i}-${s}`, text, s, { ref: `${base}/voices/${from}.wav`, ref_text: calm ? c.says : CALL, max: 70 });
    }
  }
}
writeFileSync(out, JSON.stringify(jobs)); console.log(`${jobs.length} takes`);
