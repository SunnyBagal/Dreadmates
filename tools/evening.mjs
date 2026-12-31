// Reads the log of a playtest and says how the evening went: node tools/evening.mjs [logs/voyages.jsonl] [--story]
// Friends are A, B, C in the order they came aboard. The log knows no names.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const HEROES = ['', 'Rook', 'Ember', 'Nix', 'Tully', 'Gale', 'Silk', 'Saffron', 'Juno', 'Marlow', 'Smoke'], SHIPS = { 1: 'Cutter', 2: 'Brig', 3: 'Galleon', 4: 'Sloop' }, CHEST = 1;
const hero = (n) => HEROES[n] ?? `hero ${n}`, min = (m) => `${m.toFixed(1)} min`, worst = (a, q) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];

/** What the lines say, voyage by voyage. A line cut short when the machine went down is passed over. */
export function read(text) {
  const all = new Map();
  for (const line of text.split('\n')) {
    let o; try { o = JSON.parse(line); } catch { continue; }
    if (!o?.v || typeof o.m !== 'number') continue;
    let v = all.get(o.v);
    if (!v) all.set(o.v, v = { id: o.v, at: '', ship: 0, minutes: 0, ended: false, friends: new Map(), most: 0, news: {}, pairs: {}, chests: 0, gold: 0, sales: 0, lines: [] });
    v.lines.push(o); v.minutes = Math.max(v.minutes, o.m);
    if (o.e === 'begin') { v.at = o.at; v.ship = o.ship; }
    else if (o.e === 'ship') v.ship = o.ship;
    else if (o.e === 'end') v.ended = true;
    else if (o.e === 'news') v.news[o.id] = (v.news[o.id] ?? 0) + 1;
    else if (o.e === 'pair') v.pairs[o.id] = (v.pairs[o.id] ?? 0) + 1;
    else if (o.e === 'sold') { v.sales += o.n; v.gold += o.gold; if (o.kind === CHEST) v.chests++; }
    if (!o.p) continue;
    let p = v.friends.get(o.p);
    if (!p) v.friends.set(o.p, p = { p: o.p, from: o.m, to: undefined, heroes: [], q: 0, ult: 0, down: 0, drops: 0, returns: 0, feel: [], here: false });
    if (o.e === 'join') p.here = true;
    if ((o.e === 'join' || o.e === 'hero') && p.heroes.at(-1) !== o.hero) p.heroes.push(o.hero);
    if (o.e === 'q' || o.e === 'ult' || o.e === 'down') p[o.e]++;
    if (o.e === 'drop') { p.drops++; p.here = false; }
    if (o.e === 'back') { p.returns++; p.here = true; }
    if (o.e === 'leave') { p.here = false; p.to = o.m; }
    if (o.e === 'feel') p.feel.push(o);
    v.most = Math.max(v.most, [...v.friends.values()].filter((f) => f.here).length);
  }
  // Pages that were opened and shut again are no voyages.
  return [...all.values()].filter((v) => v.friends.size).map((v) => ({ ...v, friends: [...v.friends.values()].map((p) => ({ ...p, minutes: (p.to ?? v.minutes) - p.from })) }));
}

/** The parts of step 1's gate the log can answer. The rest only friends can. */
export function gate(voyages) {
  const crew = voyages.flatMap((v) => v.friends), feel = crew.flatMap((p) => p.feel), storm = feel.filter((f) => f.storm > 0.5), starts = feel.flatMap((f) => (f.start ? [f.start] : [])), long = crew.filter((p) => p.minutes >= 5), silent = long.filter((p) => !p.q);
  const say = (what, some, ok, how) => `${!some ? '  ?   ' : ok ? '  yes ' : '  NO  '}${what}: ${some ? how : 'not seen'}`;
  const smooth = (list) => list.filter((f) => f.p95 <= 17.5).length;
  return [
    say('95 in 100 frames within 17.5 ms, in a storm', storm.length, smooth(storm) === storm.length, `${smooth(storm)} of ${storm.length} minutes, worst ${worst(storm.map((f) => f.p95), 1)} ms`),
    say('the same in any weather', feel.length, smooth(feel) === feel.length, `${smooth(feel)} of ${feel.length} minutes, worst ${worst(feel.map((f) => f.p95), 1)} ms`),
    say('from link to deck in 20 seconds', starts.length, Math.max(...starts) <= 20, `slowest ${Math.max(...starts).toFixed(0)} s, middle ${worst(starts, 0.5)?.toFixed(0)} s (reading the title and choosing a pirate count too)`),
    say('everybody used their ability', long.length, !silent.length, `${long.length - silent.length} of ${long.length} who stayed 5 minutes${silent.length ? `, not ${silent.map((p) => `${p.p} as ${hero(p.heroes.at(-1))}`).join(', ')}` : ''}`),
  ];
}

const count = (o) => Object.entries(o).map(([k, n]) => `${k} ${n}`).join(', ');
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'logs/voyages.jsonl', all = read(readFileSync(file, 'utf8')), voyages = all.filter((v) => v.minutes >= 0.2);
  // Whoever joins by a code leaves the ship their own page had begun with.
  if (all.length > voyages.length) console.log(`Left out: ${all.length - voyages.length} left within seconds, as when a friend joins another ship by its code.`);
  if (!voyages.length) console.log('Nobody has sailed yet.');
  for (const v of voyages) {
    const n = (id) => v.news[id] ?? 0;
    console.log(`\n${v.at}  ${SHIPS[v.ship] ?? `ship ${v.ship}`}  ${min(v.minutes)}${v.ended ? '' : ', still sailing or cut off'}  at most ${v.most} at once  voyage ${v.id}`);
    console.log(`  raids ${n('foe-sighted')}: sunk ${n('foe-sunk')}, taken ${n('foe-taken')}, left us ${n('foe-leaves') + n('foe-spares')}. We sank ${n('sunk')}. Chests sold ${v.chests}, things sold ${v.sales}, for ${v.gold} gold${Object.keys(v.pairs).length ? `. Pairs: ${count(v.pairs)}` : ''}`);
    for (const p of v.friends) {
      const f = p.feel;
      console.log(`  ${p.p}  ${min(p.minutes).padStart(10)}  ${p.heroes.map(hero).join(' > ')}  Q ${p.q}, ultimate ${p.ult}, down ${p.down}${p.drops ? `, line lost ${p.drops} times and back ${p.returns}` : ''}${f.length ? `  frames p95 ${worst(f.map((o) => o.p95), 0.5)} ms (worst ${worst(f.map((o) => o.p95), 1)}), ping ${worst(f.map((o) => o.ping), 0.5)}, sharpness ${Math.min(...f.map((o) => o.sharp))}` : ''}`);
    }
    if (process.argv.includes('--story')) for (const o of v.lines) if (!['on', 'feel'].includes(o.e)) { const { v: _, m, e, p, hero: h, ...more } = o; console.log(`    ${m.toFixed(1).padStart(6)}  ${p ?? ' '} ${e}${h ? ` ${hero(h)}` : ''} ${count(more)}`); }
  }
  if (voyages.length) console.log(`\nWhat the log can say of step 1's gate:\n${gate(voyages).join('\n')}`);
}
