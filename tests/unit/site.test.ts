import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { site } from '../../server/src/site.ts';

const dir = mkdtempSync(join(tmpdir(), 'dm-site-')), script = 'let sea = 1;\n'.repeat(400);
let server: Server;
// Not `fetch`: that tidies `..` out of an address before it is sent.
const get = (path: string, headers: Record<string, string> = {}, method = 'GET') => new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((ok, no) => {
  request({ port: (server.address() as AddressInfo).port, path, headers, method }, (r) => { const got: Buffer[] = []; r.on('data', (b) => got.push(b)); r.on('end', () => ok({ status: r.statusCode!, headers: r.headers, body: Buffer.concat(got) })); }).on('error', no).end();
});
beforeAll(async () => {
  mkdirSync(join(dir, 'public/assets'), { recursive: true });
  writeFileSync(join(dir, 'secret.txt'), 'secret'); writeFileSync(join(dir, 'public/.env'), 'secret');
  writeFileSync(join(dir, 'public/index.html'), '<title>Dreadmates</title>'); writeFileSync(join(dir, 'public/assets/a.js'), script);
  const serve = site(join(dir, 'public'));
  server = createServer((q, s) => serve(q, s, () => { s.statusCode = 404; s.end(); }));
  await new Promise<void>((ok) => { server.listen(0, ok); });
});
afterAll(() => { server.close(); rmSync(dir, { recursive: true }); });

test('the front page is always asked for afresh, whatever follows the question mark', async () => {
  const r = await get('/?room=abc');
  expect([r.status, r.headers['content-type'], r.headers['cache-control'], String(r.body)]).toEqual([200, 'text/html; charset=utf-8', 'no-cache', '<title>Dreadmates</title>']);
  expect((await get('/', { 'if-none-match': `W/${r.headers.etag}` })).status).toBe(304);
});
test('a script is sent packed to whoever can read it, and kept for good', async () => {
  await vi.waitFor(async () => { expect((await get('/assets/a.js', { 'accept-encoding': 'gzip, br' })).headers['content-encoding']).toBe('br'); });
  const r = await get('/assets/a.js', { 'accept-encoding': 'gzip, br' });
  expect(String(brotliDecompressSync(r.body))).toBe(script);
  expect(r.headers['cache-control']).toContain('immutable');
  expect(String((await get('/assets/a.js')).body)).toBe(script);
  expect((await get('/assets/a.js', {}, 'HEAD')).body).toHaveLength(0);
});
test.each(['/../secret.txt', '/%2e%2e/secret.txt', '/.env', '/assets', '/nothing.js'])('nothing outside the built game is handed out: %s', async (path) => { expect((await get(path)).status).toBe(404); });
