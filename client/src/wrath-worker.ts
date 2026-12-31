import { BLADES, forge } from './forge.ts';
import { TOLD, WRATHS, wrath } from './wrath.ts';

/** Makes every sound of a blade first, as those are wanted first, then every telling of every one of the guardians' sounds, one to a message, and then has nothing more to do. */
const here = self as unknown as { postMessage(m: object, give: Transferable[]): void; close(): void };
for (const blade of BLADES) { const made = [1, 2, 3, 4].map((n) => forge(blade, n)); here.postMessage({ blade, made }, made.map((x) => x.buffer)); }
for (let s = 1; s <= 3; s++) for (const kind of WRATHS) if (s <= TOLD[kind][0]) { const t = wrath(kind, s); here.postMessage({ kind, ...t }, [t.l.buffer, t.r.buffer]); }
here.close();
