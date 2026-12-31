import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};
/** Everything else is packed already. */
const PACKS = /^(text|application|image\/svg)/;
interface Page { type: string; tag: string; plain: Buffer; br?: Buffer; gz?: Buffer; fixed: boolean }

/**
 * The built game, handed out by the game server itself, so that a tunnel or a small machine needs one address and one port.
 * It is read once, at the start, and only what was found then can ever be asked for: no request reaches the disk.
 */
export function site(dir: string): (req: IncomingMessage, res: ServerResponse, next: () => void) => void {
  const pages = new Map<string, Page>();
  for (const e of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || e.name.startsWith('.')) continue;
    const file = join(e.parentPath, e.name), at = `/${relative(dir, file).split(sep).join('/')}`, plain = readFileSync(file);
    // Vite writes a sum of the contents into the names under `assets`, so those never change.
    pages.set(at, { type: TYPES[extname(at)] ?? 'application/octet-stream', tag: `"${createHash('sha1').update(plain).digest('base64url')}"`, plain, fixed: at.startsWith('/assets/') });
  }
  const front = pages.get('/index.html');
  if (!front) throw new Error(`No built game in ${dir}. Run "pnpm build" first.`);
  pages.set('/', front);
  // Packed beside the game, not before it: until one is ready it goes out as it is.
  void (async () => {
    for (const p of new Set(pages.values())) if (PACKS.test(p.type) && p.plain.length > 1000) {
      const gz = await promisify(gzip)(p.plain, { level: 9 }), br = await promisify(brotliCompress)(p.plain, { params: { [constants.BROTLI_PARAM_QUALITY]: 10, [constants.BROTLI_PARAM_SIZE_HINT]: p.plain.length } });
      if (gz.length < p.plain.length) p.gz = gz;
      if (br.length < p.plain.length) p.br = br;
    }
  })();
  return (req, res, next) => {
    const page = req.method === 'GET' || req.method === 'HEAD' ? pages.get((req.url ?? '/').split('?')[0]) : undefined;
    if (!page) return next();
    res.setHeader('ETag', page.tag);
    res.setHeader('Cache-Control', page.fixed ? 'public, max-age=31536000, immutable' : 'no-cache');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // A tunnel may mark the tag as weak on its way through.
    if ((req.headers['if-none-match'] ?? '').replace(/^W\//, '') === page.tag) { res.statusCode = 304; res.end(); return; }
    const takes = String(req.headers['accept-encoding'] ?? ''), how = page.br && /\bbr\b/.test(takes) ? 'br' : page.gz && /\bgzip\b/.test(takes) ? 'gzip' : '', body = how === 'br' ? page.br! : how ? page.gz! : page.plain;
    if (how) res.setHeader('Content-Encoding', how);
    res.setHeader('Content-Type', page.type);
    res.setHeader('Content-Length', body.length);
    res.end(req.method === 'HEAD' ? undefined : body);
  };
}
