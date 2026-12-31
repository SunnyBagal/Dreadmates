// Serves several builds from one port, to measure them side by side: http://<name>.localhost:<port> is the folder given for that name.
//   node tools/builds.mjs 5505 before=/path/to/a after=/path/to/b
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
const [port, ...rest] = process.argv.slice(2), dirs = Object.fromEntries(rest.map((r) => r.split('=')));
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
createServer((q, r) => {
  const dir = dirs[(q.headers.host ?? '').split('.')[0]], path = normalize(new URL(q.url, 'http://x').pathname), file = dir && join(dir, path === '/' ? 'index.html' : path);
  if (!file || !existsSync(file) || !statSync(file).isFile()) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': TYPE[extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size, 'cache-control': 'no-cache' });
  createReadStream(file).pipe(r);
}).listen(Number(port), 'localhost');
