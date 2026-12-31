// The unit test files in two halves that take equally long, by how long each took here last time: node tools/halves.mjs 1|2
// Vitest's own --shard counts files, and once put 460 seconds in one half and 270 in the other.
import { existsSync, globSync, readFileSync } from 'node:fs';

const took = {};
for (const f of globSync('node_modules/.vite/vitest/*/results.json')) {
  for (const p of Object.values(JSON.parse(readFileSync(f, 'utf8')).projects ?? {})) for (const [name, r] of Object.entries(p.files ?? {})) took[name] = r.duration;
}
const files = globSync('tests/unit/**/*.test.ts').filter((f) => existsSync(f)).map((f) => [f, took[f] ?? 5000]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
const halves = [{ sum: 0, files: [] }, { sum: 0, files: [] }];
for (const [f, ms] of files) { const h = halves[0].sum <= halves[1].sum ? halves[0] : halves[1]; h.sum += ms; h.files.push(f); }
console.log(halves[Number(process.argv[2]) - 1].files.join('\n'));
