// The whole game on one port, for a playtest: builds it, then serves the page and the voyages together. See docs/PLAYTEST.md.
//   pnpm play            on port 8080, with a log of each voyage in logs/voyages.jsonl
//   PORT=9000 pnpm play  elsewhere     pnpm play --built   without building again
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..'), site = join(root, 'client/dist'), port = Number(process.env.PORT ?? 8080), log = resolve(process.env.DM_LOG ?? join(root, 'logs/voyages.jsonl'));
// Somebody may be playing there already, and building under them would be rude.
await new Promise((ok) => createServer().once('error', () => { console.error(`Port ${port} is taken. Try PORT=${port + 1} pnpm play`); process.exit(1); }).listen(port, function free() { this.close(ok); }));
if (!process.argv.includes('--built') || !existsSync(join(site, 'index.html'))) {
  const built = spawnSync('pnpm', ['run', 'build'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (built.status) process.exit(built.status);
}
const env = { ...process.env, PORT: String(port), SITE: site, DM_LOG: log, NODE_ENV: 'production' };
// The test commands move ships and hand out gold. Never where friends play.
delete env.DM_TEST;
const run = spawn(process.execPath, [join(root, 'server/src/main.ts')], { cwd: root, stdio: 'inherit', env });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => run.kill(s === 'SIGHUP' ? 'SIGTERM' : s));
run.on('exit', (code) => process.exit(code ?? 0));
const lan = Object.entries(networkInterfaces()).filter(([n]) => /^(en|eth|wl|Wi-Fi|Ethernet)/.test(n)).flatMap(([, l]) => l ?? []).find((a) => a.family === 'IPv4' && !a.internal)?.address;
console.log(`
  On this computer     http://localhost:${port}
${lan ? `  In the same house    http://${lan}:${port}\n` : ''}  Anywhere else        put a tunnel in front of port ${port}: docs/PLAYTEST.md
  Afterwards           node tools/evening.mjs ${log}
  Ctrl+C stops it, and every voyage with it.
`);
