import { TOLD, WRATHS, wrath, type Told, type Wrath } from './wrath.ts';

/** Makes every telling of every one of the guardians' sounds, one to a message, and then has nothing more to do. */
const here = self as unknown as { postMessage(m: Told & { kind: Wrath }, give: Transferable[]): void; close(): void };
for (let s = 1; s <= 3; s++) for (const kind of WRATHS) if (s <= TOLD[kind][0]) { const t = wrath(kind, s); here.postMessage({ kind, ...t }, [t.l.buffer, t.r.buffer]); }
here.close();
